
'use client';

import { useState, useEffect } from 'react';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { UploadCloud, KeyRound, User, Building, FileUp, Image as ImageIcon, Server, Save, Loader2, AlertTriangle, Fingerprint } from 'lucide-react';
import Image from 'next/image';

// Placeholder para la librería de conversión de PFX
declare const forge: any;

export default function SunatConfigPage() {
  const { toast } = useToast();
  const [isClient, setIsClient] = useState(false);
  const [loading, setLoading] = useState(false);
  const [config, setConfig] = useState({
    ruc: '',
    razonSocial: '',
    sol_user: '',
    sol_pass: '',
    entorno: 'beta',
    pfx_pass: '',
    logo_base64: null,
    cert_pem: null,
    private_key_pem: null,
  });

  useEffect(() => {
    setIsClient(true);
    // Aquí se cargarían los datos guardados desde la BD.
    // Por ahora, usamos datos simulados.
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, field: 'pfx' | 'logo') => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result;
      if (field === 'logo') {
        setConfig(prev => ({ ...prev, logo_base64: result as string }));
        toast({ title: 'Éxito', description: 'Logo cargado. Haga clic en Guardar para conservarlo.' });
      } else if (field === 'pfx') {
        // Almacenamos el pfx como base64 para procesarlo luego
        // En una app real, esto se manejaría con más cuidado.
        localStorage.setItem('temp_pfx', result as string);
        toast({ title: 'Éxito', description: 'Certificado .pfx cargado. Ingrese la contraseña y procese.' });
      }
    };

    if (field === 'logo' && file.type.startsWith('image/')) {
      reader.readAsDataURL(file);
    } else if (field === 'pfx' && file.name.endsWith('.pfx')) {
      reader.readAsDataURL(file);
    } else {
        toast({variant: 'destructive', title: 'Error', description: 'Tipo de archivo no válido.'})
    }
  };
  
  const handleProcessPfx = () => {
    if (!isClient) return; // Asegurarse que se ejecuta en el cliente

    const pfxBase64 = localStorage.getItem('temp_pfx')?.split(',')[1];
    if (!pfxBase64) {
      toast({ variant: 'destructive', title: 'Error', description: 'Primero debe cargar un archivo .pfx.' });
      return;
    }
    if (!config.pfx_pass) {
      toast({ variant: 'destructive', title: 'Error', description: 'Debe ingresar la contraseña del certificado.' });
      return;
    }
    
    // Simulación de la conversión. En una app real, aquí iría la lógica con una librería como `node-forge`.
    toast({ title: 'Procesando...', description: 'Simulando conversión de .pfx a .pem...' });
    setTimeout(() => {
       setConfig(prev => ({
        ...prev,
        cert_pem: '-----BEGIN CERTIFICATE-----\nMIIC... (simulado)\n-----END CERTIFICATE-----',
        private_key_pem: '-----BEGIN PRIVATE KEY-----\nMIIC... (simulado)\n-----END PRIVATE KEY-----',
      }));
      toast({ title: 'Éxito', description: 'Certificado procesado a formato PEM. Haga clic en Guardar.' });
      localStorage.removeItem('temp_pfx');
    }, 1500);
  };

  const handleSave = () => {
    setLoading(true);
    // Simulación de guardado en base de datos.
    console.log("Guardando configuración:", config);
    setTimeout(() => {
      setLoading(false);
      toast({
        title: 'Configuración Guardada',
        description: 'Sus datos de SUNAT han sido actualizados correctamente.',
      });
    }, 2000);
  };
  
  return (
    <>
      <div className="flex flex-col gap-8 p-4 md:p-8">
        <header>
            <Breadcrumb>
                <BreadcrumbList>
                <BreadcrumbItem><BreadcrumbLink href="/dashboard">Dashboard</BreadcrumbLink></BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem><BreadcrumbPage>Empresa</BreadcrumbPage></BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem><BreadcrumbPage>Configuración SUNAT</BreadcrumbPage></BreadcrumbItem>
                </BreadcrumbList>
            </Breadcrumb>
            <div className="flex justify-between items-start mt-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Configuración Fiscal y SUNAT</h1>
                    <p className="text-muted-foreground">Panel central para credenciales, certificado, logo y entorno de facturación.</p>
                </div>
            </div>
        </header>

        <div className="space-y-8">
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><Building className="h-5 w-5 text-primary"/> Datos de la Empresa</CardTitle>
                    <CardDescription>Información legal de la empresa emisora de los comprobantes.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                     <div className="grid md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="ruc"><Fingerprint className="h-4 w-4 inline-block mr-2"/>RUC</Label>
                            <Input id="ruc" placeholder="20123456789" value={config.ruc} onChange={(e) => setConfig(p => ({...p, ruc: e.target.value}))} required />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="razonSocial"><Building className="h-4 w-4 inline-block mr-2"/>Razón Social</Label>
                            <Input id="razonSocial" placeholder="EMPRESA DE PRUEBA S.A.C." value={config.razonSocial} onChange={(e) => setConfig(p => ({...p, razonSocial: e.target.value}))} required />
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-primary"/> Credenciales SUNAT</CardTitle>
                    <CardDescription>Usuario y clave SOL secundario para la comunicación con los servicios de SUNAT.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                     <div className="grid md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="sol_user"><User className="h-4 w-4 inline-block mr-2"/>Usuario SOL Secundario</Label>
                            <Input id="sol_user" placeholder="MODDATOS" value={config.sol_user} onChange={(e) => setConfig(p => ({...p, sol_user: e.target.value}))} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="sol_pass"><KeyRound className="h-4 w-4 inline-block mr-2"/>Clave SOL</Label>
                            <Input id="sol_pass" type="password" placeholder="********" value={config.sol_pass} onChange={(e) => setConfig(p => ({...p, sol_pass: e.target.value}))} />
                        </div>
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="entorno"><Server className="h-4 w-4 inline-block mr-2"/>Entorno de Facturación</Label>
                        <Select value={config.entorno} onValueChange={(v) => setConfig(p => ({...p, entorno: v}))}>
                            <SelectTrigger id="entorno"><SelectValue/></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="beta">Beta (Desarrollo / Pruebas)</SelectItem>
                                <SelectItem value="produccion">Producción (Oficial)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>

            <Card>
                 <CardHeader>
                    <CardTitle className="flex items-center gap-2"><FileUp className="h-5 w-5 text-primary"/> Certificado Digital</CardTitle>
                    <CardDescription>Suba su certificado .pfx y proceselo para obtener el formato PEM necesario para la firma digital.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid md:grid-cols-2 gap-4 items-end">
                        <div className="space-y-2">
                            <Label htmlFor="pfx_file">1. Cargar Archivo .pfx</Label>
                            <Input id="pfx_file" type="file" accept=".pfx" onChange={(e) => handleFileChange(e, 'pfx')} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="pfx_pass">2. Contraseña del Certificado</Label>
                            <Input id="pfx_pass" type="password" placeholder="Contraseña del .pfx" value={config.pfx_pass} onChange={(e) => setConfig(p => ({...p, pfx_pass: e.target.value}))} />
                        </div>
                    </div>
                    <Button variant="secondary" className="w-full" onClick={handleProcessPfx}>3. Procesar Certificado</Button>
                    {config.cert_pem && (
                        <div className='p-4 bg-green-50 border border-green-200 rounded-md text-sm text-green-800'>
                            <p className='font-bold'>¡Éxito! Certificado y Clave Privada en formato PEM generados. Puede guardar la configuración.</p>
                        </div>
                    )}
                </CardContent>
            </Card>
            
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><ImageIcon className="h-5 w-5 text-primary"/> Logo para Comprobantes</CardTitle>
                    <CardDescription>Suba el logo de su empresa que aparecerá en los comprobantes PDF y Tickets.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col md:flex-row items-center gap-6">
                    <div className='w-40 h-40 border-2 border-dashed rounded-md flex items-center justify-center bg-muted/50 flex-shrink-0'>
                        {config.logo_base64 ? (
                            <Image src={config.logo_base64} alt="logo" width={150} height={150} style={{objectFit: 'contain'}} />
                        ) : (
                            <p className='text-xs text-muted-foreground text-center'>Sin logo</p>
                        )}
                    </div>
                    <div className="space-y-2 w-full">
                        <Label htmlFor="logo_file">Seleccionar archivo de imagen (PNG, JPG)</Label>
                        <Input id="logo_file" type="file" accept="image/png, image/jpeg" onChange={(e) => handleFileChange(e, 'logo')} />
                        <p className="text-xs text-muted-foreground">La imagen se redimensionará automáticamente en los comprobantes.</p>
                    </div>
                </CardContent>
            </Card>

            <div className="flex justify-end">
                <Button size="lg" onClick={handleSave} disabled={loading}>
                    {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Save className="mr-2 h-4 w-4"/>}
                    Guardar Configuración
                </Button>
            </div>
          </div>
      </div>
    </>
  );
}
