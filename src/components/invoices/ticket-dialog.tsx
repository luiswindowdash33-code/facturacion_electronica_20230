
'use client';

import { useEffect, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Printer } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { XMLParser } from 'fast-xml-parser';
import QRCode from 'qrcode';

interface TicketDialogProps {
  isOpen: boolean;
  onClose: () => void;
  xmlBase64: string | null;
}

interface ParsedData {
  company: {
    ruc: string;
    razonSocial: any;
    nombreComercial: any;
    direccion: any;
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
    rznSocial: any;
    tipoDoc: string;
  };
  items: any[];
  totals: {
    mtoOperGravadas: number;
    mtoIGV: number;
    mtoImpVenta: number;
    leyenda: any;
  };
  qrData?: string;
}

// Helper function to safely extract text from a node
const getText = (value: any): string => {
    if (typeof value === 'object' && value !== null && value['#text']) {
        return String(value['#text']).trim();
    }
    if (typeof value === 'string' || typeof value === 'number') {
        return String(value).trim();
    }
    return '';
};


export function TicketDialog({ isOpen, onClose, xmlBase64 }: TicketDialogProps) {
  const { toast } = useToast();
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  const [loading, setLoading] = useState(true);
  const ticketRef = useRef<HTMLDivElement>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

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
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlBase64, "application/xml");
        
        const errorNode = xmlDoc.querySelector('parsererror');
        if (errorNode) {
            console.error("Error al parsear XML:", errorNode.textContent);
            throw new Error("El formato del XML es inválido.");
        }
        
        const getTagValue = (context: Document | Element | null, tag: string): string => {
            if (!context) return '';
            const element = context.getElementsByTagName(tag)[0];
            return element?.textContent?.trim() || '';
        };

        const getAttributeValue = (context: Document | Element | null | undefined, tag: string, attribute: string) => {
            if (!context) return '';
            const element = context.getElementsByTagName(tag)[0];
            return element?.getAttribute(attribute) || '';
        };
        
        const isCreditNote = xmlDoc.getElementsByTagName('CreditNote').length > 0;
        const docNode = isCreditNote ? xmlDoc.getElementsByTagName('CreditNote')[0] : xmlDoc.getElementsByTagName('Invoice')[0];

        if (!docNode) {
            throw new Error("No se pudo encontrar el nodo 'Invoice' o 'CreditNote' en el XML.");
        }
        
        const tipoDocCod = getTagValue(docNode, 'cbc:InvoiceTypeCode') || getTagValue(docNode, 'cbc:CreditNoteTypeCode');
        let tipoDocString = 'COMPROBANTE ELECTRÓNICO';
        if (tipoDocCod === '01') tipoDocString = 'FACTURA ELECTRÓNICA';
        else if (tipoDocCod === '03') tipoDocString = 'BOLETA DE VENTA ELECTRÓNICA';
        else if (tipoDocCod === '07') tipoDocString = 'NOTA DE CRÉDITO ELECTRÓNICA';
        
        const supplierParty = docNode.getElementsByTagName('cac:AccountingSupplierParty')[0];
        const customerParty = docNode.getElementsByTagName('cac:AccountingCustomerParty')[0];
        const itemNodes = docNode.getElementsByTagName(isCreditNote ? 'cac:CreditNoteLine' : 'cac:InvoiceLine');

        const items = Array.from(itemNodes).map(item => ({
            quantity: getTagValue(item, 'cbc:InvoicedQuantity') || getTagValue(item, 'cbc:CreditedQuantity'),
            description: getTagValue(item.getElementsByTagName('cac:Item')[0], 'cbc:Description'),
            unitPrice: parseFloat(getTagValue(item.getElementsByTagName('cac:Price')[0], 'cbc:PriceAmount')),
            total: parseFloat(getTagValue(item, 'cbc:LineExtensionAmount')),
        }));

        const serieCorrelativo = getTagValue(docNode, 'cbc:ID');
        const companyPartyId = supplierParty?.getElementsByTagName('cac:PartyIdentification')[0];
        const companyRuc = getTagValue(companyPartyId, 'cbc:ID');

        const clientPartyId = customerParty?.getElementsByTagName('cac:PartyIdentification')[0];
        const clientTipoDocCod = getAttributeValue(clientPartyId, 'cbc:ID', 'schemeID');
        const clientNumDoc = getTagValue(clientPartyId, 'cbc:ID');

        const issueDate = getTagValue(docNode, 'cbc:IssueDate');
        const issueTime = getTagValue(docNode, 'cbc:IssueTime');
        
        const signatureNode = docNode.querySelector('ExtensionContent > ds\\:Signature, Signature');
        const digestValue = getTagValue(signatureNode, 'ds:DigestValue');
        
        const totalTaxNode = docNode.getElementsByTagName('cac:TaxTotal')[0];
        const totalIgv = parseFloat(getTagValue(totalTaxNode, 'cbc:TaxAmount'));
        
        const monetaryTotalNode = docNode.getElementsByTagName('cac:LegalMonetaryTotal')[0];
        const totalVenta = parseFloat(getTagValue(monetaryTotalNode, 'cbc:PayableAmount') || getTagValue(monetaryTotalNode, 'cbc:TaxInclusiveAmount'));
        const totalGravada = parseFloat(getTagValue(monetaryTotalNode, 'cbc:LineExtensionAmount'));

        const noteNodes = Array.from(docNode.getElementsByTagName('cbc:Note'));
        const leyendaNode = noteNodes.find(node => node.getAttribute('languageLocaleID') === '1000');
        const leyenda = leyendaNode?.textContent?.trim() || '';

        const data: ParsedData = {
          company: {
            ruc: companyRuc,
            razonSocial: getTagValue(supplierParty?.getElementsByTagName('cac:PartyLegalEntity')[0], 'cbc:RegistrationName'),
            nombreComercial: getTagValue(supplierParty?.getElementsByTagName('cac:PartyName')[0], 'cbc:Name') || getTagValue(supplierParty?.getElementsByTagName('cac:PartyLegalEntity')[0], 'cbc:RegistrationName'),
            direccion: getTagValue(supplierParty?.getElementsByTagName('cac:RegistrationAddress')[0], 'cbc:Line'),
          },
          invoice: {
            serieCorrelativo: serieCorrelativo,
            fechaEmision: `${issueDate} ${issueTime}`,
            tipoDocCod: tipoDocCod,
            tipoDoc: tipoDocString,
            docAfectado: isCreditNote ? getTagValue(docNode.getElementsByTagName('cac:DiscrepancyResponse')[0], 'cbc:ReferenceID') : undefined,
          },
          client: {
            numDoc: clientNumDoc,
            rznSocial: getTagValue(customerParty?.getElementsByTagName('cac:PartyLegalEntity')[0], 'cbc:RegistrationName'),
            tipoDoc: clientTipoDocCod === '6' ? 'RUC' : (clientTipoDocCod === '1' ? 'DNI' : 'DOC.'),
          },
          items: items,
          totals: {
            mtoOperGravadas: totalGravada,
            mtoIGV: totalIgv,
            mtoImpVenta: totalVenta,
            leyenda: leyenda,
          },
        };
        
        const [serie, numero] = serieCorrelativo ? serieCorrelativo.split('-') : ['', ''];

        const qrParts = [
          companyRuc,
          tipoDocCod,
          serie,
          numero,
          totalIgv.toFixed(2),
          totalVenta.toFixed(2),
          issueDate,
          clientTipoDocCod,
          clientNumDoc,
          digestValue,
        ];
            
        if (qrParts.every(p => p !== undefined && p !== '')) {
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
  
  useEffect(() => {
    if (parsedData?.qrData && qrCanvasRef.current) {
        QRCode.toCanvas(qrCanvasRef.current, parsedData.qrData, { width: 100, margin: 1 }, (error) => {
            if (error) console.error("Error al generar QR:", error);
        });
    }
  }, [parsedData]);


  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (printWindow && ticketRef.current) {
        const qrCanvas = qrCanvasRef.current;
        let qrImgHtml = '';
        if (qrCanvas) {
            // Convert canvas to data URL to embed in the print content
            const qrImgDataUrl = qrCanvas.toDataURL('image/png');
            qrImgHtml = `<img src="${qrImgDataUrl}" alt="Código QR" class="qr-code" />`;
        }

        const ticketHtml = ticketRef.current.innerHTML.replace('<canvas class="qr-code-canvas"></canvas>', qrImgHtml);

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
                             .footer-container {
                                display: flex;
                                justify-content: space-between;
                                align-items: center;
                                margin-top: 10px;
                            }
                            .footer-text {
                                flex-grow: 1;
                                padding-right: 10px;
                            }
                            .qr-code {
                                max-width: 100px;
                                max-height: 100px;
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
      if (!datePart || datePart.split('-').length < 3) return dateString;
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

    const sunatText = `Representación Impresa de la ${invoice.tipoDoc}, consulte su validez en www.sunat.gob.pe`;

    return (
      <div id="ticket-content" ref={ticketRef} className="font-mono text-xs text-black bg-white p-2">
        <div className="text-center space-y-1">
          <h2 className="font-bold text-sm uppercase">{company.nombreComercial}</h2>
          <p className="block">RUC: {company.ruc}</p>
          <p className="block uppercase">{company.razonSocial}</p>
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
         
        <div className="footer-container mt-4 flex items-center">
            <div className="footer-text flex-1 pr-2">
                <p>{sunatText}</p>
            </div>
            {qrData ? (
                <div className="qr-code-container">
                    <canvas ref={qrCanvasRef} className="qr-code-canvas"></canvas>
                </div>
            ) : <p className="text-center text-xs mt-2">[No se pudo generar el código QR]</p>}
        </div>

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
