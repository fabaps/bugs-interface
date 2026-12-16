import RestablecerForm from "./RestablecerForm";

export default async function RestablecerContrasenaPage({ searchParams }) {
  const query = await searchParams;
  return (
    <RestablecerForm
      esInvitacion={query.invitacion === "1"}
      errorEnlace={Boolean(query.error)}
    />
  );
}
