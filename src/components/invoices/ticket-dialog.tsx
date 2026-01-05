
'use client';

import * as React from 'react';
import { useEffect, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Printer } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import QRCode from 'qrcode';
import { supabaseClient } from '@/lib/supabaseClient';

interface TicketDialogProps {
  isOpen: boolean;
  onClose: () => void;
  xmlBase64: string | null;
}

interface ParsedData {
  company: {
    nombreComercial: string;
    ruc: string;
    direccion: string;
  };
  invoice: {
    serieCorrelativo: string;
    fechaEmision: string;
    horaEmision: string;
    tipoDoc: string;
    tipoDocCod: string;
    digestValue: string;
    docAfectado?: string;
    motivoEmision?: string;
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
  payment: {
    condVenta: string;
    payments: { method: string, amount: number }[];
  };
  qrData: string;
}

export function TicketDialog({ isOpen, onClose, xmlBase64 }: TicketDialogProps) {
  const { toast } = useToast();
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  const [loading, setLoading] = useState(true);
  const ticketRef = useRef<HTMLDivElement>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const parseXml = async () => {
      setLoading(true);
      setParsedData(null);
      
      const xmlString = xmlBase64;
      
      if (!xmlString) {
        toast({
          variant: 'destructive',
          title: 'Error de Ticket',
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
            console.error("Error al parsear XML:", errorNode.textContent);
            throw new Error("El formato del XML es inválido.");
        }
        
        const getTagValue = (context: Document | Element | null, tag: string): string => {
            if (!context) return '';
            const element = context.getElementsByTagName(tag)[0];
            return element?.textContent?.trim() || '';
        };

        const getAttributeValue = (element: Element | null, attributeName: string, subTagName?: string): string => {
          if (!element) return '';
          const targetElement = subTagName ? element.getElementsByTagName(subTagName)[0] : element;
          return targetElement?.getAttribute(attributeName) || '';
        };
        
        const isCreditNote = xmlDoc.getElementsByTagName('CreditNote').length > 0;
        const docNode = isCreditNote ? xmlDoc.getElementsByTagName('CreditNote')[0] : xmlDoc.getElementsByTagName('Invoice')[0];

        if (!docNode) {
            throw new Error("No se pudo encontrar el nodo 'Invoice' o 'CreditNote' en el XML.");
        }
        
        const tipoDocCod = getTagValue(docNode, isCreditNote ? 'cbc:CreditNoteTypeCode' : 'cbc:InvoiceTypeCode');
        
        let tipoDocString = 'COMPROBANTE ELECTRÓNICO';
        if (isCreditNote) {
            tipoDocString = 'NOTA DE CRÉDITO ELECTRÓNICA';
        } else if (tipoDocCod === '01') {
            tipoDocString = 'FACTURA DE VENTA ELECTRÓNICA';
        } else if (tipoDocCod === '03') {
            tipoDocString = 'BOLETA DE VENTA ELECTRÓNICA';
        }

        const supplierParty = docNode.getElementsByTagName('cac:AccountingSupplierParty')[0];
        const customerParty = docNode.getElementsByTagName('cac:AccountingCustomerParty')[0];
        const itemNodes = docNode.getElementsByTagName(isCreditNote ? 'cac:CreditNoteLine' : 'cac:InvoiceLine');
        
        const items = Array.from(itemNodes).map(item => {
            const vvuNode = item.getElementsByTagName('cac:Price')[0];
            const vvu = parseFloat(getTagValue(vvuNode, 'cbc:PriceAmount') || '0');

            const quantity = parseFloat(getTagValue(item, isCreditNote ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity') || '0');
            
            const pricingRef = item.getElementsByTagName('cac:PricingReference')[0];
            const priceWithTaxNode = pricingRef?.getElementsByTagName('cac:AlternativeConditionPrice')[0];
            const puWithTax = parseFloat(getTagValue(priceWithTaxNode, 'cbc:PriceAmount') || '0');

            return {
                quantity: quantity,
                unit: getAttributeValue(item, 'unitCode', isCreditNote ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity') || 'NIU',
                description: getTagValue(item.getElementsByTagName('cac:Item')[0], 'cbc:Description'),
                unitPrice: vvu,
                total: puWithTax * quantity,
            }
        });
        
        const serieCorrelativo = getTagValue(docNode, 'cbc:ID');
        const companyRuc = getTagValue(supplierParty?.getElementsByTagName('cac:PartyIdentification')[0], 'cbc:ID');
        const clientPartyIdNode = customerParty?.getElementsByTagName('cac:PartyIdentification')[0];
        
        const clientTipoDocCod = clientPartyIdNode ? getAttributeValue(clientPartyIdNode.getElementsByTagName('cbc:ID')[0], 'schemeID') : '';
        const clientNumDoc = clientPartyIdNode ? getTagValue(clientPartyIdNode, 'cbc:ID') : '';
        
        let clientTipoDocString = 'DOC.';
        if (clientTipoDocCod === '6') clientTipoDocString = 'RUC';
        else if (clientTipoDocCod === '1') clientTipoDocString = 'DNI';
        
        const clientPartyNameNode = customerParty?.getElementsByTagName('cac:PartyLegalEntity')[0];
        const clientRznSocial = clientPartyNameNode ? getTagValue(clientPartyNameNode, 'cbc:RegistrationName') : '';


        const issueDate = getTagValue(docNode, 'cbc:IssueDate');
        const issueTime = getTagValue(docNode, 'cbc:IssueTime');
        
        const digestValue = getTagValue(xmlDoc, 'DigestValue');
        
        const totalTaxNode = docNode.getElementsByTagName('cac:TaxTotal')[0];
        const totalIgv = parseFloat(totalTaxNode ? getTagValue(totalTaxNode, 'cbc:TaxAmount') : '0');
        
        const monetaryTotalNode = docNode.getElementsByTagName(isCreditNote ? 'cac:RequestedMonetaryTotal' : 'cac:LegalMonetaryTotal')[0];
        
        let totalVenta = 0;
        if(monetaryTotalNode) {
            if (isCreditNote) {
                totalVenta = parseFloat(getTagValue(monetaryTotalNode, 'cbc:TaxInclusiveAmount') || getTagValue(monetaryTotalNode, 'cbc:PayableAmount') || '0');
            } else {
                totalVenta = parseFloat(getTagValue(monetaryTotalNode, 'cbc:PayableAmount') || '0');
            }
        }
        
        let totalGravada;
        if(isCreditNote) {
            const taxSubtotalNode = totalTaxNode?.getElementsByTagName('cac:TaxSubtotal')[0];
            totalGravada = parseFloat(taxSubtotalNode ? getTagValue(taxSubtotalNode, 'cbc:TaxableAmount') : '0');
        } else {
            totalGravada = parseFloat(monetaryTotalNode ? getTagValue(monetaryTotalNode, 'cbc:LineExtensionAmount') : '0');
        }


        const noteNodes = Array.from(docNode.getElementsByTagName('cbc:Note'));
        const leyendaNode = noteNodes.find(node => getAttributeValue(node, 'languageLocaleID') === '1000');
        const leyenda = leyendaNode?.textContent?.trim() || '';
        
        let docAfectado, motivoEmision;
        if (isCreditNote) {
            const discrepancyNode = docNode.getElementsByTagName('cac:DiscrepancyResponse')[0];
            docAfectado = getTagValue(discrepancyNode, 'cbc:ReferenceID');
            motivoEmision = getTagValue(discrepancyNode, 'cbc:Description');
        }

        const [serie, numero] = (serieCorrelativo || '').split('-');
        
        const qrData = `${companyRuc}|${tipoDocCod}|${serie}|${numero}|${totalIgv.toFixed(2)}|${totalVenta.toFixed(2)}|${issueDate}|${clientTipoDocCod}|${clientNumDoc}|${digestValue}`;
        
        // --- Fetch payment details ---
        let paymentDetails: { method: string, amount: number }[] = [];
        const { data: dbPayments, error: dbError } = await supabaseClient
            .from('DETALLE_PAGOS')
            .select('metodo_pago, monto')
            .eq('serie_correlativo_factura', serieCorrelativo);

        if (!dbError && dbPayments) {
            paymentDetails = dbPayments.map(p => ({ method: p.metodo_pago, amount: p.monto }));
        }
        // --- End fetch payment details ---

        const data: ParsedData = {
          company: {
            ruc: companyRuc,
            nombreComercial: getTagValue(supplierParty?.getElementsByTagName('cac:PartyName')[0], 'cbc:Name'),
            direccion: getTagValue(supplierParty?.getElementsByTagName('cac:RegistrationAddress')[0], 'cbc:Line'),
          },
          invoice: {
            serieCorrelativo: serieCorrelativo,
            fechaEmision: issueDate,
            horaEmision: issueTime,
            tipoDocCod: tipoDocCod,
            tipoDoc: tipoDocString,
            docAfectado: docAfectado,
            motivoEmision: motivoEmision,
            digestValue: digestValue,
          },
          client: {
            numDoc: clientNumDoc,
            rznSocial: clientRznSocial,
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
          payment: {
            condVenta: getTagValue(docNode, 'cac:PaymentTerms/cbc:PaymentMeansID') || 'CONTADO',
            payments: paymentDetails,
          },
          qrData: qrData,
        };
        
        setParsedData(data);

      } catch (error: any) {
        console.error("Failed to parse XML:", error);
        toast({
          variant: 'destructive',
          title: 'Error de Ticket',
          description: `No se pudo procesar la información del comprobante: ${'' + error.message}`,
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
    // This useEffect runs only on the client, after the component has mounted and the data has been parsed.
    if (parsedData && qrCanvasRef.current) {
      QRCode.toCanvas(qrCanvasRef.current, parsedData.qrData, { width: 120, margin: 1, errorCorrectionLevel: 'H' }, (error) => {
        if (error) console.error("Error al generar QR:", error);
      });
    }
  }, [parsedData]);


    const handlePrint = () => {
        const iframe = document.createElement('iframe');
        iframe.style.display = 'none';
        document.body.appendChild(iframe);

        const printDocument = iframe.contentWindow?.document;
        if (!printDocument || !ticketRef.current) {
            toast({ variant: 'destructive', title: 'Error', description: 'No se pudo crear el documento para imprimir.' });
            if (iframe) document.body.removeChild(iframe);
            return;
        }

        let qrImgHtml = '';
        if (qrCanvasRef.current) {
            try {
                const qrImgDataUrl = qrCanvasRef.current.toDataURL('image/png');
                if (qrImgDataUrl && qrImgDataUrl !== 'data:,') {
                    qrImgHtml = `<img src="${qrImgDataUrl}" style="display: block; margin: 10px auto; width: 120px; height: 120px;" />`;
                }
            } catch (e) {
                console.error("Error converting QR canvas to data URL:", e);
            }
        }
        const ticketHtml = ticketRef.current.innerHTML.replace(/<canvas.*?><\/canvas>/, qrImgHtml);
        
        const printStyles = `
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
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    #ticket-content { width: 100%; }
                    .text-center { text-align: center; }
                    .text-right { text-align: right; }
                    .font-bold { font-weight: bold; }
                    .uppercase { text-transform: uppercase; }
                    .divider { border-top: 1px dashed #000; margin: 5px 0; }
                    .items-table { width: 100%; border-collapse: collapse; font-size: 8pt; margin-top: 5px; }
                    .items-table th, .items-table td { padding: 1px 0; vertical-align: top; }
                    .items-table .item-line td { padding-top: 5px; }
                    .items-table .description-line td { font-size: 8pt; padding-bottom: 5px; }
                    .totals-grid { display: flex; justify-content: space-between; font-size: 9pt; padding: 1px 0; }
                    .totals-grid.total { font-weight: bold; font-size: 10pt; }
                    .legal-text { font-size: 7pt; text-align: center; }
                }
            </style>
        `;

        printDocument.open();
        printDocument.write(`
            <html>
                <head>
                    <title>Imprimir Ticket</title>
                    ${printStyles}
                </head>
                <body>
                    ${ticketHtml}
                </body>
            </html>
        `);
        printDocument.close();

        iframe.onload = () => {
            try {
                iframe.contentWindow?.focus();
                iframe.contentWindow?.print();
            } catch (e: any) {
                toast({ variant: 'destructive', title: 'Error de Impresión', description: e.message });
            } finally {
                setTimeout(() => {
                    document.body.removeChild(iframe);
                }, 500);
            }
        };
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
    
    const { company, invoice, client, items, totals, payment } = parsedData;
    const sunatText = `Representación Impresa de la ${invoice.tipoDoc}, consulte su validez en www.sunat.gob.pe`;

    return (
        <div id="ticket-content" ref={ticketRef} className="font-mono text-xs p-2" style={{ fontFamily: "'Courier New', Courier, monospace", background: 'white', color: 'black' }}>
            <div className="text-center space-y-px">
                <p className="font-bold uppercase text-base">{company.nombreComercial}</p>
                <p className="font-bold text-sm" style={{textShadow: '0.5px 0 0 #000'}}>RUC: {company.ruc}</p>
                <p className="uppercase text-[8pt]">{company.direccion}</p>
            </div>

            <div className="divider my-2 border-t border-dashed border-black"></div>
            
            <div className="text-center">
                <p className="font-bold text-sm uppercase" style={{ textShadow: '0.5px 0 0 #000' }}>{invoice.tipoDoc}</p>
                <p className="font-bold text-sm" style={{ textShadow: '0.5px 0 0 #000' }}>{invoice.serieCorrelativo}</p>
            </div>

            {invoice.docAfectado && (
              <>
                 <div className="divider my-2 border-t border-dashed border-black"></div>
                 <p className="font-bold uppercase">MODIFICA: {invoice.docAfectado}</p>
                 <p className="uppercase">MOTIVO: {invoice.motivoEmision}</p>
              </>
            )}
            
            <div className="divider my-2 border-t border-dashed border-black"></div>

            <div className="space-y-px">
                 <p className="uppercase"><span style={{textShadow: '0.5px 0 0 #000'}} className="font-bold">CLIENTE:</span><span> {client.rznSocial}</span></p>
                 <p className="uppercase"><span style={{textShadow: '0.5px 0 0 #000'}} className="font-bold">{client.tipoDoc}:</span> {client.numDoc}</p>
            </div>

            <div className="grid grid-cols-2 mt-2">
                 <span><span style={{textShadow: '0.5px 0 0 #000'}} className="font-bold">FECHA:</span> {formatDate(invoice.fechaEmision)}</span>
                 <span className="text-right">HORA: {formatTime(invoice.horaEmision)}</span>
            </div>

            <div className="divider mt-1 mb-1 border-t border-dashed border-black"></div>
            <table className="w-full">
                <thead>
                    <tr className="font-bold">
                        <th className="text-left w-[15%]">CANT</th>
                        <th className="text-left">DESCRIPCION</th>
                        <th className="text-right w-[30%]">PRECIO</th>
                    </tr>
                </thead>
            </table>
            <div className="divider mt-1 border-t border-dashed border-black"></div>

            <table className="items-table w-full">
                <tbody>
                    {items.map((item, index) => (
                        <React.Fragment key={index}>
                          <tr className="item-line">
                              <td className="align-top pr-1">{item.quantity}</td>
                              <td className="uppercase align-top pr-1">{item.description}</td>
                              <td className="text-right align-top">{formatCurrency(item.total)}</td>
                          </tr>
                        </React.Fragment>
                    ))}
                </tbody>
            </table>

            <div className="divider my-2 border-t border-dashed border-black"></div>
            
            <div className="space-y-1 mt-2 font-mono">
              <div className="flex justify-between">
                  <span className="font-bold">TOTAL GRAVADO:</span>
                  <span className="font-bold">(S/) {formatCurrency(totals.mtoOperGravadas)}</span>
              </div>
              <div className="flex justify-between">
                  <span className="font-bold">I.G.V:</span>
                  <span className="font-bold">(S/) {formatCurrency(totals.mtoIGV)}</span>
              </div>
              <div className="flex justify-between font-bold text-base">
                  <span>TOTAL:</span>
                  <span>(S/) {formatCurrency(totals.mtoImpVenta)}</span>
              </div>
            </div>
            
            <p className="mt-2 text-xs uppercase">SON: {totals.leyenda}</p>
            
            <div className="divider my-2 border-t border-dashed border-black"></div>
            <div className="mt-2 space-y-px">
                <p>COND.VENTA: {payment.condVenta}</p>
                 {payment.payments.map((p, i) => (
                    <p key={i} className="uppercase">{p.method}: S/ {p.amount.toFixed(2)}</p>
                ))}
                <p>Observaciones: </p>
            </div>
            
            <div className="flex flex-col items-center justify-center my-2">
                <canvas ref={qrCanvasRef} />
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
        <div className="p-4 max-h-[70vh] overflow-y-auto">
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
