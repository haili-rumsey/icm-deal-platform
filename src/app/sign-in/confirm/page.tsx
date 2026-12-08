import { redirect } from "next/navigation";

/** Retired: sign-in emails used to link here. They now carry a code typed on the sign-in page. */
export default function ConfirmPage() {
  redirect("/sign-in");
}
