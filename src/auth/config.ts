import NextAuth from "next-auth";
import Resend from "next-auth/providers/resend";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { randomInt } from "node:crypto";
import type { Adapter } from "next-auth/adapters";
import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, sessions, users, verificationTokens } from "@/db/schema";
import { sendSignInEmail } from "./email";
import { ALLOWED_DOMAIN, normalizeEmail } from "./rules";

const FIFTEEN_MINUTES = 15 * 60;
const SEVEN_DAYS = 7 * 24 * 60 * 60;

const MAX_CODE_TRIES = 5;

const baseAdapter = DrizzleAdapter(db, {
  usersTable: users,
  accountsTable: accounts,
  sessionsTable: sessions,
  verificationTokensTable: verificationTokens,
});

// A 6-digit code is guessable, so cap the tries: every attempt to use a code counts
// (counted before checking, so parallel guesses can't slip past), and after
// MAX_CODE_TRIES the person's outstanding codes are deleted — they request a new one.
// Every way of using a code goes through here, including calling the callback directly.
const adapter: Adapter = {
  ...baseAdapter,
  async useVerificationToken(params) {
    const rows = await db
      .update(verificationTokens)
      .set({ attempts: sql`${verificationTokens.attempts} + 1` })
      .where(and(eq(verificationTokens.identifier, params.identifier), gt(verificationTokens.expires, new Date())))
      .returning({ attempts: verificationTokens.attempts });
    if (rows.some((r) => r.attempts > MAX_CODE_TRIES)) {
      await db.delete(verificationTokens).where(eq(verificationTokens.identifier, params.identifier));
      return null;
    }
    return baseAdapter.useVerificationToken!(params);
  },
};

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter,
  trustHost: true,
  providers: [
    Resend({
      apiKey: process.env.RESEND_API_KEY,
      from: process.env.EMAIL_FROM,
      maxAge: FIFTEEN_MINUTES,
      normalizeIdentifier: normalizeEmail,
      // A 6-digit code the person types in, instead of a link. Link scanners (Microsoft
      // Safe Links) opened — and even pressed buttons on — the old link, using it up.
      generateVerificationToken: () => String(randomInt(0, 1_000_000)).padStart(6, "0"),
      sendVerificationRequest: ({ identifier, token }) => sendSignInEmail(identifier, token),
    }),
  ],
  session: {
    // Database sessions so deactivating a user can end them immediately.
    strategy: "database",
    maxAge: SEVEN_DAYS,
    // Equal to maxAge: the session is never extended, so it ends 7 days after sign-in.
    updateAge: SEVEN_DAYS,
  },
  pages: {
    signIn: "/sign-in",
    verifyRequest: "/sign-in/check-email",
    error: "/sign-in/error",
  },
  callbacks: {
    // Runs twice: before a link is sent (verificationRequest) and when the link is used.
    async signIn({ user, email }) {
      const address = user.email ? normalizeEmail(user.email) : "";
      const [row] = await db
        .select({ isActive: users.isActive })
        .from(users)
        .where(eq(users.email, address));
      const allowed = address.endsWith(`@${ALLOWED_DOMAIN}`) && row?.isActive === true;
      if (allowed) return true;
      // Before sending: show the same "check your email" page as a real request, so the
      // page never reveals who has access. No email is sent.
      if (email?.verificationRequest) return "/sign-in/check-email";
      return false;
    },
    session({ session, user }) {
      // `user` is read from the database on every request, so this is always current.
      const u = user as typeof users.$inferSelect;
      session.user.id = u.id;
      session.user.isAdmin = u.isAdmin;
      session.user.isActive = u.isActive;
      return session;
    },
  },
});
