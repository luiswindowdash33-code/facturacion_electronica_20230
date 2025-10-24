'use client';

import * as React from 'react';
import { useEffect, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Printer } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import QRCode from 'qrcode';
import Image from 'next/image';
import { cn } from '@/lib/utils';

interface InvoiceDialogProps {
  isOpen: boolean;
  onClose: () => void;
  xmlBase64: string | null;
}

interface ParsedData {
  company: {
    nombreComercial: string;
    razonSocial: string;
    ruc: string;
    direccion: string;
    distrito: string;
    provincia: string;
    departamento: string;
    logoBase64: string | null;
  };
  invoice: {
    serieCorrelativo: string;
    fechaEmision: string;
    horaEmision: string;
    fechaVencimiento: string;
    tipoMoneda: string;
    tipoDoc: string;
    tipoDocCod: string;
    digestValue: string;
    docAfectado?: string;
    ruc: string;
  };
  client: {
    numDoc: string;
    rznSocial: string;
    direccion: string;
  };
  items: {
      quantity: number;
      unit: string;
      code: string;
      description: string;
      vvu: number;
      pu: number;
      subtotal: number;
      total: number;
  }[];
  totals: {
    gravada: number;
    igv: number;
    total: number;
    leyenda: string;
  };
  payment: {
    formaPago: string;
    guiaRemision: string | null;
  };
  qrData: string;
  sunatResolution: string;
}

export function InvoiceDialog({ isOpen, onClose, xmlBase64 }: InvoiceDialogProps) {
  const { toast } = useToast();
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  const [loading, setLoading] = useState(true);
  const invoiceRef = useRef<HTMLDivElement>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const parseXml = async () => {
      setLoading(true);
      setParsedData(null);
      
      if (!xmlBase64) {
        toast({
          variant: 'destructive',
          title: 'Error de Impresión',
          description: 'El XML del comprobante es inválido o no está disponible.',
        });
        setLoading(false);
        return;
      }

      try {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlBase64, "application/xml");
        
        const errorNode = xmlDoc.querySelector('parsererror');
        if (errorNode) {
            throw new Error(`El formato del XML es inválido: ${errorNode.textContent}`);
        }
        
        const getTagValue = (context: Element | Document | null, tag: string): string => {
            if (!context) return '';
            const tags = tag.split('/');
            let currentElement: Element | Document | null = context;
            for (const tagName of tags) {
                if (!currentElement) return '';
                const parts = tagName.split('[');
                if (parts.length > 1) {
                    const realTagName = parts[0];
                    const index = parseInt(parts[1].replace(']', ''), 10) - 1;
                    const elements = (currentElement as Element).getElementsByTagName(realTagName);
                    currentElement = elements[index] || null;
                } else {
                    currentElement = (currentElement as Element).getElementsByTagName(tagName)[0] || null;
                }
            }
            return currentElement?.textContent?.trim() || '';
        };

        const getAttributeValue = (element: Element | null, attributeName: string): string => element?.getAttribute(attributeName) || '';

        const getAllTagValues = (context: Element | Document | null, tag: string): Element[] => {
            if (!context) return [];
            return Array.from((context as Element).getElementsByTagName(tag));
        };
        
        const isCreditNote = xmlDoc.getElementsByTagName('CreditNote').length > 0;
        const docNode = isCreditNote ? xmlDoc.getElementsByTagName('CreditNote')[0] : xmlDoc.getElementsByTagName('Invoice')[0];
        if (!docNode) throw new Error("No se pudo encontrar el nodo 'Invoice' o 'CreditNote'.");
        
        const tipoDocCod = getTagValue(docNode, isCreditNote ? 'cbc:CreditNoteTypeCode' : 'cbc:InvoiceTypeCode');
        let tipoDocString = 'COMPROBANTE ELECTRÓNICO';
        if (isCreditNote) tipoDocString = 'NOTA DE CRÉDITO ELECTRÓNICA';
        else if (tipoDocCod === '01') tipoDocString = 'FACTURA ELECTRÓNICA';
        else if (tipoDocCod === '03') tipoDocString = 'BOLETA DE VENTA ELECTRÓNICA';

        const supplierParty = docNode.getElementsByTagName('cac:AccountingSupplierParty')[0];
        const customerParty = docNode.getElementsByTagName('cac:AccountingCustomerParty')[0];
        const itemNodes = getAllTagValues(docNode, isCreditNote ? 'cac:CreditNoteLine' : 'cac:InvoiceLine');


        const items = itemNodes.map(item => {
            const vvu = parseFloat(getTagValue(item, 'cac:Price/cbc:PriceAmount') || '0');
            const pu = parseFloat(getTagValue(item, 'cac:PricingReference/cac:AlternativeConditionPrice/cbc:PriceAmount') || '0');
            const quantity = parseFloat(getTagValue(item, isCreditNote ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity') || '0');
            const subtotal = parseFloat(getTagValue(item, 'cbc:LineExtensionAmount') || '0');
            const total = pu * quantity;
            
            return {
              quantity: quantity,
              unit: getAttributeValue(item.getElementsByTagName(isCreditNote ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity')[0], 'unitCode'),
              code: getTagValue(item, 'cac:Item/cac:SellersItemIdentification/cbc:ID'),
              description: getTagValue(item, 'cac:Item/cbc:Description'),
              vvu: vvu,
              pu: pu,
              subtotal: subtotal,
              total: total,
            };
        });
        
        const serieCorrelativo = getTagValue(docNode, 'cbc:ID');
        const companyRuc = getTagValue(supplierParty, 'cac:Party/cac:PartyIdentification/cbc:ID');
        const clientNumDoc = getTagValue(customerParty, 'cac:Party/cac:PartyIdentification/cbc:ID');
        const clientTipoDocCod = getAttributeValue(customerParty.getElementsByTagName('cac:PartyIdentification')[0].getElementsByTagName('cbc:ID')[0], 'schemeID');
        
        const issueDate = getTagValue(docNode, 'cbc:IssueDate');
        const issueTime = getTagValue(docNode, 'cbc:IssueTime');
        
        const digestValue = getTagValue(docNode.querySelector('ds\\:DigestValue, DigestValue'), 'ds:DigestValue');
        
        const totalGravada = parseFloat(getTagValue(docNode.getElementsByTagName('cac:LegalMonetaryTotal')[0], 'cbc:LineExtensionAmount') || '0');
        const totalIgv = parseFloat(getTagValue(docNode.getElementsByTagName('cac:TaxTotal')[0], 'cbc:TaxAmount') || '0');
        const totalVenta = parseFloat(getTagValue(docNode.getElementsByTagName('cac:LegalMonetaryTotal')[0], 'cbc:PayableAmount') || '0');

        const leyendaNode = Array.from(docNode.getElementsByTagName('cbc:Note')).find(node => getAttributeValue(node, 'languageLocaleID') === '1000');
        const leyenda = leyendaNode?.textContent?.trim() || '';

        const [serie, numero] = (serieCorrelativo || '').split('-');
        const qrData = `${companyRuc}|${tipoDocCod}|${serie}|${numero}|${totalIgv.toFixed(2)}|${totalVenta.toFixed(2)}|${issueDate}|${clientTipoDocCod}|${clientNumDoc}|${digestValue}`;
        
        const logoBinaryObject = docNode.querySelector("cac\\:AdditionalDocumentReference cbc\\:ID ~ cac\\:Attachment cbc\\:EmbeddedDocumentBinaryObject, AdditionalDocumentReference > Attachment > EmbeddedDocumentBinaryObject");
        let logoBase64 = null;
        if (logoBinaryObject) {
            const mimeCode = logoBinaryObject.getAttribute('mimeCode');
            const base64Content = logoBinaryObject.textContent?.trim();
            if (mimeCode && base64Content) {
                logoBase64 = `data:${mimeCode};base64,${base64Content}`;
            }
        }
        
        const guiaRemisionNode = Array.from(docNode.getElementsByTagName('cac:DespatchDocumentReference')).find(node => getTagValue(node, 'cbc:DocumentTypeCode') === '09');
        const guiaRemision = guiaRemisionNode ? getTagValue(guiaRemisionNode, 'cbc:ID') : null;

        const data: ParsedData = {
          company: {
            ruc: companyRuc,
            razonSocial: getTagValue(supplierParty, 'cac:Party/cac:PartyLegalEntity/cbc:RegistrationName'),
            nombreComercial: getTagValue(supplierParty, 'cac:Party/cac:PartyName/cbc:Name'),
            direccion: getTagValue(supplierParty, 'cac:Party/cac:PartyLegalEntity/cac:RegistrationAddress/cac:AddressLine/cbc:Line'),
            distrito: getTagValue(supplierParty, 'cac:Party/cac:PartyLegalEntity/cac:RegistrationAddress/cbc:District'),
            provincia: getTagValue(supplierParty, 'cac:Party/cac:PartyLegalEntity/cac:RegistrationAddress/cbc:CountrySubentity'),
            departamento: getTagValue(supplierParty, 'cac:Party/cac:PartyLegalEntity/cac:RegistrationAddress/cbc:CityName'),
            logoBase64: logoBase64,
          },
          invoice: {
            serieCorrelativo: serieCorrelativo,
            fechaEmision: issueDate,
            horaEmision: issueTime,
            fechaVencimiento: getTagValue(docNode, 'cbc:DueDate') || issueDate,
            tipoMoneda: getTagValue(docNode, 'cbc:DocumentCurrencyCode'),
            tipoDoc: tipoDocString,
            tipoDocCod: tipoDocCod,
            digestValue: digestValue,
            docAfectado: isCreditNote ? getTagValue(docNode.getElementsByTagName('cac:DiscrepancyResponse')[0], 'cbc:ReferenceID') : undefined,
            ruc: companyRuc,
          },
          client: {
            numDoc: clientNumDoc,
            rznSocial: getTagValue(customerParty, 'cac:Party/cac:PartyLegalEntity/cbc:RegistrationName'),
            direccion: getTagValue(customerParty, 'cac:Party/cac:PartyLegalEntity/cac:RegistrationAddress/cac:AddressLine/cbc:Line'),
          },
          items: items,
          totals: {
            gravada: totalGravada,
            igv: totalIgv,
            total: totalVenta,
            leyenda: leyenda,
          },
          payment: {
            formaPago: getTagValue(docNode, 'cac:PaymentTerms/cbc:PaymentMeansID'),
            guiaRemision: guiaRemision,
          },
          qrData: qrData,
          sunatResolution: "Autorizado mediante Resolución de Intendencia N° 034-005-0005244/SUNAT"
        };
        
        setParsedData(data);
        
        setTimeout(() => {
          if (qrCanvasRef.current && data.qrData) {
            QRCode.toCanvas(qrCanvasRef.current, data.qrData, { width: 90, margin: 1, errorCorrectionLevel: 'H' }, (error) => {
              if (error) console.error("Error al generar QR:", error);
            });
          }
        }, 0);

      } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error de Impresión', description: `No se pudo procesar el XML: ${error.message}` });
        setParsedData(null);
      } finally {
        setLoading(false);
      }
    };

    if (isOpen) {
      parseXml();
    }
  }, [isOpen, xmlBase64, toast]);

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (printWindow && invoiceRef.current) {
        let qrImgHtml = '';
        if (qrCanvasRef.current && qrCanvasRef.current.toDataURL() !== 'data:,') {
            qrImgHtml = `<img src="${qrCanvasRef.current.toDataURL('image/png')}" style="width: 90px; height: 90px;" />`;
        }

        const invoiceHtml = invoiceRef.current.innerHTML.replace(/<canvas.*?><\/canvas>/, qrImgHtml);

        printWindow.document.write(`
            <html>
                <head>
                    <title>Imprimir Comprobante</title>
                    <script src="https://cdn.tailwindcss.com"></script>
                    <style> 
                        @page { size: A4; margin: 0; } 
                        body { margin: 1cm; font-size: 10px; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; } 
                        .print-color-adjust-exact { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                    </style>
                </head>
                <body>
                    ${invoiceHtml}
                </body>
            </html>
        `);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
          printWindow.print();
          printWindow.close();
        }, 500);
    }
  };

  const formatCurrency = (value: number) => {
    if (isNaN(value)) return 'S/ 0.00';
    return `S/ ${value.toFixed(2)}`;
  };
  
  const formatDate = (dateString: string) => {
      if(!dateString) return 'N/A';
      try {
        const date = new Date(dateString + 'T05:00:00Z'); // Assume UTC date from XML
        return new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
      } catch { return dateString; }
  };
  
  const renderContent = () => {
    if (loading) return <div className="flex justify-center items-center h-64"><Loader2 className="h-8 w-8 animate-spin" /></div>;
    if (!parsedData) return <div className="text-center h-64 flex items-center justify-center"><p>No se pudo cargar la información.</p></div>;
    
    const { company, invoice, client, items, totals, payment, sunatResolution } = parsedData;

    return (
        <div ref={invoiceRef} className="p-4 bg-white text-black text-[10px] leading-tight" style={{ fontFamily: 'Arial, sans-serif' }}>
            <div className="grid grid-cols-12 gap-4">
                {/* Columna Izquierda: Logo y Datos del Emisor */}
                <div className="col-span-8 flex gap-4">
                    <div className="w-1/3 flex items-center justify-center">
                         {company.logoBase64 ? (
                            <div className="relative w-full h-full min-h-[80px]">
                               <Image src={company.logoBase64} alt="Logo" layout="fill" objectFit="contain" />
                            </div>
                        ) : (
                            <div className="w-full h-full flex items-center justify-center p-2"><p className="text-center text-lg font-bold text-gray-400">LOGO</p></div>
                        )}
                    </div>
                    <div className="w-2/3 flex flex-col justify-center text-[9px]">
                        <p className="font-bold text-lg">{company.nombreComercial}</p>
                        <p>{company.direccion}</p>
                        <p>{company.distrito} - {company.provincia} - {company.departamento}</p>
                    </div>
                </div>
                
                {/* Columna Derecha: RUC y Datos de Factura */}
                 <div className="col-span-4 border border-gray-400 p-2 text-center flex flex-col justify-center">
                    <p className="font-bold text-lg">R.U.C. N° {invoice.ruc}</p>
                    <p className="font-bold text-xl">{invoice.tipoDoc}</p>
                    <p className="font-bold text-2xl">{invoice.serieCorrelativo}</p>
                </div>
            </div>

             <div className="grid grid-cols-2 gap-4 mt-4">
                <div className="border border-gray-400 text-xs">
                    <div className="font-bold bg-gray-200 p-1 print-color-adjust-exact">DATOS DEL CLIENTE</div>
                    <div className="p-2 grid grid-cols-[auto,1fr] gap-x-2">
                        <span className="font-bold">Razón Social:</span><span>{client.rznSocial}</span>
                        <span className="font-bold">RUC:</span><span>{client.numDoc}</span>
                        <span className="font-bold">Dirección:</span><span>{client.direccion || '-'}</span>
                    </div>
                </div>
                <div className="border border-gray-400 text-xs">
                     <div className="font-bold bg-gray-200 p-1 print-color-adjust-exact">INFORMACIÓN DE LA FACTURA</div>
                     <div className="p-2 grid grid-cols-[auto,1fr] gap-x-2">
                        <span className="font-bold">Fecha Emisión:</span><span>{formatDate(invoice.fechaEmision)}</span>
                        <span className="font-bold">Fecha Vencimiento:</span><span>{formatDate(invoice.fechaVencimiento)}</span>
                        <span className="font-bold">Tipo Moneda:</span><span>SOLES</span>
                     </div>
                </div>
            </div>

             <div className="mt-12"></div>

            <table className="w-full border-collapse border border-gray-400 text-[9px]">
                <thead className="bg-gray-200 font-bold print-color-adjust-exact">
                    <tr>
                        <th className="border border-gray-400 p-1 text-center w-[8%]">CANT.</th>
                        <th className="border border-gray-400 p-1 text-center w-[8%]">UM</th>
                        <th className="border border-gray-400 p-1 text-center w-[10%]">CÓD.</th>
                        <th className="border border-gray-400 p-1 text-left">DESCRIPCIÓN</th>
                        <th className="border border-gray-400 p-1 text-right w-[12%]">V/U</th>
                        <th className="border border-gray-400 p-1 text-right w-[12%]">P/U</th>
                        <th className="border border-gray-400 p-1 text-right w-[12%]">SUBTOTAL</th>
                        <th className="border border-gray-400 p-1 text-right w-[12%]">TOTAL</th>
                    </tr>
                </thead>
                <tbody>
                    {items.map((item, i) => (
                        <tr key={i}>
                            <td className="border border-gray-400 p-1 text-center">{item.quantity.toFixed(2)}</td>
                            <td className="border border-gray-400 p-1 text-center">{item.unit}</td>
                            <td className="border border-gray-400 p-1 text-center">{item.code}</td>
                            <td className="border border-gray-400 p-1">{item.description}</td>
                            <td className="border border-gray-400 p-1 text-right">{formatCurrency(item.vvu)}</td>
                            <td className="border border-gray-400 p-1 text-right">{formatCurrency(item.pu)}</td>
                            <td className="border border-gray-400 p-1 text-right">{formatCurrency(item.subtotal)}</td>
                            <td className="border border-gray-400 p-1 text-right">{formatCurrency(item.total)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>

            <div className="mt-12"></div>

             <div className="grid grid-cols-2 gap-4 items-start">
                <div className="border border-gray-400 text-xs">
                    <div className="font-bold bg-gray-200 p-1 print-color-adjust-exact">INFORMACIÓN ADICIONAL</div>
                    <div className="p-2 space-y-2">
                        <div className="grid grid-cols-[auto,1fr] gap-x-2">
                            <p className="font-bold">Forma de Pago:</p><p>{payment.formaPago}</p>
                            {payment.guiaRemision && <><p className="font-bold">Guía Remisión:</p><p>{payment.guiaRemision}</p></>}
                        </div>
                        <div className="border-t border-gray-400 my-1"></div>
                        <p><span className="font-bold">IMPORTE EN LETRAS:</span> {totals.leyenda}</p>
                    </div>
                </div>
                <div className="border border-gray-400 text-xs">
                    <div className="font-bold bg-gray-200 p-1 print-color-adjust-exact">INFORMACIÓN DE PAGO</div>
                    <div className="p-2 grid grid-cols-[1fr,auto] gap-x-4">
                        <p>Gravada:</p><p className="text-right">{formatCurrency(totals.gravada)}</p>
                        <p>IGV 18.00%:</p><p className="text-right">{formatCurrency(totals.igv)}</p>
                        <div className="col-span-2 border-t border-black my-1"></div>
                        <p className="font-bold text-sm">TOTAL:</p><p className="font-bold text-sm text-right">{formatCurrency(totals.total)}</p>
                    </div>
                </div>
            </div>
            
            <div className="mt-4 border-t border-gray-400 pt-2 flex items-center gap-4">
                <div className="border border-gray-400 p-2 flex-1 text-[8px] text-center">
                    <p>Representación Impresa de la {invoice.tipoDoc.toUpperCase()}. El usuario puede consultar su validez en SUNAT Virtual: www.sunat.gob.pe.</p>
                    <p>en Operaciones sin Clave SOL / Consulta de validez del CPE.</p>
                </div>
                <div className="flex-shrink-0">
                    <canvas ref={qrCanvasRef} />
                </div>
            </div>

        </div>
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl p-0">
        <DialogHeader className="p-4 pb-0">
          <DialogTitle>Impresión de Comprobante</DialogTitle>
        </DialogHeader>
        <div className="p-4 max-h-[80vh] overflow-y-auto bg-gray-200">
            {renderContent()}
        </div>
        <DialogFooter className="p-4 pt-0">
          <Button onClick={handlePrint} disabled={loading || !parsedData} className="w-full">
            <Printer className="mr-2 h-4 w-4" />
            Imprimir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
