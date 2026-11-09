"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ToastNotification from "@/app/components/ToastNotification";

const ESTADO_LABEL = {
  nuevo: "En revisión",
  revision: "En pruebas",
  resuelto: "Resuelto",
};
const ESTADO_CLASS = { nuevo: "on-new", revision: "on-rev", resuelto: "on-done" };
const TIPO_EMOJI = { bug: "🐞", mejora: "✨", recomendacion: "💡" };
const TIPO_LABEL = { bug: "Bug", mejora: "Mejora", recomendacion: "Cambio personalizado" };

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

function mesDe(ymd) {
  return ymd.slice(0, 7);
}

function labelMes(yyyyMm) {
  const [y, m] = yyyyMm.split("-").map(Number);
  return `${MESES[m - 1]} ${y}`;
}

function semanaDe(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  const fecha = new Date(y, m - 1, d);
  const dia = fecha.getDay();
  fecha.setDate(fecha.getDate() + (dia === 0 ? -6 : 1 - dia));
  const yy = fecha.getFullYear();
  const mm = String(fecha.getMonth() + 1).padStart(2, "0");
  const dd = String(fecha.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function labelSemana(lunesYmd) {
  const [y, m, d] = lunesYmd.split("-").map(Number);
  const lunes = new Date(y, m - 1, d);
  const domingo = new Date(lunes);
  domingo.setDate(lunes.getDate() + 6);
  const fmt = (dt) => dt.toLocaleDateString("es", { day: "numeric", month: "short" });
  return `${fmt(lunes)} – ${fmt(domingo)}`;
}

function fmtFecha(iso) {
  return new Date(iso).toLocaleDateString("es", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtEntrega(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function Cuerpo({ reporte }) {
  if (reporte.tipo === "bug") {
    return (
      <>
        {reporte.que_hacia && (
          <>
            <span className="k">Hacía:</span> {reporte.que_hacia}
            <br />
          </>
        )}
        {reporte.que_esperaba && (
          <>
            <span className="k">Esperaba:</span> {reporte.que_esperaba}
            <br />
          </>
        )}
        {reporte.que_paso && (
          <>
            <span className="k">Pasó:</span> {reporte.que_paso}
          </>
        )}
      </>
    );
  }

  return (
    <>
      {reporte.titulo && (
        <>
          <strong>{reporte.titulo}</strong>
          <br />
        </>
      )}
      {reporte.descripcion}
    </>
  );
}

function Adjunto({ reporte }) {
  if (!reporte.archivo_url) return null;
  if (reporte.archivo_tipo === "video") {
    return (
      <video
        src={reporte.archivo_url}
        controls
        preload="metadata"
        className="thumb"
      />
    );
  }
  return (
    <a href={reporte.archivo_url} target="_blank" rel="noopener noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={reporte.archivo_url} alt="Adjunto del reporte" className="thumb" />
    </a>
  );
}

function ReporteCard({ reporte, onDetails, showType = false }) {
  const titulo =
    reporte.titulo ||
    (reporte.tipo === "bug" ? reporte.que_paso : reporte.descripcion) ||
    "Reporte";

  return (
    <article className={`kanban-card b-${reporte.tipo}`}>
      <div className="kanban-card-top">
        {showType ? (
          <span className="tipobadge">
            {TIPO_EMOJI[reporte.tipo]} {TIPO_LABEL[reporte.tipo]}
          </span>
        ) : (
          <span className="tipobadge" aria-label={TIPO_LABEL[reporte.tipo]}>
            {TIPO_EMOJI[reporte.tipo]}
          </span>
        )}
        <span className={`pbadge p-${reporte.prioridad}`}>P{reporte.prioridad}</span>
      </div>
      <h3 className="kanban-card-title">
        {titulo.length > 70 ? `${titulo.slice(0, 70)}…` : titulo}
      </h3>
      <div className="kanban-card-meta">
        <span className={`pill ${ESTADO_CLASS[reporte.estado]}`}>
          {ESTADO_LABEL[reporte.estado]}
        </span>
        <span>
          {reporte.fecha_entrega
            ? `Fecha entrega: ${fmtEntrega(reporte.fecha_entrega)}`
            : "Fecha entrega: Sin fecha"}
        </span>
      </div>
      <button
        type="button"
        className="kanban-card-detalle"
        onClick={() => onDetails(reporte)}
      >
        Ver detalles
      </button>
    </article>
  );
}

function DetalleReporte({ reporte, onClose, editable, onSaved }) {
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState({ message: "", type: "success" });

  function iniciarEdicion() {
    setError("");
    setBorrador({
      titulo: reporte.titulo || "",
      descripcion: reporte.descripcion || "",
      prioridad: String(reporte.prioridad),
    });
    setEditando(true);
  }

  async function guardarCambios() {
    const cambios = {
      titulo: borrador.titulo.trim(),
      descripcion: borrador.descripcion.trim(),
      prioridad: Number(borrador.prioridad),
    };
    if (!cambios.titulo || !cambios.descripcion) {
      setError("El título y la descripción son obligatorios.");
      return;
    }

    setGuardando(true);
    setError("");
    setToast({ message: "Guardando cambios...", type: "loading" });
    try {
      const response = await fetch("/api/panel/reportes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: reporte.id, ...cambios }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "No se pudieron guardar los cambios.");
      }

      onSaved({ ...reporte, ...cambios });
      setToast(
        !result.notificationSent && result.notificationWarning
          ? { message: result.notificationWarning, type: "warning" }
          : { message: "Cambios guardados correctamente.", type: "success" }
      );
      setEditando(false);
      setBorrador(null);
    } catch (saveError) {
      setError(saveError.message || "No se pudieron guardar los cambios.");
      setToast({
        message: saveError.message || "No se pudieron guardar los cambios.",
        type: "error",
      });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <section
        className="modal-box"
        role="dialog"
        aria-modal="true"
        aria-label="Detalle del reporte"
        onClick={(event) => event.stopPropagation()}
      >
        <ToastNotification
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ message: "", type: "success" })}
        />
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Cerrar detalles"
        >
          ✕
        </button>
        <div className={`report b-${reporte.tipo}`}>
          <div className="top">
            <span className="tipobadge">
              {TIPO_EMOJI[reporte.tipo]} {TIPO_LABEL[reporte.tipo]}
            </span>
            <span className={`pbadge p-${reporte.prioridad}`}>P{reporte.prioridad}</span>
          </div>
          <div className="desc"><Cuerpo reporte={reporte} /></div>
          <Adjunto reporte={reporte} />
          <div className="metaline">
            <span>👤 Reportado por: {reporte.reportado_email || "usuario anterior"}</span>
            <span>🕐 Creado: {fmtFecha(reporte.created_at)}</span>
            <span>
              📅 Entrega: {reporte.fecha_entrega ? fmtEntrega(reporte.fecha_entrega) : "Sin fecha"}
            </span>
          </div>
          {editable && !editando && (
            <button
              type="button"
              className="report-edit-trigger"
              onClick={iniciarEdicion}
            >
              Editar mi reporte
            </button>
          )}
          {editando && (
            <div className="report-edit-form">
              <label htmlFor={`client-report-title-${reporte.id}`}>Título</label>
              <input
                id={`client-report-title-${reporte.id}`}
                type="text"
                maxLength={180}
                value={borrador.titulo}
                onChange={(event) =>
                  setBorrador((current) => ({
                    ...current,
                    titulo: event.target.value,
                  }))
                }
                disabled={guardando}
              />
              <label htmlFor={`client-report-description-${reporte.id}`}>Descripción</label>
              <textarea
                id={`client-report-description-${reporte.id}`}
                maxLength={5000}
                value={borrador.descripcion}
                onChange={(event) =>
                  setBorrador((current) => ({
                    ...current,
                    descripcion: event.target.value,
                  }))
                }
                disabled={guardando}
              />
              <label htmlFor={`client-report-priority-${reporte.id}`}>Prioridad</label>
              <select
                id={`client-report-priority-${reporte.id}`}
                className="f"
                value={borrador.prioridad}
                onChange={(event) =>
                  setBorrador((current) => ({
                    ...current,
                    prioridad: event.target.value,
                  }))
                }
                disabled={guardando}
              >
                <option value="1">1 — Alta</option>
                <option value="2">2 — Media</option>
                <option value="3">3 — Baja</option>
              </select>
              {error && <p className="errormsg" role="alert">{error}</p>}
              <div className="report-edit-actions">
                <button
                  type="button"
                  className="report-edit-cancel"
                  onClick={() => {
                    setEditando(false);
                    setBorrador(null);
                  }}
                  disabled={guardando}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="report-edit-save"
                  onClick={guardarCambios}
                  disabled={guardando}
                >
                  {guardando ? "Guardando..." : "Guardar cambios"}
                </button>
              </div>
            </div>
          )}
          <div className="statusrow">
            <span className={`pill ${ESTADO_CLASS[reporte.estado]}`}>
              {ESTADO_LABEL[reporte.estado]}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function EstadoView({
  proyecto,
  currentUserId,
  reportes: iniciales,
  initialCursor,
}) {
  const [vista, setVista] = useState("semanal");
  const [reportes, setReportes] = useState(iniciales);
  const [cursor, setCursor] = useState(initialCursor);
  const [hasMore, setHasMore] = useState(Boolean(initialCursor));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [seleccionado, setSeleccionado] = useState(null);
  const loadingRef = useRef(false);
  const failedRef = useRef(false);

  const cargarMas = useCallback(async () => {
    if (!cursor || !hasMore || loadingRef.current || failedRef.current) return;

    loadingRef.current = true;
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({ cursor });
      const response = await fetch(
        `/api/proyectos/${encodeURIComponent(proyecto.id)}/reportes?${params}`,
        { cache: "no-store" }
      );
      if (response.redirected) {
        const destination = new URL(response.url);
        if (
          destination.origin === window.location.origin &&
          destination.pathname === "/login"
        ) {
          window.location.assign(destination.href);
          return;
        }
        throw new Error("La solicitud fue redirigida inesperadamente.");
      }
      const pagina = await response.json();

      if (!response.ok) {
        throw new Error(pagina.error || "No se pudieron cargar más reportes.");
      }
      if (
        !Array.isArray(pagina.reportes) ||
        (pagina.nextCursor !== null && typeof pagina.nextCursor !== "string")
      ) {
        throw new Error("La respuesta de reportes no es válida.");
      }

      setReportes((actuales) => {
        const ids = new Set(actuales.map((reporte) => reporte.id));
        return [
          ...actuales,
          ...pagina.reportes.filter((reporte) => !ids.has(reporte.id)),
        ];
      });
      setCursor(pagina.nextCursor);
      setHasMore(Boolean(pagina.nextCursor));
    } catch {
      failedRef.current = true;
      setError("No se pudieron cargar más reportes. Puedes intentarlo de nuevo.");
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [cursor, hasMore, proyecto.id]);

  useEffect(() => {
    const scrollArea = document.querySelector(".app-main-content-dashboard");
    if (!scrollArea) return undefined;

    function alDesplazarDashboard() {
      const cercaDelFinal =
        scrollArea.scrollTop + scrollArea.clientHeight >=
        scrollArea.scrollHeight - 200;
      if (cercaDelFinal) cargarMas();
    }

    scrollArea.addEventListener("scroll", alDesplazarDashboard, {
      passive: true,
    });
    return () => scrollArea.removeEventListener("scroll", alDesplazarDashboard);
  }, [cargarMas]);

  function alDesplazarTablero(event) {
    const tablero = event.currentTarget;
    const puedeBajar = tablero.scrollHeight > tablero.clientHeight + 20;
    const puedeMoverseALaDerecha = tablero.scrollWidth > tablero.clientWidth + 20;
    const cercaDelFinalVertical =
      puedeBajar && tablero.scrollTop + tablero.clientHeight >= tablero.scrollHeight - 120;
    const cercaDelFinalHorizontal =
      puedeMoverseALaDerecha &&
      tablero.scrollLeft + tablero.clientWidth >= tablero.scrollWidth - 160;

    if (cercaDelFinalVertical || cercaDelFinalHorizontal) {
      cargarMas();
    }
  }

  const sinFecha = reportes.filter((reporte) => !reporte.fecha_entrega);
  const conFecha = reportes.filter((reporte) => reporte.fecha_entrega);
  const claveDe = vista === "semanal" ? semanaDe : mesDe;
  const labelDe = vista === "semanal" ? labelSemana : labelMes;
  const claves = [...new Set(conFecha.map((reporte) => claveDe(reporte.fecha_entrega)))]
    .sort((a, b) => b.localeCompare(a));
  const columnas = [
    {
      clave: "sin-fecha",
      label: "Pendientes de FECHA",
      items: sinFecha,
      pending: true,
    },
    ...claves.map((clave) => ({
      clave,
      label: labelDe(clave),
      items: conFecha
        .filter((reporte) => claveDe(reporte.fecha_entrega) === clave)
        .sort((a, b) => a.fecha_entrega.localeCompare(b.fecha_entrega)),
      pending: false,
    })),
  ];

  return (
    <>
      <div className="wrap wrap-estado app-page-content app-page-content-wide">
        <div className="app-page-heading">
          <p className="app-page-eyebrow">SEGUIMIENTO DEL PROYECTO</p>
          <h1>{proyecto.nombre}</h1>
          <p className="lead">
            Revisa el avance de tus solicitudes y sus fechas de entrega.
          </p>
        </div>

        <div className="estado-toolbar">
          <div className="kanban-toggle" role="group" aria-label="Agrupar reportes por periodo">
            <button
              type="button"
              className={vista === "semanal" ? "active" : ""}
              aria-pressed={vista === "semanal"}
              onClick={() => setVista("semanal")}
            >
              Semanal
            </button>
            <button
              type="button"
              className={vista === "mensual" ? "active" : ""}
              aria-pressed={vista === "mensual"}
              onClick={() => setVista("mensual")}
            >
              Mensual
            </button>
            <span className="estado-toolbar-label">Agrupar por fecha de entrega</span>
          </div>
        </div>

        <div
          className="kanban"
          role="region"
          tabIndex={0}
          aria-label="Tablero de reportes. Desplázate para ver columnas y cargar más."
          onScroll={alDesplazarTablero}
        >
          {columnas.map((columna) => (
            <section
              className={`kanban-col${columna.pending ? " kanban-col-pending" : ""}`}
              key={columna.clave}
              aria-label={`${columna.label}, ${columna.items.length} reportes`}
            >
              <header className="kanban-col-header">
                <span>{columna.label}</span>
                <span className="cnt">{columna.items.length}</span>
              </header>
              {columna.items.length === 0 ? (
                <div className="kanban-empty">
                  {columna.pending ? "No hay reportes sin fecha." : "Sin entregas en este periodo."}
                </div>
              ) : (
                columna.items.map((reporte) => (
                  <ReporteCard
                    reporte={reporte}
                    onDetails={setSeleccionado}
                    showType={columna.pending}
                    key={reporte.id}
                  />
                ))
              )}
            </section>
          ))}
        </div>

        <div className="kanban-load-area">
          {error && <p className="kanban-load-error" role="alert">{error}</p>}
          {hasMore && (
            <button
              type="button"
              className="kanban-load-more"
              onClick={() => {
                failedRef.current = false;
                cargarMas();
              }}
              disabled={loading}
            >
              {loading ? "Cargando reportes…" : error ? "Reintentar" : "Cargar más"}
            </button>
          )}
          {!hasMore && reportes.length > 0 && (
            <p className="kanban-load-end" aria-live="polite">
              Ya viste todos los reportes.
            </p>
          )}
          <span className="sr-only" aria-live="polite">
            {loading ? "Cargando más reportes" : ""}
          </span>
        </div>
      </div>

      {seleccionado && (
        <DetalleReporte
          reporte={seleccionado}
          editable={
            seleccionado.reportado_por === currentUserId &&
            seleccionado.tipo !== "bug"
          }
          onSaved={(actualizado) => {
            setReportes((actuales) =>
              actuales.map((reporte) =>
                reporte.id === actualizado.id ? actualizado : reporte
              )
            );
            setSeleccionado(actualizado);
          }}
          onClose={() => setSeleccionado(null)}
        />
      )}
    </>
  );
}
