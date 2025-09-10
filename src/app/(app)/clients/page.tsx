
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
import { ClientForm } from "@/components/clients/client-form";

const clients = [
  { id: '10', type: 'RUC', doc: '20678834778', name: 'Schamberger Inc', email: 'contact@schamberger.com', phone: '987654321', address: '123 Main St' },
  { id: '9', type: 'RUC', doc: '20857778491', name: 'Goodwin Group', email: 'info@goodwin.co', phone: '987654322', address: '456 Oak Ave' },
  { id: '8', type: 'RUC', doc: '10621413901', name: 'Lindgren-Huel', email: 'support@lindgren.com', phone: '987654323', address: '789 Pine Rd' },
  { id: '7', type: 'RUC', doc: '10283198931', name: 'Rohan Group', email: 'sales@rohan.net', phone: '987654324', address: '101 Maple Ln' },
  { id: '6', type: 'RUC', doc: '10236095114', name: 'Witting LLC', email: 'contact@witting.org', phone: '987654325', address: '212 Birch Blvd' },
];

export default function ClientsPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <div className="flex flex-col gap-4 py-4 md:py-8">
        <header className="px-4 md:px-0">
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink href="/dashboard">Dashboard</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Clientes</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <div className="flex items-center justify-between mt-4">
            <h1 className="text-3xl font-bold tracking-tight">Clientes</h1>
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
                    <DropdownMenuItem>Tipo Doc.</DropdownMenuItem>
                    <DropdownMenuItem>Num. Doc.</DropdownMenuItem>
                    <DropdownMenuItem>Razón Social</DropdownMenuItem>
                    <DropdownMenuItem>Correo Electrónico</DropdownMenuItem>
                    <DropdownMenuItem>Teléfono</DropdownMenuItem>
                    <DropdownMenuItem>Dirección</DropdownMenuItem>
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

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>TIPO DOC.</TableHead>
                    <TableHead>NUM. DOC.</TableHead>
                    <TableHead>RAZÓN SOCIAL</TableHead>
                    <TableHead>CORREO ELECTRÓNICO</TableHead>
                    <TableHead>TELÉFONO</TableHead>
                    <TableHead>DIRECCIÓN</TableHead>
                    <TableHead>ACCIONES</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {clients.map((client) => (
                    <TableRow key={client.id}>
                      <TableCell>{client.type}</TableCell>
                      <TableCell>{client.doc}</TableCell>
                      <TableCell className="font-medium">{client.name}</TableCell>
                      <TableCell>{client.email}</TableCell>
                      <TableCell>{client.phone}</TableCell>
                      <TableCell>{client.address}</TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button size="icon" className="bg-green-500 hover:bg-green-600">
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
            </div>
          </CardContent>
        </Card>
      </div>
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-[650px]">
          <DialogHeader>
            <DialogTitle>Cliente</DialogTitle>
          </DialogHeader>
          <ClientForm onSave={() => setIsModalOpen(false)} onCancel={() => setIsModalOpen(false)}/>
        </DialogContent>
      </Dialog>
    </>
  );
}
