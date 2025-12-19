
'use client';

import { ArrowLeft, UserPlus, Search, XCircle, ShoppingCart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { cn } from '@/lib/utils';

// Mock data, to be replaced with real data
const mockCartItems = [
  { id: 1, name: 'Producto de Ejemplo 1', quantity: 2, price: 10.50 },
  { id: 2, name: 'Otro Producto Más Largo para Probar el Texto', quantity: 1, price: 25.00 },
];
const mockProducts = Array(20).fill(0).map((_, i) => ({
    id: i + 1,
    name: `Producto de Catálogo ${i + 1}`,
    code: `P00${i+1}`,
    stock: Math.floor(Math.random() * 100),
    price: Math.floor(Math.random() * 50) + 10,
}));

export default function POSPage() {

  return (
    <div className="flex h-screen bg-slate-100 dark:bg-slate-900 text-foreground">
      {/* Columna Izquierda: Carrito y Acciones */}
      <div className="w-2/5 flex flex-col p-4 gap-4">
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
                {/* -- Sección Cliente -- */}
                <div className="flex items-center gap-2 mb-4">
                    <Input placeholder="Buscar cliente por DNI/RUC..." className="flex-grow"/>
                    <Button variant="outline" size="icon"><Search className="h-4 w-4"/></Button>
                    <Button variant="secondary" size="icon"><UserPlus className="h-4 w-4"/></Button>
                </div>
                 <div className="p-3 rounded-md bg-muted text-muted-foreground text-sm">
                    <p className="font-bold">CLIENTES VARIOS</p>
                    <p>87654321</p>
                </div>
                
                {/* -- Carrito de Compras -- */}
                <div className="flex-grow mt-4 overflow-y-auto border-t pt-4">
                    <div className="space-y-3">
                    {mockCartItems.map(item => (
                        <div key={item.id} className="flex items-start justify-between gap-3 p-2 rounded-md hover:bg-muted">
                           <div className="flex-grow">
                                <p className="font-semibold text-sm leading-tight">{item.name}</p>
                                <p className="text-xs text-muted-foreground">S/ {item.price.toFixed(2)}</p>
                            </div>
                             <div className="flex items-center gap-2">
                                <Input type="number" defaultValue={item.quantity} className="h-8 w-16 text-center"/>
                                <p className="font-bold w-20 text-right text-sm">S/ {(item.quantity * item.price).toFixed(2)}</p>
                                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive">
                                    <XCircle className="h-4 w-4"/>
                                </Button>
                            </div>
                        </div>
                    ))}
                    {mockCartItems.length === 0 && (
                        <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground p-8">
                            <ShoppingCart className="h-12 w-12 mb-4" />
                            <p className="font-semibold">El carrito está vacío</p>
                            <p className="text-sm">Añada productos desde el catálogo de la derecha.</p>
                        </div>
                    )}
                    </div>
                </div>

                {/* -- Totales y Pago -- */}
                <div className="border-t mt-auto pt-4 space-y-3">
                    <div className="flex justify-between text-lg">
                        <span>Subtotal</span>
                        <span>S/ 40.00</span>
                    </div>
                    <div className="flex justify-between text-lg">
                        <span>IGV (18%)</span>
                        <span>S/ 7.20</span>
                    </div>
                    <div className="flex justify-between font-bold text-2xl text-primary">
                        <span>TOTAL</span>
                        <span>S/ 47.20</span>
                    </div>
                     <Button className="w-full h-12 text-lg" size="lg">Procesar Pago</Button>
                </div>
            </CardContent>
        </Card>
      </div>

      {/* Columna Derecha: Catálogo de Productos */}
      <div className="w-3/5 p-4">
        <Card className="h-full">
            <CardContent className="p-4 h-full flex flex-col">
                <Input placeholder="Buscar producto por nombre o código..." className="mb-4" />
                <div className="flex-grow overflow-y-auto">
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                        {mockProducts.map(product => (
                             <Card key={product.id} className="overflow-hidden group cursor-pointer hover:border-primary transition-colors">
                                <div className="p-3">
                                    <p className="font-bold text-sm truncate group-hover:text-primary">{product.name}</p>
                                    <p className="text-xs text-muted-foreground">{product.code}</p>
                                    <div className="flex items-end justify-between mt-2">
                                        <Badge variant={product.stock > 10 ? 'default' : 'destructive'} className={cn(product.stock > 10 && "bg-green-600")}>
                                            Stock: {product.stock}
                                        </Badge>
                                        <p className="font-extrabold text-lg">S/{product.price.toFixed(2)}</p>
                                    </div>
                                </div>
                                <Button className="w-full rounded-t-none">Agregar</Button>
                            </Card>
                        ))}
                    </div>
                </div>
            </CardContent>
        </Card>
      </div>
    </div>
  );
}
