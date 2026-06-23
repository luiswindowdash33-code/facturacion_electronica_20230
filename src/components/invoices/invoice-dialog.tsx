'use client';

import * as React from 'react';
import { useEffect, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Printer, AlertCircle, FileDown } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import QRCode from 'qrcode';
import Image from 'next/image';
import { sunatUnits } from '@/lib/constants';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

interface InvoiceDialogProps {
  isOpen: boolean;
  onClose: () => void;
  xmlBase64: string | null;
  logoBase64: string | null;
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
    email: string;
    phone: string;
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
    motivoEmision?: string;
    ruc: string;
  };
  client: {
    numDoc: string;
    rznSocial: string;
    direccion: string;
  };
  items: {
      quantity: number;
      code: string;
      description: string;
      unitCode: string;
      vvu: number;
      pu: number;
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

export function InvoiceDialog({ isOpen, onClose, xmlBase64, logoBase64 }: InvoiceDialogProps) {
  const { toast } = useToast();
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const invoiceRef = useRef<HTMLDivElement>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const parseXml = async () => {
      if (!isOpen) return;
      
      setLoading(true);
      setParsedData(null);
      setErrorMessage(null);
      
      if (!xmlBase64) {
        setTimeout(() => {
            if (!xmlBase64 && isOpen) {
                setErrorMessage("El XML del comprobante no está disponible.");
                setLoading(false);
            }
        }, 1000);
        return;
      }

      try {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlBase64.trim(), "application/xml");
        
        if (xmlDoc.querySelector('parsererror')) {
            throw new Error(`Error de formato XML.`);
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
        
        const isCreditNote = xmlDoc.getElementsByTagName('CreditNote').length > 0;
        const docNode = isCreditNote ? xmlDoc.getElementsByTagName('CreditNote')[0] : xmlDoc.getElementsByTagName('Invoice')[0];
        
        const tipoDocCod = getTagValue(docNode, isCreditNote ? 'cbc:CreditNoteTypeCode' : 'cbc:InvoiceTypeCode');
        let tipoDocString = 'COMPROBANTE ELECTRÓNICO';
        if (isCreditNote) tipoDocString = 'NOTA DE CRÉDITO ELECTRÓNICA';
        else if (tipoDocCod === '01') tipoDocString = 'FACTURA ELECTRÓNICA';
        else if (tipoDocCod === '03') tipoDocString = 'BOLETA DE VENTA ELECTRÓNICA';

        const supplierParty = docNode.getElementsByTagName('cac:AccountingSupplierParty')[0];
        const customerParty = docNode.getElementsByTagName('cac:AccountingCustomerParty')[0];
        const itemNodes = Array.from(docNode.getElementsByTagName(isCreditNote ? 'cac:CreditNoteLine' : 'cac:InvoiceLine'));

        const items = itemNodes.map(item => {
            const vvu = parseFloat(getTagValue(item, 'cac:Price/cbc:PriceAmount') || '0');
            const pu = parseFloat(getTagValue(item, 'cac:PricingReference/cac:AlternativeConditionPrice/cbc:PriceAmount') || '0');
            const qtyNode = item.getElementsByTagName(isCreditNote ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity')[0];
            const quantity = parseFloat(qtyNode?.textContent || '0');
            return {
              quantity,
              code: getTagValue(item, 'cac:Item/cac:SellersItemIdentification/cbc:ID'),
              description: getTagValue(item, 'cac:Item/cbc:Description'),
              unitCode: qtyNode?.getAttribute('unitCode') || 'NIU',
              vvu,
              pu,
              total: pu * quantity,
            };
        });
        
        const serieCorrelativo = getTagValue(docNode, 'cbc:ID');
        const companyRuc = getTagValue(supplierParty, 'cac:Party/cac:PartyIdentification/cbc:ID');
        const clientNumDoc = getTagValue(customerParty, 'cac:Party/cac:PartyIdentification/cbc:ID');
        const clientTipoDocCod = customerParty.getElementsByTagName('cac:PartyIdentification')[0]?.getElementsByTagName('cbc:ID')[0]?.getAttribute('schemeID') || (clientNumDoc.length === 11 ? '6' : '1');
        const issueDate = getTagValue(docNode, 'cbc:IssueDate');
        
        const digestValue = getTagValue(docNode.querySelector('ds\\:DigestValue, DigestValue'), 'ds:DigestValue');
        const taxTotalNode = docNode.getElementsByTagName('cac:TaxTotal')[0];
        let legalMonetaryTotalNode = docNode.getElementsByTagName(isCreditNote ? 'cac:RequestedMonetaryTotal' : 'cac:LegalMonetaryTotal')[0];

        const totalIgv = parseFloat(getTagValue(taxTotalNode, 'cbc:TaxAmount') || '0');
        const totalVenta = parseFloat(getTagValue(legalMonetaryTotalNode, 'cbc:PayableAmount') || '0');
        const totalGravada = isCreditNote 
            ? parseFloat(getTagValue(taxTotalNode?.getElementsByTagName('cac:TaxSubtotal')[0], 'cbc:TaxableAmount') || '0')
            : parseFloat(getTagValue(legalMonetaryTotalNode, 'cbc:LineExtensionAmount') || '0');

        const leyenda = Array.from(docNode.getElementsByTagName('cbc:Note')).find(node => node.getAttribute('languageLocaleID') === '1000')?.textContent?.trim() || '';

        const [serie, numero] = serieCorrelativo.split('-');
        const qrData = `${companyRuc}|${tipoDocCod}|${serie}|${numero}|${totalIgv.toFixed(2)}|${totalVenta.toFixed(2)}|${issueDate}|${clientTipoDocCod}|${clientNumDoc}|${digestValue}`;
        
        let docAfectado, motivoEmision;
        if (isCreditNote) {
            const discNode = docNode.getElementsByTagName('cac:DiscrepancyResponse')[0];
            docAfectado = getTagValue(discNode, 'cbc:ReferenceID');
            motivoEmision = getTagValue(discNode, 'cbc:Description');
        }

        setParsedData({
          company: {
            ruc: companyRuc,
            razonSocial: getTagValue(supplierParty, 'cac:Party/cac:PartyLegalEntity/cbc:RegistrationName'),
            nombreComercial: getTagValue(supplierParty, 'cac:Party/cac:PartyName/cbc:Name'),
            direccion: getTagValue(supplierParty, 'cac:Party/cac:PartyLegalEntity/cac:RegistrationAddress/cac:AddressLine/cbc:Line'),
            distrito: getTagValue(supplierParty, 'cac:Party/cac:PartyLegalEntity/cac:RegistrationAddress/cbc:District'),
            provincia: getTagValue(supplierParty, 'cac:Party/cac:PartyLegalEntity/cac:RegistrationAddress/cbc:CountrySubentity'),
            departamento: getTagValue(supplierParty, 'cac:Party/cac:PartyLegalEntity/cac:RegistrationAddress/cbc:CityName'),
            email: getTagValue(supplierParty, 'cac:Party/cac:Contact/cbc:ElectronicMail'),
            phone: getTagValue(supplierParty, 'cac:Party/cac:Contact/cbc:Telephone'),
            logoBase64,
          },
          invoice: {
            serieCorrelativo,
            fechaEmision: issueDate,
            horaEmision: getTagValue(docNode, 'cbc:IssueTime'),
            fechaVencimiento: getTagValue(docNode, 'cbc:DueDate') || issueDate,
            tipoMoneda: getTagValue(docNode, 'cbc:DocumentCurrencyCode'),
            tipoDoc: tipoDocString,
            tipoDocCod,
            digestValue,
            docAfectado,
            motivoEmision,
            ruc: companyRuc,
          },
          client: {
            numDoc: clientNumDoc,
            rznSocial: getTagValue(customerParty, 'cac:Party/cac:PartyLegalEntity/cbc:RegistrationName'),
            direccion: getTagValue(customerParty, 'cac:Party/cac:PartyLegalEntity/cac:RegistrationAddress/cac:AddressLine/cbc:Line'),
          },
          items,
          totals: { gravada: totalGravada, igv: totalIgv, total: totalVenta, leyenda },
          payment: {
            formaPago: getTagValue(docNode, 'cac:PaymentTerms/cbc:PaymentMeansID'),
            guiaRemision: null,
          },
          qrData,
          sunatResolution: "Autorizado mediante Resolución de Intendencia N° 034-005-0005244/SUNAT"
        });
        setLoading(false);
        
        setTimeout(() => {
          if (qrCanvasRef.current) {
            QRCode.toCanvas(qrCanvasRef.current, qrData, { width: 120, margin: 1, errorCorrectionLevel: 'H' });
          }
        }, 50);

      } catch (error) {
        setErrorMessage("Error al procesar el XML.");
        setLoading(false);
      }
    };
    parseXml();
  }, [isOpen, xmlBase64, logoBase64]);

  const handlePrint = () => {
    const printContent = invoiceRef.current;
    if (!printContent) return;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) return;

    let qrImgHtml = '';
    if (qrCanvasRef.current) {
        qrImgHtml = `<img src="${qrCanvasRef.current.toDataURL('image/png')}" style="width: 120px; height: 120px; display: block; margin: 10px auto;" />`;
    }

    let logoHtml = '';
    if (parsedData?.company.logoBase64) {
        logoHtml = `<img src="${parsedData.company.logoBase64}" style="width: 160px; height: 112px; object-fit: contain; display: block;" />`;
    } else {
        logoHtml = `<div style="width: 160px; height: 112px; border: 2px dashed #ccc; display: flex; align-items: center; justify-content: center; color: #999; font-weight: bold;">LOGO</div>`;
    }

    let htmlToPrint = printContent.innerHTML;
    // Sustitución de componentes interactivos por HTML estático para la impresora
    htmlToPrint = htmlToPrint.replace(/<div class="relative w-40 h-28 flex-shrink-0">.*?<\/div>/s, `<div style="width: 160px; height: 112px; flex-shrink: 0;">${logoHtml}</div>`);
    htmlToPrint = htmlToPrint.replace(/<canvas.*?><\/canvas>/, qrImgHtml);

    const printStyles = `
      <style>
        @page { size: A4; margin: 8mm; }
        body { margin: 0; padding: 0; background: white; font-family: Arial, sans-serif; color: black; }
        #print-wrapper { width: 190mm; margin: 0 auto; box-sizing: border-box; }
        * { box-sizing: border-box; }
        .grid { display: grid; }
        .grid-cols-12 { grid-template-columns: repeat(12, 1fr); }
        .grid-cols-2 { grid-template-columns: repeat(2, 1fr); }
        .grid-cols-\\[130px_1fr\\] { grid-template-columns: 130px 1fr; }
        .grid-cols-\\[140px_1fr\\] { grid-template-columns: 140px 1fr; }
        .grid-cols-\\[1fr_260px\\] { grid-template-columns: 1fr 260px; }
        .col-span-7 { grid-column: span 7 / span 7; }
        .col-span-5 { grid-column: span 5 / span 5; }
        .col-span-2 { grid-column: span 2 / span 2; }
        .gap-4 { gap: 1rem; }
        .gap-6 { gap: 1.5rem; }
        .border { border: 1px solid black; }
        .border-2 { border: 2px solid black; }
        .border-t-2 { border-top: 2px solid black; }
        .border-gray-400 { border-color: #999; }
        .bg-gray-100 { background-color: #f3f4f6 !important; -webkit-print-color-adjust: exact; }
        .p-1 { padding: 0.25rem; }
        .p-2 { padding: 0.5rem; }
        .p-3 { padding: 0.75rem; }
        .p-4 { padding: 1rem; }
        .p-10 { padding: 2.5rem; }
        .px-2 { padding-left: 0.5rem; padding-right: 0.5rem; }
        .py-1 { padding-top: 0.25rem; padding-bottom: 0.25rem; }
        .py-2 { padding-top: 0.5rem; padding-bottom: 0.5rem; }
        .text-center { text-align: center; }
        .text-right { text-align: right; }
        .text-xl { font-size: 1.25rem; }
        .text-2xl { font-size: 1.5rem; }
        .text-base { font-size: 1rem; }
        .font-bold { font-weight: bold; }
        .uppercase { text-transform: uppercase; }
        .tabular-nums { font-variant-numeric: tabular-nums; }
        .m-0 { margin: 0; }
        .mb-1 { margin-bottom: 0.25rem; }
        .mt-4 { margin-top: 1rem; }
        .mt-6 { margin-top: 1.5rem; }
        .w-full { width: 100%; }
        .flex { display: flex; }
        .flex-col { flex-direction: column; }
        .items-start { align-items: flex-start; }
        .items-center { align-items: center; }
        .items-stretch { align-items: stretch; }
        .justify-center { justify-content: center; }
        .flex-shrink-0 { flex-shrink: 0; }
        .flex-1 { flex: 1; }
        .space-y-1 > * + * { margin-top: 0.25rem; }
        .leading-none { line-height: 1; }
        .leading-tight { line-height: 1.25; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #999; padding: 6px; }
      </style>
    `;

    doc.open();
    doc.write(`
      <html>
        <head>
          <title>Impresión de Comprobante</title>
          ${printStyles}
        </head>
        <body>
          <div id="print-wrapper">
            ${htmlToPrint}
          </div>
        </body>
      </html>
    `);
    doc.close();

    iframe.contentWindow?.focus();
    setTimeout(() => {
        iframe.contentWindow?.print();
        setTimeout(() => document.body.removeChild(iframe), 500);
    }, 500);
  };

  const handleDownloadPdf = async () => {
    if (!invoiceRef.current || !parsedData) return;
    setIsExporting(true);
    try {
        let qrImgUrl = '';
        if (qrCanvasRef.current) qrImgUrl = qrCanvasRef.current.toDataURL('image/png');

        const canvas = await html2canvas(invoiceRef.current, {
            scale: 2,
            useCORS: true,
            onclone: (documentClone) => {
                const invoiceDiv = documentClone.getElementById('invoice-view-area');
                if (invoiceDiv) {
                    invoiceDiv.style.width = '1000px';
                    invoiceDiv.style.transform = 'none';
                    invoiceDiv.style.padding = '40px';
                }
                const img = documentClone.createElement('img');
                img.src = qrImgUrl;
                img.style.width = '120px';
                img.style.height = '120px';
                documentClone.querySelector('canvas')?.parentNode?.replaceChild(img, documentClone.querySelector('canvas')!);
            }
        });

        const pdf = new jsPDF('p', 'mm', 'a4');
        const imgWidth = pdf.internal.pageSize.getWidth() - 20;
        pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 10, 10, imgWidth, (canvas.height * imgWidth) / canvas.width);
        pdf.save(`${parsedData.invoice.serieCorrelativo}.pdf`);
    } catch (e) {
        toast({ variant: 'destructive', title: 'Error', description: 'Error al generar PDF.' });
    } finally {
        setIsExporting(false);
    }
  };

  const renderContent = () => {
    if (errorMessage) return <div className="p-8 text-center text-red-600 font-bold">{errorMessage}</div>;
    if (loading || !parsedData) return <div className="p-20 flex flex-col items-center gap-4"><Loader2 className="h-10 w-10 animate-spin text-primary"/><p className="text-sm font-medium">Procesando factura...</p></div>;
    
    const { company, invoice, client, items, totals, payment } = parsedData;

    return (
        <div id="invoice-view-area" ref={invoiceRef} className="bg-white text-black p-10 text-left shadow-sm" style={{ width: '1000px', minWidth: '1000px', fontFamily: 'Arial, sans-serif' }}>
            <div className="grid grid-cols-12 gap-6 items-center">
                 <div className="col-span-7 flex items-start gap-4">
                    <div className="relative w-40 h-28 flex-shrink-0">
                        {company.logoBase64 ? <Image src={company.logoBase64} alt="Logo" layout="fill" objectFit="contain"/> : <div className="w-full h-full border-2 border-dashed border-gray-300 flex items-center justify-center text-gray-400 font-bold">LOGO</div>}
                    </div>
                    <div className="flex-1">
                         <p className="font-bold text-2xl leading-none mb-1" style={{ fontSize: '24px' }}>{company.nombreComercial}</p>
                         <p className="text-[12px] leading-tight m-0">{company.direccion}</p>
                         <p className="text-[12px] leading-tight m-0">{company.distrito} - {company.provincia} - {company.departamento}</p>
                         <p className="text-[12px] leading-tight m-0">Tel: {company.phone || '-'}</p>
                         <p className="text-[12px] leading-tight m-0">Email: {company.email || '-'}</p>
                    </div>
                </div>
                <div className="col-span-5 border-2 border-black text-center py-2 bg-white">
                    <p className="font-bold text-xl m-0">R.U.C. N° {company.ruc}</p>
                    <p className="font-bold text-xl uppercase m-0 py-1">{invoice.tipoDoc}</p>
                    <p className="font-bold text-2xl m-0">{invoice.serieCorrelativo}</p>
                </div>
            </div>

            {invoice.docAfectado && (
              <div className="mt-4 border border-gray-400 text-[12px]">
                  <div className="font-bold bg-gray-100 p-1 px-2">INFORMACIÓN DE REFERENCIA</div>
                  <div className="p-2 grid grid-cols-[140px_1fr] gap-x-2">
                    <span className="font-bold">Documento Afectado:</span><span>{invoice.docAfectado}</span>
                    <span className="font-bold">Motivo:</span><span>{invoice.motivoEmision}</span>
                  </div>
              </div>
            )}
            
            <div className="mt-6 grid grid-cols-2 gap-4">
                <div className="border border-gray-400 text-[13px]">
                    <div className="font-bold bg-gray-100 p-1 px-2">DATOS DEL CLIENTE</div>
                    <div className="p-3 grid grid-cols-[140px_1fr] gap-y-1 gap-x-2">
                        <span className="font-bold">Razón Social:</span><span className="uppercase">{client.rznSocial}</span>
                        <span className="font-bold">{invoice.tipoDocCod === '01' ? 'RUC' : 'DNI/DOC'}:</span><span>{client.numDoc}</span>
                        <span className="font-bold">Dirección:</span><span>{client.direccion || '-'}</span>
                    </div>
                </div>
                <div className="border border-gray-400 text-[13px]">
                     <div className="font-bold bg-gray-100 p-1 px-2">INFORMACIÓN DEL COMPROBANTE</div>
                     <div className="p-3 grid grid-cols-[140px_1fr] gap-y-1 gap-x-2">
                        <span className="font-bold">Fecha Emisión:</span><span>{format(new Date(invoice.fechaEmision + 'T00:00:00'), 'dd/MM/yyyy')}</span>
                        <span className="font-bold">Forma de Pago:</span><span className="uppercase">{payment.formaPago || 'CONTADO'}</span>
                        <span className="font-bold">Fecha Venc.:</span><span>{format(new Date(invoice.fechaVencimiento + 'T00:00:00'), 'dd/MM/yyyy')}</span>
                        <span className="font-bold">Moneda:</span><span>SOLES</span>
                     </div>
                </div>
            </div>

            <table className="w-full mt-6 border-collapse border border-gray-400 text-[13px]">
                <thead className="bg-gray-100 font-bold text-center">
                    <tr>
                        <th className="border border-gray-400 p-2 w-[8%]">CANT.</th>
                        <th className="border border-gray-400 p-2 w-[8%]">UND.</th>
                        <th className="border border-gray-400 p-2 w-[10%]">CÓD.</th>
                        <th className="border border-gray-400 p-2 text-left">DESCRIPCIÓN</th>
                        <th className="border border-gray-400 p-2 w-[10%]">V/U</th>
                        <th className="border border-gray-400 p-2 w-[10%]">P/U</th>
                        <th className="border border-gray-400 p-2 w-[12%] text-right">TOTAL</th>
                    </tr>
                </thead>
                <tbody>
                    {items.map((item, i) => (
                        <tr key={i}>
                            <td className="border border-gray-400 p-2 text-center">{item.quantity}</td>
                            <td className="border border-gray-400 p-2 text-center">{sunatUnits.find(u => u.code === item.unitCode)?.abbreviation || item.unitCode}</td>
                            <td className="border border-gray-400 p-2 text-center">{item.code}</td>
                            <td className="border border-gray-400 p-2 uppercase">{item.description}</td>
                            <td className="border border-gray-400 p-2 text-center">{item.vvu.toFixed(2)}</td>
                            <td className="border border-gray-400 p-2 text-center">{item.pu.toFixed(2)}</td>
                            <td className="border border-gray-400 p-2 text-right font-bold">{item.total.toFixed(2)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            
            <div className="mt-4 text-[12px]"><p className="uppercase"><span className="font-bold">SON:</span> {totals.leyenda}</p></div>

            <div className="mt-6 grid grid-cols-[1fr,260px] gap-6 items-stretch">
                <div className="border border-gray-400 p-4 flex items-center gap-6 h-full bg-white">
                    <canvas ref={qrCanvasRef} className="flex-shrink-0" />
                    <div className="text-[10px] text-center space-y-1">
                        <p>Representación Impresa de la {invoice.tipoDoc.toUpperCase()}. Consulte validez en www.sunat.gob.pe</p>
                        <p className="font-bold">Código Hash: {invoice.digestValue || 'N/A'}</p>
                        <p className="font-bold">{parsedData.sunatResolution}</p>
                    </div>
                </div>
                <div className="border border-gray-400 text-[14px] flex flex-col justify-center h-full px-4 py-2 bg-white">
                     <div className="grid grid-cols-[1fr,auto] gap-x-4 gap-y-1">
                        <p>Op. Gravada:</p><p className="text-right tabular-nums">S/ {totals.gravada.toFixed(2)}</p>
                        <p>I.G.V. 18.00%:</p><p className="text-right tabular-nums">S/ {totals.igv.toFixed(2)}</p>
                        <div className="col-span-2 border-t-2 border-black my-1"></div>
                        <p className="font-bold text-base">TOTAL:</p><p className="font-bold text-base text-right tabular-nums">S/ {totals.total.toFixed(2)}</p>
                    </div>
                </div>
            </div>
        </div>
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-[95vw] sm:max-w-4xl p-0 overflow-hidden flex flex-col h-[90vh]">
        <DialogHeader className="p-4 border-b bg-background"><DialogTitle>Vista Previa del Comprobante</DialogTitle></DialogHeader>
        <div className="flex-1 overflow-auto bg-slate-100 flex md:justify-center items-start">
            <div className="shadow-2xl m-4 origin-top-left md:origin-top">
                {renderContent()}
            </div>
        </div>
        <DialogFooter className="p-4 border-t bg-background flex flex-col sm:flex-row gap-2">
          <Button variant="secondary" onClick={handleDownloadPdf} disabled={loading || isExporting} className="w-full sm:w-auto">
            {isExporting ? <Loader2 className="h-4 w-4 animate-spin mr-2"/> : <FileDown className="h-4 w-4 mr-2"/>} Descargar PDF A4
          </Button>
          <Button onClick={handlePrint} disabled={loading} className="w-full sm:w-auto"><Printer className="h-4 w-4 mr-2"/>Imprimir</Button>
          <Button variant="outline" onClick={onClose} className="w-full sm:w-auto">Cerrar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}