
'use client';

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
import { useState } from "react";
import { ClientForm } from "../clients/client-form";
import { ProductSelect } from "./product-select";
import { InvoiceItemsTable, type InvoiceItem } from "./invoice-items-table";
import { useToast } from "@/hooks/use-toast";

interface InvoiceFormProps {
  type: 'factura' | 'boleta';
}

const clients = [
  { id: '10', type: 'RUC', doc: '20678834778', name: 'Schamberger Inc' },
  { id: '9', type: 'RUC', doc: '20857778491', name: 'Goodwin Group' },
  { id: '8', type: 'RUC', doc: '10621413901', name: 'Lindgren-Huel' },
  { id: '7', type: 'RUC', doc: '10283198931', name: 'Rohan Group' },
  { id: '6', type: 'RUC', doc: '10236095114', name: 'Witting LLC' },
  { id: '5', type: 'RUC', doc: '10985804995', name: 'Walker, Walter and Farrell' },
  { id: '4', type: 'RUC', doc: '10617625151', name: 'Hammes, Lind and Reynolds' },
];

export function InvoiceForm({ type }: InvoiceFormProps) {
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [dueDate, setDueDate] = useState<Date | undefined>();
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [clientDoc, setClientDoc] = useState('');
  const [clientName, setClientName] = useState('');
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState('Contado');

  const { toast } = useToast();

  const isFactura = type === 'factura';

  const handleSearchClient = () => {
    const foundClient = clients.find(c => c.doc === clientDoc);
    if (foundClient) {
      setClientName(foundClient.name);
    } else {
      setClientName('');
    }
  };

  const handleProductSelect = (product: { id: string; code: string; description: string; price: string; }) => {
    // El precio del producto ya incluye IGV, lo retro-calculamos.
    const priceWithIgv = parseFloat(product.price.replace('S/ ', ''));
    const unitPrice = priceWithIgv / 1.18; // Valor Unitario (sin IGV)
    
    const newItem: InvoiceItem = {
      id: product.id,
      code: product.code,
      description: product.description,
      quantity: 1,
      unitPrice: unitPrice,
      total: unitPrice, // El total inicial es por 1 unidad
    };
    setItems(prevItems => [...prevItems, newItem]);
  };

  const handleItemChange = (id: string, field: keyof InvoiceItem, value: any) => {
    setItems(prevItems => prevItems.map(item => {
      if (item.id === id) {
        const updatedItem = { ...item, [field]: value };
        if (field === 'quantity' || field === 'unitPrice') {
          updatedItem.total = updatedItem.quantity * updatedItem.unitPrice;
        }
        return updatedItem;
      }
      return item;
    }));
  };

  const handleItemDelete = (id: string) => {
    setItems(prevItems => prevItems.filter(item => item.id !== id));
  };
  
  const mtoOperGravadas = items.reduce((acc, item) => acc + item.total, 0);
  const mtoIGV = mtoOperGravadas * 0.18;
  const mtoImpVenta = mtoOperGravadas + mtoIGV;
  const totalAmountInWords = mtoImpVenta > 0 ? numberToWords(mtoImpVenta) : '';


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const formattedDetails = items.map(item => ({
      codProducto: item.code,
      unidad: "NIU",
      descripcion: item.description,
      cantidad: item.quantity,
      mtoValorUnitario: parseFloat(item.unitPrice.toFixed(2)),
      mtoValorVenta: parseFloat(item.total.toFixed(2)),
      mtoBaseIgv: parseFloat(item.total.toFixed(2)),
      porcentajeIgv: 18,
      igv: parseFloat((item.total * 0.18).toFixed(2)),
      tipAfeIgv: 10, // Gravado - Operación Onerosa
      totalImpuestos: parseFloat((item.total * 0.18).toFixed(2)),
      mtoPrecioUnitario: parseFloat((item.unitPrice * 1.18).toFixed(2))
    }));

    const invoiceData = {
      // Datos del Comprobante
      tipoDoc: isFactura ? '01' : '03',
      serie: isFactura ? 'F001' : 'B001',
      correlativo: '0005', // This should be dynamic
      
      // Datos del Cliente
      numDoc: clientDoc,
      rznSocial: clientName,
      
      // Items
      details: formattedDetails,

      // Adicionales
      formaPago: {
        tipo: paymentMethod
      },
      importeLetras: totalAmountInWords,
    };
    
    const webhookUrl = 'https://webhook.site/d4a3b8d9-2e1a-4f3b-8b9a-1b9c7d8e2a6f'; // << REEMPLAZAR

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(invoiceData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      toast({
        title: "¡Éxito!",
        description: "El comprobante ha sido enviado a n8n correctamente.",
        variant: "default",
        className: 'bg-green-500 text-white',
      });

    } catch (error) {
      console.error("Error al enviar a n8n:", error);
      toast({
        title: "Error de envío",
        description: "No se pudo enviar el comprobante a n8n. Inténtalo de nuevo.",
        variant: "destructive",
      });
    }
  };


  return (
    <>
    <form onSubmit={handleSubmit}>
      <div className="space-y-6">
        <Card>
          <CardContent className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-6">
              <div className="space-y-2">
                <Label>Tipo Comprobante</Label>
                <Input readOnly value={isFactura ? 'FACTURA' : 'BOLETA'} className="font-medium bg-gray-100" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="serie">Serie</Label>
                <Select defaultValue={isFactura ? 'F001' : 'B001'}>
                  <SelectTrigger id="serie">
                    <SelectValue placeholder="Seleccionar" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={isFactura ? 'F001' : 'B001'}>{isFactura ? 'F001' : 'B001'}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="correlativo">Correlativo</Label>
                <Input id="correlativo" placeholder="0005" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="moneda">Moneda</Label>
                <Select defaultValue="soles">
                  <SelectTrigger id="moneda">
                    <SelectValue placeholder="Seleccionar" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="soles">Soles</SelectItem>
                    <SelectItem value="dolares">Dólares</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="fecha">Fecha</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !date && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {date ? format(date, "dd/MM/yyyy") : <span>dd/mm/aaaa</span>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar mode="single" selected={date} onSelect={setDate} initialFocus />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label htmlFor="vencimiento">F. Vencimiento</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !dueDate && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {dueDate ? format(dueDate, "dd/MM/yyyy") : <span>dd/mm/aaaa</span>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar mode="single" selected={dueDate} onSelect={setDueDate} initialFocus />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label htmlFor="operacion">Tipo de operación</Label>
                <Select defaultValue="interna">
                  <SelectTrigger id="operacion">
                    <SelectValue placeholder="Seleccionar" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="interna">Venta interna</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                  <div className="space-y-2">
                      <Label htmlFor="client-doc">DNI/RUC</Label>
                      <div className="flex gap-2">
                          <Input id="client-doc" placeholder="Buscar por DNI o RUC" value={clientDoc} onChange={(e) => setClientDoc(e.target.value)} />
                          <Button type="button" size="icon" variant="outline" onClick={handleSearchClient}><Search /></Button>
                      </div>
                  </div>
                  <div className="space-y-2">
                      <Label htmlFor="client-name">Razón Social</Label>
                      <Input id="client-name" placeholder="Nombre o Razón Social" value={clientName} onChange={(e) => setClientName(e.target.value)} />
                  </div>
              </div>
              <div className="flex items-end">
                  <Button type="button" onClick={() => setIsClientModalOpen(true)} className="w-full">Nuevo Cliente</Button>
              </div>
              <div className="lg:col-span-6 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                  <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="producto">Producto</Label>
                      <ProductSelect onProductSelect={handleProductSelect}/>
                  </div>
                  <div className="flex items-end">
                      <Button type="button" className="w-full">Item Detallado</Button>
                  </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
              {items.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-4 text-center text-muted-foreground h-48 border-2 border-dashed rounded-lg">
                      <Archive className="h-12 w-12" />
                      <Button type="button" variant="outline" onClick={() => {
                          const sampleProduct = { id: 'P001', code: '73467', description: 'Maiores atque earum maxime rem non aperiam.', price: 'S/ 106.20' };
                          handleProductSelect(sampleProduct);
                      }}>
                          <PlusCircle className="mr-2 h-4 w-4" />Agregar un item
                      </Button>
                  </div>
              ) : (
                  <InvoiceItemsTable 
                      items={items} 
                      onItemChange={handleItemChange} 
                      onItemDelete={handleItemDelete} 
                  />
              )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-4">
              <Card>
                  <CardContent className="p-4 flex items-center gap-4">
                      <Label className="min-w-max">IMPORTE EN LETRAS</Label>
                      <Input readOnly value={totalAmountInWords} className="font-medium bg-gray-100" />
                  </CardContent>
              </Card>
          </div>

          <div className="space-y-4">
              <div className="flex justify-between items-center">
                  <span className="font-medium">Ope. Gravada</span>
                  <Input readOnly value={`S/ ${mtoOperGravadas.toFixed(2)}`} className="max-w-[120px] text-right" />
              </div>
              <div className="flex justify-between items-center">
                  <span className="font-medium">IGV (18%)</span>
                  <Input readOnly value={`S/ ${mtoIGV.toFixed(2)}`} className="max-w-[120px] text-right" />
              </div>
            <div className="flex justify-between items-center text-lg font-bold">
              <span>Importe Total</span>
              <Input readOnly value={`S/ ${mtoImpVenta.toFixed(2)}`} className="max-w-[120px] text-right text-lg font-bold" />
            </div>
            <div className="flex justify-between items-center">
              <span className="font-medium">Forma de Pago</span>
              <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger className="max-w-[120px]">
                      <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                      <SelectItem value="Contado">Contado</SelectItem>
                      <SelectItem value="Credito">Crédito</SelectItem>
                  </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-4">
            <Button variant="outline" type="button">Cancelar</Button>
            <Button type="submit">Guardar y Emitir</Button>
          </div>
      </div>
    </form>
     <Dialog open={isClientModalOpen} onOpenChange={setIsClientModalOpen}>
        <DialogContent className="sm:max-w-[650px]">
          <DialogHeader>
            <DialogTitle>Cliente</DialogTitle>
          </DialogHeader>
          <ClientForm onSave={() => setIsClientModalOpen(false)} onCancel={() => setIsClientModalOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
