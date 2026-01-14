'use client';

import { useState, useEffect } from 'react';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { UploadCloud, KeyRound, User, Building, FileUp, Image as ImageIcon, Server, Save, Loader2, AlertTriangle, Fingerprint, CalendarDays } from 'lucide-react';
import Image from 'next/image';
import { getSunatConfig, saveSunatConfig } from './actions';

// Usaremos 'forge' para manejar el PFX. Debe instalarse.
import * as forge from 'node-forge';

export default function SunatConfigPage() {
  const { toast } = useToast();
  const [isClient, setIsClient] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);

  const [pfxFileContent, setPfxFileContent] = useState<string | null>(null);

  const [config, setConfig] = useState({
    ruc: '',
    razonSocial: '',
    sol_user: '',
    sol_pass: '',
    entorno: 'beta',
    pfx_pass: '',
    logo_base64: '',
    certificate_pem: '',
  });
  
  const [cronogramaFile, setCronogramaFile] = useState<File | null>(null);
  const [isUploadingCronograma, setIsUploadingCronograma] = useState(false);


  useEffect(() => {
    setIsClient(true);
    const loadConfig = async () => {
        setPageLoading(true);
        const result = await getSunatConfig();
        if (result.data) {
            setConfig(prev => ({
                ...prev,
                ruc: result.data.ruc || '',
                razonSocial: result.data.razon_social || '',
                sol_user: result.data.sol_user || '',
                sol_pass: result.data.sol_pass || '',
                entorno: result.data.environment || 'beta',
                logo_base64: result.data.logo_base64 || '',
                certificate_pem: result.data.certificate_pem || '',
            }));
        } else if (result.error) {
            toast({ variant: 'destructive', title: 'Error al Cargar', description: result.error });
        }
        setPageLoading(false);
    };
    loadConfig();
  }, [toast]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, field: 'pfx' | 'logo' | 'cronograma') => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (field === 'cronograma') {
      if (file.type === 'application/pdf') {
        setCronogramaFile(file);
      } else {
        toast({ variant: 'destructive', title: 'Error', description: 'Por favor, seleccione un archivo PDF.' });
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (field === 'logo') {
        setConfig(prev => ({ ...prev, logo_base64: result }));
        toast({ title: 'Éxito', description: 'Logo cargado. Haga clic en Guardar para conservarlo.' });
      } else if (field === 'pfx') {
        setPfxFileContent(result);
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
    if (!isClient) return;

    const pfxBase64 = pfxFileContent?.split(',')[1];
    if (!pfxBase64) {
      toast({ variant: 'destructive', title: 'Error', description: 'Primero debe cargar un archivo .pfx.' });
      return;
    }
    if (!config.pfx_pass) {
      toast({ variant: 'destructive', title: 'Error', description: 'Debe ingresar la contraseña del certificado.' });
      return;
    }
    
    try {
        const pfxDer = forge.util.decode64(pfxBase64);
        const pfxAsn1 = forge.asn1.fromDer(pfxDer);
        
        // Esta línea es la que puede fallar con contraseña incorrecta.
        const p12 = forge.pkcs12.pkcs12FromAsn1(pfxAsn1, false, config.pfx_pass);
        
        const bags = p12.getBags({bagType: forge.pki.oids.pkcs8ShroudedKeyBag});
        const keyBag = bags[forge.pki.oids.pkcs8ShroudedKeyBag]?.[0];
        
        const certBags = p12.getBags({ bagType: forge.pki.oids.certBag });
        const certBag = certBags[forge.pki.oids.certBag]?.[0];
        
        if (!keyBag || !certBag) {
            throw new Error('No se pudo encontrar la clave privada o el certificado en el archivo PFX. Verifique la contraseña.');
        }

        const privateKey = keyBag.key;
        const certificate = certBag.cert;
        
        if (!privateKey) {
            // Este error puede ocurrir si la contraseña es incorrecta y no se pudo descifrar la clave.
            throw new Error('No se pudo descifrar la clave privada. Es probable que la contraseña sea incorrecta.');
        }

        const privateKeyPem = forge.pki.privateKeyToPem(privateKey);
        const certificatePem = forge.pki.certificateToPem(certificate);

        const fullPem = privateKeyPem + certificatePem;
        
        setConfig(prev => ({ ...prev, certificate_pem: fullPem }));
        toast({ title: 'Éxito', description: 'Certificado procesado a formato PEM. Haga clic en Guardar.' });

    } catch (e: any) {
        let errorMessage = `No se pudo procesar el certificado: ${e.message}`;
        if (e.message && (e.message.includes('MAC') || e.message.includes('password'))) {
          errorMessage = "La contraseña del certificado es incorrecta. Por favor, verifíquela e intente de nuevo.";
        }
        console.error(e);
        toast({ variant: 'destructive', title: 'Error de Procesamiento', description: errorMessage });
    }
  };
  
    const handleUploadCronograma = async () => {
    if (!cronogramaFile) {
      toast({ variant: 'destructive', title: 'Error', description: 'No ha seleccionado ningún archivo PDF.' });
      return;
    }
    setIsUploadingCronograma(true);
    
    const webhookUrl = process.env.NEXT_PUBLIC_N8N_CRONOGRAMA_WEBHOOK_URL;
    if (!webhookUrl) {
      toast({ variant: 'destructive', title: 'Error de Configuración', description: 'La URL del webhook de n8n no está configurada.' });
      setIsUploadingCronograma(false);
      return;
    }

    const reader = new FileReader();
    reader.readAsDataURL(cronogramaFile);
    reader.onload = async () => {
      const base64File = reader.result as string;

      try {
        const response = await fetch(webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            // n8n espera un objeto con 'data' y 'binary' para archivos
            file: {
              data: base64File,
              fileName: cronogramaFile.name,
              mimeType: cronogramaFile.type,
            }
          }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.message || `Error del webhook: ${response.statusText}`);
        }
        
        toast({ title: 'Éxito', description: 'El cronograma ha sido enviado a n8n para su procesamiento. Los datos se actualizarán en breve.' });
        setCronogramaFile(null);

      } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error al Enviar', description: `No se pudo enviar el archivo a n8n: ${error.message}` });
      } finally {
        setIsUploadingCronograma(false);
      }
    };
  };

  const handleSave = async () => {
    setLoading(true);
    const result = await saveSunatConfig({
        ruc: config.ruc,
        razonSocial: config.razonSocial,
        sol_user: config.sol_user,
        sol_pass: config.sol_pass,
        entorno: config.entorno,
        certificate_pem: config.certificate_pem,
        logo_base64: config.logo_base64,
    });

    if (result.error) {
        toast({ variant: 'destructive', title: 'Error al Guardar', description: result.error });
    } else {
        toast({ title: 'Configuración Guardada', description: 'Sus datos de SUNAT han sido actualizados correctamente.' });
    }
    setLoading(false);
  };
  
  if (pageLoading) {
      return (
          <div className="flex justify-center items-center h-full">
              <Loader2 className="h-8 w-8 animate-spin"/>
          </div>
      )
  }

  return (
    <>
      <div className="flex flex-col gap-8 p-4 md:p-8">
        <header>
            <Breadcrumb>
                <BreadcrumbList>
                <BreadcrumbItem><BreadcrumbLink href="/app/dashboard">Dashboard</BreadcrumbLink></BreadcrumbItem>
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
                            <Input id="ruc" value={config.ruc} onChange={(e) => setConfig(p => ({...p, ruc: e.target.value}))} required />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="razonSocial"><Building className="h-4 w-4 inline-block mr-2"/>Razón Social</Label>
                            <Input id="razonSocial" value={config.razonSocial} onChange={(e) => setConfig(p => ({...p, razonSocial: e.target.value}))} required />
                        </div>
                    </div>
                </CardContent>
            </Card>
            
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-primary"/> Cronograma de Vencimientos</CardTitle>
                    <CardDescription>Importe el cronograma de pagos de SUNAT en formato PDF para obtener recordatorios automáticos.</CardDescription>
                </CardHeader>
                <CardContent className="grid sm:grid-cols-2 gap-4 items-end">
                    <div className="space-y-2">
                        <Label>Archivo de Cronograma (.pdf)</Label>
                         <div className="flex items-center gap-2">
                            <Label htmlFor="cronograma-file" className="flex items-center gap-2 h-10 px-4 py-2 bg-secondary text-secondary-foreground rounded-md cursor-pointer hover:bg-secondary/80">
                                <UploadCloud className="h-4 w-4"/>
                                <span>Seleccionar PDF</span>
                            </Label>
                            <Input id="cronograma-file" type="file" accept=".pdf" onChange={(e) => handleFileChange(e, 'cronograma')} className="hidden"/>
                            {cronogramaFile && <span className="text-sm text-muted-foreground truncate">{cronogramaFile.name}</span>}
                        </div>
                    </div>
                    <Button onClick={handleUploadCronograma} disabled={!cronogramaFile || isUploadingCronograma}>
                        {isUploadingCronograma ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileUp className="mr-2 h-4 w-4" />}
                        Importar Cronograma
                    </Button>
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
                            <Input id="sol_user" value={config.sol_user} onChange={(e) => setConfig(p => ({...p, sol_user: e.target.value}))} />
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
                    <Button variant="secondary" className="w-full" onClick={handleProcessPfx} disabled={!isClient}>3. Procesar Certificado</Button>
                    {config.certificate_pem && (
                        <div className='p-4 bg-green-50 border border-green-200 rounded-md text-sm text-green-800'>
                            <p className='font-bold'>¡Éxito! Certificado en formato PEM generado. Puede guardar la configuración.</p>
                            <pre className='mt-2 text-xs bg-black/5 p-2 rounded whitespace-pre-wrap'>{config.certificate_pem.substring(0, 150)}...</pre>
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
                <Button size="lg" onClick={handleSave} disabled={loading || pageLoading}>
                    {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Save className="mr-2 h-4 w-4"/>}
                    Guardar Configuración
                </Button>
            </div>
          </div>
      </div>
    </>
  );
}
