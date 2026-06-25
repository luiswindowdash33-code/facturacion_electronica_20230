'use client';

import { useState, useEffect } from 'react';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { 
  Building, 
  KeyRound, 
  User, 
  FileUp, 
  Image as ImageIcon, 
  Server, 
  Save, 
  Loader2, 
  Wallet, 
  CheckSquare, 
  Square,
  AlertCircle,
  Fingerprint
} from 'lucide-react';
import Image from 'next/image';
import { getSunatConfig, saveSunatConfig } from './actions';
import { cn } from '@/lib/utils';
import detraccionesData from '@/lib/detracciones.json';
import { Badge } from '@/components/ui/badge';

import * as forge from 'node-forge';

const BANCOS_DISPONIBLES = [
  { id: 'BCP', label: 'BCP', color: 'border-blue-600' },
  { id: 'BBVA', label: 'BBVA', color: 'border-blue-800' },
  { id: 'INTERBANK', label: 'Interbank', color: 'border-green-600' },
  { id: 'SCOTIABANK', label: 'Scotiabank', color: 'border-red-600' },
  { id: 'YAPE', label: 'Yape', color: 'border-purple-600' },
  { id: 'PLIN', label: 'Plin', color: 'border-sky-400' },
];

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
    logo_base_64: '',
    certificate_pem: '',
    bancos_json: {} as Record<string, string>,
    detraccion_codigo: '',
  });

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
                logo_base_64: result.data.logo_base64 || '',
                certificate_pem: result.data.certificate_pem || '',
                bancos_json: result.data.bancos_json || {},
                detraccion_codigo: result.data.detraccion_codigo || '',
            }));
        } else if (result.error) {
            toast({ variant: 'destructive', title: 'Error al Cargar', description: result.error });
        }
        setPageLoading(false);
    };
    loadConfig();
  }, [toast]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, field: 'pfx' | 'logo') => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (field === 'logo') {
        setConfig(prev => ({ ...prev, logo_base_64: result }));
        toast({ title: 'Éxito', description: 'Logo cargado temporalmente.' });
      } else if (field === 'pfx') {
        setPfxFileContent(result);
        toast({ title: 'Éxito', description: 'Certificado .pfx cargado.' });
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
      toast({ variant: 'destructive', title: 'Error', description: 'Primero cargue un archivo .pfx.' });
      return;
    }
    if (!config.pfx_pass) {
      toast({ variant: 'destructive', title: 'Error', description: 'Ingrese la contraseña del certificado.' });
      return;
    }
    
    try {
        const pfxDer = forge.util.decode64(pfxBase64);
        const pfxAsn1 = forge.asn1.fromDer(pfxDer);
        const p12 = forge.pkcs12.pkcs12FromAsn1(pfxAsn1, false, config.pfx_pass);
        
        const bags = p12.getBags({bagType: forge.pki.oids.pkcs8ShroudedKeyBag});
        const keyBag = bags[forge.pki.oids.pkcs8ShroudedKeyBag]?.[0];
        
        const certBags = p12.getBags({ bagType: forge.pki.oids.certBag });
        const certBag = certBags[forge.pki.oids.certBag]?.[0];
        
        if (!keyBag || !certBag) {
            throw new Error('No se encontró la clave o el certificado.');
        }

        const privateKeyPem = forge.pki.privateKeyToPem(keyBag.key);
        const certificatePem = forge.pki.certificateToPem(certBag.cert);

        setConfig(prev => ({ ...prev, certificate_pem: privateKeyPem + certificatePem }));
        toast({ title: 'Procesado', description: 'Certificado convertido a PEM.' });

    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: 'Contraseña incorrecta o archivo dañado.' });
    }
  };

  const handleBankToggle = (bankId: string) => {
    setConfig(prev => {
      const newBancos = { ...prev.bancos_json };
      if (newBancos[bankId] !== undefined) {
        delete newBancos[bankId];
      } else {
        newBancos[bankId] = '';
      }
      return { ...prev, bancos_json: newBancos };
    });
  };

  const handleBankValueChange = (bankId: string, value: string) => {
    setConfig(prev => ({
      ...prev,
      bancos_json: { ...prev.bancos_json, [bankId]: value }
    }));
  };

  const handleSave = async () => {
    if (config.bancos_json['BN'] && !config.detraccion_codigo) {
        toast({ variant: 'destructive', title: 'Faltan datos', description: 'Si ingresa cuenta de detracciones, debe seleccionar la actividad.' });
        return;
    }

    setLoading(true);
    const result = await saveSunatConfig({
        ruc: config.ruc,
        razonSocial: config.razonSocial,
        sol_user: config.sol_user,
        sol_pass: config.sol_pass,
        entorno: config.entorno,
        certificate_pem: config.certificate_pem,
        logo_base64: config.logo_base_64,
        bancos_json: config.bancos_json,
        detraccion_codigo: config.detraccion_codigo,
    });

    if (result.error) {
        toast({ variant: 'destructive', title: 'Error', description: result.error });
    } else {
        toast({ title: 'Guardado', description: 'Configuración actualizada.' });
    }
    setLoading(false);
  };
  
  if (pageLoading) return <div className="flex justify-center items-center h-screen"><Loader2 className="h-8 w-8 animate-spin"/></div>;

  return (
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
          <h1 className="text-3xl font-bold tracking-tight mt-4">Configuración Fiscal</h1>
      </header>

      <div className="space-y-6">
          <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><Building className="h-5 w-5 text-primary"/> Empresa</CardTitle></CardHeader>
              <CardContent className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2"><Label>RUC</Label><Input value={config.ruc} onChange={(e) => setConfig(p => ({...p, ruc: e.target.value}))} /></div>
                  <div className="space-y-2"><Label>Razón Social</Label><Input value={config.razonSocial} onChange={(e) => setConfig(p => ({...p, razonSocial: e.target.value}))} /></div>
              </CardContent>
          </Card>

          <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-primary"/> Credenciales SOL</CardTitle></CardHeader>
              <CardContent className="grid md:grid-cols-3 gap-4">
                  <div className="space-y-2"><Label>Usuario</Label><Input value={config.sol_user} onChange={(e) => setConfig(p => ({...p, sol_user: e.target.value}))} /></div>
                  <div className="space-y-2"><Label>Clave</Label><Input type="password" value={config.sol_pass} onChange={(e) => setConfig(p => ({...p, sol_pass: e.target.value}))} /></div>
                  <div className="space-y-2"><Label>Entorno</Label>
                    <Select value={config.entorno} onValueChange={(v) => setConfig(p => ({...p, entorno: v}))}>
                        <SelectTrigger><SelectValue/></SelectTrigger>
                        <SelectContent><SelectItem value="beta">Beta</SelectItem><SelectItem value="produccion">Producción</SelectItem></SelectContent>
                    </Select>
                  </div>
              </CardContent>
          </Card>

          {/* CUADRANTE DE BANCOS */}
          <Card className="border-primary/20">
              <CardHeader className="bg-primary/5">
                  <CardTitle className="flex items-center gap-2"><Wallet className="h-5 w-5 text-primary"/> Cuentas Bancarias Comerciales</CardTitle>
                  <CardDescription>Marque los bancos que desea que aparezcan en sus facturas.</CardDescription>
              </CardHeader>
              <CardContent className="pt-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {BANCOS_DISPONIBLES.map((banco) => {
                          const isSelected = config.bancos_json[banco.id] !== undefined;
                          return (
                              <div key={banco.id} className={cn(
                                  "relative p-4 rounded-xl border-2 transition-all cursor-pointer",
                                  isSelected ? cn("bg-white shadow-md", banco.color) : "bg-muted/30 border-transparent hover:border-muted"
                              )} onClick={() => handleBankToggle(banco.id)}>
                                  <div className="flex items-center justify-between mb-2">
                                      <span className="font-bold text-sm uppercase tracking-wider">{banco.label}</span>
                                      {isSelected ? <CheckSquare className="h-5 w-5 text-primary" /> : <Square className="h-5 w-5 text-muted-foreground" />}
                                  </div>
                                  {isSelected && (
                                      <div className="mt-2 animate-in fade-in slide-in-from-top-1 duration-200" onClick={(e) => e.stopPropagation()}>
                                          <Label className="text-[10px] font-bold text-muted-foreground uppercase">Nº Cuenta / CCI</Label>
                                          <Input 
                                              className="h-8 text-xs mt-1 border-primary/20" 
                                              value={config.bancos_json[banco.id]} 
                                              onChange={(e) => handleBankValueChange(banco.id, e.target.value)}
                                              placeholder="Ingrese cuenta..."
                                          />
                                      </div>
                                  )}
                              </div>
                          );
                      })}
                  </div>
              </CardContent>
          </Card>

          {/* DETRACCIONES */}
          <Card className="border-amber-200 bg-amber-50/30">
              <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-amber-700"><Building className="h-5 w-5"/> Banco de la Nación (Detracciones)</CardTitle>
                  <CardDescription>Configure su cuenta para aplicar detracciones automáticamente.</CardDescription>
              </CardHeader>
              <CardContent className="grid md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                      <Label className="flex items-center gap-2">Nº Cuenta de Detracciones <Badge className="bg-amber-600">BN</Badge></Label>
                      <Input 
                          placeholder="00-XXX-XXXXXX" 
                          className="border-amber-200 focus-visible:ring-amber-500" 
                          value={config.bancos_json['BN'] || ''}
                          onChange={(e) => setConfig(p => ({...p, bancos_json: {...p.bancos_json, BN: e.target.value}}))}
                      />
                  </div>
                  <div className="space-y-2">
                      <Label>Actividad Sujeta a Detracción</Label>
                      <Select 
                          value={config.detraccion_codigo} 
                          onValueChange={(v) => setConfig(p => ({...p, detraccion_codigo: v}))}
                          disabled={!config.bancos_json['BN']}
                      >
                          <SelectTrigger className="border-amber-200 h-12">
                              <SelectValue placeholder="Seleccione actividad..." />
                          </SelectTrigger>
                          <SelectContent>
                              {detraccionesData.map(d => (
                                  <SelectItem key={d.code} value={d.code}>
                                      <div className="flex flex-col text-left py-1">
                                          <span className="font-bold text-sm">{d.code} - {d.description}</span>
                                          <span className="text-[11px] font-bold text-green-600 uppercase tracking-tight">
                                            TASA: {d.percentage}% | MONTO MAYOR A S/ {d.minAmount}
                                          </span>
                                      </div>
                                  </SelectItem>
                              ))}
                          </SelectContent>
                      </Select>
                      {!config.bancos_json['BN'] && <p className="text-[10px] text-amber-600 flex items-center gap-1"><AlertCircle className="h-3 w-3"/> Ingrese la cuenta BN para activar este campo.</p>}
                  </div>
              </CardContent>
          </Card>

          <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><FileUp className="h-5 w-5 text-primary"/> Certificado PFX</CardTitle></CardHeader>
              <CardContent className="grid md:grid-cols-2 gap-4 items-end">
                  <div className="space-y-2"><Label>Archivo .pfx</Label><Input type="file" accept=".pfx" onChange={(e) => handleFileChange(e, 'pfx')} /></div>
                  <div className="space-y-2"><Label>Contraseña</Label><Input type="password" value={config.pfx_pass} onChange={(e) => setConfig(p => ({...p, pfx_pass: e.target.value}))} /></div>
                  <Button variant="secondary" className="md:col-span-2" onClick={handleProcessPfx}>Procesar Certificado</Button>
                  {config.certificate_pem && <div className="md:col-span-2 p-3 bg-green-50 text-green-700 text-xs rounded border border-green-200">Certificado PEM generado correctamente.</div>}
              </CardContent>
          </Card>

          <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><ImageIcon className="h-5 w-5 text-primary"/> Logo</CardTitle></CardHeader>
              <CardContent className="flex items-center gap-6">
                  <div className="w-32 h-32 border-2 border-dashed rounded flex items-center justify-center bg-muted/50 overflow-hidden">
                      {config.logo_base_64 ? <Image src={config.logo_base_64} alt="logo" width={120} height={120} className="object-contain" /> : <span className="text-xs text-muted-foreground">Sin logo</span>}
                  </div>
                  <div className="space-y-2"><Label>Cambiar Imagen</Label><Input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'logo')} /></div>
              </CardContent>
          </Card>

          <div className="flex justify-end pt-4">
              <Button size="lg" onClick={handleSave} disabled={loading} className="px-12">
                  {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Save className="mr-2 h-4 w-4"/>}
                  Guardar Todo
              </Button>
          </div>
      </div>
    </div>
  );
}
