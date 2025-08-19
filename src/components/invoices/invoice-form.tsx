
'use client';

import { useState } from "react";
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
import { ProductSelect } from "@/components/invoices/product-select";
import { InvoiceItemsTable, type InvoiceItem } from "@/components/invoices/invoice-items-table";
import { useToast } from "@/hooks/use-toast";

const clients = [
  { id: '10', type: 'RUC', doc: '20678834778', name: 'Schamberger Inc' },
  { id: '9', type: 'RUC', doc: '20857778491', name: 'Goodwin Group' },
  { id: '8', type: 'RUC', doc: '10621413901', name: 'Lindgren-Huel' },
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


interface InvoiceFormProps {
  type: 'factura' | 'boleta';
}

export function InvoiceForm({ type }: InvoiceFormProps) {
  const { toast } = useToast();
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [clientName, setClientName] = useState('');
  const [clientDoc, setClientDoc] = useState('');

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
           const quantity = typeof value === 'string' ? parseFloat(value) : value;
           const unitPrice = field === 'unitPrice' ? quantity : (typeof newItem.unitPrice === 'string' ? parseFloat(newItem.unitPrice) : newItem.unitPrice);
           const currentQuantity = field === 'quantity' ? quantity : (typeof newItem.quantity === 'string' ? parseFloat(newItem.quantity) : newItem.quantity);
          
          newItem.total = (currentQuantity || 0) * (unitPrice || 0);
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
  
  const subTotal = items.reduce((acc, item) => acc + (item.total || 0), 0);
  const igv = subTotal * 0.18;
  const total = subTotal + igv;

  const handleSubmit = async () => {
    // Usar la ruta de API interna como proxy
    const webhookUrl = '/api/send-to-n8n';
    
    const invoiceData = {
      tipoDoc: type === 'factura' ? '01' : '03',
      serie: type === 'factura' ? 'F001' : 'B001',
      correlativo: '1', // This should be dynamic
      fechaEmision: format(date || new Date(), "yyyy-MM-dd'T'HH:mm:ss'-05:00'"),
      
      numDoc: clientDoc,
      rznSocial: clientName,
      
      company: {
        ruc: 20415800369,
        razonSocial: "LUIS LOPEZ SAC",
        nombreComercial: "LUIS LOPEZ SAC",
        address: {
          direccion: "Direccion empresa",
          provincia: "LIMA",
          departamento: "LIMA",
          distrito: "LIMA",
          ubigueo: "150101"
        }
      },
      
      mtoOperGravadas: parseFloat(subTotal.toFixed(2)),
      mtoIGV: parseFloat(igv.toFixed(2)),
      mtoImpVenta: parseFloat(total.toFixed(2)),
      legends: [{ code: '1000', value: numberToWords(total) }],

      details: items.map((item, index) => ({
        codProducto: `P${(index + 1).toString().padStart(3, '0')}`,
        unidad: "NIU",
        descripcion: item.description,
        cantidad: item.quantity,
        mtoValorUnitario: parseFloat(item.unitPrice.toFixed(2)),
        mtoValorVenta: parseFloat(item.total.toFixed(2)),
        mtoBaseIgv: parseFloat(item.total.toFixed(2)),
        porcentajeIgv: 18,
        igv: parseFloat((item.total * 0.18).toFixed(2)),
        tipAfeIgv: 10, // Assuming 'Gravado' by default
        totalImpuestos: parseFloat((item.total * 0.18).toFixed(2)),
        mtoPrecioUnitario: parseFloat((item.unitPrice * 1.18).toFixed(2))
      })),
      
      formaPago: {
        moneda: "PEN",
        tipo: 'Contado'
      },
    };

    console.log("Enviando a n8n via API route:", JSON.stringify(invoiceData, null, 2));

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(invoiceData),
      });

      if (response.ok) {
        toast({
          title: "Éxito",
          description: "El comprobante ha sido enviado a n8n correctamente.",
        });
      } else {
        const errorData = await response.json();
        throw new Error(errorData.message || `Error del servidor: ${response.status}`);
      }
    } catch (error: any) {
      console.error("Error al enviar a n8n:", error);
      toast({
        variant: "destructive",
        title: "Error al enviar",
        description: `No se pudo enviar el comprobante a n8n: ${error.message}`,
      });
    }
  };


  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          {/* Client Card */}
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
                        <Button variant="outline" size="icon" onClick={() => setIsClientModalOpen(true)}>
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
                      <Button variant="outline" size="icon" onClick={handleSearchClient}>
                        <Search className="h-4 w-4" />
                      </Button>
                    </div>
                </div>
              </div>
            </CardContent>
          </Card>
          
          {/* Items Card */}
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
                  <p className="text-sm text-muted-foreground">Utilice el buscador para añadir productos a este comprobante.</p>
                </div>
              )}

            </CardContent>
          </Card>
        </div>

        {/* Invoice Details Card */}
        <div className="space-y-6">
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="space-y-2">
                <Label>Serie y Correlativo</Label>
                <div className="flex gap-2">
                  <Select defaultValue={type === 'factura' ? 'F001' : 'B001'}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                       <SelectItem value={type === 'factura' ? 'F001' : 'B001'}>{type === 'factura' ? 'F001' : 'B001'}</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input value="000001" readOnly />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="date">Fecha de Emisión</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant={"outline"}
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !date && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {date ? format(date, "PPP") : <span>Seleccionar fecha</span>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={date}
                      onSelect={setDate}
                      initialFocus
                    />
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
                <div className="space-y-2">
                  <Label>Forma de Pago</Label>
                  <Select defaultValue="Contado">
                      <SelectTrigger>
                          <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                          <SelectItem value="Contado">Contado</SelectItem>
                          <SelectItem value="Credito">Crédito</SelectItem>
                      </SelectContent>
                  </Select>
              </div>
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
                  <span className="font-bold">IMPORTE EN LETRAS:</span> {numberToWords(total)}
              </div>
            </CardContent>
          </Card>
           <Button className="w-full" size="lg" onClick={handleSubmit}>Guardar y Emitir</Button>
        </div>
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
