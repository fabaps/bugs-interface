import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request) {
  const code = request.nextUrl.searchParams.get("code");
  const destination = new URL("/restablecer-contrasena", request.url);

  if (!code || code.length > 2048) {
    destination.searchParams.set("error", "link-expirado");
    return NextResponse.redirect(destination);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    destination.searchParams.set("error", "link-expirado");
  }

  return NextResponse.redirect(destination);
}
