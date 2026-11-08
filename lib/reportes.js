const BUCKET = "reportes-archivos";
const PUBLIC_URL_PREFIX = `/storage/v1/object/public/${BUCKET}/`;

export function getStoragePath(archivoUrl) {
  if (!archivoUrl.startsWith("http")) return archivoUrl;

  const url = new URL(archivoUrl);
  const prefixIndex = url.pathname.indexOf(PUBLIC_URL_PREFIX);
  if (prefixIndex === -1) {
    throw new Error("El adjunto no corresponde al bucket de reportes.");
  }

  return decodeURIComponent(
    url.pathname.slice(prefixIndex + PUBLIC_URL_PREFIX.length)
  );
}

export async function agregarUrlsFirmadas(supabase, reportes) {
  const reportesConAdjunto = reportes
    .filter((reporte) => reporte.archivo_url)
    .map((reporte) => {
      const path = getStoragePath(reporte.archivo_url);
      if (
        path.startsWith("/") ||
        path.split("/")[0] !== reporte.proyecto ||
        path.split("/").includes("..")
      ) {
        throw new Error("El adjunto no pertenece al proyecto del reporte.");
      }

      return { reporte, path };
    });

  if (reportesConAdjunto.length === 0) return reportes;

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(
      reportesConAdjunto.map(({ path }) => path),
      60 * 60
    );

  if (error) {
    throw new Error(`No se pudieron preparar los adjuntos: ${error.message}`);
  }

  const signedUrlByPath = new Map(
    data.map(({ path, signedUrl }) => [path, signedUrl])
  );

  return reportes.map((reporte) => {
    if (!reporte.archivo_url) return reporte;

    const path = getStoragePath(reporte.archivo_url);
    const signedUrl = signedUrlByPath.get(path);
    if (!signedUrl) {
      throw new Error("Supabase no devolvió la URL segura de un adjunto.");
    }

    return { ...reporte, archivo_url: signedUrl };
  });
}
