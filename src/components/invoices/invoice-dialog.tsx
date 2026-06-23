'use client';

import * as React from 'react';
import { useEffect, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Printer, FileDown } from 'lucide-react';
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
        setErrorMessage("Cargando documento...");
        setLoading(true);
        return;
      }

      try {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlBase64.trim(), "application/xml");
        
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
        let tipoDocString = isCreditNote ? 'NOTA DE CRÉDITO ELECTRÓNICA' : (tipoDocCod === '01' ? 'FACTURA ELECTRÓNICA' : 'BOLETA DE VENTA ELECTRÓNICA');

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
        
        const taxTotalNode = docNode.getElementsByTagName('cac:TaxTotal')[0];
        let legalMonetaryTotalNode = docNode.getElementsByTagName(isCreditNote ? 'cac:RequestedMonetaryTotal' : 'cac:LegalMonetaryTotal')[0];

        const totalIgv = parseFloat(getTagValue(taxTotalNode, 'cbc:TaxAmount') || '0');
        const totalVenta = parseFloat(getTagValue(legalMonetaryTotalNode, 'cbc:PayableAmount') || '0');
        const totalGravada = isCreditNote 
            ? parseFloat(getTagValue(taxTotalNode?.getElementsByTagName('cac:TaxSubtotal')[0], 'cbc:TaxableAmount') || '0')
            : parseFloat(getTagValue(legalMonetaryTotalNode, 'cbc:LineExtensionAmount') || '0');

        const leyenda = Array.from(docNode.getElementsByTagName('cbc:Note')).find(node => node.getAttribute('languageLocaleID') === '1000')?.textContent?.trim() || '';

        const [serie, numero] = serieCorrelativo.split('-');
        const issueDate = getTagValue(docNode, 'cbc:IssueDate');
        const digestValue = getTagValue(docNode.querySelector('ds\\:DigestValue, DigestValue'), 'ds:DigestValue');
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
    if (qrCanvasRef.current) qrImgHtml = `<img src="${qrCanvasRef.current.toDataURL('image/png')}" style="width: 120px; height: 120px; display: block;" />`;

    let logoHtml = parsedData?.company.logoBase64 
        ? `<img src="${parsedData.company.logoBase64}" style="width: 160px; height: 112px; object-fit: contain; display: block;" />`
        : `<div style="width: 160px; height: 112px; border: 2px dashed #ccc; display: flex; align-items: center; justify-content: center; color: #999; font-weight: bold;">LOGO</div>`;

    const htmlToPrint = printContent.innerHTML;

    const printStyles = `
      <style>
        @page { size: A4; margin: 10mm; }
        body { margin: 0; padding: 0; background: white; font-family: Arial, sans-serif; color: black; line-height: 1.1; }
        #print-wrapper { width: 190mm; margin: 0 auto; box-sizing: border-box; }
        * { box-sizing: border-box; }
        .grid { display: flex !important; flex-wrap: wrap !important; }
        .flex { display: flex !important; }
        .flex-col { flex-direction: column !important; }
        .items-start { align-items: flex-start !important; }
        .justify-between { justify-content: space-between !important; }
        .w-full { width: 100% !important; }
        .border { border: 1px solid black !important; }
        .border-2 { border: 2px solid black !important; }
        .bg-gray-100 { background-color: #f3f4f6 !important; -webkit-print-color-adjust: exact; }
        .text-center { text-align: center !important; }
        .text-right { text-align: right !important; }
        .font-bold { font-weight: bold !important; }
        .uppercase { text-transform: uppercase !important; }
        
        /* CABECERA COMPACTA */
        .header-row { display: flex !important; justify-content: space-between !important; align-items: center !important; width: 100% !important; margin-bottom: 15px !important; }
        .company-info { display: flex !important; align-items: flex-start !important; gap: 15px !important; flex: 1 !important; }
        .company-details p { margin: 0 !important; font-size: 11px !important; line-height: 1.2 !important; color: #333 !important; }
        .ruc-box { width: 280px !important; border: 2px solid black !important; text-align: center !important; padding: 4px 0 !important; }
        .ruc-box p { margin: 2px 0 !important; }

        /* BLOQUES DATOS */
        .data-grid { display: grid !important; grid-template-columns: 1fr 1fr !important; gap: 10px !important; margin-top: 15px !important; }
        .data-box { border: 1px solid #444 !important; font-size: 12px !important; }
        .data-header { background: #f3f4f6 !important; font-weight: bold !important; padding: 3px 8px !important; border-bottom: 1px solid #444 !important; -webkit-print-color-adjust: exact; }
        .data-content { padding: 6px 8px !important; display: grid !important; grid-template-columns: 110px 1fr !important; gap: 2px !important; }

        /* TABLA */
        table { width: 100% !important; border-collapse: collapse !important; margin-top: 15px !important; font-size: 12px !important; }
        th, td { border: 1px solid #444 !important; padding: 5px !important; }
        th { background: #f3f4f6 !important; -webkit-print-color-adjust: exact; }

        /* QR Y TOTALES FILA COMPACTA */
        .bottom-row { display: grid !important; grid-template-columns: 1fr 260px !important; gap: 15px !important; margin-top: 15px !important; align-items: stretch !important; }
        .qr-box { border: 1px solid #444 !important; padding: 8px !important; display: flex !important; align-items: center !important; gap: 15px !important; }
        .qr-text { font-size: 9px !important; text-align: center !important; line-height: 1.2 !important; }
        .totals-box { border: 1px solid #444 !important; padding: 8px 12px !important; font-size: 13px !important; display: flex !important; flex-direction: column !important; justify-content: center !important; }
        .total-line { display: flex !important; justify-content: space-between !important; margin: 1px 0 !important; }
        .total-final { border-top: 1px solid black !important; padding-top: 4px !important; margin-top: 4px !important; font-weight: bold !important; font-size: 15px !important; }
        
        canvas, img { max-width: 100% !important; }
      </style>
    `;

    doc.open();
    doc.write(`
      <html>
        <head><title>Impresión</title>${printStyles}</head>
        <body>
          <div id="print-wrapper">
            <div class="header-row">
                <div class="company-info">
                    <div style="width: 160px; height: 112px;">${logoHtml}</div>
                    <div class="company-details">
                        <p style="font-size: 20px !important; font-weight: bold !important; margin-bottom: 4px !important;">${parsedData?.company.nombreComercial}</p>
                        <p>${parsedData?.company.direccion}</p>
                        <p>${parsedData?.company.distrito} - ${parsedData?.company.provincia} - ${parsedData?.company.departamento}</p>
                        <p>Tel: ${parsedData?.company.phone || '-'}</p>
                        <p>Email: ${parsedData?.company.email || '-'}</p>
                    </div>
                </div>
                <div class="ruc-box">
                    <p style="font-size: 18px !important; font-weight: bold !important;">R.U.C. N° ${parsedData?.company.ruc}</p>
                    <p style="font-size: 16px !important; font-weight: bold !important; text-transform: uppercase;">${parsedData?.invoice.tipoDoc}</p>
                    <p style="font-size: 22px !important; font-weight: bold !important;">${parsedData?.invoice.serieCorrelativo}</p>
                </div>
            </div>

            <div class="data-grid">
                <div class="data-box">
                    <div class="data-header">DATOS DEL CLIENTE</div>
                    <div class="data-content">
                        <span class="font-bold">Razón Social:</span><span class="uppercase">${parsedData?.client.rznSocial}</span>
                        <span class="font-bold">RUC/DNI:</span><span>${parsedData?.client.numDoc}</span>
                        <span class="font-bold">Dirección:</span><span>${parsedData?.client.direccion || '-'}</span>
                    </div>
                </div>
                <div class="data-box">
                    <div class="data-header">INFORMACIÓN DEL COMPROBANTE</div>
                    <div class="data-content">
                        <span class="font-bold">Fecha Emisión:</span><span>${format(new Date(parsedData!.invoice.fechaEmision + 'T00:00:00'), 'dd/MM/yyyy')}</span>
                        <span class="font-bold">Forma de Pago:</span><span class="uppercase">${parsedData?.payment.formaPago || 'CONTADO'}</span>
                        <span class="font-bold">Vencimiento:</span><span>${format(new Date(parsedData!.invoice.fechaVencimiento + 'T00:00:00'), 'dd/MM/yyyy')}</span>
                        <span class="font-bold">Moneda:</span><span>SOLES</span>
                    </div>
                </div>
            </div>

            <table>
                <thead>
                    <tr>
                        <th style="width: 55px">CANT.</th>
                        <th style="width: 55px">UND.</th>
                        <th style="width: 80px">CÓD.</th>
                        <th style="text-align: left">DESCRIPCIÓN</th>
                        <th style="width: 80px">V/U</th>
                        <th style="width: 80px">P/U</th>
                        <th style="width: 90px; text-align: right">TOTAL</th>
                    </tr>
                </thead>
                <tbody>
                    ${parsedData?.items.map(item => `
                        <tr>
                            <td class="text-center">${item.quantity}</td>
                            <td class="text-center">${sunatUnits.find(u => u.code === item.unitCode)?.abbreviation || item.unitCode}</td>
                            <td class="text-center">${item.code}</td>
                            <td class="uppercase">${item.description}</td>
                            <td class="text-center">${item.vvu.toFixed(2)}</td>
                            <td class="text-center">${item.pu.toFixed(2)}</td>
                            <td class="text-right font-bold">${item.total.toFixed(2)}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <p style="font-size: 11px; margin-top: 10px; text-transform: uppercase;"><span class="font-bold">SON:</span> ${parsedData?.totals.leyenda}</p>

            <div class="bottom-row">
                <div class="qr-box">
                    <div style="width: 120px; height: 120px;">${qrImgHtml}</div>
                    <div class="qr-text">
                        <p>Representación Impresa de la ${parsedData?.invoice.tipoDoc.toUpperCase()}. Consulte validez en www.sunat.gob.pe</p>
                        <p class="font-bold">Código Hash: ${parsedData?.invoice.digestValue || 'N/A'}</p>
                        <p class="font-bold" style="margin-top: 4px;">${parsedData?.sunatResolution}</p>
                    </div>
                </div>
                <div class="totals-box">
                    <div class="total-line"><span>Op. Gravada:</span><span>S/ ${parsedData?.totals.gravada.toFixed(2)}</span></div>
                    <div class="total-line"><span>I.G.V. 18%:</span><span>S/ ${parsedData?.totals.igv.toFixed(2)}</span></div>
                    <div class="total-final"><span>TOTAL:</span><span>S/ ${parsedData?.totals.total.toFixed(2)}</span></div>
                </div>
            </div>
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
                    // Estilos espejo para asegurar compactación en el clon del canvas
                    const rucBox = invoiceDiv.querySelector('.ruc-box-jsx');
                    if (rucBox) (rucBox as HTMLElement).style.padding = '4px 0';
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
    
    const { company, invoice, client, items, totals } = parsedData;

    return (
        <div id="invoice-view-area" ref={invoiceRef} className="bg-white text-black p-10 text-left shadow-sm" style={{ width: '1000px', minWidth: '1000px', fontFamily: 'Arial, sans-serif' }}>
            <div className="flex justify-between items-center w-full">
                 <div className="flex items-start gap-4">
                    <div className="relative w-40 h-28 flex-shrink-0">
                        {company.logoBase64 ? <Image src={company.logoBase64} alt="Logo" layout="fill" objectFit="contain"/> : <div className="w-full h-full border-2 border-dashed border-gray-300 flex items-center justify-center text-gray-400 font-bold">LOGO</div>}
                    </div>
                    <div className="flex flex-col">
                         <p className="font-bold text-2xl leading-tight mb-1" style={{ fontSize: '24px' }}>{company.nombreComercial}</p>
                         <p className="text-[12px] leading-tight m-0">{company.direccion}</p>
                         <p className="text-[12px] leading-tight m-0">{company.distrito} - {company.provincia} - {company.departamento}</p>
                         <p className="text-[12px] leading-tight m-0">Tel: {company.phone || '-'}</p>
                         <p className="text-[12px] leading-tight m-0">Email: {company.email || '-'}</p>
                    </div>
                </div>
                <div className="ruc-box-jsx border-2 border-black text-center py-1 bg-white w-[300px]">
                    <p className="font-bold text-xl m-0">R.U.C. N° {company.ruc}</p>
                    <p className="font-bold text-lg uppercase m-0 py-0.5">{invoice.tipoDoc}</p>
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
                        <span className="font-bold">Forma de Pago:</span><span className="uppercase">{parsedData.payment.formaPago || 'CONTADO'}</span>
                        <span className="font-bold">Fecha Venc.:</span><span>{format(new Date(invoice.fechaVencimiento + 'T00:00:00'), 'dd/MM/yyyy')}</span>
                        <span className="font-bold">Moneda:</span><span>SOLES</span>
                     </div>
                </div>
            </div>

            <table className="w-full mt-6 border-collapse border border-gray-400 text-[13px]">
                <thead className="bg-gray-100 font-bold text-center">
                    <tr>
                        <th className="border border-gray-400 p-2 w-[80px]">CANT.</th>
                        <th className="border border-gray-400 p-2 w-[80px]">UND.</th>
                        <th className="border border-gray-400 p-2 w-[100px]">CÓD.</th>
                        <th className="border border-gray-400 p-2 text-left">DESCRIPCIÓN</th>
                        <th className="border border-gray-400 p-2 w-[100px]">V/U</th>
                        <th className="border border-gray-400 p-2 w-[100px]">P/U</th>
                        <th className="border border-gray-400 p-2 w-[120px] text-right">TOTAL</th>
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

            <div className="mt-6 flex justify-between items-stretch gap-6 w-full">
                <div className="border border-gray-400 p-4 flex items-center gap-6 bg-white flex-1">
                    <canvas ref={qrCanvasRef} className="flex-shrink-0" />
                    <div className="text-[10px] text-center space-y-1">
                        <p>Representación Impresa de la {invoice.tipoDoc.toUpperCase()}. Consulte validez en www.sunat.gob.pe</p>
                        <p className="font-bold">Código Hash: {invoice.digestValue || 'N/A'}</p>
                        <p className="font-bold">{parsedData.sunatResolution}</p>
                    </div>
                </div>
                <div className="border border-gray-400 text-[14px] flex flex-col justify-center px-6 py-2 bg-white w-[300px]">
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
        <div className="flex-1 overflow-auto bg-slate-100 flex items-start">
            <div className="shadow-2xl m-4 origin-top-left">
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
