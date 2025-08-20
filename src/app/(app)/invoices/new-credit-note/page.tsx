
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
import { ProductSelect } from "@/components/invoices/product-select";
import { InvoiceItemsTable, type InvoiceItem } from "@/components/invoices/invoice-items-table";
import { useToast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

const clients = [
  { id: '10', type: 'RUC', doc: '20678834778', name: 'Schamberger Inc' },
  { id: '9', type: 'RUC', doc: '20857778491', name: 'Goodwin Group' },
  { id: '8', type: 'RUC', doc: '1021413901', name: 'Lindgren-Huel' },
  { id: '7', type: 'RUC', doc: '10283198931', name: 'Rohan Group' },
  { id: '6', type: 'RUC', doc: '10236095114', name: 'Witting LLC' },
];

const products = [
    { id: 'P001', code: '73467', description: 'Maiores atque earum maxime rem non aperiam.', category: 'Lacteos', price: 90.00 },
    { id: 'P002', code: '28175', description: 'Doloribus enim similique quia autem necessitatibus consectetur.', category: 'Bebidas', price: 60.00 },
    { id: 'P003', code: '42632', description: 'Debitis sit numquam voluptas omnis doloribus aut.', category: 'Limpieza', price: 60.00 },
    { id: 'P004', code: '93783', description: 'Voluptatibus ullam dolorem qui cum impedit voluptatem.', category: 'Abarrotes', price: 90.00 },
    { id: 'P005', code: '41747', description: 'Quis non saepe dolor a ut veniam.', category: 'Carnes', price: 80.00 },
];

export default function NewCreditNotePage() {
  const { toast } = useToast();
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [clientName, setClientName] = useState('');
  const [clientDoc, setClientDoc] = useState('');
  const [totalInWords, setTotalInWords] = useState('');
  const [isClient, setIsClient] = useState(false);
  const [correlative, setCorrelative] = useState(1);
  const [isConfirming, setIsConfirming] = useState(false);

  const [affectedDocType, setAffectedDocType] = useState('01'); // '01' for Factura, '03' for Boleta
  const [affectedDocSerie, setAffectedDocSerie] = useState('F001');
  const [affectedDocCorrelative, setAffectedDocCorrelative] = useState('');
  const [creditNoteSerie, setCreditNoteSerie] = useState('FC01');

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
    setItems([]);
    setDate(new Date());
    const newCorrelative = correlative + 1;
    setCorrelative(newCorrelative);
    localStorage.setItem(correlativeKey, String(newCorrelative));
  };

  useEffect(() => {
    setIsClient(true);
    setTotalInWords(numberToWords(total));
  }, [total]);

  const handleProductSelect = (product: typeof products[0]) => {
    setItems(prevItems => [
      ...prevItems,
      {
        id: product.id,
        code: product.code,
        description: product.description,
        quantity: 1,
        unitPrice: product.price,
        total: product.price,
      }
    ]);
  };
  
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
  
  const handleSearchClient = () => {
    const foundClient = clients.find(c => c.doc === clientDoc);
    if (foundClient) {
      setClientName(foundClient.name);
      toast({ title: 'Cliente encontrado', description: `Se ha cargado la información de ${foundClient.name}` });
    } else {
      setClientName('');
      toast({ variant: 'destructive', title: 'Cliente no encontrado', description: 'El RUC/DNI ingresado no está registrado.' });
    }
  };

  const handleOpenConfirmDialog = (event: React.FormEvent) => {
    event.preventDefault();
    setIsConfirming(true);
  };

  const handleSubmit = async () => {
    setIsConfirming(false);
    
    const creditNoteData = {
      tipoDoc: '07',
      serie: creditNoteSerie,
      correlativo: String(correlative).padStart(6, '0'),
      fechaEmision: format(date || new Date(), "yyyy-MM-dd'T'HH:mm:ss'-05:00'"),
      
      tipDocAfectado: affectedDocType,
      numDocAfectado: `${affectedDocSerie}-${affectedDocCorrelative}`,
      codMotivo: '07',
      desMotivo: 'DEVOLUCION POR ITEM',

      numDoc: clientDoc,
      rznSocial: clientName,
      
      mtoOperGravadas: subTotal.toFixed(2),
      mtoIGV: igv.toFixed(2),
      mtoImpVenta: total.toFixed(2),
      importeLetras: numberToWords(total),
      details: items.map(item => ({
        descripcion: item.description,
        cantidad: item.quantity,
        precio: item.unitPrice,
        tipAfeIgv: 10,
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
                          onChange={(e) => setClientName(e.target.value)}
                        />
                        <Button type="button" variant="outline" size="icon" onClick={() => setIsClientModalOpen(true)}>
                            <PlusCircle className="h-4 w-4" />
                        </Button>
                    </div>
                  </div>
                   <div className="space-y-2">
                      <Label htmlFor="client-doc">RUC/DNI</Label>
                      <div className="flex gap-2">
                        <Input 
                          id="client-doc"
                          placeholder="Número de documento"
                          value={clientDoc}
                          onChange={(e) => setClientDoc(e.target.value)} 
                        />
                        <Button type="button" variant="outline" size="icon" onClick={handleSearchClient}>
                          <Search className="h-4 w-4" />
                        </Button>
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
                            <Button type="button" className="px-3"><Search className="h-4 w-4"/></Button>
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
                </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-6 space-y-4">
                <ProductSelect onProductSelect={handleProductSelect} />
                {items.length > 0 ? (
                  <InvoiceItemsTable 
                    items={items} 
                    onItemChange={handleItemChange}
                    onItemDelete={handleItemDelete}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center border-2 border-dashed border-muted rounded-lg p-8 text-center">
                    <Archive className="h-10 w-10 text-muted-foreground" />
                    <p className="mt-4 text-muted-foreground">Aún no se han agregado productos.</p>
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

    


    
