"use client";

import { useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { PROYECTOS } from "@/lib/proyectos";
import LogoutButton from "../panel/LogoutButton";

const SIDEBAR_STORAGE_KEY = "rebelcoderz-sidebar-mode";
const SIDEBAR_CHANGE_EVENT = "rebelcoderz-sidebar-mode-change";

function getSidebarModeSnapshot() {
  try {
    const savedMode = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (["expanded", "collapsed", "hover"].includes(savedMode)) return savedMode;
  } catch {
    return "expanded";
  }

  return "expanded";
}

function getServerSidebarModeSnapshot() {
  return "expanded";
}

function subscribeSidebarMode(callback) {
  window.addEventListener("storage", callback);
  window.addEventListener(SIDEBAR_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SIDEBAR_CHANGE_EVENT, callback);
  };
}

function MenuIcon({ name }) {
  const paths = {
    projects: (
      <>
        <path d="M3.5 7.5 12 3l8.5 4.5L12 12 3.5 7.5Z" />
        <path d="M3.5 12 12 16.5 20.5 12M3.5 16.5 12 21l8.5-4.5" />
      </>
    ),
    report: (
      <>
        <path d="M7 3.75h7l4 4v12.5H7a2 2 0 0 1-2-2v-12.5a2 2 0 0 1 2-2Z" />
        <path d="M14 3.75v4h4M9 12h6M9 15.5h6" />
      </>
    ),
    dashboard: (
      <>
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
      </>
    ),
    project: (
      <>
        <path d="M4 7.5h6l2 2h8v9H4v-11Z" />
        <path d="M4 7.5v-2h6l2 2" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="m19.4 15 .1.1a1.7 1.7 0 0 1-2.4 2.4l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a1.7 1.7 0 0 1-3.4 0v-.2a1.7 1.7 0 0 0-2.9-1.2l-.1.1a1.7 1.7 0 1 1-2.4-2.4l.1-.1A1.7 1.7 0 0 0 4.2 12H4a1.7 1.7 0 0 1 0-3.4h.2a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a1.7 1.7 0 1 1 2.4-2.4l.1.1a1.7 1.7 0 0 0 2.9-1.2V2a1.7 1.7 0 0 1 3.4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a1.7 1.7 0 0 1 2.4 2.4l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a1.7 1.7 0 0 1 0 3.4h-.2a1.7 1.7 0 0 0-1.2 2.9Z" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      className="app-sidebar-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function SidebarLink({ href, active, icon, children }) {
  return (
    <Link
      href={href}
      className={`app-sidebar-link${active ? " active" : ""}`}
      aria-current={active ? "page" : undefined}
    >
      {icon && <MenuIcon name={icon} />}
      <span>{children}</span>
    </Link>
  );
}

export default function AppSidebar({
  mode,
  active,
  project,
  children,
}) {
  const isAdmin = mode === "admin";
  const sidebarMode = useSyncExternalStore(
    subscribeSidebarMode,
    getSidebarModeSnapshot,
    getServerSidebarModeSnapshot
  );
  const [volatileMode, setVolatileMode] = useState(null);
  const [controlOpen, setControlOpen] = useState(false);
  const [preferenceError, setPreferenceError] = useState("");
  const activeSidebarMode = volatileMode ?? sidebarMode;
  const isDashboard = !isAdmin && active === "dashboard";

  function chooseSidebarMode(nextMode) {
    setPreferenceError("");
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, nextMode);
      setVolatileMode(null);
      window.dispatchEvent(new Event(SIDEBAR_CHANGE_EVENT));
    } catch {
      setVolatileMode(nextMode);
      setPreferenceError("No se pudo guardar la preferencia del menú.");
    }
  }

  return (
    <div className={`app-shell sidebar-${activeSidebarMode}`}>
      <header className="app-global-header">
        <Link className="app-global-brand" href={isAdmin ? "/panel" : `/${project.id}`}>
          <span className="app-sidebar-brand-mark">
            <Image src="/rebelcoderz-mark.png" alt="" width={24} height={24} priority />
          </span>
          <span className="app-global-brand-name">RebelCoderz</span>
        </Link>
        <div className="app-main-breadcrumb">
          <MenuIcon name={isAdmin ? "projects" : "project"} />
          <span>{isAdmin ? "Workspace" : project.nombre}</span>
          <span className="app-main-breadcrumb-divider">/</span>
          <strong>
            {isAdmin
              ? active === "projects"
                ? "Proyectos"
                : project?.nombre
              : active === "dashboard"
                ? "Dashboard"
                : "Reportar"}
          </strong>
        </div>
        <span className="app-main-header-label">PORTAL DE REPORTES</span>
      </header>

      <aside className="app-sidebar">
        <button
          type="button"
          className="app-sidebar-expand"
          aria-label={
            activeSidebarMode === "expanded"
              ? "Contraer menú lateral"
              : "Expandir menú lateral"
          }
          title={
            activeSidebarMode === "expanded"
              ? "Contraer menú lateral"
              : "Expandir menú lateral"
          }
          onClick={() =>
            chooseSidebarMode(
              activeSidebarMode === "expanded" ? "collapsed" : "expanded"
            )
          }
        >
          <span aria-hidden="true">
            {activeSidebarMode === "expanded" ? "‹" : "›"}
          </span>
        </button>
        <nav className="app-sidebar-nav" aria-label="Navegación principal">
          {isAdmin ? (
            <>
              <p className="app-sidebar-section-label">WORKSPACE</p>
              <SidebarLink href="/panel" icon="projects" active={active === "projects"}>
                Proyectos
              </SidebarLink>
              <p className="app-sidebar-section-label app-sidebar-project-label">
                PROYECTOS
              </p>
              <div className="app-sidebar-projects">
                {PROYECTOS.map((item) => (
                  <SidebarLink
                    key={item.id}
                    href={`/panel/${item.id}`}
                    active={active === item.id}
                    icon="project"
                  >
                    {item.nombre}
                  </SidebarLink>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="app-sidebar-current-project">
                <span className="app-sidebar-current-icon">
                  {project.logo ? (
                    <Image
                      src={project.logo}
                      alt=""
                      width={25}
                      height={25}
                      style={{ objectFit: "contain" }}
                    />
                  ) : (
                    project.ico
                  )}
                </span>
                <span className="app-sidebar-current-name">{project.nombre}</span>
              </div>
              <p className="app-sidebar-section-label">PROYECTO</p>
              <SidebarLink
                href={`/${project.id}`}
                icon="report"
                active={active === "report"}
              >
                Reportar
              </SidebarLink>
              <SidebarLink
                href={`/${project.id}/estado`}
                icon="dashboard"
                active={active === "dashboard"}
              >
                Dashboard
              </SidebarLink>
            </>
          )}
        </nav>

        <div className="app-sidebar-footer">
          <div className="app-sidebar-controls">
            {controlOpen && (
              <div
                className="app-sidebar-control-menu"
                role="group"
                aria-label="Modo de barra lateral"
              >
                <p className="app-sidebar-control-title">Barra lateral</p>
                {[
                  ["expanded", "Expanded"],
                  ["collapsed", "Collapsed"],
                  ["hover", "Expand on hover"],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className="app-sidebar-control-option"
                    aria-pressed={activeSidebarMode === value}
                    onClick={() => chooseSidebarMode(value)}
                  >
                    <span>{label}</span>
                    <span className="app-sidebar-control-check" aria-hidden="true">
                      {activeSidebarMode === value ? "●" : ""}
                    </span>
                  </button>
                ))}
                {preferenceError && (
                  <p className="app-sidebar-control-error" role="status">
                    {preferenceError}
                  </p>
                )}
              </div>
            )}
            <button
              type="button"
              className="app-sidebar-control-trigger"
              aria-expanded={controlOpen}
              aria-haspopup="true"
              onClick={() => setControlOpen((open) => !open)}
            >
              <MenuIcon name="settings" />
              <span>Sidebar control</span>
              <span className="app-sidebar-control-chevron" aria-hidden="true">
                {controlOpen ? "⌄" : "⌃"}
              </span>
            </button>
          </div>
          <div className="app-sidebar-role">
            <span className="app-sidebar-role-dot" />
            {isAdmin ? "Administración" : "Acceso de cliente"}
          </div>
          <LogoutButton />
        </div>
      </aside>

      <main className={`app-main${isDashboard ? " app-main-dashboard" : ""}`}>
        <div
          className={`app-main-content${isDashboard ? " app-main-content-dashboard" : ""}`}
        >
          {children}
        </div>
      </main>
    </div>
  );
}
