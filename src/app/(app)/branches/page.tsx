
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabaseClient';

export default async function BranchesRedirectPage() {
  const supabase = createSupabaseServerClient();
  
  // Find the active branch or fall back to the first one
  let { data: branch } = await supabase
    .from('empresas')
    .select('id')
    .eq('is_active', true)
    .single();

  if (!branch) {
    const { data: firstBranch } = await supabase
      .from('empresas')
      .select('id')
      .order('id')
      .limit(1)
      .single();
    branch = firstBranch;
  }
  
  if (branch) {
    redirect(`/branches/${branch.id}`);
  }

  // Fallback if no branches exist, allowing creation
  return (
     <div className="flex flex-col gap-8 p-4 md:p-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Sucursales</h1>
        <p className="text-muted-foreground">Gestión de la información de sus sucursales.</p>
      </header>
      <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm">
        <div className="flex flex-col items-center gap-1 text-center">
          <h3 className="text-2xl font-bold tracking-tight">
            No hay sucursales registradas
          </h3>
          <p className="text-sm text-muted-foreground">
            Añada una sucursal para empezar a gestionar la información.
          </p>
        </div>
      </div>
    </div>
  );
}
