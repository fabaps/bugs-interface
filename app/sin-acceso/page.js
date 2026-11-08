import Image from "next/image";
import LogoutButton from "../panel/LogoutButton";

export default function SinAccesoPage() {
  return (
    <div className="wrap">
      <div className="topbar">
        <div className="brand">
          <span className="mark">
            <Image
              src="/rebelcoderz-mark.png"
              alt="RebelCoderz"
              width={22}
              height={22}
              priority
            />
          </span>
          <div>
            <div className="who">RebelCoderz</div>
            <div className="by">Sistema de reportes</div>
          </div>
        </div>
        <LogoutButton />
      </div>

      <h1>Acceso pendiente</h1>
      <p className="lead">
        Tu cuenta todavía no tiene permisos asignados. Contacta al equipo de
        RebelCoderz para que configure tu acceso.
      </p>
    </div>
  );
}
