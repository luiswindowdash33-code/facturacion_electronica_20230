
'use client';

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { Archive, PlusCircle, Search, CheckCircle, Info, CalendarIcon } from "lucide-react";
import { cn, numberToWords } from "@/lib/utils";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ClientForm } from "@/components/clients/client-form";
import { ProductSelect } from "@/components/invoices/product-select";
import { InvoiceItemsTable, type InvoiceItem } from "@/components/invoices/invoice-items-table";
import { useToast } from "@/hooks/use-toast";
import { clients, branchData } from "@/lib/data";
import { Badge } from "../ui/badge";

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

interface ApiResponse {
    sunatResponse?: {
        success: boolean;
        cdrResponse?: {
            code: string;
            description: string;
        }
    };
    success?: boolean;
    cdrResponse?: {
      code: string;
      description: string;
    };
}

export function InvoiceForm({ type }: InvoiceFormProps) {
  const { toast } = useToast();
  const [date, setDate] = useState<Date | undefined>(undefined);
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [isConfirmationModalOpen, setIsConfirmationModalOpen] = useState(false);
  const [confirmationData, setConfirmationData] = useState<any>(null);
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [clientName, setClientName] = useState('');
  const [clientDoc, setClientDoc] = useState('');
  const [totalInWords, setTotalInWords] = useState('');
  const [isClient, setIsClient] = useState(false);
  const [correlative, setCorrelative] = useState(1);
  const [clientDocType, setClientDocType] = useState(type === 'factura' ? '6' : '1');
  const [isLoading, setIsLoading] = useState(false);
  const [formaPago, setFormaPago] = useState('Contado');

   useEffect(() => {
    setDate(new Date());
  }, []);

  const subTotal = items.reduce((acc, item) => acc + (item.total || 0), 0);
  const igv = subTotal * 0.18;
  const total = subTotal + igv;
  
  const correlativeKey = `correlative_${type}`;
  const serie = type === 'factura' ? 'F001' : 'B001';

  const resetForm = () => {
    setClientName('');
    setClientDoc('');
    setItems([]);
    setDate(new Date());
    setFormaPago('Contado');
    const newCorrelative = correlative + 1;
    setCorrelative(newCorrelative);
    localStorage.setItem(correlativeKey, String(newCorrelative));
  };


  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedCorrelative = localStorage.getItem(correlativeKey);
      if (savedCorrelative) {
        setCorrelative(parseInt(savedCorrelative, 10));
      } else {
        setCorrelative(1);
      }
    }
  }, [type, correlativeKey]);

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
        unitPrice: parseFloat(String(product.price)), // valor unitario sin igv
        total: parseFloat(String(product.price)), // valor total sin igv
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
      setClientDocType(foundClient.type === 'RUC' ? '6' : '1');
      toast({ title: 'Cliente encontrado', description: `Se ha cargado la información de ${foundClient.name}` });
    } else {
      setClientName('');
      toast({ variant: 'destructive', title: 'Cliente no encontrado', description: 'El RUC/DNI ingresado no está registrado.' });
    }
  };
  
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsLoading(true);

    const activeBranchId = localStorage.getItem('activeBranchId') || 'principal';
    const companyData = branchData[activeBranchId];

    const formattedDate = date ? new Date(date).toISOString() : new Date().toISOString();
    const estadoPago = formaPago === 'Contado' ? 'Pagado' : 'Pendiente';

    const invoiceData = {
      ublVersion: "2.1",
      fecVencimiento: formattedDate,
      tipoOperacion: "0101",
      tipoDoc: type === 'factura' ? "01" : "03",
      serie,
      correlativo: String(correlative),
      fechaEmision: formattedDate,
      formaPago: {
        moneda: "PEN",
        tipo: formaPago,
      },
      estado_pago: estadoPago,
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
          ubigueo: "150101",
        },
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
      valorVenta: subTotal,
      subTotal: total,
      mtoImpVenta: total,
      details: items.map(item => {
        const itemIgv = item.total * 0.18;
        const precioUnitarioConIgv = item.unitPrice * 1.18
        return {
          codProducto: item.code,
          unidad: "NIU", 
          descripcion: item.description,
          cantidad: item.quantity,
          mtoValorUnitario: item.unitPrice,
          mtoValorVenta: item.total,
          mtoBaseIgv: item.total,
          porcentajeIgv: 18,
          igv: itemIgv,
          tipAfeIgv: 10,
          totalImpuestos: itemIgv,
          mtoPrecioUnitario: precioUnitarioConIgv,
        };
      }),
      legends: [
        {
          code: "1000",
          value: totalInWords,
        },
      ],
    };
    
    const API_URL = "http://localhost:5678/webhook-test/dd77704d-bcb1-4e23-84d1-11fd702b8392";

    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(invoiceData),
        });

        if (response.ok) {
            const result: ApiResponse = await response.json();
            const documentNumber = `${serie}-${String(correlative).padStart(6, '0')}`;
            
            const isAccepted = result.sunatResponse?.success ?? result.success ?? false;
            const cdrResponse = result.sunatResponse?.cdrResponse ?? result.cdrResponse;

            setConfirmationData({
                documentNumber,
                documentType: type === 'factura' ? 'Factura' : 'Boleta',
                isAccepted: isAccepted,
                statusCode: cdrResponse?.code,
                description: cdrResponse?.description,
            });
            setIsConfirmationModalOpen(true);
        } else {
            const responseBody = await response.text();
            console.error("Error desde la API:", response.status, responseBody);
            toast({
                variant: "destructive",
                title: `Error al enviar (${response.status})`,
                description: `Respuesta: ${responseBody || 'Sin detalles.'}`,
            });
        }
    } catch (error) {
       console.error("Error de red o fetch:", error);
       toast({
        variant: "destructive",
        title: "Error de conexión",
        description: "No se pudo conectar con el servidor.",
      });
    } finally {
        setIsLoading(false);
    }
  };
  
  const handleCloseConfirmationModal = () => {
    setIsConfirmationModalOpen(false);
    resetForm();
    setConfirmationData(null);
  };
  
  const buttonText = type === 'factura' ? 'Emitir Factura' : 'Emitir Boleta';

  return (
    <>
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

        <div className="space-y-6">
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="space-y-2">
                <Label>Serie y Correlativo</Label>
                <div className="flex gap-2">
                  <Input value={serie} readOnly />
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
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !date && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {date ? format(date, "PPP", { locale: es }) : <span>Seleccionar fecha</span>}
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
                  <Select value={formaPago} onValueChange={setFormaPago}>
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
           <Button type="submit" className="w-full" size="lg" disabled={items.length === 0 || !clientDoc || isLoading}>
             {isLoading ? 'Enviando...' : buttonText}
           </Button>
        </div>
      </form>
      
      <Dialog open={isClientModalOpen} onOpenChange={setIsClientModalOpen}>
        <DialogContent className="sm:max-w-[650px]">
          <DialogHeader>
            <DialogTitle>Cliente</DialogTitle>
          </DialogHeader>
          <ClientForm onSave={() => setIsClientModalOpen(false)} onCancel={() => setIsClientModalOpen(false)}/>
        </DialogContent>
      </Dialog>
      
      {confirmationData && (
        <Dialog open={isConfirmationModalOpen} onOpenChange={handleCloseConfirmationModal}>
            <DialogContent className="sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
                <DialogHeader className="items-center text-center">
                    <div className="rounded-full bg-blue-100 p-3">
                       <Info className="h-8 w-8 text-blue-500" />
                    </div>
                    <DialogTitle className="text-xl">Detalle de la {confirmationData.documentType}</DialogTitle>
                </DialogHeader>
                <div className="p-4 space-y-4">
                    <div className="flex justify-between items-center text-lg">
                        <span className="font-medium">{confirmationData.documentType}</span>
                        <Badge variant="secondary">{confirmationData.documentNumber}</Badge>
                    </div>

                    <div className="flex items-center gap-2 text-green-600">
                        <CheckCircle className="h-5 w-5" />
                        <span className="font-medium">Enviado a SUNAT</span>
                    </div>

                    <div className="flex justify-between items-center">
                        <span className="text-muted-foreground">Estado:</span>
                        <Badge variant={confirmationData.isAccepted ? 'default' : 'destructive'} className={confirmationData.isAccepted ? 'bg-blue-600' : ''}>
                           {confirmationData.isAccepted ? 'ACEPTADO' : 'RECHAZADO'}
                        </Badge>
                    </div>

                    <div className="flex justify-between items-center">
                        <span className="text-muted-foreground">Código:</span>
                        <span className="font-medium">{confirmationData.statusCode || 'N/A'}</span>
                    </div>

                    <p className="text-center text-muted-foreground pt-2">
                        {confirmationData.description || `La ${confirmationData.documentType} número ${confirmationData.documentNumber} ha sido ${confirmationData.isAccepted ? 'aceptada' : 'rechazada'}.`}
                    </p>
                </div>
                <DialogFooter>
                    <Button onClick={handleCloseConfirmationModal} className="w-full">OK</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
      )}
    </>
  );
}

    