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
                setErrorMessage("El XML del comprobante no está disponible o aún se está procesando.");
                setLoading(false);
            }
        }, 1000);
        return;
      }

      try {
        const parser = new DOMParser();
        const cleanXml = xmlBase64.trim();
        const xmlDoc = parser.parseFromString(cleanXml, "application/xml");
        
        const errorNode = xmlDoc.querySelector('parsererror');
        if (errorNode) {
            throw new Error(`El formato del XML es inválido.`);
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
            const quantityElement = item.getElementsByTagName(isCreditNote ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity')[0];
            const quantity = parseFloat(quantityElement?.textContent || '0');
            const unitCode = getAttributeValue(quantityElement, 'unitCode') || 'NIU';
            
            return {
              quantity: quantity,
              code: getTagValue(item, 'cac:Item/cac:SellersItemIdentification/cbc:ID'),
              description: getTagValue(item, 'cac:Item/cbc:Description'),
              unitCode: unitCode,
              vvu: vvu,
              pu: pu,
              total: pu * quantity,
            };
        });
        
        const serieCorrelativo = getTagValue(docNode, 'cbc:ID');
        const companyRuc = getTagValue(supplierParty, 'cac:Party/cac:PartyIdentification/cbc:ID');
        const clientNumDoc = getTagValue(customerParty, 'cac:Party/cac:PartyIdentification/cbc:ID');
        
        const clientPartyIdNode = customerParty.getElementsByTagName('cac:PartyIdentification')[0]?.getElementsByTagName('cbc:ID')[0];
        const clientTipoDocCod = clientPartyIdNode?.getAttribute('schemeID') || (clientNumDoc.length === 11 ? '6' : '1');
        
        const issueDate = getTagValue(docNode, 'cbc:IssueDate');
        const issueTime = getTagValue(docNode, 'cbc:IssueTime');
        
        const digestValue = getTagValue(docNode.querySelector('ds\\:DigestValue, DigestValue'), 'ds:DigestValue');

        const taxTotalNode = docNode.getElementsByTagName('cac:TaxTotal')[0];
        let legalMonetaryTotalNode = docNode.getElementsByTagName('cac:LegalMonetaryTotal')[0];
        if (!legalMonetaryTotalNode && isCreditNote) {
            legalMonetaryTotalNode = docNode.getElementsByTagName('cac:RequestedMonetaryTotal')[0];
        }

        const totalIgv = parseFloat(getTagValue(taxTotalNode, 'cbc:TaxAmount') || '0');
        const totalVenta = parseFloat(getTagValue(legalMonetaryTotalNode, 'cbc:PayableAmount') || '0');
        
        let totalGravada;
        if(isCreditNote) {
            const taxSubtotalNode = taxTotalNode?.getElementsByTagName('cac:TaxSubtotal')[0];
            totalGravada = parseFloat(taxSubtotalNode ? getTagValue(taxSubtotalNode, 'cbc:TaxableAmount') : '0');
        } else {
            totalGravada = parseFloat(getTagValue(legalMonetaryTotalNode, 'cbc:LineExtensionAmount') || '0');
        }

        const leyendaNode = Array.from(docNode.getElementsByTagName('cbc:Note')).find(node => getAttributeValue(node, 'languageLocaleID') === '1000');
        const leyenda = leyendaNode?.textContent?.trim() || '';

        const [serie, numero] = (serieCorrelativo || '').split('-');
        const qrData = `${companyRuc}|${tipoDocCod}|${serie}|${numero}|${totalIgv.toFixed(2)}|${totalVenta.toFixed(2)}|${issueDate}|${clientTipoDocCod}|${clientNumDoc}|${digestValue}`;
        
        const guiaRemisionNode = Array.from(docNode.getElementsByTagName('cac:DespatchDocumentReference')).find(node => getTagValue(node, 'cbc:DocumentTypeCode') === '09');
        const guiaRemision = guiaRemisionNode ? getTagValue(guiaRemisionNode, 'cbc:ID') : null;
        
        let docAfectado, motivoEmision;
        if (isCreditNote) {
            const discrepancyNode = docNode.getElementsByTagName('cac:DiscrepancyResponse')[0];
            docAfectado = getTagValue(discrepancyNode, 'cbc:ReferenceID');
            motivoEmision = getTagValue(discrepancyNode, 'cbc:Description');
        }

        const data: ParsedData = {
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
            docAfectado: docAfectado,
            motivoEmision: motivoEmision,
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
        setLoading(false);
        
        setTimeout(() => {
          if (qrCanvasRef.current && data.qrData) {
            QRCode.toCanvas(qrCanvasRef.current, data.qrData, { width: 90, margin: 1, errorCorrectionLevel: 'H' }, (error) => {
              if (error) console.error("Error al generar QR:", error);
            });
          }
        }, 0);

      } catch (error: any) {
        console.error("XML Parsing Error:", error);
        setErrorMessage("Error al procesar el XML. Verifique que el documento sea válido.");
        setLoading(false);
      }
    };

    parseXml();
  }, [isOpen, xmlBase64, logoBase64, toast]);

    const handlePrint = () => {
        const iframe = document.createElement('iframe');
        iframe.style.position = 'absolute';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = 'none';
        document.body.appendChild(iframe);

        const printDocument = iframe.contentWindow?.document;
        if (!printDocument || !invoiceRef.current) {
            toast({ variant: 'destructive', title: 'Error', description: 'No se pudo crear el documento para imprimir.' });
            if (iframe) document.body.removeChild(iframe);
            return;
        }

        let qrImgHtml = '';
        if (qrCanvasRef.current) {
            try {
                const qrImgDataUrl = qrCanvasRef.current.toDataURL('image/png');
                if (qrImgDataUrl && qrImgDataUrl !== 'data:,') {
                    qrImgHtml = `<img src="${qrImgDataUrl}" style="width: 90px; height: 90px;" />`;
                }
            } catch (e) {
                console.error("Error converting QR canvas to data URL:", e);
            }
        }
        const invoiceHtml = invoiceRef.current.innerHTML.replace(/<canvas.*?><\/canvas>/, qrImgHtml);
        
        const stylesheets = Array.from(document.styleSheets)
            .map(sheet => sheet.href ? `<link rel="stylesheet" href="${sheet.href}">` : `<style>${Array.from(sheet.cssRules).map(rule => rule.cssText).join('')}</style>`)
            .join('\n');
            
        const printStyles = `
            <style>
                @media print {
                    body {
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                        margin: 0;
                        padding: 20px;
                    }
                }
            </style>
        `;

        printDocument.open();
        printDocument.write(`
            <html>
                <head>
                    <title>Imprimir Comprobante</title>
                    ${stylesheets}
                    ${printStyles}
                </head>
                <body>
                    ${invoiceHtml}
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

    const handleDownloadPdf = async () => {
        if (!invoiceRef.current || !parsedData) return;
        
        setIsExporting(true);
        try {
            let qrImgUrl = '';
            if (qrCanvasRef.current) {
                qrImgUrl = qrCanvasRef.current.toDataURL('image/png');
            }

            const element = invoiceRef.current;
            const canvas = await html2canvas(element, {
                scale: 2,
                useCORS: true,
                allowTaint: true,
                onclone: (documentClone) => {
                    const clonedCanvas = documentClone.querySelector('canvas');
                    if (clonedCanvas && qrImgUrl) {
                        const img = documentClone.createElement('img');
                        img.src = qrImgUrl;
                        img.style.width = '90px';
                        img.style.height = '90px';
                        clonedCanvas.parentNode?.replaceChild(img, clonedCanvas);
                    }

                    // --- AJUSTES EXCLUSIVOS PARA EL PDF (ONCLONE) ---
                    
                    // 1. Ajuste del Cuadrante RUC (Evitar que cruce el texto)
                    const rucBox = documentClone.getElementById('pdf-ruc-box') as HTMLElement;
                    if (rucBox) {
                        rucBox.style.paddingTop = '6px'; // Más aire arriba
                        rucBox.style.paddingBottom = '10px'; // Más aire abajo para que no cruce el texto
                        rucBox.style.display = 'flex';
                        rucBox.style.flexDirection = 'column';
                        rucBox.style.justifyContent = 'flex-start';
                        rucBox.style.alignSelf = 'flex-start'; // Evita estiramiento vertical
                        rucBox.style.gap = '0px';
                        
                        const paragraphs = rucBox.getElementsByTagName('p');
                        if (paragraphs[0]) { paragraphs[0].style.fontSize = '14pt'; paragraphs[0].style.margin = '0'; paragraphs[0].style.lineHeight = '1'; }
                        if (paragraphs[1]) { paragraphs[1].style.fontSize = '14pt'; paragraphs[1].style.margin = '0'; paragraphs[1].style.lineHeight = '1'; }
                        if (paragraphs[2]) { paragraphs[2].style.fontSize = '18pt'; paragraphs[2].style.margin = '1px 0 0 0'; paragraphs[2].style.lineHeight = '1'; }
                    }

                    // 2. Compactar Información de Empresa (Dirección, Tel, etc.)
                    const companyInfo = documentClone.getElementById('pdf-company-info') as HTMLElement;
                    if (companyInfo) {
                        const ps = companyInfo.getElementsByTagName('p');
                        for(let i=0; i<ps.length; i++) {
                            if (i > 0) { // No tocar el nombre comercial (IBM SAC)
                                ps[i].style.marginBottom = '1px';
                                ps[i].style.lineHeight = '1';
                                ps[i].style.marginTop = '0';
                            }
                        }
                    }

                    // 3. Agrandar Logo
                    const logoContainer = documentClone.getElementById('pdf-logo-container') as HTMLElement;
                    if (logoContainer) {
                        logoContainer.style.width = '180px';
                        logoContainer.style.height = '120px';
                    }

                    // 4. Elevar títulos de cuadrantes (Aire vertical)
                    const grayBars = documentClone.querySelectorAll('.bg-gray-200.font-bold');
                    grayBars.forEach(bar => {
                        (bar as HTMLElement).style.paddingTop = '3px'; 
                        (bar as HTMLElement).style.paddingBottom = '13px'; 
                        (bar as HTMLElement).style.paddingLeft = '8px';
                    });
                    
                    // 5. Elevar contenido de la tabla
                    const tableCells = documentClone.querySelectorAll('th, td');
                    tableCells.forEach(cell => {
                        (cell as HTMLElement).style.paddingTop = '4px'; 
                        (cell as HTMLElement).style.paddingBottom = '12px'; 
                    });
                }
            });

            const imgData = canvas.toDataURL('image/png');
            const pdf = new jsPDF({
                orientation: 'portrait',
                unit: 'mm',
                format: 'a4',
            });

            const pdfWidth = pdf.internal.pageSize.getWidth();
            const margin = 12; // 12mm de margen real en la hoja
            const imgWidth = pdfWidth - (margin * 2);
            const imgHeight = (canvas.height * imgWidth) / canvas.width;

            pdf.addImage(imgData, 'PNG', margin, margin, imgWidth, imgHeight);
            pdf.save(`${parsedData.invoice.serieCorrelativo}.pdf`);
            
        } catch (error: any) {
            console.error("PDF Generation Error:", error);
            toast({ variant: 'destructive', title: 'Error', description: 'No se pudo generar el archivo PDF.' });
        } finally {
            setIsExporting(false);
        }
    };

  const formatNumber = (value: number) => {
    if (isNaN(value)) return '0.00';
    return value.toFixed(2);
  };
  
  const formatDate = (dateString: string) => {
      if(!dateString) return 'N/A';
      try {
        const date = new Date(dateString + 'T00:00:00');
        return new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
      } catch { return dateString; }
  };
  
  const renderContent = () => {
    if (errorMessage) {
        return (
            <div className="flex flex-col items-center justify-center h-64 text-center space-y-4">
                <AlertCircle className="h-12 w-12 text-red-500" />
                <p className="text-red-700 font-semibold">{errorMessage}</p>
                <Button variant="outline" onClick={onClose}>Cerrar</Button>
            </div>
        );
    }

    if (loading) return <div className="flex flex-col justify-center items-center h-64 space-y-2"><Loader2 className="h-8 w-8 animate-spin text-primary" /><p className="text-sm text-muted-foreground">Procesando datos del comprobante...</p></div>;
    if (!parsedData) return <div className="text-center h-64 flex items-center justify-center"><p>Procesando datos...</p></div>;
    
    const { company, invoice, client, items, totals, payment } = parsedData;
    const clientDocLabel = invoice.tipoDocCod === '01' ? 'RUC' : 'DNI';
    const isCreditNote = invoice.tipoDoc.includes('NOTA DE CRÉDITO');

    return (
        <div ref={invoiceRef} className="p-4 bg-white text-black leading-tight" style={{ fontFamily: 'Arial, sans-serif' }}>
            <div className="grid grid-cols-12 gap-4">
                 <div className="col-span-7 flex flex-col justify-center">
                    <div className="flex items-center gap-4">
                        <div id="pdf-logo-container" className="relative w-40 h-24 flex-shrink-0">
                            {company.logoBase64 ? (
                               <Image src={company.logoBase64} alt="Logo" layout="fill" objectFit="contain"/>
                            ) : (
                                <div className="w-full h-full flex items-center justify-center border border-gray-300"><p className="text-center text-lg font-bold text-gray-400">LOGO</p></div>
                            )}
                        </div>
                        <div id="pdf-company-info">
                             <p className="font-bold text-2xl">{company.nombreComercial}</p>
                             <p className="text-[10px]">{company.direccion}</p>
                             <p className="text-[10px]">{company.distrito} - {company.provincia} - {company.departamento}</p>
                             <p className="text-[10px]">Tel: {company.phone || '-'}</p>
                             <p className="text-[10px]">Email: {company.email || '-'}</p>
                        </div>
                    </div>
                </div>
                
                 <div id="pdf-ruc-box" className="col-span-5 border border-black text-center flex flex-col justify-center py-2 bg-white">
                    <p className="font-bold text-lg">R.U.C. N° {invoice.ruc}</p>
                    <p className="font-bold text-lg uppercase whitespace-nowrap px-2">{invoice.tipoDoc}</p>
                    <p className="font-bold text-xl mt-1">{invoice.serieCorrelativo}</p>
                </div>
            </div>

            {isCreditNote && invoice.docAfectado && (
              <div className="mt-4 grid grid-cols-1 gap-4">
                <div className="border border-gray-400 text-xs">
                  <div className="font-bold bg-gray-200 p-1 print-color-adjust-exact">INFORMACIÓN DE LA NOTA DE CRÉDITO</div>
                  <div className="p-2 grid grid-cols-[auto,1fr] gap-x-2">
                    <span className="font-bold">Documento que se modifica:</span><span>{invoice.docAfectado}</span>
                    <span className="font-bold">Motivo de Emisión:</span><span>{invoice.motivoEmision}</span>
                  </div>
                </div>
              </div>
            )}
            
            <div className="mt-4 grid grid-cols-2 gap-4">
                <div className="border border-gray-400 text-xs">
                    <div className="font-bold bg-gray-200 p-1 print-color-adjust-exact">DATOS DEL CLIENTE</div>
                    <div className="p-2 grid grid-cols-[auto,1fr] gap-x-2">
                        <span className="font-bold">Razón Social:</span><span>{client.rznSocial}</span>
                        <span className="font-bold">{clientDocLabel}:</span><span>{client.numDoc}</span>
                        <span className="font-bold">Dirección:</span><span>{client.direccion || '-'}</span>
                    </div>
                </div>
                <div className="border border-gray-400 text-xs">
                     <div className="font-bold bg-gray-200 p-1 print-color-adjust-exact">INFORMACIÓN DEL COMPROBANTE</div>
                     <div className="p-2 grid grid-cols-[auto,1fr] gap-x-2">
                        <span className="font-bold">Fecha Emisión:</span><span>{formatDate(invoice.fechaEmision)}</span>
                        <span className="font-bold">Pago:</span><span className="uppercase">{payment.formaPago}</span>
                        <span className="font-bold">Fecha Vencimiento:</span><span>{formatDate(invoice.fechaVencimiento)}</span>
                        <span className="font-bold">Tipo Moneda:</span><span>SOLES</span>
                     </div>
                </div>
            </div>

            <div className="mt-8"></div>
            
            <table className="w-full border-collapse border border-gray-400 leading-tight" style={{ fontFamily: 'Arial, sans-serif' }}>
                <thead className="bg-gray-200 font-bold text-center print-color-adjust-exact">
                    <tr>
                        <th className="border border-gray-400 p-1 w-[8%] text-xs">CANT.</th>
                        <th className="border border-gray-400 p-1 w-[8%] text-xs">UND.</th>
                        <th className="border border-gray-400 p-1 w-[10%] text-xs">CÓD.</th>
                        <th className="border border-gray-400 p-1 text-xs text-left">DESCRIPCIÓN</th>
                        <th className="border border-gray-400 p-1 w-[10%] text-xs text-center">V/U</th>
                        <th className="border border-gray-400 p-1 w-[10%] text-xs text-center">P/U</th>
                        <th className="border border-gray-400 p-1 w-[12%] text-xs text-right">TOTAL</th>
                    </tr>
                </thead>
                <tbody>
                    {items.map((item, i) => {
                        const unitAbbreviation = sunatUnits.find(u => u.code === item.unitCode)?.abbreviation || item.unitCode;
                        return (
                            <tr key={i}>
                                <td className="border border-gray-400 p-1 text-center text-xs">{Number.isInteger(item.quantity) ? item.quantity : item.quantity.toFixed(2)}</td>
                                <td className="border border-gray-400 p-1 text-center text-xs">{unitAbbreviation}</td>
                                <td className="border border-gray-400 p-1 text-center text-xs">{item.code}</td>
                                <td className="border border-gray-400 p-1 text-xs">{item.description}</td>
                                <td className="border border-gray-400 p-1 text-center text-xs">{formatNumber(item.vvu)}</td>
                                <td className="border border-gray-400 p-1 text-center text-xs">{formatNumber(item.pu)}</td>
                                <td className="border border-gray-400 p-1 text-right text-xs">{formatNumber(item.total)}</td>
                            </tr>
                        )
                    })}
                </tbody>
            </table>
            
            <div className="mt-6">
                <p className="text-xs"><span className="font-bold">SON:</span> {totals.leyenda}</p>
            </div>

            <div className="mt-2 grid grid-cols-[1fr,250px] gap-4 items-stretch">
                <div className="border border-gray-400 p-2 flex items-center gap-4 h-full">
                    <div className="flex-shrink-0">
                        <canvas ref={qrCanvasRef} />
                    </div>
                    <div className="text-[8px] text-center flex-1 space-y-1">
                        <p>Representación Impresa de la {invoice.tipoDoc.toUpperCase()}. El usuario puede consultar su validez en SUNAT Virtual: www.sunat.gob.pe.</p>
                        <p>en Operaciones sin Clave SOL / Consulta de validez del CPE.</p>
                        <p className="font-bold">Código Hash: {invoice.digestValue || 'N/A'}</p>
                        <p className="font-bold">{parsedData.sunatResolution}</p>
                    </div>
                </div>

                <div className="border border-gray-400 text-xs flex flex-col justify-center h-full">
                     <div className="p-2 grid grid-cols-[1fr,auto] gap-x-4">
                        <p>Gravada:</p><p className="text-right">S/ {formatNumber(totals.gravada)}</p>
                        <p>IGV 18.00%:</p><p className="text-right">S/ {formatNumber(totals.igv)}</p>
                        <div className="col-span-2 border-t border-black my-1"></div>
                        <p className="font-bold text-sm">TOTAL:</p><p className="font-bold text-sm text-right">S/ {formatNumber(totals.total)}</p>
                    </div>
                </div>
            </div>
        </div>
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl p-0 overflow-hidden">
        <DialogHeader className="p-4 pb-0">
          <DialogTitle>Impresión de Comprobante</DialogTitle>
        </DialogHeader>
        <div className="p-4 max-h-[75vh] overflow-y-auto bg-slate-100">
            {renderContent()}
        </div>
        <DialogFooter className="p-4 pt-0 gap-2 sm:gap-0">
          <Button variant="secondary" onClick={handleDownloadPdf} disabled={loading || !parsedData || isExporting} className="flex-1 sm:none">
            {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />}
            Descargar PDF A4
          </Button>
          <Button onClick={handlePrint} disabled={loading || !parsedData} className="flex-1 sm:none">
            <Printer className="mr-2 h-4 w-4" />
            Imprimir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
