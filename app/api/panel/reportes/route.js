import { getCurrentAccess } from "@/lib/auth";
import { getProyecto } from "@/lib/proyectos";
import {
  createNotificationVariables,
  getAppUrl,
  getReportNotificationEmails,
} from "@/lib/reportes-email";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const ESTADOS = {
  nuevo: "En revisión",
  revision: "En pruebas",
  resuelto: "Resuelto",
};
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonResponse(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

async function sendNotification({
  report,
  changes,
  request,
  notifyReporter,
  notificationEmails,
}) {
  const resendApiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!resendApiKey || !from || !serviceRoleKey) {
    console.error("Falta configurar Resend para notificaciones de reportes.");
    return {
      notificationSent: false,
      notificationWarning:
        "El cambio se guardó, pero no se pudo enviar el correo. Verifica la configuración de Resend.",
    };
  }

  let appUrl;
  try {
    appUrl = getAppUrl(request);
  } catch (error) {
    console.error("APP_URL no es válida para notificaciones.", error);
    return {
      notificationSent: false,
      notificationWarning:
        "El cambio se guardó, pero no se pudo construir el enlace del correo. Verifica APP_URL.",
    };
  }

  const admin = createAdminClient();
  let user;
  let userError;
  if (notifyReporter && report.reportado_por) {
    try {
      const result = await admin.auth.admin.getUserById(report.reportado_por);
      user = result.data.user;
      userError = result.error;
    } catch (error) {
      console.error("No se pudo consultar la cuenta que creó el reporte.", error);
      userError = error;
    }
  }

  if (notifyReporter && (!report.reportado_por || userError || !user?.email)) {
    console.error(
      "No se pudo obtener el correo del usuario que creó el reporte.",
      userError?.code || "missing_email"
    );
  }

  const project = getProyecto(report.proyecto);
  if (!project) {
    console.error("No se encontró el proyecto del reporte.", report.proyecto);
    return {
      notificationSent: false,
      notificationWarning:
        "El cambio se guardó, pero no se pudo identificar el proyecto para notificar.",
    };
  }

  let variables;
  try {
    variables = await createNotificationVariables({
      report,
      project,
      changes,
      appUrl,
      admin,
      reporterEmail: user?.email || report.reportado_email,
    });
  } catch (error) {
    console.error("No se pudieron preparar los detalles del reporte para el correo.", error);
    return {
      notificationSent: false,
      notificationWarning:
        "El cambio se guardó, pero no se pudo preparar el contenido completo del correo.",
    };
  }
  const templateId = process.env.RESEND_REPORT_TEMPLATE_ID || "report-update";
  const shouldNotifyReporter = notifyReporter && Boolean(user?.email);
  const recipients = [
    ...new Set([
      ...(shouldNotifyReporter ? [user.email.trim().toLowerCase()] : []),
      ...notificationEmails,
    ]),
  ];
  if (recipients.length === 0) {
    return {
      notificationSent: false,
      notificationWarning:
        "El cambio se guardó, pero no se pudo notificar al cliente.",
    };
  }
  let response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [recipients[0]],
        ...(recipients.length > 1 ? { bcc: recipients.slice(1) } : {}),
        subject: shouldNotifyReporter
          ? `Actualización de tu reporte en ${project.nombre}`
          : `Actualización de reporte en ${project.nombre}`,
        template: {
          id: templateId,
          variables,
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.error("No se pudo conectar con Resend para notificar el reporte.", error);
    return {
      notificationSent: false,
      notificationWarning:
        "El cambio se guardó, pero no se pudo conectar con Resend para enviar la notificación.",
    };
  }

  if (!response.ok) {
    let resendError;
    try {
      const body = await response.json();
      resendError = {
        name: typeof body?.name === "string" ? body.name.slice(0, 80) : "unknown",
        message:
          typeof body?.message === "string"
            ? body.message
                .replace(
                  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
                  "[correo oculto]"
                )
                .slice(0, 240)
            : "Resend no proporcionó un mensaje de error.",
      };
    } catch {
      resendError = {
        name: "invalid_response",
        message: "Resend no devolvió una respuesta JSON válida.",
      };
    }
    console.error(
      "Resend rechazó la notificación del reporte.",
      { status: response.status, ...resendError }
    );
    return {
      notificationSent: false,
      notificationWarning:
        "El cambio se guardó, pero Resend rechazó el correo de notificación.",
    };
  }

  if (notifyReporter && !shouldNotifyReporter) {
    return {
      notificationSent: false,
      notificationWarning:
        "El cambio se guardó y se notificó al contacto del proyecto, pero no se pudo notificar al cliente.",
    };
  }

  return { notificationSent: true };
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

  const keys = Object.keys(body);
  const allowedFields = [
    "id",
    "estado",
    "fecha_entrega",
    "titulo",
    "descripcion",
    "prioridad",
  ];
  if (
    !keys.includes("id") ||
    keys.some((key) => !allowedFields.includes(key)) ||
    typeof body.id !== "string" ||
    !UUID_PATTERN.test(body.id) ||
    keys.length < 2
  ) {
    return jsonResponse({ error: "Los datos del reporte no son válidos." }, 400);
  }

  const changes = {};
  if (Object.hasOwn(body, "estado")) {
    if (!Object.hasOwn(ESTADOS, body.estado)) {
      return jsonResponse({ error: "El estado no es válido." }, 400);
    }
    changes.estado = body.estado;
  }

  if (Object.hasOwn(body, "fecha_entrega")) {
    const date = body.fecha_entrega;
    if (
      date !== null &&
      (typeof date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ||
        new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date)
    ) {
      return jsonResponse({ error: "La fecha de entrega no es válida." }, 400);
    }
    changes.fecha_entrega = date;
  }

  if (Object.hasOwn(body, "titulo")) {
    if (
      typeof body.titulo !== "string" ||
      !body.titulo.trim() ||
      body.titulo.trim().length > 180
    ) {
      return jsonResponse(
        { error: "El título es obligatorio y debe tener máximo 180 caracteres." },
        400
      );
    }
    changes.titulo = body.titulo.trim();
  }

  if (Object.hasOwn(body, "descripcion")) {
    if (
      typeof body.descripcion !== "string" ||
      !body.descripcion.trim() ||
      body.descripcion.trim().length > 5000
    ) {
      return jsonResponse(
        {
          error:
            "La descripción es obligatoria y debe tener máximo 5000 caracteres.",
        },
        400
      );
    }
    changes.descripcion = body.descripcion.trim();
  }

  if (Object.hasOwn(body, "prioridad")) {
    if (!Number.isInteger(body.prioridad) || ![1, 2, 3].includes(body.prioridad)) {
      return jsonResponse({ error: "La prioridad no es válida." }, 400);
    }
    changes.prioridad = body.prioridad;
  }

  const access = await getCurrentAccess();
  if (!access) {
    return jsonResponse({ error: "Inicia sesión para continuar." }, 401);
  }
  const esAdmin = access.rol === "admin";
  const camposDeCliente = ["titulo", "descripcion", "prioridad"];
  if (
    !esAdmin &&
    (access.rol !== "cliente" ||
      Object.keys(changes).some((field) => !camposDeCliente.includes(field)))
  ) {
    return jsonResponse({ error: "No tienes permiso para actualizar estos campos." }, 403);
  }

  const supabase = await createClient();
  const { data: current, error: readError } = await supabase
    .from("reportes")
    .select(
      "id,proyecto,tipo,prioridad,titulo,descripcion,que_hacia,que_esperaba,que_paso,reportado_por,reportado_email,estado,fecha_entrega,created_at,archivo_url,archivo_tipo"
    )
    .eq("id", body.id)
    .maybeSingle();

  if (readError) {
    console.error("No se pudo cargar el reporte para actualizarlo.", readError.message);
    return jsonResponse({ error: "No se pudo actualizar el reporte." }, 500);
  }
  if (!current) {
    return jsonResponse({ error: "No se encontró el reporte." }, 404);
  }
  if (
    !esAdmin &&
    (current.reportado_por !== access.userId ||
      current.proyecto !== access.proyecto)
  ) {
    return jsonResponse({ error: "Solo puedes editar los reportes que publicaste." }, 403);
  }

  const changedFields = Object.fromEntries(
    Object.entries(changes).filter(([key, value]) => current[key] !== value)
  );
  if (Object.keys(changedFields).length === 0) {
    return jsonResponse({ ok: true, notificationSent: true, unchanged: true });
  }

  const { data: updated, error: updateError } = await supabase
    .from("reportes")
    .update(changedFields)
    .eq("id", body.id)
    .select(
      "id,proyecto,tipo,prioridad,titulo,descripcion,que_hacia,que_esperaba,que_paso,reportado_por,reportado_email,estado,fecha_entrega,created_at,archivo_url,archivo_tipo"
    )
    .single();

  if (updateError) {
    console.error("No se pudo guardar el cambio del reporte.", updateError.message);
    return jsonResponse({ error: "No se pudo actualizar el reporte." }, 500);
  }

  const notificationEmails = getReportNotificationEmails(updated.proyecto);
  const notification = esAdmin || (access.rol === "cliente" && notificationEmails.length > 0)
    ? await sendNotification({
        report: updated,
        changes: changedFields,
        request,
        notifyReporter: esAdmin,
        notificationEmails,
      })
    : { notificationSent: true };
  return jsonResponse({ ok: true, ...notification });
}
