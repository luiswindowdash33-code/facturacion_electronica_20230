
'use client';

import { useEffect, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Printer } from 'lucide-react';
import { XMLParser } from 'fast-xml-parser';
import { useToast } from '@/hooks/use-toast';
import Image from 'next/image';

interface TicketDialogProps {
  isOpen: boolean;
  onClose: () => void;
  xmlBase64: string | null;
}

interface ParsedData {
  company: {
    ruc: string;
    razonSocial: string;
    direccion: string;
    nombreComercial: string;
  };
  invoice: {
    serieCorrelativo: string;
    fechaEmision: string;
    tipoDoc: string;
    tipoDocCod: string;
    docAfectado?: string;
  };
  client: {
    numDoc: string;
    rznSocial: string;
    tipoDoc: string;
    tipoDocCod: string;
  };
  items: any[];
  totals: {
    mtoOperGravadas: number;
    mtoIGV: number;
    mtoImpVenta: number;
    leyenda: string;
  };
  qrData?: string;
}

const get = (obj: any, path: string, defaultValue: any = null) => {
    const keys = path.split('.');
    let result = obj;
    for (const key of keys) {
        if (result === undefined || result === null) return defaultValue;
        result = result[key];
    }
    // Handle CDATA sections which fast-xml-parser might place in '#text'
    if (typeof result === 'object' && result !== null && '#text' in result) {
      result = result['#text'];
    }
    return result === undefined || result === null ? defaultValue : result;
};


export function TicketDialog({ isOpen, onClose, xmlBase64 }: TicketDialogProps) {
  const { toast } = useToast();
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  const [loading, setLoading] = useState(true);
  const ticketRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const parseXml = () => {
      setLoading(true);
      if (typeof xmlBase64 !== 'string' || !xmlBase64) {
        toast({
          variant: 'destructive',
          title: 'Error de Ticket',
          description: 'La información del comprobante (XML) no está disponible.',
        });
        setParsedData(null);
        setLoading(false);
        return;
      }

      try {
        const xmlString = xmlBase64;
        const parser = new XMLParser({
            ignoreAttributes: false,
            attributeNamePrefix: "_",
            textNodeName: "#text",
            isArray: (name, jpath) => {
                const arrayPaths = [
                    'Invoice.cac:InvoiceLine',
                    'CreditNote.cac:CreditNoteLine',
                    'Invoice.cac:Note',
                    'CreditNote.cac:Note'
                ];
                return arrayPaths.includes(jpath);
            },
            cdataPropName: "#text",
        });
        const jsonObj = parser.parse(xmlString);
        
        const isCreditNote = !!jsonObj.CreditNote;
        const docNode = isCreditNote ? jsonObj.CreditNote : jsonObj.Invoice;

        if (!docNode) {
            throw new Error("No se pudo encontrar el nodo 'Invoice' o 'CreditNote' en el XML.");
        }

        const itemsPath = isCreditNote ? 'cac:CreditNoteLine' : 'cac:InvoiceLine';
        const quantityPath = isCreditNote ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity';
        const lineTotalPAth = 'cbc:LineExtensionAmount';

        const allItems = get(docNode, itemsPath, []);
        
        const clientTipoDocCod = get(docNode, 'cac:AccountingCustomerParty.cac:Party.cac:PartyIdentification.cbc:ID._schemeID', '1');

        let tipoDocString = 'COMPROBANTE ELECTRÓNICO';
        const tipoDocCod = get(docNode, 'cbc:InvoiceTypeCode.#text', get(docNode, 'cbc:CreditNoteTypeCode.#text', 'N/A'));

        if (tipoDocCod === '01') tipoDocString = 'FACTURA ELECTRÓNICA';
        else if (tipoDocCod === '03') tipoDocString = 'BOLETA ELECTRÓNICA';
        else if (tipoDocCod === '07') tipoDocString = 'NOTA DE CRÉDITO ELECTRÓNICA';
        
        const legendNode = get(docNode, 'cbc:Note', []).find((n: any) => get(n, '_languageLocaleID') === '1000');
        const legendText = get(legendNode, '#text', 'CERO CON 00/100 SOLES');
        
        const taxableAmountPath = isCreditNote ? 'cac:TaxTotal.cbc:TaxAmount.#text' : 'cac:TaxTotal.cac:TaxSubtotal.cbc:TaxableAmount.#text';
        const taxAmountPath = isCreditNote ? 'cac:TaxTotal.cbc:TaxAmount.#text' : 'cac:TaxTotal.cac:TaxSubtotal.cbc:TaxAmount.#text';
        const payableAmountPath = 'cac:LegalMonetaryTotal.cbc:PayableAmount.#text';
        
        const docAfectadoPath = 'cac:DiscrepancyResponse.cbc:ReferenceID.#text';

        const data: ParsedData = {
          company: {
            ruc: get(docNode, 'cac:AccountingSupplierParty.cac:Party.cac:PartyIdentification.cbc:ID.#text', 'N/A'),
            razonSocial: get(docNode, 'cac:AccountingSupplierParty.cac:Party.cac:PartyLegalEntity.cbc:RegistrationName', 'N/A'),
            nombreComercial: get(docNode, 'cac:AccountingSupplierParty.cac:Party.cac:PartyName.cbc:Name', get(docNode, 'cac:AccountingSupplierParty.cac:Party.cac:PartyLegalEntity.cbc:RegistrationName', 'N/A')),
            direccion: get(docNode, 'cac:AccountingSupplierParty.cac:Party.cac:PartyLegalEntity.cac:RegistrationAddress.cac:AddressLine.cbc:Line', 'N/A'),
          },
          invoice: {
            serieCorrelativo: get(docNode, 'cbc:ID.#text', 'N/A'),
            fechaEmision: get(docNode, 'cbc:IssueDate.#text', 'N/A') + ' ' + get(docNode, 'cbc:IssueTime.#text', ''),
            tipoDocCod: tipoDocCod,
            tipoDoc: tipoDocString,
            docAfectado: isCreditNote ? get(docNode, docAfectadoPath, 'N/A') : undefined,
          },
          client: {
            numDoc: get(docNode, 'cac:AccountingCustomerParty.cac:Party.cac:PartyIdentification.cbc:ID.#text', 'N/A'),
            rznSocial: get(docNode, 'cac:AccountingCustomerParty.cac:Party.cac:PartyLegalEntity.cbc:RegistrationName', 'N/A'),
            tipoDoc: clientTipoDocCod === '6' ? 'RUC' : 'DNI',
            tipoDocCod: clientTipoDocCod
          },
          items: Array.isArray(allItems) ? allItems.map((item: any) => ({
            quantity: get(item, `${quantityPath}.#text`, get(item, quantityPath, 0)),
            description: get(item, 'cac:Item.cbc:Description', 'N/A'),
            unitPrice: parseFloat(get(item, 'cac:Price.cbc:PriceAmount.#text', '0')),
            total: parseFloat(get(item, lineTotalPAth + '.#text', '0')),
          })) : [],
          totals: {
            mtoOperGravadas: parseFloat(get(docNode, 'cac:LegalMonetaryTotal.cbc:LineExtensionAmount.#text', '0')),
            mtoIGV: parseFloat(get(docNode, 'cac:TaxTotal.cbc:TaxAmount.#text', '0')),
            mtoImpVenta: parseFloat(get(docNode, payableAmountPath, '0')),
            leyenda: legendText,
          }
        };

        const digestValue = get(jsonObj, 'Invoice.ext:UBLExtensions.ext:UBLExtension.ext:ExtensionContent.ds:Signature.ds:SignedInfo.ds:Reference.ds:DigestValue', get(jsonObj, 'CreditNote.ext:UBLExtensions.ext:UBLExtension.ext:ExtensionContent.ds:Signature.ds:SignedInfo.ds:Reference.ds:DigestValue', ''));
        
        const qrParts = [
          data.company.ruc,
          data.invoice.tipoDocCod,
          data.invoice.serieCorrelativo.split('-')[0],
          data.invoice.serieCorrelativo.split('-')[1],
          data.totals.mtoIGV.toFixed(2),
          data.totals.mtoImpVenta.toFixed(2),
          get(docNode, 'cbc:IssueDate.#text', 'N/A'),
          data.client.tipoDocCod,
          data.client.numDoc,
          digestValue
        ];
        
        if (qrParts.every(p => p)) {
            data.qrData = qrParts.join('|');
        }

        setParsedData(data);
      } catch (error: any) {
        console.error("Failed to parse XML:", error);
        toast({
          variant: 'destructive',
          title: 'Error de Ticket',
          description: `No se pudo procesar la información del comprobante: ${error.message}`,
        });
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
    if (printWindow && ticketRef.current) {
        const ticketHtml = ticketRef.current.innerHTML;
        printWindow.document.write(`
            <html>
                <head>
                    <title>Imprimir Ticket</title>
                    <style>
                        @media print {
                            @page { 
                                size: 80mm auto; 
                                margin: 2mm; 
                            }
                            body { 
                                font-family: 'Courier New', Courier, monospace;
                                font-size: 10pt;
                                color: #000;
                            }
                            #ticket-container {
                                width: 100%;
                            }
                            .text-center { text-align: center; }
                            .text-right { text-align: right; }
                            .font-bold { font-weight: bold; }
                            .block { display: block; }
                            .uppercase { text-transform: uppercase; }
                            .divider {
                                border-top: 1px dashed #000;
                                margin: 5px 0;
                            }
                            .item-row {
                                display: flex;
                                justify-content: space-between;
                            }
                            .item-desc {
                                flex-grow: 1;
                                text-align: left;
                                padding-right: 5px;
                            }
                            .item-total {
                                min-width: 60px;
                                text-align: right;
                            }
                            .qr-code {
                                max-width: 150px;
                                margin: 10px auto;
                                display: block;
                            }
                        }
                    </style>
                </head>
                <body>
                    ${ticketHtml}
                </body>
            </html>
        `);
        printWindow.document.close();
        printWindow.focus();
        printWindow.print();
        printWindow.close();
    }
  };

  const formatCurrency = (amount: number) => {
      if (isNaN(amount)) return 'S/ 0.00';
      return `S/ ${amount.toFixed(2)}`;
  }
  const formatDate = (dateString: string) => {
    if(!dateString || !dateString.includes(' ')) return 'N/A';
    try {
      const [datePart, timePart] = dateString.split(' ');
      const [year, month, day] = datePart.split('-');
      
      return `${day}/${month}/${year} ${timePart || ''}`;
    } catch {
      return dateString;
    }
  };
  
  const renderContent = () => {
    if (loading) {
      return (
        <div className="flex justify-center items-center h-64">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      );
    }

    if (!parsedData) {
      return (
        <div className="text-center h-64 flex items-center justify-center">
          <p>No se pudo cargar la información del ticket.</p>
        </div>
      );
    }
    
    const { company, invoice, client, items, totals, qrData } = parsedData;

    return (
      <div id="ticket-content" ref={ticketRef} className="font-mono text-xs text-black bg-white p-2">
        <div className="text-center space-y-1">
          <h2 className="font-bold text-sm uppercase">{company.nombreComercial}</h2>
          <p className="block">RUC: {company.ruc}</p>
          <p className="block uppercase">{company.direccion}</p>
        </div>

        <div className="divider my-2"></div>
        
        <div className="text-center">
          <p className="font-bold uppercase">{invoice.tipoDoc}</p>
          <p className="font-bold">{invoice.serieCorrelativo}</p>
        </div>
        
        {invoice.docAfectado && (
            <div className="text-center">
                <p>DOC. AFECTADO: {invoice.docAfectado}</p>
            </div>
        )}

        <div className="divider my-2"></div>

        <div>
          <p>FECHA: {formatDate(invoice.fechaEmision)}</p>
          <p>CLIENTE: {client.rznSocial}</p>
          <p>{client.tipoDoc}: {client.numDoc}</p>
        </div>

        <div className="divider my-2"></div>

        <div>
            {items.map((item, index) => (
                <div key={index} className="space-y-1 mb-1">
                    <p className="uppercase">{item.description}</p>
                    <div className="item-row">
                        <span>{`${item.quantity} x ${formatCurrency(item.unitPrice)}`}</span>
                        <span className="item-total">{formatCurrency(item.total)}</span>
                    </div>
                </div>
            ))}
        </div>

        <div className="divider my-2"></div>

        <div className="space-y-1">
            <div className="item-row">
                <span>OP. GRAVADA:</span>
                <span className="item-total">{formatCurrency(totals.mtoOperGravadas)}</span>
            </div>
             <div className="item-row">
                <span>IGV (18%):</span>
                <span className="item-total">{formatCurrency(totals.mtoIGV)}</span>
            </div>
             <div className="item-row font-bold">
                <span>TOTAL:</span>
                <span className="item-total">{formatCurrency(totals.mtoImpVenta)}</span>
            </div>
        </div>
        
        <p className="mt-2 text-xs uppercase">SON: {totals.leyenda}</p>

        <div className="divider my-2"></div>

        {qrData ? (
            <div className="text-center">
                 <Image 
                    src={`https://chart.googleapis.com/chart?cht=qr&chs=150x150&chl=${encodeURIComponent(qrData)}`} 
                    alt="Código QR" 
                    width={150} 
                    height={150} 
                    className="mx-auto qr-code" 
                    unoptimized
                 />
            </div>
        ) : <p className="text-center text-xs mt-2">[No se pudo generar el código QR]</p>}
        <p className="text-center text-xs mt-2">Gracias por su compra</p>
      </div>
    );
  };


  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-xs p-0" id="ticket-dialog-content">
        <DialogHeader className="p-4 pb-0">
          <DialogTitle>Ticket de Venta</DialogTitle>
        </DialogHeader>
        <div className="p-4 max-h-[60vh] overflow-y-auto">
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

    