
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
import { CalendarIcon, Archive, PlusCircle, Search } from "lucide-react";
import { cn, numberToWords } from "@/lib/utils";
import { format } from "date-fns";
import { ClientForm } from "@/components/clients/client-form";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { InvoiceItemsTable, type InvoiceItem } from "@/components/invoices/invoice-items-table";
import { useToast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

const mockInvoices = [
  {
    serie: 'F001',
    correlativo: '1',
    client: {
      tipoDoc: '6',
      doc: '20678834778',
      name: 'Schamberger Inc',
    },
    items: [
      { id: 'P001', code: '73467', description: 'Maiores atque earum maxime rem non aperiam.', quantity: 2, unitPrice: 90.00, total: 180.00 },
      { id: 'P002', code: '28175', description: 'Doloribus enim similique quia autem necessitatibus consectetur.', quantity: 1, unitPrice: 60.00, total: 60.00 },
      { id: 'P003', code: '42632', description: 'Debitis sit numquam voluptas omnis doloribus aut.', quantity: 3, unitPrice: 60.00, total: 180.00 },
    ],
  },
  {
    serie: 'F001',
    correlativo: '2',
    client: {
      tipoDoc: '6',
      doc: '20857778491',
      name: 'Goodwin Group',
    },
    items: [
      { id: 'P004', code: '93783', description: 'Voluptatibus ullam dolorem qui cum impedit voluptatem.', quantity: 1, unitPrice: 90.00, total: 90.00 },
      { id: 'P005', code: '41747', description: 'Quis non saepe dolor a ut veniam.', quantity: 1, unitPrice: 80.00, total: 80.00 },
    ],
  },
    {
    serie: 'F001',
    correlativo: '3',
    client: {
      tipoDoc: '6',
      doc: '10621413901',
      name: 'Lindgren-Huel',
    },
    items: [
      { id: 'P002', code: '28175', description: 'Doloribus enim similique quia autem necessitatibus consectetur.', quantity: 5, unitPrice: 60.00, total: 300.00 },
    ],
  },
  {
    serie: 'B001',
    correlativo: '1',
    client: {
      tipoDoc: '1',
      doc: '10283198931',
      name: 'Rohan Group',
    },
    items: [
      { id: 'P001', code: '73467', description: 'Maiores atque earum maxime rem non aperiam.', quantity: 1, unitPrice: 90.00, total: 90.00 },
      { id: 'P003', code: '42632', description: 'Debitis sit numquam voluptas omnis doloribus aut.', quantity: 1, unitPrice: 60.00, total: 60.00 },
    ],
  },
];


export default function NewCreditNotePage() {
  const { toast } = useToast();
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [clientName, setClientName] = useState('');
  const [clientDoc, setClientDoc] = useState('');
  const [clientDocType, setClientDocType] = useState('6');
  const [totalInWords, setTotalInWords] = useState('');
  const [isClient, setIsClient] = useState(false);
  const [correlative, setCorrelative] = useState(1);
  const [isConfirming, setIsConfirming] = useState(false);

  const [affectedDocType, setAffectedDocType] = useState('01'); // '01' for Factura, '03' for Boleta
  const [affectedDocSerie, setAffectedDocSerie] = useState('F001');
  const [affectedDocCorrelative, setAffectedDocCorrelative] = useState('');
  const [creditNoteSerie, setCreditNoteSerie] = useState('FC01');
  const [guiaRemision, setGuiaRemision] = useState('');


  const subTotal = items.reduce((acc, item) => acc + (item.total || 0), 0);
  const igv = subTotal * 0.18;
  const total = subTotal + igv;

  const correlativeKey = `correlative_credit_note_${creditNoteSerie}`;

  useEffect(() => {
    const savedCorrelative = localStorage.getItem(correlativeKey);
    if (savedCorrelative) {
      setCorrelative(parseInt(savedCorrelative, 10));
    } else {
      setCorrelative(1);
    }
  }, [correlativeKey]);
  
  const handleAffectedDocTypeChange = (value: string) => {
    setAffectedDocType(value);
    if (value === '01') {
      setAffectedDocSerie('F001');
      setCreditNoteSerie('FC01');
    } else {
      setAffectedDocSerie('B001');
      setCreditNoteSerie('BC01');
    }
  };

  const resetForm = () => {
    setClientName('');
    setClientDoc('');
    setClientDocType('6');
    setItems([]);
    setDate(new Date());
    setAffectedDocCorrelative('');
    setGuiaRemision('');
    const newCorrelative = correlative + 1;
    setCorrelative(newCorrelative);
    localStorage.setItem(correlativeKey, String(newCorrelative));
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
      setClientDocType(foundInvoice.client.tipoDoc)
      setItems(foundInvoice.items);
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

  const handleOpenConfirmDialog = (event: React.FormEvent) => {
    event.preventDefault();
    setIsConfirming(true);
  };

  const handleSubmit = async () => {
    setIsConfirming(false);
    
    const creditNoteData = {
      tipoOperacion: "0101",
      tipoDoc: '07',
      serie: creditNoteSerie,
      correlativo: String(correlative).padStart(6, '0'),
      fechaEmision: format(date || new Date(), "yyyy-MM-dd'T'HH:mm:ss'-05:00'"),
      
      tipDocAfectado: affectedDocType,
      numDocAfectado: `${affectedDocSerie}-${affectedDocCorrelative}`,
      codMotivo: '07',
      desMotivo: 'DEVOLUCION POR ITEM',
      tipoMoneda: 'PEN',
      
      client: {
        tipoDoc: clientDocType,
        numDoc: clientDoc,
        rznSocial: clientName,
      },
      
      guias: guiaRemision ? [{ tipoDoc: '09', nroDoc: guiaRemision }] : [],

      mtoOperGravadas: subTotal.toFixed(2),
      mtoIGV: igv.toFixed(2),
      mtoImpVenta: total.toFixed(2),
      totalImpuestos: igv.toFixed(2),
      valorVenta: subTotal.toFixed(2),
      subTotal: total.toFixed(2),
      importeLetras: numberToWords(total),

      details: items.map(item => ({
        codProducto: item.code,
        unidad: 'NIU',
        descripcion: item.description,
        cantidad: item.quantity,
        mtoValorUnitario: item.unitPrice,
        mtoValorVenta: item.total,
        mtoBaseIgv: item.total,
        porcentajeIgv: 18.0,
        igv: item.total * 0.18,
        tipAfeIgv: 10, // Gravado
        totalImpuestos: item.total * 0.18,
        mtoPrecioUnitario: item.unitPrice * 1.18,
        // Campos que n8n espera
        precio: item.unitPrice,
      })),
    };
    
    const webhookUrl = process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL;
    if (!webhookUrl) {
      toast({
        variant: "destructive",
        title: "Error de Configuración",
        description: "La URL del webhook de n8n no está configurada.",
      });
      return;
    }

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(creditNoteData),
      });

      if (response.ok) {
        toast({
          title: "Éxito",
          description: `La nota de crédito ${creditNoteData.serie}-${creditNoteData.correlativo} ha sido emitida.`,
        });
        resetForm();
      } else {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Error desconocido desde el servidor');
      }
    } catch (error: any) {
      console.error("Error al enviar a la API:", error);
      toast({
        variant: "destructive",
        title: "Error al emitir",
        description: `No se pudo emitir la nota de crédito: ${error.message}`,
      });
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

        <form onSubmit={handleOpenConfirmDialog} className="grid grid-cols-1 md:grid-cols-3 gap-6">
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
                        <Select defaultValue="07">
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="01">Anulación de la operación</SelectItem>
                                <SelectItem value="07">Devolución por item</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="guia-remision">Guía de Remisión (Opcional)</Label>
                        <Input 
                            id="guia-remision" 
                            placeholder="Ej: T001-123" 
                            value={guiaRemision}
                            onChange={(e) => setGuiaRemision(e.target.value)}
                        />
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
                    <Input value={String(correlative).padStart(6, '0')} readOnly />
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
                        {date ? format(date, "PPP") : <span>Seleccionar fecha</span>}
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
             <Button type="submit" className="w-full" size="lg" disabled={items.length === 0 || !clientDoc}>
               Emitir Nota de Crédito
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
      <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Emisión</AlertDialogTitle>
            <AlertDialogDescription>
              Se emitirá la siguiente nota de crédito:
              <br />
              <strong>Cliente:</strong> {clientName} ({clientDoc})
              <br />
              <strong>Total:</strong> S/ {total.toFixed(2)}
              <br />
              ¿Está seguro de que desea continuar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleSubmit}>Confirmar Emisión</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

    