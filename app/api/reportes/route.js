import { getCurrentAccess } from "@/lib/auth";
import { getProyecto } from "@/lib/proyectos";
import {
  createNotificationVariables,
  getAppUrl,
  getReportNotificationEmails,
} from "@/lib/reportes-email";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const TIPOS = ["mejora", "recomendacion"];
const PRIORIDADES = [1, 2, 3];
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonResponse(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function validarAdjunto(path, tipo, proyectoId) {
  if (path === null && tipo === null) return true;
  if (typeof path !== "string" || !["imagen", "video"].includes(tipo)) return false;

  const [proyecto, nombre, ...rest] = path.split("/");
  if (
    proyecto !== proyectoId ||
    rest.length > 0 ||
    path.includes("..") ||
    !nombre
  ) {
    return false;
  }

  const match = nombre.match(/^([0-9a-f-]{36})\.([a-z0-9]{1,20})$/i);
  return Boolean(match && UUID_PATTERN.test(match[1]));
}

async function notificarCreacion({ report, project, request, reporterEmail }) {
  const resendApiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!resendApiKey || !from || !serviceRoleKey) {
    console.error("Falta configurar Resend para notificaciones de reportes nuevos.");
    return "El reporte se creó, pero no se pudo enviar el correo. Verifica la configuración de Resend.";
  }

  let appUrl;
  try {
    appUrl = getAppUrl(request);
  } catch (error) {
    console.error("APP_URL no es válida para notificaciones.", error);
    return "El reporte se creó, pero no se pudo preparar el enlace del correo. Verifica APP_URL.";
  }

  const admin = createAdminClient();
  const { data: admins, error: adminsError } = await admin
    .from("accesos")
    .select("usuario_id")
    .eq("rol", "admin");
  let adminLookupFailed = Boolean(adminsError);
  if (adminsError) {
    console.error("No se pudieron consultar los destinatarios administradores.", adminsError.message);
  }

  const adminEmails = [];
  if (!adminsError) {
    try {
      const adminUsers = await Promise.all(
        (admins ?? []).map(({ usuario_id }) =>
          admin.auth.admin.getUserById(usuario_id)
        )
      );
      adminUsers.forEach(({ data, error }) => {
        if (error) {
          console.error("No se pudo consultar una cuenta administradora.", error.code);
          adminLookupFailed = true;
          return;
        }
        const email = data.user?.email?.trim().toLowerCase();
        if (email) adminEmails.push(email);
      });
    } catch (error) {
      console.error("No se pudieron consultar las cuentas administradoras.", error);
      adminLookupFailed = true;
    }
  }

  const destinations = new Map([[reporterEmail.toLowerCase(), "reporter"]]);
  const notificationEmails = getReportNotificationEmails(project.id);
  for (const email of [...new Set([...adminEmails, ...notificationEmails])]) {
    const normalizedEmail = email.toLowerCase();
    if (!destinations.has(normalizedEmail)) {
      destinations.set(normalizedEmail, "admin");
    }
  }
  if (destinations.size === 0) {
    return "El reporte se creó, pero no se encontraron destinatarios para notificar.";
  }

  let variables;
  try {
    variables = await createNotificationVariables({
      report,
      project,
      changes: { created: true },
      appUrl,
      admin,
      reporterEmail,
    });
  } catch (error) {
    console.error("No se pudo preparar el correo del reporte nuevo.", error);
    return "El reporte se creó, pero no se pudo preparar el correo de notificación.";
  }

  const templateId =
    process.env.RESEND_REPORT_CREATED_TEMPLATE_ID || "report-created";
  const results = await Promise.all(
    [...destinations].map(async ([email, recipient]) => {
      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from,
            to: [email],
            subject:
              recipient === "reporter"
                ? `Recibimos tu reporte en ${project.nombre}`
                : `Nuevo reporte en ${project.nombre}`,
            template: {
              id: templateId,
              variables,
            },
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) {
          console.error("Resend rechazó un correo de reporte nuevo.", response.status);
          return false;
        }
        return true;
      } catch (error) {
        console.error("No se pudo conectar con Resend para notificar el reporte.", error);
        return false;
      }
    })
  );

  if (!results.every(Boolean)) {
    return "El reporte se creó, pero no se pudieron enviar todos los correos de notificación.";
  }
  if (adminLookupFailed || adminEmails.length === 0) {
    return "El reporte se creó y se notificó al cliente y al contacto designado, pero no se pudo confirmar el envío a todas las cuentas admin.";
  }
  return null;
}

export async function POST(request) {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 16_384) {
    return jsonResponse({ error: "Solicitud inválida." }, 413);
  }

  let body;
  try {
    const rawBody = await request.text();
    if (rawBody.length > 16_384) {
      return jsonResponse({ error: "Solicitud inválida." }, 413);
    }
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: "Solicitud inválida." }, 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse({ error: "Solicitud inválida." }, 400);
  }

  const allowedFields = [
    "proyecto",
    "tipo",
    "prioridad",
    "titulo",
    "descripcion",
    "archivo_url",
    "archivo_tipo",
  ];
  if (Object.keys(body).some((key) => !allowedFields.includes(key))) {
    return jsonResponse({ error: "Los datos del reporte no son válidos." }, 400);
  }

  const project = getProyecto(body.proyecto);
  if (
    !project ||
    (project.sinBugs && body.tipo === "bug") ||
    !TIPOS.includes(body.tipo) ||
    !PRIORIDADES.includes(body.prioridad) ||
    typeof body.titulo !== "string" ||
    !body.titulo.trim() ||
    body.titulo.trim().length > 180 ||
    typeof body.descripcion !== "string" ||
    !body.descripcion.trim() ||
    body.descripcion.trim().length > 5000
  ) {
    return jsonResponse({ error: "Revisa los datos del reporte." }, 400);
  }

  const archivoUrl = body.archivo_url ?? null;
  const archivoTipo = body.archivo_tipo ?? null;
  if (!validarAdjunto(archivoUrl, archivoTipo, project.id)) {
    return jsonResponse({ error: "El archivo adjunto no es válido." }, 400);
  }

  const access = await getCurrentAccess();
  if (!access) {
    return jsonResponse({ error: "Inicia sesión para continuar." }, 401);
  }
  if (
    access.rol !== "cliente" ||
    access.proyecto !== project.id
  ) {
    return jsonResponse({ error: "No tienes permiso para reportar en este proyecto." }, 403);
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user?.email) {
    console.error("No se pudo verificar el correo del autor del reporte.", userError?.message);
    return jsonResponse({ error: "No se pudo verificar tu cuenta. Inicia sesión de nuevo." }, 401);
  }

  const { data: report, error: insertError } = await supabase
    .from("reportes")
    .insert({
      proyecto: project.id,
      tipo: body.tipo,
      prioridad: body.prioridad,
      estado: "nuevo",
      titulo: body.titulo.trim(),
      descripcion: body.descripcion.trim(),
      archivo_url: archivoUrl,
      archivo_tipo: archivoTipo,
    })
    .select(
      "id,proyecto,tipo,prioridad,titulo,descripcion,estado,reportado_por,reportado_email,created_at,fecha_entrega,archivo_url,archivo_tipo,que_hacia,que_esperaba,que_paso"
    )
    .single();

  if (insertError) {
    console.error("No se pudo crear el reporte.", insertError.message);
    return jsonResponse({ error: "No se pudo enviar el reporte. Intenta de nuevo." }, 500);
  }

  let notificationWarning;
  try {
    notificationWarning = await notificarCreacion({
      report,
      project,
      request,
      reporterEmail: user.email,
    });
  } catch (error) {
    console.error("No se pudo completar la notificación de un reporte nuevo.", error);
    notificationWarning =
      "El reporte se creó, pero ocurrió un error al enviar los correos de notificación.";
  }
  return jsonResponse(
    { ok: true, notificationSent: !notificationWarning, notificationWarning },
    201
  );
}
