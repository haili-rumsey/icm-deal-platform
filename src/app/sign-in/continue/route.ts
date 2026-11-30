import { NextResponse, type NextRequest } from "next/server";

/**
 * The confirm page's "Sign in" button posts here; we send the browser on to the
 * single-use Auth.js callback (303 → a real top-level GET, so the session cookie lands
 * in the browser). Email scanners open links but don't post forms, and the page holds no
 * link with the token in it, so they can't use the token up first (Microsoft Safe Links
 * was pressing the old GET form's button — Haili, 2026-11-30).
 */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const params = new URLSearchParams();
  for (const k of ["token", "email", "callbackUrl"]) {
    const v = form.get(k);
    if (typeof v === "string" && v) params.set(k, v);
  }
  const to = params.get("token") && params.get("email") ? `/api/auth/callback/resend?${params}` : "/sign-in/error?error=Verification";
  return NextResponse.redirect(new URL(to, request.url), 303);
}

/** Opened directly (no button press): back to the sign-in page. */
export function GET(request: NextRequest) {
  return NextResponse.redirect(new URL("/sign-in", request.url), 303);
}
