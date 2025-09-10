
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
  };
  invoice: {
    serieCorrelativo: string;
    fechaEmision: string;
    tipoDoc: string;
    tipoDocCod: string;
  };
  client: {
    numDoc: string;
    rznSocial: string;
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

// Function to safely get nested properties from an object
const get = (obj: any, path: string, defaultValue: any = null) => {
  const keys = path.split('.');
  let result = obj;
  for (const key of keys) {
    result = result?.[key];
    if (result === undefined) {
      return defaultValue;
    }
  }
  return result;
};


export function TicketDialog({ isOpen, onClose, xmlBase64 }: TicketDialogProps) {
  const { toast } = useToast();
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  const [loading, setLoading] = useState(true);
  const ticketRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const parseXml = () => {
      setLoading(true);
      if (!xmlBase64) {
        console.error("TicketDialog: xmlBase64 prop is null or empty.");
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
        const xmlString = xmlBase64; // The data is plain text, not Base64. No need for atob().
        const parser = new XMLParser({
            ignoreAttributes: false,
            attributeNamePrefix: "@_",
            textNodeName: "#text"
        });
        const jsonObj = parser.parse(xmlString);
        
        const docNode = get(jsonObj, 'Invoice', get(jsonObj, 'CreditNote'));

        const itemsArray = Array.isArray(get(docNode, 'cac:InvoiceLine')) 
            ? get(docNode, 'cac:InvoiceLine', [])
            : [get(docNode, 'cac:InvoiceLine')].filter(Boolean);
        
        const creditNoteItems = Array.isArray(get(docNode, 'cac:CreditNoteLine'))
            ? get(docNode, 'cac:CreditNoteLine', [])
            : [get(docNode, 'cac:CreditNoteLine')].filter(Boolean);
            
        const allItems = [...itemsArray, ...creditNoteItems];
        
        const tipoDocCod = get(docNode, 'cbc:InvoiceTypeCode.#text', '01');

        const data: ParsedData = {
          company: {
            ruc: get(docNode, 'cac:AccountingSupplierParty.cac:Party.cac:PartyIdentification.cbc:ID.#text', 'N/A'),
            razonSocial: get(docNode, 'cac:AccountingSupplierParty.cac:Party.cac:PartyLegalEntity.cbc:RegistrationName.#text', 'N/A'),
            direccion: get(docNode, 'cac:AccountingSupplierParty.cac:Party.cac:PartyLegalEntity.cac:RegistrationAddress.cac:AddressLine.cbc:Line.#text', 'N/A'),
          },
          invoice: {
            serieCorrelativo: get(docNode, 'cbc:ID.#text', 'N/A'),
            fechaEmision: get(docNode, 'cbc:IssueDate.#text', 'N/A'),
            tipoDocCod: tipoDocCod,
            tipoDoc: tipoDocCod === '01' ? 'FACTURA ELECTRÓNICA' : (tipoDocCod === '03' ? 'BOLETA ELECTRÓNICA' : 'NOTA DE CRÉDITO ELECTRÓNICA')
          },
          client: {
            numDoc: get(docNode, 'cac:AccountingCustomerParty.cac:Party.cac:PartyIdentification.cbc:ID.#text', 'N/A'),
            rznSocial: get(docNode, 'cac:AccountingCustomerParty.cac:Party.cac:PartyLegalEntity.cbc:RegistrationName.#text', 'N/A'),
          },
          items: allItems.map(item => ({
            quantity: get(item, 'cbc:InvoicedQuantity.#text', get(item, 'cbc:CreditedQuantity.#text', 0)),
            description: get(item, 'cac:Item.cbc:Description.#text', 'N/A'),
            unitPrice: parseFloat(get(item, 'cac:Price.cbc:PriceAmount.#text', '0')),
            total: parseFloat(get(item, 'cbc:LineExtensionAmount.#text', '0')),
          })),
          totals: {
            mtoOperGravadas: parseFloat(get(docNode, 'cac:TaxTotal.cac:TaxSubtotal.cbc:TaxableAmount.#text', '0')),
            mtoIGV: parseFloat(get(docNode, 'cac:TaxTotal.cac:TaxSubtotal.cbc:TaxAmount.#text', '0')),
            mtoImpVenta: parseFloat(get(docNode, 'cac:LegalMonetaryTotal.cbc:PayableAmount.#text', '0')),
            leyenda: get(docNode, 'cac:Note.#text', ''),
          }
        };

        // Construct QR Data String
        const qrParts = [
          data.company.ruc,
          data.invoice.tipoDocCod,
          data.invoice.serieCorrelativo.split('-')[0], // Serie
          data.invoice.serieCorrelativo.split('-')[1], // Correlativo
          data.totals.mtoIGV.toFixed(2),
          data.totals.mtoImpVenta.toFixed(2),
          data.invoice.fechaEmision,
          get(docNode, 'cac:AccountingCustomerParty.cac:Party.cac:PartyIdentification.cbc:ID.@_schemeID', '1'), // Tipo Doc Cliente
          data.client.numDoc,
          // DigestValue (Hashing) is complex to do on client-side, so we omit it for a basic QR
        ];
        data.qrData = qrParts.join('|');

        setParsedData(data);
      } catch (error: any) {
        console.error("Failed to parse XML:", error);
        toast({
          variant: 'destructive',
          title: 'Error de Ticket',
          description: 'No se pudo procesar la información del comprobante.',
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

  const formatCurrency = (amount: number) => `S/ ${amount.toFixed(2)}`;
  const formatDate = (dateString: string) => {
    try {
      const [date, time] = dateString.split('T');
      const timePart = time?.split('.')[0] || '';
      return `${date.split('-').reverse().join('/')} ${timePart}`;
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
          <h2 className="font-bold text-sm uppercase">{company.razonSocial}</h2>
          <p className="block">RUC: {company.ruc}</p>
          <p className="block">{company.direccion}</p>
        </div>

        <div className="divider my-2"></div>
        
        <div className="text-center">
          <p className="font-bold uppercase">{invoice.tipoDoc}</p>
          <p className="font-bold">{invoice.serieCorrelativo}</p>
        </div>

        <div className="divider my-2"></div>

        <div>
          <p>FECHA: {formatDate(invoice.fechaEmision)}</p>
          <p>CLIENTE: {client.rznSocial}</p>
          <p>RUC/DNI: {client.numDoc}</p>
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
        
        <p className="mt-2 text-xs">SON: {totals.leyenda}</p>

        <div className="divider my-2"></div>

        {qrData && (
            <div className="text-center">
                 <Image 
                    src={`https://chart.googleapis.com/chart?cht=qr&chs=150x150&chl=${encodeURIComponent(qrData)}`} 
                    alt="Código QR" 
                    width={150} 
                    height={150} 
                    className="mx-auto qr-code" 
                    unoptimized // Important for external dynamic images
                 />
            </div>
        )}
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
