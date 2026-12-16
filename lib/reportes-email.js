import { getStoragePath } from "@/lib/reportes";

const ESTADOS = {
  nuevo: "En revisión",
  revision: "En pruebas",
  resuelto: "Resuelto",
};
const TIPOS = {
  bug: "Bug",
  mejora: "Mejora",
  recomendacion: "Cambio personalizado",
};
const PRIORIDADES = {
  1: "Alta",
  2: "Media",
  3: "Baja",
};
const HTML_ENTITIES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

// Acepta uno o varios correos separados por coma.
function parseEmails(value) {
  return value
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function getReportNotificationEmails(projectId) {
  const projectEmails = {
    mystylecases:
      process.env.MYSTYLECASES_REPORT_NOTIFICATION_EMAIL ||
      "recinosjuanpablo@mystylecases.com",
    "liga-cancer":
      process.env.REPORT_NOTIFICATION_EMAIL_LIGA_CANCER ||
      "nicolefallacoaching@gmail.com",
    crm:
      process.env.REPORT_NOTIFICATION_EMAILS_CRM ||
      "andygomezb7@gmail.com,dev@rebelcoderz.online",
  };
  return projectEmails[projectId] ? parseEmails(projectEmails[projectId]) : [];
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => HTML_ENTITIES[character]);
}

export function templateText(value, fallback = "Sin especificar") {
  const text = typeof value === "string" && value.trim() ? value.trim() : fallback;
  let escaped = "";
  for (const character of text) {
    const encoded = HTML_ENTITIES[character] || character;
    if (escaped.length + encoded.length > 1900) break;
    escaped += encoded;
  }
  return escaped;
}

export function getAppUrl(request) {
  const configuredUrl =
    process.env.APP_URL ||
    (process.env.NODE_ENV === "production" ? null : new URL(request.url).origin);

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

function formatDeliveryDate(date) {
  if (!date) return "Sin fecha asignada";
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("es-GT", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export async function createNotificationVariables({
  report,
  project,
  changes,
  appUrl,
  admin,
  reporterEmail,
}) {
  const reportUrl = new URL(`/${encodeURIComponent(report.proyecto)}/estado`, appUrl);
  const type = TIPOS[report.tipo] || "Reporte";
  const createdAt = new Date(report.created_at);
  const changeSummary = [];
  let attachmentHtml =
    '<p style="margin:0;color:#a7b3c0;font-size:14px;">Este reporte no tiene imagen ni video adjunto.</p>';

  if (report.archivo_url) {
    const path = getStoragePath(report.archivo_url);
    if (
      path.startsWith("/") ||
      path.split("/")[0] !== report.proyecto ||
      path.split("/").includes("..")
    ) {
      throw new Error("El adjunto no pertenece al proyecto del reporte.");
    }

    const { data, error } = await admin.storage
      .from("reportes-archivos")
      .createSignedUrl(path, 60 * 60 * 24 * 7);
    if (error || !data?.signedUrl) {
      throw new Error(
        `No se pudo crear el enlace seguro del adjunto: ${error?.message || "sin URL"}`
      );
    }

    const safeUrl = escapeHtml(data.signedUrl);
    if (report.archivo_tipo === "imagen") {
      attachmentHtml = `<a href="${safeUrl}" target="_blank" style="color:#c1adff;text-decoration:none;"><img src="${safeUrl}" alt="${templateText(report.titulo, "Imagen del reporte")}" style="display:block;width:100%;max-width:480px;height:auto;border:0;border-radius:8px;" /></a>`;
    } else {
      attachmentHtml = `<p style="margin:0;"><a href="${safeUrl}" target="_blank" style="color:#c1adff;text-decoration:underline;">Abrir video adjunto</a></p>`;
    }
  }

  if (changes.created) {
    changeSummary.push("Se creó un nuevo reporte.");
  }
  if (Object.hasOwn(changes, "estado")) {
    changeSummary.push(`El estado cambió a ${ESTADOS[report.estado]}.`);
  }
  if (Object.hasOwn(changes, "fecha_entrega")) {
    changeSummary.push(
      `La fecha aproximada de entrega es ${formatDeliveryDate(report.fecha_entrega)}.`
    );
  }
  if (Object.hasOwn(changes, "titulo")) {
    changeSummary.push("Se actualizó el título del reporte.");
  }
  if (Object.hasOwn(changes, "descripcion")) {
    changeSummary.push("Se actualizó la descripción del reporte.");
  }
  if (Object.hasOwn(changes, "prioridad")) {
    changeSummary.push(
      `La prioridad cambió a ${PRIORIDADES[report.prioridad] || report.prioridad}.`
    );
  }

  return {
    PROJECT_NAME: templateText(project.nombre),
    REPORTER_EMAIL: templateText(reporterEmail),
    REPORT_TITLE: templateText(report.titulo, type),
    REPORT_TYPE: type,
    CHANGE_SUMMARY: templateText(changeSummary.join(" ")),
    PRIORITY: templateText(
      `${PRIORIDADES[report.prioridad] || "Sin prioridad"} (${report.prioridad})`
    ),
    STATUS: templateText(ESTADOS[report.estado], "Sin estado"),
    CREATED_AT: templateText(
      Number.isNaN(createdAt.getTime())
        ? ""
        : createdAt.toLocaleString("es-GT", {
            dateStyle: "long",
            timeStyle: "short",
            timeZone: "America/Guatemala",
          })
    ),
    DELIVERY_DATE: templateText(formatDeliveryDate(report.fecha_entrega)),
    DESCRIPTION: templateText(
      report.descripcion,
      report.tipo === "bug" ? "No aplica para este tipo de reporte" : "Sin descripción"
    ),
    REPORT_ATTACHMENT_HTML: attachmentHtml,
    WHAT_WAS_DOING: templateText(report.que_hacia, "No aplica"),
    EXPECTED_RESULT: templateText(report.que_esperaba, "No aplica"),
    ACTUAL_RESULT: templateText(report.que_paso, "No aplica"),
    REPORT_URL: escapeHtml(reportUrl.toString()),
  };
}
