
'use client';

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Info, CalendarIcon, Archive } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Calendar } from "../ui/calendar";
import { cn } from "@/lib/utils";
import { useState, useEffect } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";

export function CreditNoteForm() {
    const [date, setDate] = useState<Date | undefined>(new Date());
    const [affectedDocType, setAffectedDocType] = useState('factura');
    const [creditNoteSerie, setCreditNoteSerie] = useState('FC01');

    useEffect(() => {
        if (affectedDocType === 'factura') {
            setCreditNoteSerie('FC01');
        } else {
            setCreditNoteSerie('BC01');
        }
    }, [affectedDocType]);
    
    return (
        <form className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
            <div className="md:col-span-2 space-y-6">
                <Card>
                    <CardContent className="p-6 space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                             <div>
                                <Label htmlFor="client-name">Cliente</Label>
                                <Input id="client-name" readOnly placeholder="Nombre o Razón Social" className="bg-muted/50"/>
                            </div>
                             <div>
                                <Label htmlFor="client-doc">RUC/DNI</Label>
                                <Input id="client-doc" readOnly placeholder="Número de documento" className="bg-muted/50"/>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="p-6 space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                            <div className="space-y-2 md:col-span-1">
                                <Label htmlFor="affected-doc-type">Tipo Doc.</Label>
                                <Select value={affectedDocType} onValueChange={setAffectedDocType}>
                                    <SelectTrigger id="affected-doc-type">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="factura">Factura</SelectItem>
                                        <SelectItem value="boleta">Boleta</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2 md:col-span-2">
                                <Label htmlFor="affected-document">Serie y Correlativo</Label>
                                <div className="flex gap-2">
                                    <Input id="affected-serie" placeholder="F001" />
                                    <Input id="affected-correlative" placeholder="Correlativo" />
                                    <Button type="button" variant="outline" size="icon" className="bg-primary hover:bg-primary/90 text-primary-foreground flex-shrink-0">
                                        <Search className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                             <div className="space-y-2 md:col-span-2">
                                <Label htmlFor="motive">Motivo</Label>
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
                        </div>
                    </CardContent>
                </Card>


                 <Card>
                    <CardContent className="p-6 flex flex-col items-center justify-center text-center h-48 border-2 border-dashed rounded-lg">
                       <Archive className="h-10 w-10 text-muted-foreground mb-4" />
                       <p className="text-muted-foreground">Busque un comprobante para cargar sus productos.</p>
                    </CardContent>
                </Card>
            </div>
            <div className="space-y-6">
                <Card>
                    <CardContent className="p-6 space-y-4">
                        <div className="space-y-2">
                            <Label>Serie y Correlativo</Label>
                            <div className="flex gap-2">
                                <Input value={creditNoteSerie} readOnly className="bg-muted/50" />
                                <Input value="00000023" readOnly className="bg-muted/50" />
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
                                        "w-full justify-start text-left font-normal bg-muted/50",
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
                            <Label htmlFor="currency">Moneda</Label>
                            <Select defaultValue="PEN">
                                <SelectTrigger id="currency" className="bg-muted/50">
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
                    <CardContent className="p-6 space-y-2">
                        <div className="flex justify-between text-sm">
                            <span>Ope. Gravada:</span>
                            <span>S/ 0.00</span>
                        </div>
                        <div className="flex justify-between text-sm">
                            <span>IGV (18%):</span>
                            <span>S/ 0.00</span>
                        </div>
                         <div className="border-t my-2"></div>
                        <div className="flex justify-between font-bold text-base">
                            <span>Importe Total:</span>
                            <span>S/ 0.00</span>
                        </div>
                        <p className="text-xs text-muted-foreground text-center pt-2">SON: CERO CON 00/100 SOLES</p>
                    </CardContent>
                </Card>
                <Button type="submit" className="w-full" size="lg" disabled>
                    Emitir Nota de Crédito
                </Button>
            </div>
        </form>
    );
}
