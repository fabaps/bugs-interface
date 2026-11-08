import { redirect } from "next/navigation";
import { getCurrentAccess, getDefaultRoute } from "@/lib/auth";

export default async function HomePage() {
  const access = await getCurrentAccess();
  redirect(access ? getDefaultRoute(access) : "/login");
}
