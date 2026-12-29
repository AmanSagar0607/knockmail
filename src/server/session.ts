import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { authDestination } from "@/lib/auth-redirect";

export async function requireSession(destination = "/account") {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login?next=" + encodeURIComponent(authDestination(destination)));
  return session;
}
