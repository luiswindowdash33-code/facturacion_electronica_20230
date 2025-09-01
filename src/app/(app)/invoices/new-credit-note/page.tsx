
'use client';

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { CalendarIcon, Archive, Search, Loader2 } from "lucide-react";
import { cn, numberToWords } from "@/lib/utils";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ClientForm } from "@/components/clients/client-form";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { InvoiceItemsTable, type InvoiceItem } from "@/components/invoices/invoice-items-table";
import { useToast } from "@/hooks/use-toast";
import { mockInvoices, branchData } from "@/lib/data";
import { supabaseClient } from "@/lib/supabaseClient";
import { updateCorrelative } from "@/lib/actions";


export default function NewCreditNotePage() {
  const { toast } = useToast();
  const [date, setDate] = useState<Date | undefined>(undefined);
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [clientName, setClientName] = useState('');
  const [clientDoc, setClientDoc] = useState('');
  const [clientDocType, setClientDocType] = useState('6');
  const [totalInWords, setTotalInWords] = useState('');
  const [isClient, setIsClient] = useState(false);
  const [correlative, setCorrelative] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [reason, setReason] = useState({ code: '01', description: 'Anulación de la operación' }); // 01: Anulación de la operación

  const [affectedDocType, setAffectedDocType] = useState('01'); // '01' for Factura, '03' for Boleta
  const [affectedDocSerie, setAffectedDocSerie] = useState('F001');
  const [affectedDocCorrelative, setAffectedDocCorrelative] = useState('');
  const [creditNoteSerie, setCreditNoteSerie] = useState('FC01');

  useEffect(() => {
    setDate(new Date());
  }, []);

  const subTotal = items.reduce((acc, item) => acc + (item.total || 0), 0);
  const igv = subTotal * 0.18;
  const total = subTotal + igv;

  async function fetchCorrelative() {
    setCorrelative(null);
    const serieToFetch = creditNoteSerie;
    if (!serieToFetch) return;

    try {
      const { data, error } = await supabaseClient
        .from('series_correlativos')
        .select('correlativo_actual')
        .eq('serie', serieToFetch)
        .single();

      if (error) throw error;
      
      if (data) {
        setCorrelative(data.correlativo_actual + 1);
      } else {
        setCorrelative(1); // Fallback to 1 if serie not found
        toast({
            variant: 'destructive',
            title: 'Serie no encontrada',
            description: `La serie ${serieToFetch} no se encontró. Se usará el correlativo 1.`,
        });
      }
    } catch (error: any) {
       toast({
        variant: 'destructive',
        title: 'Error al obtener correlativo',
        description: error.message || 'No se pudo cargar el número de comprobante. Verifique la configuración.',
      });
    }
  }

  useEffect(() => {
    fetchCorrelative();
  }, [creditNoteSerie]);

  const resetForm = () => {
    setAffectedDocCorrelative('');
    setClientName('');
    setClientDoc('');
    setItems([]);
    setDate(new Date());
    fetchCorrelative();
  };
  
  const handleAffectedDocTypeChange = (value: string) => {
    setAffectedDocType(value);
    if (value === '01') {
      setAffectedDocSerie('F001');
      setCreditNoteSerie('FC01');
    } else {
      setAffectedDocSerie('B001');
      setCreditNoteSerie('BC01');
    }
    setAffectedDocCorrelative('');
    setClientName('');
    setClientDoc('');
    setItems([]);
  };

  useEffect(() => {
    setIsClient(true);
    setTotalInWords(numberToWords(total));
  }, [total]);
  
  const handleItemChange = (id: string, field: keyof InvoiceItem, value: any) => {
    setItems(prevItems => prevItems.map(item => {
      if (item.id === id) {
        const newItem = { ...item, [field]: value };
        if (field === 'quantity' || field === 'unitPrice') {
           const quantity = parseFloat(String(newItem.quantity) || '0');
           const unitPrice = parseFloat(String(newItem.unitPrice) || '0');
           newItem.total = quantity * unitPrice;
        }
        return newItem;
      }
      return item;
    }));
  };

  const handleItemDelete = (id: string) => {
    setItems(prevItems => prevItems.filter(item => item.id !== id));
  };
  
  const handleSearchInvoice = () => {
    const foundInvoice = mockInvoices.find(
      (inv) => inv.serie === affectedDocSerie && inv.correlativo === affectedDocCorrelative
    );

    if (foundInvoice) {
      setClientName(foundInvoice.client.name);
      setClientDoc(foundInvoice.client.doc);
      setClientDocType(foundInvoice.client.tipoDoc);
      
      const itemsWithPrice = foundInvoice.items.map(item => ({
        ...item,
        unitPrice: item.unitPrice, 
      }));
      setItems(itemsWithPrice);

      toast({
        title: 'Comprobante encontrado',
        description: `Se cargaron los datos de la ${affectedDocType === '01' ? 'Factura' : 'Boleta'} ${affectedDocSerie}-${affectedDocCorrelative}.`,
      });
    } else {
      setClientName('');
      setClientDoc('');
      setItems([]);
      toast({
        variant: 'destructive',
        title: 'Comprobante no encontrado',
        description: 'No se encontró un comprobante con la serie y correlativo especificados.',
      });
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!correlative) {
        toast({ variant: "destructive", title: "Error", description: "El correlativo no se ha cargado. Por favor, espere." });
        return;
    }
    setIsLoading(true);

    const activeBranchId = localStorage.getItem('activeBranchId') || 'principal';
    const companyData = branchData[activeBranchId];

    const formattedDate = date ? new Date(date).toISOString() : new Date().toISOString();
    const currentCorrelative = String(correlative);

    const creditNoteData = {
      ublVersion: "2.1",
      tipoDoc: "07",
      serie: creditNoteSerie,
      correlativo: currentCorrelative,
      fechaEmision: formattedDate,
      tipDocAfectado: affectedDocType,
      numDocfectado: `${affectedDocSerie}-${affectedDocCorrelative}`,
      codMotivo: reason.code,
      desMotivo: reason.description,
      tipoMoneda: "PEN",
      client: {
        tipoDoc: clientDocType,
        numDoc: Number(clientDoc),
        rznSocial: clientName,
        address: {
          direccion: "Direccion cliente",
          provincia: "LIMA",
          departamento: "LIMA",
          distrito: "LIMA",
          ubigueo: "150101"
        }
      },
      company: {
        ruc: Number(companyData.ruc),
        razonSocial: companyData.razonSocial,
        nombreComercial: companyData.razonSocial,
        address: {
          direccion: companyData.address,
          provincia: companyData.province,
          departamento: companyData.department,
          distrito: companyData.district,
          ubigueo: "150101",
        },
      },
      mtoOperGravadas: subTotal,
      mtoIGV: igv,
      totalImpuestos: igv,
      mtoImpVenta: total,
      details: items.map(item => {
        const itemIgv = item.total * 0.18;
        const precioUnitarioConIgv = item.unitPrice * 1.18;
        return {
          codProducto: item.code,
          unidad: "NIU",
          cantidad: item.quantity,
          descripcion: item.description,
          mtoBaseIgv: item.total,
          porcentajeIgv: 18,
          igv: itemIgv,
          tipAfeIgv: 10,
          totalImpuestos: itemIgv,
          mtoValorVenta: item.total,
          mtoValorUnitario: item.unitPrice,
          mtoPrecioUnitario: precioUnitarioConIgv,
        };
      }),
      legends: [{ code: '1000', value: totalInWords }],
    };
    
    try {
        const API_URL = process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL;
        if (!API_URL) {
            throw new Error('La URL del webhook de n8n no está configurada. Por favor, revisa tus variables de entorno.');
        }

        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(creditNoteData),
        });

        if (!response.ok) {
            const errorBody = await response.text();
            throw new Error(`Error en la API de n8n: ${response.status} ${response.statusText} - ${errorBody}`);
        }
      
      const { success, error } = await updateCorrelative(creditNoteSerie);
      
      if (!success) {
        throw new Error(error || 'No se pudo actualizar el correlativo.');
      }
      
      toast({
          title: '¡Nota de Crédito Emitida!',
          description: `El comprobante ${creditNoteSerie}-${currentCorrelative} ha sido generado correctamente.`,
      });
      
      resetForm();

    } catch (error: any) {
      console.error("Error al emitir nota de crédito:", error);
      toast({
        variant: "destructive",
        title: "Error al emitir",
        description: error.message || "Ocurrió un error inesperado.",
      });
    } finally {
      setIsLoading(false);
    }
  };


  return (
    <>
      <div className="flex flex-col gap-4 p-4 md:p-8">
        <header>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink href="/dashboard">Dashboard</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink href="/invoices">Comprobantes</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Nota de Crédito</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="text-3xl font-bold tracking-tight mt-4">Nota de Crédito</h1>
        </header>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 space-y-6">
            <Card>
              <CardContent className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="client-name">Cliente</Label>
                    <div className="flex gap-2">
                        <Input 
                          id="client-name" 
                          placeholder="Nombre o Razón Social" 
                          value={clientName}
                          readOnly
                        />
                    </div>
                  </div>
                   <div className="space-y-2">
                      <Label htmlFor="client-doc">RUC/DNI</Label>
                      <div className="flex gap-2">
                        <Input 
                          id="client-doc"
                          placeholder="Número de documento"
                          value={clientDoc}
                          readOnly
                        />
                      </div>
                  </div>
                </div>
              </CardContent>
            </Card>

             <Card>
                <CardContent className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label>Documento a Modificar</Label>
                         <div className="flex items-center gap-2">
                            <Select value={affectedDocType} onValueChange={handleAffectedDocTypeChange}>
                                <SelectTrigger className="w-[140px]">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="01">Factura</SelectItem>
                                    <SelectItem value="03">Boleta</SelectItem>
                                </SelectContent>
                            </Select>
                            <Input className="w-[90px]" value={affectedDocSerie} readOnly />
                            <Input 
                              placeholder="Correlativo" 
                              className="w-[110px]"
                              value={affectedDocCorrelative} 
                              onChange={(e) => setAffectedDocCorrelative(e.target.value)}
                            />
                            <Button type="button" className="px-3" onClick={handleSearchInvoice}>
                                <Search className="h-4 w-4"/>
                            </Button>
                        </div>
                    </div>
                     <div className="space-y-2">
                        <Label>Motivo</Label>
                        <Select 
                            value={reason.code} 
                            onValueChange={(value) => {
                                const newReason = value === '01' 
                                    ? { code: '01', description: 'Anulación de la operación' }
                                    : { code: '07', description: 'Devolución por item' };
                                setReason(newReason);
                            }}
                        >
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="01">Anulación de la operación</SelectItem>
                                <SelectItem value="07">Devolución por item</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-6 space-y-4">
                {items.length > 0 ? (
                  <InvoiceItemsTable 
                    items={items} 
                    onItemChange={handleItemChange}
                    onItemDelete={handleItemDelete}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center border-2 border-dashed border-muted rounded-lg p-8 text-center">
                    <Archive className="h-10 w-10 text-muted-foreground" />
                    <p className="mt-4 text-muted-foreground">Busque un comprobante para cargar sus productos.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardContent className="p-6 space-y-4">
                <div className="space-y-2">
                  <Label>Serie y Correlativo</Label>
                  <div className="flex gap-2">
                     <Input className="w-[120px]" value={creditNoteSerie} readOnly />
                    <Input value={correlative !== null ? correlative : 'Cargando...'} readOnly />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="date">Fecha de Emisión</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant={"outline"}
                        className={cn("w-full justify-start text-left font-normal",!date && "text-muted-foreground")}>
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {date ? format(date, "PPP", { locale: es }) : <span>Seleccionar fecha</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar mode="single" selected={date} onSelect={setDate} initialFocus />
                    </PopoverContent>
                  </Popover>
                </div>
                 <div className="space-y-2">
                    <Label>Moneda</Label>
                    <Select defaultValue="PEN">
                        <SelectTrigger>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="PEN">S/ (Sol)</SelectItem>
                            <SelectItem value="USD">$ (Dólar)</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6 space-y-4">
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span>Ope. Gravada:</span>
                    <span>S/ {subTotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>IGV (18%):</span>
                    <span>S/ {igv.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-base">
                    <span>Importe Total:</span>
                    <span>S/ {total.toFixed(2)}</span>
                  </div>
                </div>
                <div className="text-xs text-muted-foreground pt-2">
                  {isClient ? (
                      <>
                        SON: {totalInWords}
                      </>
                    ) : (
                      <>
                        SON:
                        <span className="animate-pulse bg-muted-foreground/20 rounded-md">
                          &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
                        </span>
                      </>
                  )}
                </div>
              </CardContent>
            </Card>
             <Button type="submit" className="w-full" size="lg" disabled={items.length === 0 || !clientDoc || isLoading || !correlative}>
               {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : 'Emitir Nota de Crédito'}
             </Button>
          </div>
        </form>
      </div>

      <Dialog open={isClientModalOpen} onOpenChange={setIsClientModalOpen}>
        <DialogContent className="sm:max-w-[650px]">
          <DialogHeader>
            <DialogTitle>Cliente</DialogTitle>
          </DialogHeader>
          <ClientForm onSave={() => setIsClientModalOpen(false)} onCancel={() => setIsClientModalOpen(false)}/>
        </DialogContent>
      </Dialog>
    </>
  );
}

    