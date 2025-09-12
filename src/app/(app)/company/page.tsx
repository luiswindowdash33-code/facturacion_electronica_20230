
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabaseClient';

export default async function CompanyRedirectPage() {
  const supabase = createSupabaseServerClient();
  
  // Find the active company or fall back to the first one
  let { data: company } = await supabase
    .from('empresas')
    .select('id')
    .eq('is_active', true)
    .single();

  if (!company) {
    const { data: firstCompany } = await supabase
      .from('empresas')
      .select('id')
      .order('id')
      .limit(1)
      .single();
    company = firstCompany;
  }
  
  if (company) {
    redirect(`/company/${company.id}`);
  }

  // Fallback if no companies exist
  return (
     <div className="flex flex-col gap-8 p-4 md:p-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Empresa</h1>
        <p className="text-muted-foreground">Gestión de la información de la empresa.</p>
      </header>
      <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm">
        <div className="flex flex-col items-center gap-1 text-center">
          <h3 className="text-2xl font-bold tracking-tight">
            No hay empresas registradas
          </h3>
          <p className="text-sm text-muted-foreground">
            Añada una empresa para empezar a gestionar la información.
          </p>
        </div>
      </div>
    </div>
  );
}
