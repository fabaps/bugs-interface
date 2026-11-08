import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS_PER_EMAIL = 3;
const rateLimit = globalThis.passwordRecoveryRateLimit ?? new Map();
globalThis.passwordRecoveryRateLimit = rateLimit;

function jsonResponse(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function isRateLimited(email) {
  const now = Date.now();

  for (const [key, entry] of rateLimit) {
    if (entry.expiresAt <= now) rateLimit.delete(key);
  }

  const key = createHash("sha256").update(email).digest("hex");
  const entry = rateLimit.get(key);

  if (entry && entry.count >= MAX_REQUESTS_PER_EMAIL) return true;

  rateLimit.set(key, {
    count: (entry?.count ?? 0) + 1,
    expiresAt: entry?.expiresAt ?? now + RATE_LIMIT_WINDOW_MS,
  });

  if (rateLimit.size > 10_000) {
    const oldestKey = rateLimit.keys().next().value;
    if (oldestKey) rateLimit.delete(oldestKey);
  }

  return false;
}

function getAppUrl(request) {
  const configuredUrl =
    process.env.APP_URL ||
    (process.env.NODE_ENV === "production" ? null : request.nextUrl.origin);

  if (!configuredUrl) {
    throw new Error("APP_URL no está configurada.");
  }

  const url = new URL(configuredUrl);
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && url.hostname === "localhost"))
  ) {
    throw new Error("APP_URL debe ser el origen HTTPS de la aplicación.");
  }

  return url.origin;
}

export async function POST(request) {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 4096) {
    return jsonResponse({ error: "Solicitud inválida." }, 413);
  }

  let body;
  try {
    const rawBody = await request.text();
    if (rawBody.length > 4096) {
      return jsonResponse({ error: "Solicitud inválida." }, 413);
    }
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: "Solicitud inválida." }, 400);
  }

  const email =
    typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return jsonResponse({ error: "Ingresa un correo válido." }, 400);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const resendApiKey = process.env.RESEND_API_KEY;

  if (!supabaseUrl || !serviceRoleKey || !resendApiKey) {
    console.error(
      "Falta configurar Supabase o Resend para recuperación de contraseña."
    );
    return jsonResponse({ error: "No pudimos enviar el correo." }, 503);
  }

  if (isRateLimited(email)) {
    return jsonResponse({ ok: true });
  }

  let appUrl;
  try {
    appUrl = getAppUrl(request);
  } catch (error) {
    console.error("La URL pública de la aplicación no es válida.", error);
    return jsonResponse({ error: "No pudimos enviar el correo." }, 503);
  }

  const redirectTo = new URL("/auth/confirm", appUrl);
  redirectTo.searchParams.set("next", "/restablecer-contrasena");

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  const { data, error: linkError } = await supabase.auth.admin.generateLink({
    type: "recovery",
    email,
    options: { redirectTo: redirectTo.toString() },
  });

  if (linkError) {
    if (linkError.code === "user_not_found") {
      return jsonResponse({ ok: true });
    }
    console.error(
      "Supabase no pudo generar el enlace de recuperación.",
      linkError.code || linkError.status
    );
    return jsonResponse({ error: "No pudimos enviar el correo." }, 502);
  }

  const resetUrl = data?.properties?.action_link;
  if (!resetUrl) {
    console.error("Supabase no devolvió un enlace de recuperación.");
    return jsonResponse({ error: "No pudimos enviar el correo." }, 502);
  }

  let resendResponse;
  try {
    resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from:
          process.env.RESEND_FROM_EMAIL ||
          "RebelCoderz <dev@rebelcoderz.online>",
        to: [email],
        subject: "Restablece tu contraseña de RebelCoderz",
        template: {
          id: process.env.RESEND_TEMPLATE_ID || "password-reset",
          variables: { RESET_URL: resetUrl },
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.error("No se pudo conectar con Resend.", error);
    return jsonResponse({ error: "No pudimos enviar el correo." }, 502);
  }

  if (!resendResponse.ok) {
    console.error(
      "Resend rechazó el correo de recuperación.",
      resendResponse.status
    );
    return jsonResponse({ error: "No pudimos enviar el correo." }, 502);
  }

  return jsonResponse({ ok: true });
}
