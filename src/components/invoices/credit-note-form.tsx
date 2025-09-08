
'use client';

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Info, CalendarIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Calendar } from "../ui/calendar";
import { cn } from "@/lib/utils";
import { useState, useEffect } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";

export function CreditNoteForm() {
    const [date, setDate] = useState<Date | undefined>(new Date());
    
    return (
        <form className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
            <div className="md:col-span-2 space-y-6">
                <Card>
                    <CardContent className="p-6 space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <Label htmlFor="affected-document">Comprobante que modifica</Label>
                                <div className="flex gap-2">
                                    <Select defaultValue="F001">
                                        <SelectTrigger id="affected-serie">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="F001">F001</SelectItem>
                                            <SelectItem value="B001">B001</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <Input id="affected-correlative" placeholder="Correlativo" />
                                     <Button type="button" variant="outline" size="icon">
                                        <Search className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                            <div>
                                <Label htmlFor="client-name">Cliente</Label>
                                <Input id="client-name" readOnly placeholder="Nombre del cliente" />
                            </div>
                        </div>
                         <div className="border border-dashed rounded-lg p-4 bg-muted/40">
                            <h4 className="font-semibold mb-2">Detalle del Comprobante Original</h4>
                            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                                <p><span className="text-muted-foreground">Fecha Emisión:</span> 24/05/2024</p>
                                <p><span className="text-muted-foreground">Moneda:</span> PEN</p>
                                <p><span className="text-muted-foreground">Monto Total:</span> S/ 105.02</p>
                                <p><span className="text-muted-foreground">Forma de Pago:</span> Contado</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                 <Card>
                    <CardContent className="p-6">
                        <p className="text-center text-muted-foreground">
                            La sección para detallar los productos de la nota de crédito está en construcción.
                        </p>
                    </CardContent>
                </Card>
            </div>
            <div className="space-y-6">
                <Card>
                    <CardContent className="p-6 space-y-4">
                        <div className="space-y-2">
                            <Label>Serie y Correlativo</Label>
                            <div className="flex gap-2">
                                <Input value="FC01" readOnly />
                                <Input value="00000023" readOnly />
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
                            <Label htmlFor="motive">Motivo o Sustento</Label>
                            <Select>
                                <SelectTrigger id="motive">
                                    <SelectValue placeholder="Seleccione un motivo" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="01">Anulación de la operación</SelectItem>
                                    <SelectItem value="02">Anulación por error en el RUC</SelectItem>
                                    <SelectItem value="03">Corrección por error en la descripción</SelectItem>
                                    <SelectItem value="04">Descuento global</SelectItem>
                                    <SelectItem value="05">Descuento por ítem</SelectItem>
                                    <SelectItem value="06">Devolución total</SelectItem>
                                    <SelectItem value="07">Devolución por ítem</SelectItem>
                                    <SelectItem value="08">Bonificación</SelectItem>
                                    <SelectItem value="09">Disminución en el valor</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-6 space-y-2">
                        <div className="flex justify-between text-sm">
                            <span>Ope. Gravada:</span>
                            <span>S/ 0.00</span>
                        </div>
                        <div className="flex justify-between text-sm">
                            <span>IGV (18%):</span>
                            <span>S/ 0.00</span>
                        </div>
                        <div className="flex justify-between font-bold text-base">
                            <span>Importe Total:</span>
                            <span>S/ 0.00</span>
                        </div>
                    </CardContent>
                </Card>
                <Button type="submit" className="w-full" size="lg" disabled>
                    Emitir Nota de Crédito
                </Button>
            </div>
        </form>
    );
}

