
'use client';

import { ArrowLeft, UserPlus, Search, XCircle, ShoppingCart, FileText, Receipt, FileMinus, PlusCircle, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import { useState, useMemo, useEffect } from 'react';
import { Pagination, PaginationContent, PaginationItem, PaginationPrevious, PaginationNext } from '@/components/ui/pagination';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { ClientForm } from '@/components/clients/client-form';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { InvoiceItem } from '@/components/invoices/invoice-items-table';


// Mock data, to be replaced with real data
const mockProducts = Array(80).fill(0).map((_, i) => ({
    id: i + 1,
    name: `Producto de Catálogo ${i + 1}`,
    code: `P00${i+1}`,
    stock: Math.floor(Math.random() * 100),
    price: Math.floor(Math.random() * 50) + 10,
    imageUrl: `https://picsum.photos/seed/${i+1}/200/150`
}));

const paymentMethods = [
  { id: 'Efectivo', label: 'Efectivo' },
  { id: 'Tarjeta', label: 'Tarjeta' },
  { id: 'Yape', label: 'Yape' },
  { id: 'Plin', label: 'Plin' },
];

export default function POSPage() {
    
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;
  const [docType, setDocType] = useState<'boleta' | 'factura' | 'nota_credito'>('boleta');
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [isGenericClient, setIsGenericClient] = useState(false);
  const [payments, setPayments] = useState([{ id: 1, method: 'Efectivo', amount: '' }]);
  const [cartItems, setCartItems] = useState<InvoiceItem[]>([]);

  const paginatedProducts = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return mockProducts.slice(startIndex, startIndex + itemsPerPage);
  }, [currentPage]);

  const totalPages = Math.ceil(mockProducts.length / itemsPerPage);
  
  const addPaymentMethod = () => {
    setPayments([...payments, { id: Date.now(), method: 'Tarjeta', amount: '' }]);
  };

  const removePaymentMethod = (id: number) => {
    setPayments(payments.filter(p => p.id !== id));
  };
  
  const updatePayment = (id: number, field: 'method' | 'amount', value: string) => {
    setPayments(payments.map(p => p.id === id ? { ...p, [field]: value } : p));
  };

  const { subTotal, igv, total } = useMemo(() => {
    const currentSubTotal = cartItems.reduce((acc, item) => acc + (item.quantity * item.unitPrice), 0);
    const currentIgv = currentSubTotal * 0.18;
    const currentTotal = currentSubTotal + currentIgv;
    return { subTotal: currentSubTotal, igv: currentIgv, total: currentTotal };
  }, [cartItems]);

  const totalPaid = useMemo(() => {
    return payments.reduce((acc, payment) => {
        const amount = parseFloat(payment.amount || '0');
        return acc + (isNaN(amount) ? 0 : amount);
    }, 0);
  }, [payments]);

  const paymentStatus = useMemo(() => {
    if (cartItems.length === 0) return null;
    const difference = totalPaid - total;

    if (Math.abs(difference) < 0.01 && total > 0) {
        if (payments.length === 1 && totalPaid > total) {
            return { isComplete: true, amount: difference, text: `S/ ${difference.toFixed(2)}`, label: 'VUELTO', color: 'text-green-600' };
        }
        return { isComplete: true, amount: 0, text: `S/ 0.00`, label: 'PAGADO', color: 'text-green-600' };
    } else if (difference > 0.01) { // Overpaid
        return { isComplete: true, amount: difference, text: `S/ ${difference.toFixed(2)}`, label: 'VUELTO', color: 'text-green-600' };
    } else { // Underpaid
        return { isComplete: false, amount: -difference, text: `S/ ${(-difference).toFixed(2)}`, label: 'FALTANTE', color: 'text-red-600' };
    }
  }, [total, totalPaid, cartItems, payments]);

  const isSaleProcessable = cartItems.length > 0 && paymentStatus?.isComplete && !isGenericClient;


  return (
    <>
    <div className="grid grid-cols-1 lg:grid-cols-5 h-screen bg-slate-100 dark:bg-slate-900 text-foreground">
      {/* Columna Izquierda: Carrito y Acciones */}
      <div className="lg:col-span-2 flex flex-col p-4 gap-4">
        <header className="flex items-center justify-between bg-background p-3 rounded-lg shadow">
          <Button variant="outline" asChild>
            <Link href="/app/dashboard">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Volver al Panel
            </Link>
          </Button>
          <h1 className="text-xl font-bold">Punto de Venta</h1>
        </header>

        <Card className="flex-1 flex flex-col">
            <CardContent className="p-4 flex-1 flex flex-col">
                {/* -- Tipo de Documento -- */}
                <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                        <Button variant={docType === 'boleta' ? 'default' : 'outline'} onClick={() => setDocType('boleta')} className="h-9">
                            <Receipt className="mr-2 h-4 w-4"/> Boleta
                        </Button>
                         <Button variant={docType === 'factura' ? 'default' : 'outline'} onClick={() => setDocType('factura')} className="h-9">
                            <FileText className="mr-2 h-4 w-4"/> Factura
                        </Button>
                        <Button variant={docType === 'nota_credito' ? 'destructive' : 'outline'} onClick={() => setDocType('nota_credito')} className="h-9">
                            <FileMinus className="mr-2 h-4 w-4"/> N. Crédito
                        </Button>
                    </div>

                    {docType === 'nota_credito' ? (
                        <div className="flex gap-2">
                            <Input placeholder="Buscar doc. a afectar (ej: F001-123)" className="h-9"/>
                            <Button variant="secondary" size="icon" className="h-9 w-9"><Search className="h-4 w-4"/></Button>
                        </div>
                    ) : (
                        <Input value={docType === 'boleta' ? "B001-000123" : "F001-000456"} readOnly className="text-center font-bold text-base h-9 bg-muted/80" />
                    )}
                </div>

                {/* -- Sección Cliente -- */}
                 <div className="space-y-3 my-4">
                    <div className="flex items-center justify-between gap-4">
                        <Label>Cliente</Label>
                        {docType === 'boleta' && (
                            <div className="flex items-center space-x-2">
                                <Switch id="generic-client-switch" checked={isGenericClient} onCheckedChange={setIsGenericClient} />
                                <Label htmlFor="generic-client-switch">Cliente Varios</Label>
                            </div>
                        )}
                    </div>
                    {isGenericClient ? (
                        <div className="p-3 rounded-md bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-800">
                            <p className="font-bold">CLIENTES VARIOS</p>
                            <p className="text-sm">Documento no requerido para boletas menores a S/ 700.</p>
                        </div>
                    ) : (
                         <div className="flex items-center gap-2">
                            <Input placeholder="Buscar cliente por DNI/RUC..." className="flex-grow" disabled={isGenericClient}/>
                            <Button variant="outline" size="icon" disabled={isGenericClient}><Search className="h-4 w-4"/></Button>
                            <Button variant="secondary" size="icon" onClick={() => setIsClientModalOpen(true)} disabled={isGenericClient}><UserPlus className="h-4 w-4"/></Button>
                        </div>
                    )}
                </div>
                
                {/* -- Carrito de Compras -- */}
                <div className="flex-grow overflow-y-auto border-t pt-4">
                    <div className="space-y-3">
                    {cartItems.map(item => (
                        <div key={item.id} className="flex items-start justify-between gap-3 p-2 rounded-md hover:bg-muted">
                           <div className="flex-grow">
                                <p className="font-semibold text-sm leading-tight">{item.description}</p>
                                <p className="text-xs text-muted-foreground">S/ {item.unitPrice.toFixed(2)}</p>
                            </div>
                             <div className="flex items-center gap-2">
                                <p className="h-8 w-16 text-center flex items-center justify-center font-semibold">{item.quantity}</p>
                                <p className="font-bold w-20 text-right text-sm">S/ {(item.quantity * item.unitPrice * 1.18).toFixed(2)}</p>
                                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive">
                                    <XCircle className="h-4 w-4"/>
                                </Button>
                            </div>
                        </div>
                    ))}
                    {cartItems.length === 0 && (
                        <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground p-8">
                            <ShoppingCart className="h-12 w-12 mb-4" />
                            <p className="font-semibold">El carrito está vacío</p>
                            <p className="text-sm">Añada productos desde el catálogo de la derecha.</p>
                        </div>
                    )}
                    </div>
                </div>
                
                 {/* -- Métodos de Pago -- */}
                <div className="border-t mt-auto pt-4 space-y-3">
                    <Label className="font-semibold">Métodos de Pago</Label>
                    {payments.map((payment, index) => (
                      <div key={payment.id} className="flex gap-2 items-center">
                        <Select value={payment.method} onValueChange={(value) => updatePayment(payment.id, 'method', value)}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {paymentMethods.map(pm => <SelectItem key={pm.id} value={pm.id}>{pm.label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                        <Input 
                          type="number" 
                          placeholder="Monto" 
                          value={payment.amount}
                          onChange={(e) => updatePayment(payment.id, 'amount', e.target.value)}
                          className="w-full"
                        />
                        <Button variant="outline" size="sm" onClick={addPaymentMethod} className="h-10 px-3">
                            <Plus className="h-4 w-4" />
                            <span className="sr-only sm:not-sr-only sm:ml-1">Añadir</span>
                        </Button>
                        {index > 0 && (
                          <Button variant="ghost" size="icon" onClick={() => removePaymentMethod(payment.id)}>
                            <XCircle className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    ))}
                </div>


                {/* -- Totales y Pago -- */}
                <div className="border-t mt-4 pt-4 space-y-3">
                    <div className="flex justify-between text-lg">
                        <span>Subtotal</span>
                        <span>S/ {subTotal.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-lg">
                        <span>IGV (18%)</span>
                        <span>S/ {igv.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-2xl text-primary">
                        <span>TOTAL</span>
                        <span>S/ {total.toFixed(2)}</span>
                    </div>

                    {cartItems.length > 0 && paymentStatus && (
                     <div className={cn("flex justify-between font-bold p-2 rounded-md text-2xl lg:text-3xl", paymentStatus.color)}>
                        <span className="uppercase">{paymentStatus.label}:</span>
                        <span className="font-mono">{paymentStatus.text}</span>
                    </div>
                  )}

                     <Button className="w-full h-12 text-lg" size="lg" disabled={!isSaleProcessable}>Procesar Venta</Button>
                </div>
            </CardContent>
        </Card>
      </div>

      {/* Columna Derecha: Catálogo de Productos */}
      <div className="lg:col-span-3 p-4 flex flex-col">
        <Card className="h-full flex-1">
            <CardContent className="p-4 h-full flex flex-col">
                <Input placeholder="Buscar producto por nombre o código..." className="mb-4" />
                <div className="flex-grow overflow-y-auto">
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                        {paginatedProducts.map(product => (
                             <Card key={product.id} className="overflow-hidden group cursor-pointer hover:border-primary transition-colors flex flex-col">
                                <div className="relative w-full aspect-[4/3] bg-muted">
                                   <Image src={product.imageUrl} alt={product.name} layout="fill" objectFit="cover" />
                                </div>
                                <div className="p-2 flex-grow flex flex-col">
                                    <p className="font-bold text-xs truncate group-hover:text-primary flex-grow">{product.name}</p>
                                    <div className="flex items-center justify-between mt-1">
                                        <Badge variant={product.stock > 10 ? 'default' : 'destructive'} className={cn("text-xs px-1.5 py-0.5", product.stock > 10 && "bg-green-600 border-transparent text-white")}>
                                            {product.stock}
                                        </Badge>
                                        <p className="font-extrabold text-base">S/{product.price.toFixed(2)}</p>
                                    </div>
                                </div>
                                <Button size="sm" className="w-full rounded-t-none text-xs">Agregar</Button>
                            </Card>
                        ))}
                    </div>
                </div>
                 {totalPages > 1 && (
                    <div className="flex items-center justify-center pt-4 border-t mt-4">
                        <Pagination>
                        <PaginationContent>
                            <PaginationItem>
                            <PaginationPrevious
                                href="#"
                                onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.max(1, p - 1)); }}
                                className={currentPage === 1 ? 'pointer-events-none opacity-50' : ''}
                            />
                            </PaginationItem>
                            <PaginationItem>
                                <span className="font-semibold text-sm">Página {currentPage} de {totalPages}</span>
                            </PaginationItem>
                            <PaginationItem>
                            <PaginationNext
                                href="#"
                                onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.min(totalPages, p + 1)); }}
                                className={currentPage === totalPages ? 'pointer-events-none opacity-50' : ''}
                            />
                            </PaginationItem>
                        </PaginationContent>
                        </Pagination>
                    </div>
                )}
            </CardContent>
        </Card>
      </div>
    </div>
    <Dialog open={isClientModalOpen} onOpenChange={setIsClientModalOpen}>
        <DialogContent className="sm:max-w-[650px]">
          <DialogHeader>
            <DialogTitle>Añadir Nuevo Cliente</DialogTitle>
            <DialogDescription>
                Rellene los datos para registrar un nuevo cliente en el sistema.
            </DialogDescription>
          </DialogHeader>
          <ClientForm 
            onSave={(data) => {
              console.log('Guardando cliente:', data);
              setIsClientModalOpen(false);
            }} 
            onCancel={() => setIsClientModalOpen(false)} 
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
