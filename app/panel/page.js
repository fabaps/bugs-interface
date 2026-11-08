import Image from "next/image";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { PROYECTOS } from "@/lib/proyectos";
import AppSidebar from "../components/AppSidebar";

export default async function PanelIndexPage() {
  await requireAdmin();

  return (
    <AppSidebar mode="admin" active="projects">
      <div className="wrap app-page-content">
        <div className="app-page-heading">
          <p className="app-page-eyebrow">WORKSPACE</p>
          <h1>Proyectos</h1>
          <p className="lead">Selecciona un proyecto para gestionar sus reportes.</p>
        </div>

        <div className="app-project-grid">
          {PROYECTOS.map((p) => (
            <Link key={p.id} href={`/panel/${p.id}`} className="app-project-card">
              <span className="app-project-logo">
                {p.logo ? (
                  <Image
                    src={p.logo}
                    alt=""
                    width={36}
                    height={36}
                    style={{ objectFit: "contain" }}
                  />
                ) : (
                  p.ico
                )}
              </span>
              <span className="app-project-card-copy">
                <strong>{p.nombre}</strong>
                <small>Ver y gestionar reportes</small>
              </span>
              <span className="app-project-arrow" aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
      </div>
    </AppSidebar>
  );
}
