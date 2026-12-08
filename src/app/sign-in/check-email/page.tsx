import Link from "next/link";

export default async function CheckEmailPage({ searchParams }: PageProps<"/sign-in/check-email">) {
  const params = await searchParams;
  const email = typeof params.email === "string" ? params.email : "";

  if (!email) {
    return (
      <div className="flex flex-col gap-3 text-sm">
        <p className="text-muted">Start by requesting a sign-in code.</p>
        <Link href="/sign-in" className="text-link underline underline-offset-2">
          Request a code
        </Link>
      </div>
    );
  }

  return (
    <form method="post" action="/sign-in/continue" className="flex flex-col gap-3 text-sm">
      <input type="hidden" name="email" value={email} />
      <p className="font-medium">Check your email.</p>
      <p className="text-muted">
        If <span className="text-foreground">{email}</span> has access, a 6-digit code is on its way. It works once and
        expires in 15 minutes. Nothing after a few minutes? Check your junk folder.
      </p>
      <label htmlFor="token" className="text-muted">
        Sign-in code
      </label>
      <input
        id="token"
        name="token"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]*"
        maxLength={7}
        required
        autoFocus
        placeholder="123456"
        className="rounded-sm border border-[#c8c8c4] bg-white px-2.5 py-2 text-base tracking-widest outline-none focus:border-navy focus:ring-1 focus:ring-navy"
      />
      <button
        type="submit"
        className="rounded-sm bg-navy px-3 py-2 text-sm font-semibold text-white hover:opacity-90"
      >
        Sign in
      </button>
      <Link href="/sign-in" className="mt-1 text-link underline underline-offset-2">
        Use a different email or get a new code
      </Link>
    </form>
  );
}
