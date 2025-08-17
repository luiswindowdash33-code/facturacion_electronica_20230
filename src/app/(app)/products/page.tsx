export default function ProductsPage() {
  return (
    <div className="flex flex-col gap-8 p-4 md:p-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Productos</h1>
        <p className="text-muted-foreground">Gestión de productos y servicios.</p>
      </header>
      <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm">
        <div className="flex flex-col items-center gap-1 text-center">
          <h3 className="text-2xl font-bold tracking-tight">
            Sección de Productos
          </h3>
          <p className="text-sm text-muted-foreground">
            Esta sección está en construcción.
          </p>
        </div>
      </div>
    </div>
  );
}
