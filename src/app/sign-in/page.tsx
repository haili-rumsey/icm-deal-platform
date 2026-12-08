import { redirect } from "next/navigation";
import { getCurrentUser, signIn } from "@/auth";

async function requestCode(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const errorUrl = await signIn(email);
  if (errorUrl) redirect(errorUrl);
  // Same page whether or not the address has access, so it never reveals who does.
  redirect(`/sign-in/check-email?email=${encodeURIComponent(email)}`);
}

export default async function SignInPage() {
  if (await getCurrentUser()) redirect("/");

  return (
    <form action={requestCode} className="flex flex-col gap-3">
      <label htmlFor="email" className="text-sm text-muted">
        Stream email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="email"
        placeholder="name@streamrealty.com"
        className="rounded-sm border border-[#c8c8c4] bg-white px-2.5 py-2 text-sm outline-none focus:border-navy focus:ring-1 focus:ring-navy"
      />
      <button
        type="submit"
        className="rounded-sm bg-navy px-3 py-2 text-sm font-semibold text-white hover:opacity-90"
      >
        Email me a sign-in code
      </button>
    </form>
  );
}
