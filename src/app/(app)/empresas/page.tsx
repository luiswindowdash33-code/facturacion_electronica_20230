
export default function EmpresasPage() {
  return (
    <div className="flex flex-col gap-8 p-4 md:p-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Empresa</h1>
        <p className="text-muted-foreground">
          Gestión de la información de su empresa.
        </p>
      </header>
      <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm">
        <div className="flex flex-col items-center gap-1 text-center">
          <h3 className="text-2xl font-bold tracking-tight">
            Sección en construcción
          </h3>
          <p className="text-sm text-muted-foreground">
            Este es un espacio para la nueva funcionalidad de Empresa.
          </p>
        </div>
      </div>
    </div>
  );
}
