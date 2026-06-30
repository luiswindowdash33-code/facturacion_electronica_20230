'use client';

import * as React from 'react';
import { useEffect, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Printer } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import QRCode from 'qrcode';
import { supabaseClient } from '@/lib/supabaseClient';
import detraccionesData from '@/lib/detracciones.json';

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
  detraction?: {
    serviceCode: string;
    serviceDescription: string;
    bankAccount: string;
    percentage: number;
    amount: number;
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
      
      if (!xmlBase64) {
        setLoading(false);
        return;
      }

      try {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlBase64, "application/xml");
        
        const errorNode = xmlDoc.querySelector('parsererror');
        if (errorNode) throw new Error("El formato del XML es inválido.");
        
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

        if (!docNode) throw new Error("Documento no encontrado.");
        
        const tipoDocCod = getTagValue(docNode, isCreditNote ? 'cbc:CreditNoteTypeCode' : 'cbc:InvoiceTypeCode');
        let tipoDocString = isCreditNote ? 'NOTA DE CRÉDITO ELECTRÓNICA' : (tipoDocCod === '01' ? 'FACTURA ELECTRÓNICA' : 'BOLETA ELECTRÓNICA');

        const supplierParty = docNode.getElementsByTagName('cac:AccountingSupplierParty')[0];
        const customerParty = docNode.getElementsByTagName('cac:AccountingCustomerParty')[0];
        const itemNodes = docNode.getElementsByTagName(isCreditNote ? 'cac:CreditNoteLine' : 'cac:InvoiceLine');
        
        const items = Array.from(itemNodes).map(item => {
            const vvu = parseFloat(getTagValue(item, 'cac:Price/cbc:PriceAmount') || '0');
            const qty = parseFloat(getTagValue(item, isCreditNote ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity') || '0');
            const pricingRef = item.getElementsByTagName('cac:PricingReference')[0];
            const puWithTax = parseFloat(getTagValue(pricingRef?.getElementsByTagName('cac:AlternativeConditionPrice')[0], 'cbc:PriceAmount') || '0');

            return {
                quantity: qty,
                unit: getAttributeValue(item, 'unitCode', isCreditNote ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity') || 'NIU',
                description: getTagValue(item.getElementsByTagName('cac:Item')[0], 'cbc:Description'),
                unitPrice: vvu,
                total: puWithTax * qty,
            }
        });
        
        const serieCorrelativo = getTagValue(docNode, 'cbc:ID');
        const companyRuc = getTagValue(supplierParty?.getElementsByTagName('cac:PartyIdentification')[0], 'cbc:ID');
        const clientPartyIdNode = customerParty?.getElementsByTagName('cac:PartyIdentification')[0];
        const clientNumDoc = clientPartyIdNode ? getTagValue(clientPartyIdNode, 'cbc:ID') : '';
        const clientTipoDocCod = clientPartyIdNode ? getAttributeValue(clientPartyIdNode.getElementsByTagName('cbc:ID')[0], 'schemeID') : '';
        
        const taxTotalNode = docNode.getElementsByTagName('cac:TaxTotal')[0];
        
        // CORRECCIÓN: Intentar leer de ambos nodos posibles para el total
        const monetaryTotalNode = docNode.getElementsByTagName('cac:LegalMonetaryTotal')[0] || docNode.getElementsByTagName('cac:RequestedMonetaryTotal')[0];

        // --- DETRACCIÓN ---
        const detTerms = Array.from(docNode.getElementsByTagName('cac:PaymentTerms')).find(n => getTagValue(n, 'cbc:ID') === 'Detraccion');
        const detMeans = Array.from(docNode.getElementsByTagName('cac:PaymentMeans')).find(n => getTagValue(n, 'cbc:ID') === 'Detraccion');
        let det;
        if (detTerms) {
            const sCode = getTagValue(detTerms, 'cbc:PaymentMeansID');
            const act = detraccionesData.find(d => d.code === sCode);
            det = {
                serviceCode: sCode,
                serviceDescription: act ? act.description : "Detracción",
                bankAccount: detMeans ? getTagValue(detMeans, 'cac:PayeeFinancialAccount/cbc:ID') : '',
                percentage: parseFloat(getTagValue(detTerms, 'cbc:PaymentPercent') || '0'),
                amount: parseFloat(getTagValue(detTerms, 'cbc:Amount') || '0')
            };
        }

        let paymentDetails: { method: string, amount: number }[] = [];
        const { data: dbPayments } = await supabaseClient.from('DETALLE_PAGOS').select('metodo_pago, monto').eq('serie_correlativo_factura', serieCorrelativo);
        if (dbPayments) paymentDetails = dbPayments.map(p => ({ method: p.metodo_pago, amount: p.monto }));

        const discrepancyNode = docNode.getElementsByTagName('cac:DiscrepancyResponse')[0];
        const digestValue = xmlDoc.getElementsByTagName('ds:DigestValue')[0]?.textContent || xmlDoc.getElementsByTagName('DigestValue')[0]?.textContent || 'N/A';

        setParsedData({
          company: {
            ruc: companyRuc,
            nombreComercial: getTagValue(supplierParty?.getElementsByTagName('cac:PartyName')[0], 'cbc:Name'),
            direccion: getTagValue(supplierParty?.getElementsByTagName('cac:RegistrationAddress')[0], 'cbc:Line'),
          },
          invoice: {
            serieCorrelativo,
            fechaEmision: getTagValue(docNode, 'cbc:IssueDate'),
            horaEmision: getTagValue(docNode, 'cbc:IssueTime'),
            tipoDocCod,
            tipoDoc: tipoDocString,
            docAfectado: isCreditNote ? getTagValue(discrepancyNode, 'cbc:ReferenceID') : undefined,
            motivoEmision: isCreditNote ? getTagValue(discrepancyNode, 'cbc:Description') : undefined,
            digestValue,
          },
          client: {
            numDoc: clientNumDoc,
            rznSocial: getTagValue(customerParty?.getElementsByTagName('cac:PartyLegalEntity')[0], 'cbc:RegistrationName'),
            tipoDoc: clientTipoDocCod === '6' ? 'RUC' : 'DNI',
            tipoDocCod: clientTipoDocCod,
          },
          items,
          totals: {
            mtoOperGravadas: isCreditNote ? parseFloat(getTagValue(taxTotalNode?.getElementsByTagName('cac:TaxSubtotal')[0], 'cbc:TaxableAmount') || '0') : parseFloat(getTagValue(monetaryTotalNode, 'cbc:LineExtensionAmount') || '0'),
            mtoIGV: parseFloat(getTagValue(taxTotalNode, 'cbc:TaxAmount') || '0'),
            mtoImpVenta: parseFloat(getTagValue(monetaryTotalNode, 'cbc:PayableAmount') || '0'),
            leyenda: Array.from(docNode.getElementsByTagName('cbc:Note')).find(n => getAttributeValue(n, 'languageLocaleID') === '1000')?.textContent || '',
          },
          payment: {
            condVenta: getTagValue(docNode, 'cac:PaymentTerms/cbc:PaymentMeansID') || 'CONTADO',
            payments: paymentDetails,
          },
          detraction: det,
          qrData: `${companyRuc}|${tipoDocCod}|${serieCorrelativo.split('-')[0]}|${serieCorrelativo.split('-')[1]}|${parseFloat(getTagValue(taxTotalNode, 'cbc:TaxAmount') || '0').toFixed(2)}|${parseFloat(getTagValue(monetaryTotalNode, 'cbc:PayableAmount') || '0').toFixed(2)}|${getTagValue(docNode, 'cbc:IssueDate')}|${clientTipoDocCod}|${clientNumDoc}|${digestValue}`,
        });

      } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error', description: error.message });
      } finally {
        setLoading(false);
      }
    };
    if (isOpen) parseXml();
  }, [isOpen, xmlBase64, toast]);

  useEffect(() => {
    if (parsedData && qrCanvasRef.current) {
      QRCode.toCanvas(qrCanvasRef.current, parsedData.qrData, { width: 120, margin: 1, errorCorrectionLevel: 'H' });
    }
  }, [parsedData]);

  const handlePrint = () => {
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    document.body.appendChild(iframe);
    const printDoc = iframe.contentWindow?.document;
    if (!printDoc || !ticketRef.current) {
        if (iframe) document.body.removeChild(iframe);
        return;
    }
    const qrImg = qrCanvasRef.current ? `<img src="${qrCanvasRef.current.toDataURL('image/png')}" style="display: block; margin: 10px auto; width: 120px; height: 120px;" />` : '';
    const html = ticketRef.current.innerHTML.replace(/<canvas.*?><\/canvas>/, qrImg);
    
    printDoc.open();
    printDoc.write(`<html><head><style>
        @media print { @page { size: 80mm auto; margin: 2mm; } body { font-family: 'Courier New', monospace; font-size: 9pt; color: #000; } }
        .text-center { text-align: center; } .text-right { text-align: right; } .font-bold { font-weight: bold; } .uppercase { text-transform: uppercase; }
        .divider { border-top: 1px dashed #000; margin: 5px 0; }
        .det-box { border: 1px solid #000; padding: 2px; margin-top: 5px; font-size: 8pt; }
    </style></head><body>${html}</body></html>`);
    printDoc.close();
    iframe.onload = () => { iframe.contentWindow?.focus(); iframe.contentWindow?.print(); setTimeout(() => document.body.removeChild(iframe), 500); };
  };

  const renderContent = () => {
    if (loading) return <div className="flex justify-center items-center h-64"><Loader2 className="h-8 w-8 animate-spin" /></div>;
    if (!parsedData) return <div className="text-center h-64 flex items-center justify-center"><p>Error al cargar.</p></div>;
    
    const { company, invoice, client, items, totals, payment, detraction } = parsedData;

    return (
        <div id="ticket-content" ref={ticketRef} className="font-mono text-xs p-1" style={{ background: 'white', color: 'black' }}>
            <div className="text-center">
                <p className="font-bold uppercase text-base">{company.nombreComercial}</p>
                <p className="font-bold">RUC: {company.ruc}</p>
                <p className="uppercase" style={{fontSize: '7pt'}}>{company.direccion}</p>
            </div>
            <div className="divider border-top-1 border-dashed border-black my-2"></div>
            <div className="text-center uppercase font-bold">
                <p>{invoice.tipoDoc}</p>
                <p>{invoice.serieCorrelativo}</p>
            </div>
            {invoice.docAfectado && (
              <div style={{ marginTop: '5px', fontSize: '8pt' }}>
                <p><strong>MODIFICA:</strong> {invoice.docAfectado}</p>
                <p><strong>MOTIVO:</strong> {invoice.motivoEmision}</p>
              </div>
            )}
            <div className="divider border-top-1 border-dashed border-black my-2"></div>
            <p className="uppercase"><span className="font-bold">CLIENTE:</span> {client.rznSocial}</p>
            <p className="uppercase"><span className="font-bold">{client.tipoDoc}:</span> {client.numDoc}</p>
            <div className="grid grid-cols-2 mt-1">
                <span>FECHA: {invoice.fechaEmision}</span>
                <span className="text-right">{invoice.horaEmision}</span>
            </div>
            <div className="divider border-top-1 border-dashed border-black my-2"></div>
            <table className="w-full">
                <thead><tr className="font-bold border-b border-black"><th className="text-left">CANT</th><th className="text-left">DESCRIPCIÓN</th><th className="text-right">TOTAL</th></tr></thead>
                <tbody>{items.map((it, i) => <tr key={i}><td className="align-top">{it.quantity}</td><td className="uppercase">{it.description}</td><td className="text-right">{it.total.toFixed(2)}</td></tr>)}</tbody>
            </table>
            <div className="divider border-top-1 border-dashed border-black my-2"></div>
            <div className="space-y-1 font-bold">
                <div className="flex justify-between"><span>GRAVADO:</span><span>S/ {totals.mtoOperGravadas.toFixed(2)}</span></div>
                <div className="flex justify-between"><span>I.G.V:</span><span>S/ {totals.mtoIGV.toFixed(2)}</span></div>
                <div className="flex justify-between text-base"><span>TOTAL:</span><span>S/ {totals.mtoImpVenta.toFixed(2)}</span></div>
            </div>
            {detraction && (
                <div className="det-box border border-black p-1 mt-2 text-[7pt]">
                    <p className="font-bold text-center border-b border-black mb-1">INFO DETRACCIÓN</p>
                    <p>Cta BN: {detraction.bankAccount}</p>
                    <div className="flex justify-between">
                        <span>Tasa: {detraction.percentage.toFixed(2)}</span>
                        <span className="font-bold">Monto: S/ {detraction.amount.toFixed(2)}</span>
                    </div>
                </div>
            )}
            <p className="mt-2 uppercase" style={{fontSize: '7pt'}}>{totals.leyenda}</p>
            <div className="divider border-top-1 border-dashed border-black my-2"></div>
            <p>CONDICIÓN: {payment.condVenta}</p>
            {payment.payments.map((p, i) => <p key={i} className="uppercase">{p.method}: S/ {p.amount.toFixed(2)}</p>)}
            <div className="flex flex-col items-center justify-center my-4"><canvas ref={qrCanvasRef} /></div>
            <div className="text-center" style={{fontSize: '6pt'}}>
                <p>Representación impresa, consulte validez en SUNAT.</p>
                <p>Hash: {invoice.digestValue}</p>
            </div>
        </div>
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-xs p-0 overflow-hidden"><DialogHeader className="p-4 pb-0"><DialogTitle>Ticket</DialogTitle></DialogHeader>
        <div className="p-4 max-h-[70vh] overflow-y-auto">{renderContent()}</div>
        <DialogFooter className="p-4 pt-0"><Button onClick={handlePrint} className="w-full"><Printer className="mr-2 h-4 w-4" />Imprimir</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
