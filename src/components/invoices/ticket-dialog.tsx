'use client';

import { useEffect, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Printer } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import QRCode from 'qrcode';

interface TicketDialogProps {
  isOpen: boolean;
  onClose: () => void;
  xmlBase64: string | null;
}

interface ParsedData {
  company: {
    ruc: string;
    razonSocial: string;
    nombreComercial: string;
    direccion: string;
    email: string;
    telefono: string;
  };
  invoice: {
    serieCorrelativo: string;
    fechaEmision: string;
    horaEmision: string;
    tipoDoc: string;
    tipoDocCod: string;
    docAfectado?: string;
    formaPago?: string;
    condVenta?: string;
    digestValue: string;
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

export function TicketDialog({ isOpen, onClose, xmlBase64 }: TicketDialogProps) {
  const { toast } = useToast();
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  const [loading, setLoading] = useState(true);
  const ticketRef = useRef<HTMLDivElement>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const parseXml = () => {
      setLoading(true);
      setParsedData(null);
      
      if (typeof xmlBase64 !== 'string' || !xmlBase64) {
        toast({
          variant: 'destructive',
          title: 'Error de Ticket',
          description: 'La información del comprobante (XML) no está disponible.',
        });
        setLoading(false);
        return;
      }

      try {
        const parser = new DOMParser();
        const xmlString = atob(xmlBase64);
        const xmlDoc = parser.parseFromString(xmlString, "application/xml");
        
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

        const getAttributeValue = (element: Element | null, attributeName: string, subTagName?: string): string => {
          const targetElement = subTagName ? element?.getElementsByTagName(subTagName)[0] : element;
          return targetElement?.getAttribute(attributeName) || '';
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
            quantity: getTagValue(item, isCreditNote ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity'),
            unit: getAttributeValue(item, 'unitCode', isCreditNote ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity') || 'NIU',
            code: getTagValue(item.getElementsByTagName('cac:SellersItemIdentification')[0], 'cbc:ID'),
            description: getTagValue(item.getElementsByTagName('cac:Item')[0], 'cbc:Description'),
            unitPrice: parseFloat(getTagValue(item.getElementsByTagName('cac:Price')[0], 'cbc:PriceAmount')),
            total: parseFloat(getTagValue(item, 'cbc:LineExtensionAmount')),
        }));

        const serieCorrelativo = getTagValue(docNode, 'cbc:ID');
        const companyRuc = getTagValue(supplierParty?.getElementsByTagName('cac:PartyIdentification')[0], 'cbc:ID');

        const clientPartyIdNode = customerParty?.getElementsByTagName('cac:PartyIdentification')[0];
        const clientTipoDocCod = getAttributeValue(clientPartyIdNode, 'schemeID');
        const clientNumDoc = getTagValue(clientPartyIdNode, 'cbc:ID');
        let clientTipoDocString = 'DOC.';
        if (clientTipoDocCod === '6') clientTipoDocString = 'RUC';
        else if (clientTipoDocCod === '1') clientTipoDocString = 'DNI';

        const issueDate = getTagValue(docNode, 'cbc:IssueDate');
        const issueTime = getTagValue(docNode, 'cbc:IssueTime');
        
        const signatureExtension = Array.from(docNode.getElementsByTagName('ext:UBLExtension')).find(ext => ext.innerHTML.includes('ds:Signature'));
        const digestValue = getTagValue(signatureExtension?.querySelector('ds\\:DigestValue, DigestValue'), 'ds:DigestValue') || getTagValue(signatureExtension, 'DigestValue');
        
        const totalTaxNode = docNode.getElementsByTagName('cac:TaxTotal')[0];
        const totalIgv = parseFloat(getTagValue(totalTaxNode, 'cbc:TaxAmount'));
        
        const monetaryTotalNode = docNode.getElementsByTagName('cac:LegalMonetaryTotal')[0];
        const totalVenta = parseFloat(getTagValue(monetaryTotalNode, 'cbc:PayableAmount') || getTagValue(monetaryTotalNode, 'cbc:TaxInclusiveAmount'));
        const totalGravada = parseFloat(getTagValue(monetaryTotalNode, 'cbc:LineExtensionAmount'));

        const noteNodes = Array.from(docNode.getElementsByTagName('cbc:Note'));
        const leyendaNode = noteNodes.find(node => getAttributeValue(node, 'languageLocaleID') === '1000');
        const leyenda = leyendaNode?.textContent?.trim() || '';
        
        const paymentTermsNode = docNode.getElementsByTagName('cac:PaymentTerms')[0];
        const formaPago = getTagValue(paymentTermsNode, 'cbc:PaymentMeansID');
        const condVenta = getTagValue(paymentTermsNode, 'cbc:PaymentDueDate') ? 'CRÉDITO' : 'CONTADO';


        const data: ParsedData = {
          company: {
            ruc: companyRuc,
            razonSocial: getTagValue(supplierParty?.getElementsByTagName('cac:PartyLegalEntity')[0], 'cbc:RegistrationName'),
            nombreComercial: getTagValue(supplierParty?.getElementsByTagName('cac:PartyName')[0], 'cbc:Name') || getTagValue(supplierParty?.getElementsByTagName('cac:PartyLegalEntity')[0], 'cbc:RegistrationName'),
            direccion: getTagValue(supplierParty?.getElementsByTagName('cac:RegistrationAddress')[0], 'cbc:Line'),
            email: getTagValue(supplierParty?.getElementsByTagName('cac:Contact')[0], 'cbc:ElectronicMail'),
            telefono: getTagValue(supplierParty?.getElementsByTagName('cac:Contact')[0], 'cbc:Telephone')
          },
          invoice: {
            serieCorrelativo: serieCorrelativo,
            fechaEmision: issueDate,
            horaEmision: issueTime,
            tipoDocCod: tipoDocCod,
            tipoDoc: tipoDocString,
            docAfectado: isCreditNote ? getTagValue(docNode.getElementsByTagName('cac:DiscrepancyResponse')[0], 'cbc:ReferenceID') : undefined,
            formaPago: formaPago,
            condVenta: condVenta,
            digestValue: digestValue,
          },
          client: {
            numDoc: clientNumDoc,
            rznSocial: getTagValue(customerParty?.getElementsByTagName('cac:PartyLegalEntity')[0], 'cbc:RegistrationName'),
            tipoDoc: clientTipoDocString,
            tipoDocCod: clientTipoDocCod,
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
          digestValue
        ];
            
        if (qrParts.every(p => p !== undefined && p !== null && p !== '')) {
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
        QRCode.toCanvas(qrCanvasRef.current, parsedData.qrData, { width: 120, margin: 1, errorCorrectionLevel: 'H' }, (error) => {
            if (error) {
              console.error("Error al generar QR:", error);
              setParsedData(prev => prev ? ({ ...prev, qrData: undefined }) : null);
            }
        });
    }
  }, [parsedData]);


  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (printWindow && ticketRef.current) {
        const qrCanvas = qrCanvasRef.current;
        let qrImgHtml = '';
        if (qrCanvas) {
            try {
                const qrImgDataUrl = qrCanvas.toDataURL('image/png');
                qrImgHtml = `<img src="${qrImgDataUrl}" alt="Código QR" style="display: block; margin: 10px auto;" />`;
            } catch(e) {
                console.error("Error converting canvas to data URL:", e);
                qrImgHtml = '<p style="text-align: center; font-size: 7pt;">[Error al generar QR para impresión]</p>';
            }
        }

        const ticketHtml = ticketRef.current.innerHTML.replace(/<canvas.*?><\/canvas>/, qrImgHtml);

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
                                font-size: 9pt;
                                color: #000;
                            }
                             #ticket-content {
                                width: 100%;
                            }
                            .text-center { text-align: center; }
                            .text-right { text-align: right; }
                            .font-bold { font-weight: bold; }
                            .uppercase { text-transform: uppercase; }
                            .divider {
                                border-top: 1px dashed #000;
                                margin: 5px 0;
                            }
                             .items-table {
                                width: 100%;
                                border-collapse: collapse;
                                font-size: 8pt;
                            }
                            .items-table th, .items-table td {
                                padding: 1px 0;
                                vertical-align: top;
                            }
                             .items-table th {
                                text-align: left;
                                border-bottom: 1px solid #000;
                            }
                             .items-table .item-desc {
                                font-size: 8pt;
                                padding-left: 2px;
                            }
                             .totals-row {
                                display: grid;
                                grid-template-columns: 1fr auto;
                                font-size: 9pt;
                            }
                            .totals-row.total {
                                font-weight: bold;
                            }
                            .legal-text {
                                font-size: 7pt;
                                text-align: center;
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
        setTimeout(() => {
          printWindow.print();
          printWindow.close();
        }, 250);
    }
  };

  const formatCurrency = (amount: number) => {
      if (isNaN(amount)) return '0.00';
      return `${amount.toFixed(2)}`;
  }
  const formatDate = (dateString: string) => {
    if(!dateString) return 'N/A';
    try {
      const [year, month, day] = dateString.split('-');
      return `${day}/${month}/${year}`;
    } catch {
      return dateString;
    }
  };

   const formatTime = (timeString: string) => {
    if(!timeString) return '';
    try {
      const [h, m] = timeString.split(':');
      let hour = parseInt(h, 10);
      const ampm = hour >= 12 ? 'PM' : 'AM';
      hour = hour % 12;
      hour = hour ? hour : 12;
      return `${String(hour).padStart(2, '0')}:${m} ${ampm}`;
    } catch {
      return timeString;
    }
  }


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
        <div id="ticket-content" ref={ticketRef} className="font-mono text-xs text-black bg-white p-2" style={{ fontFamily: "'Courier New', Courier, monospace", fontSize: '9pt' }}>
            <div className="text-center space-y-px">
                <p className="font-bold uppercase text-sm">{company.nombreComercial}</p>
                <p className="uppercase">{company.razonSocial}</p>
                <p>RUC: {company.ruc}</p>
                <p className="uppercase text-[8pt]">{company.direccion}</p>
            </div>

            <div className="divider my-2"></div>
            
            <div className="text-center">
                <p className="font-bold uppercase">{invoice.tipoDoc}</p>
                <p className="font-bold">{invoice.serieCorrelativo}</p>
            </div>
            
            <div className="divider my-2"></div>

            <div>
                <div className="flex justify-between">
                    <span>FECHA: {formatDate(invoice.fechaEmision)}</span>
                    <span>HORA: {formatTime(invoice.horaEmision)}</span>
                </div>
                <p>CLIENTE: {client.rznSocial}</p>
                <p>{client.tipoDoc}: {client.numDoc}</p>
            </div>

            <div className="divider my-2"></div>

            <table className="items-table w-full">
                <thead>
                    <tr>
                        <th className="w-[15%] text-left">CANT</th>
                        <th className="w-[20%] text-left">U.M.</th>
                        <th className="w-[45%] text-left">DESCRIPCIÓN</th>
                        <th className="w-[20%] text-right">IMPORTE</th>
                    </tr>
                </thead>
                <tbody>
                    {items.map((item, index) => (
                        <tr key={index}>
                            <td colSpan={4}>
                                <div className="grid grid-cols-12">
                                    <div className="col-span-2">{item.quantity}</div>
                                    <div className="col-span-2 uppercase">{item.unit}</div>
                                    <div className="col-span-6 uppercase">{item.description}</div>
                                    <div className="col-span-2 text-right">{formatCurrency(item.total)}</div>
                                </div>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>

            <div className="divider my-2"></div>
            
            <div className="space-y-1 mt-2 text-right">
                <div className="totals-row">
                    <span>OP. GRAVADA:</span>
                    <span>S/ {formatCurrency(totals.mtoOperGravadas)}</span>
                </div>
                <div className="totals-row">
                    <span>I.G.V:</span>
                    <span>S/ {formatCurrency(totals.mtoIGV)}</span>
                </div>
                <div className="totals-row total">
                    <span>TOTAL:</span>
                    <span>S/ {formatCurrency(totals.mtoImpVenta)}</span>
                </div>
            </div>
            
            <p className="mt-2 text-xs uppercase">SON: {totals.leyenda}</p>
            
            <div className="divider my-2"></div>

            <div className="space-y-1">
                <p><span className="font-bold">FORMA DE PAGO:</span> {invoice.formaPago}</p>
                <p><span className="font-bold">COND. VENTA:</span> {invoice.condVenta}</p>
            </div>

            <div className="flex flex-col items-center justify-center my-2">
                {qrData ? (
                    <canvas ref={qrCanvasRef} />
                ) : <p className="text-center text-xs legal-text">[No se pudo generar el código QR]</p>}
            </div>

            <div className="text-center text-xs legal-text space-y-1">
                <p>{sunatText}</p>
                <p>Autorizado mediante Resolución 034-005-0007241</p>
            </div>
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
