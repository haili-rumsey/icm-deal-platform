import { NextResponse, type NextRequest } from "next/server";

/**
 * The code page posts the typed code here; we send the browser on to the Auth.js callback
 * (303 → a real top-level GET, so the session cookie lands in the browser). The code is
 * checked there; a wrong or used-up code lands on the error page.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const code = String(form.get("token") ?? "").replace(/\D/g, "");
  const to =
    email && code
      ? `/api/auth/callback/resend?${new URLSearchParams({ token: code, email, callbackUrl: "/" })}`
      : "/sign-in/error?error=Verification";
  return NextResponse.redirect(new URL(to, request.url), 303);
}

/** Opened directly (no form post): back to the sign-in page. */
export function GET(request: NextRequest) {
  return NextResponse.redirect(new URL("/sign-in", request.url), 303);
}
