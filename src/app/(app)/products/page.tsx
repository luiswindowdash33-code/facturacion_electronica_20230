
'use client';

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from "@/components/ui/input";
import { ChevronDown, FilePenLine, Trash2 } from "lucide-react";

const products = [
  { id: 'P001', code: '73467', description: 'Maiores atque earum maxime rem non aperiam.', category: 'Lacteos', igv: 'Gravado - Operación Onerosa', price: 'S/ 90.00' },
  { id: 'P002', code: '28175', description: 'Doloribus enim similique quia autem necessitatibus consectetur.', category: 'Bebidas', igv: 'Gravado - Operación Onerosa', price: 'S/ 60.00' },
  { id: 'P003', code: '42632', description: 'Debitis sit numquam voluptas omnis doloribus aut.', category: 'Limpieza', igv: 'Gravado - Operación Onerosa', price: 'S/ 60.00' },
  { id: 'P004', code: '93783', description: 'Voluptatibus ullam dolorem qui cum impedit voluptatem.', category: 'Abarrotes', igv: 'Gravado - Operación Onerosa', price: 'S/ 90.00' },
  { id: 'P005', code: '41747', description: 'Quis non saepe dolor a ut veniam.', category: 'Carnes', igv: 'Gravado - Operación Onerosa', price: 'S/ 80.00' },
];

export default function ProductsPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);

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
                <BreadcrumbPage>Productos</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <div className="flex items-center justify-between mt-4">
            <h1 className="text-3xl font-bold tracking-tight">Productos</h1>
            <Button onClick={() => setIsModalOpen(true)}>Nuevo</Button>
          </div>
        </header>
        
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-6">
              <Input placeholder="Buscar" className="max-w-xs" />
              <div className="flex items-center gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline">
                      Columnas <ChevronDown className="ml-2 h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem>Código</DropdownMenuItem>
                    <DropdownMenuItem>Descripción</DropdownMenuItem>
                    <DropdownMenuItem>Categoría</DropdownMenuItem>
                    <DropdownMenuItem>Afectación IGV</DropdownMenuItem>
                    <DropdownMenuItem>Precio</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline">
                      10 <ChevronDown className="ml-2 h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem>10</DropdownMenuItem>
                    <DropdownMenuItem>20</DropdownMenuItem>
                    <DropdownMenuItem>50</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>CÓDIGO</TableHead>
                  <TableHead>DESCRIPCIÓN</TableHead>
                  <TableHead>CATEGORÍA</TableHead>
                  <TableHead>AFECTACIÓN IGV</TableHead>
                  <TableHead>PRECIO</TableHead>
                  <TableHead>ACCIONES</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell className="font-medium">{product.code}</TableCell>
                    <TableCell>{product.description}</TableCell>
                    <TableCell>{product.category}</TableCell>
                    <TableCell>{product.igv}</TableCell>
                    <TableCell>{product.price}</TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button size="icon" variant="outline">
                          <FilePenLine className="h-4 w-4" />
                        </Button>
                         <Button size="icon" variant="destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nuevo Producto</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center gap-1 text-center py-16">
            <h3 className="text-2xl font-bold tracking-tight">
                Formulario de Producto
            </h3>
            <p className="text-sm text-muted-foreground">
                Esta sección está en construcción.
            </p>
         </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
