'use client';

import * as React from 'react';
import { useEffect, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Printer } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import QRCode from 'qrcode';
import Image from 'next/image';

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
    email: string;
    telefono: string;
    logoBase64: string | null;
  };
  invoice: {
    serieCorrelativo: string;
    fechaEmision: string;
    fechaVencimiento: string;
    tipoMoneda: string;
    tipoDoc: string;
    tipoDocCod: string;
    ruc: string;
    digestValue: string;
    docAfectado?: string;
  };
  client: {
    numDoc: string;
    rznSocial: string;
    direccion: string;
  };
  items: any[];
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
      
      const xmlString = xmlBase64;

      if (!xmlString) {
        toast({
          variant: 'destructive',
          title: 'Error de Impresión',
          description: 'No se pudo procesar el XML: El formato del comprobante es inválido o no está disponible.',
        });
        setLoading(false);
        return;
      }

      try {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlString, "application/xml");
        
        const errorNode = xmlDoc.querySelector('parsererror');
        if (errorNode) {
            throw new Error(`El formato del XML es inválido: ${errorNode.textContent}`);
        }
        
        const getTagValue = (context: Document | Element | null, tag: string): string => {
            if (!context) return '';
            const element = context.getElementsByTagName(tag)[0];
            return element?.textContent?.trim() || '';
        };
        const getAttributeValue = (element: Element | null, attributeName: string): string => element?.getAttribute(attributeName) || '';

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
        const itemNodes = docNode.getElementsByTagName(isCreditNote ? 'cac:CreditNoteLine' : 'cac:InvoiceLine');

        const items = Array.from(itemNodes).map(item => ({
          quantity: parseFloat(getTagValue(item, isCreditNote ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity') || '0'),
          unit: getAttributeValue(item.getElementsByTagName(isCreditNote ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity')[0], 'unitCode'),
          code: getTagValue(item.getElementsByTagName('cac:Item')[0]?.getElementsByTagName('cac:SellersItemIdentification')[0], 'cbc:ID'),
          description: getTagValue(item.getElementsByTagName('cac:Item')[0], 'cbc:Description'),
          vvu: parseFloat(getTagValue(item, 'cbc:PriceAmount') || '0'), // Valor de venta unitario
          pu: parseFloat(getTagValue(item.getElementsByTagName('cac:Price')[0], 'cbc:PriceAmount') || '0'), // Precio unitario (con IGV)
          importe: parseFloat(getTagValue(item, 'cbc:LineExtensionAmount') || '0'),
        }));
        
        const serieCorrelativo = getTagValue(docNode, 'cbc:ID');
        const companyRuc = getTagValue(supplierParty, 'cbc:ID');
        const clientNumDoc = getTagValue(customerParty, 'cbc:ID');
        const clientTipoDocCod = getAttributeValue(customerParty.getElementsByTagName('cbc:ID')[0], 'schemeID');
        const issueDate = getTagValue(docNode, 'cbc:IssueDate');
        const digestValue = getTagValue(docNode.querySelector('ds\\:DigestValue, DigestValue'), 'ds:DigestValue');
        
        const taxTotalNode = docNode.getElementsByTagName('cac:TaxTotal')[0];
        const totalIgv = parseFloat(getTagValue(taxTotalNode, 'cbc:TaxAmount') || '0');
        const taxSubtotalNode = taxTotalNode?.getElementsByTagName('cac:TaxSubtotal')[0];
        const totalGravada = parseFloat(getTagValue(taxSubtotalNode, 'cbc:TaxableAmount') || '0');

        const monetaryTotalNode = docNode.getElementsByTagName('cac:LegalMonetaryTotal')[0];
        const totalVenta = parseFloat(getTagValue(monetaryTotalNode, 'cbc:PayableAmount') || '0');
        
        const leyendaNode = Array.from(docNode.getElementsByTagName('cbc:Note')).find(node => getAttributeValue(node, 'languageLocaleID') === '1000');
        const leyenda = leyendaNode?.textContent?.trim() || '';

        const [serie, numero] = (serieCorrelativo || '').split('-');
        const qrData = `${companyRuc}|${tipoDocCod}|${serie}|${numero}|${totalIgv.toFixed(2)}|${totalVenta.toFixed(2)}|${issueDate}|${clientTipoDocCod}|${clientNumDoc}|${digestValue}`;
        
        const logoBinaryObject = docNode.querySelector("cac\\:AdditionalDocumentReference > cac\\:Attachment > cbc\\:EmbeddedDocumentBinaryObject, AdditionalDocumentReference > Attachment > EmbeddedDocumentBinaryObject");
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
            nombreComercial: getTagValue(supplierParty?.getElementsByTagName('cac:PartyName')[0], 'cbc:Name'),
            razonSocial: getTagValue(supplierParty?.getElementsByTagName('cac:PartyLegalEntity')[0], 'cbc:RegistrationName'),
            direccion: getTagValue(supplierParty?.getElementsByTagName('cac:RegistrationAddress')[0], 'cbc:AddressLine'),
            email: getTagValue(supplierParty, 'cbc:ElectronicMail'),
            telefono: getTagValue(supplierParty, 'cbc:Telephone'),
            logoBase64: logoBase64
          },
          invoice: {
            ruc: companyRuc,
            serieCorrelativo: serieCorrelativo,
            fechaEmision: issueDate,
            fechaVencimiento: getTagValue(docNode, 'cbc:DueDate') || issueDate,
            tipoMoneda: getAttributeValue(docNode.getElementsByTagName('cbc:DocumentCurrencyCode')[0], 'listID'),
            tipoDoc: tipoDocString,
            tipoDocCod: tipoDocCod,
            digestValue: digestValue,
            docAfectado: isCreditNote ? getTagValue(docNode.getElementsByTagName('cac:DiscrepancyResponse')[0], 'cbc:ReferenceID') : undefined,
          },
          client: {
            numDoc: clientNumDoc,
            rznSocial: getTagValue(customerParty, 'cbc:Name'),
            direccion: getTagValue(customerParty.getElementsByTagName('cac:RegistrationAddress')[0], 'cbc:AddressLine'),
          },
          items: items,
          totals: {
            gravada: totalGravada,
            igv: totalIgv,
            total: totalVenta,
            leyenda: leyenda,
          },
          payment: {
            formaPago: 'Contado',
            guiaRemision: guiaRemision,
          },
          qrData: qrData,
          sunatResolution: "Autorizado mediante Resolución de Intendencia N° 034-005-0005244/SUNAT"
        };
        
        setParsedData(data);
        
        setTimeout(() => {
          if (qrCanvasRef.current && data.qrData) {
            QRCode.toCanvas(qrCanvasRef.current, data.qrData, { width: 120, margin: 1, errorCorrectionLevel: 'H' }, (error) => {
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
                    <style> @page { size: A4; margin: 0; } body { margin: 1cm; } </style>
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

  const formatCurrency = (amount: number) => {
      if (isNaN(amount)) return '0.00';
      return `S/ ${amount.toFixed(2)}`;
  }
   const formatDate = (dateString: string) => {
    if(!dateString) return 'N/A';
    try {
      const date = new Date(dateString + 'T00:00:00-05:00'); // Assume Peru timezone
      return new Intl.DateTimeFormat('es-PE').format(date);
    } catch { return dateString; }
  };
  
  const renderContent = () => {
    if (loading) return <div className="flex justify-center items-center h-64"><Loader2 className="h-8 w-8 animate-spin" /></div>;
    if (!parsedData) return <div className="text-center h-64 flex items-center justify-center"><p>No se pudo cargar la información.</p></div>;
    
    const { company, invoice, client, items, totals, payment, sunatResolution } = parsedData;

    return (
        <div ref={invoiceRef} className="p-4 bg-white text-black text-[10px] leading-tight" style={{ fontFamily: 'Arial, sans-serif' }}>
            <div className="grid grid-cols-3 gap-4">
                <div className="col-span-1 p-2 border border-gray-400 flex items-center justify-center">
                    {company.logoBase64 ? (
                        <div className="relative w-full h-full min-h-[5rem]">
                           <Image src={company.logoBase64} alt="Logo" layout="fill" objectFit="contain" />
                        </div>
                    ) : (
                        <p className="text-center">LOGO {company.nombreComercial}</p>
                    )}
                </div>

                <div className="col-span-1 text-sm">
                    <p className="font-bold text-base">{company.nombreComercial}</p>
                    <p>Dirección: {company.direccion}</p>
                    <p>Razón Social: {company.razonSocial}</p>
                    <p>Teléfono: {company.telefono} - Email: {company.email}</p>
                </div>
                
                <div className="col-span-1 border border-gray-400 p-2 text-center">
                    <p className="font-bold">RUC: {invoice.ruc}</p>
                    <p className="font-bold text-base">{invoice.tipoDoc}</p>
                    <p className="font-bold">{invoice.serieCorrelativo}</p>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mt-4">
                <div className="border border-gray-400 p-2">
                    <p className="font-bold bg-gray-200 -m-2 mb-2 p-2">Datos de Emisión</p>
                    <div className="grid grid-cols-2">
                        <p>Fecha Emisión:</p><p>{formatDate(invoice.fechaEmision)}</p>
                        <p>Fecha Vencimiento:</p><p>{formatDate(invoice.fechaVencimiento)}</p>
                        <p>Tipo Moneda:</p><p>{invoice.tipoMoneda}</p>
                    </div>
                </div>
                <div className="border border-gray-400 p-2">
                    <p className="font-bold bg-gray-200 -m-2 mb-2 p-2">Datos del Cliente</p>
                    <div className="grid grid-cols-[auto,1fr] gap-x-2">
                        <p>RUC:</p><p>{client.numDoc}</p>
                        <p>Razón Social:</p><p>{client.rznSocial}</p>
                        <p>Dirección:</p><p>{client.direccion}</p>
                    </div>
                </div>
            </div>

            <table className="w-full mt-4 border-collapse border border-gray-400">
                <thead className="bg-gray-200 font-bold">
                    <tr>
                        <th className="border border-gray-400 p-1 text-center">CANT.</th>
                        <th className="border border-gray-400 p-1 text-center">UM</th>
                        <th className="border border-gray-400 p-1 text-center">CÓD.</th>
                        <th className="border border-gray-400 p-1 text-left">DESCRIPCIÓN</th>
                        <th className="border border-gray-400 p-1 text-right">V/U</th>
                        <th className="border border-gray-400 p-1 text-right">P/U</th>
                        <th className="border border-gray-400 p-1 text-right">IMPORTE</th>
                    </tr>
                </thead>
                <tbody>
                    {items.map((item, i) => (
                        <tr key={i}>
                            <td className="border border-gray-400 p-1 text-center">{item.quantity}</td>
                            <td className="border border-gray-400 p-1 text-center">{item.unit}</td>
                            <td className="border border-gray-400 p-1 text-center">{item.code}</td>
                            <td className="border border-gray-400 p-1">{item.description}</td>
                            <td className="border border-gray-400 p-1 text-right">{formatCurrency(item.vvu)}</td>
                            <td className="border border-gray-400 p-1 text-right">{formatCurrency(item.pu)}</td>
                            <td className="border border-gray-400 p-1 text-right">{formatCurrency(item.importe)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>

            <div className="grid grid-cols-2 gap-4 mt-4">
                <div className="border border-gray-400 p-2">
                    <p className="font-bold bg-gray-200 -m-2 mb-2 p-2">Información Adicional</p>
                    <div className="grid grid-cols-[auto,1fr] gap-x-2">
                        <p>Forma de Pago:</p><p>{payment.formaPago}</p>
                        {payment.guiaRemision && (
                           <>
                            <p>Guía Remisión:</p><p>{payment.guiaRemision}</p>
                           </>
                        )}
                    </div>
                    <div className="bg-gray-200 text-center p-2 mt-2">
                        <p className="font-bold">IMPORTE EN LETRAS:</p>
                        <p>{totals.leyenda}</p>
                    </div>
                </div>

                <div className="flex flex-col justify-between">
                    <div className="border border-gray-400 p-2 text-right">
                        <p className="font-bold bg-gray-200 -m-2 mb-2 p-2">Información de Pago</p>
                        <div className="grid grid-cols-2">
                            <p>Gravada:</p><p>{formatCurrency(totals.gravada)}</p>
                            <p>IGV 18.00%:</p><p>{formatCurrency(totals.igv)}</p>
                            <p className="font-bold">TOTAL:</p><p className="font-bold">{formatCurrency(totals.total)}</p>
                        </div>
                    </div>
                    <div className="flex justify-end pt-2">
                      <div className="border border-gray-400 p-1 text-center w-28">
                          <canvas ref={qrCanvasRef} className="w-[90px] h-[90px] mx-auto" />
                          <p className="text-[8px]">Consulta tu comprobante</p>
                      </div>
                    </div>
                </div>
            </div>

            <div className="text-[8px] text-center mt-4">
                <p>Representación Impresa de la {invoice.tipoDoc.toUpperCase()}. El usuario puede consultar su validez en SUNAT Virtual: www.sunat.gob.pe.</p>
                <p>{sunatResolution}</p>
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
