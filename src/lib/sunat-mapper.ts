/**
 * @fileOverview Transformador de datos fiel al script JS de n8n.
 * Procesa el JSON del frontend y devuelve la estructura final para las APIs PHP.
 */

export function transformInvoiceData(query: any) {
  // --- CONFIGURACIÓN DE URLs SEGÚN TIPO DE DOCUMENTO ---
  const getUrls = (tipoDoc: string, tipoOperacion?: string) => {
    const baseUrl = "http://localhost/FACTURACION-SUNAT/public";
    
    // Si es una factura con detracción (Operación 1001), usamos el endpoint especial
    if (tipoDoc === "01" && tipoOperacion === "1001") {
      return { send: `${baseUrl}/factura_detraccion.php` };
    }
    
    if (tipoDoc === "01") return { send: `${baseUrl}/factura.php` };
    if (tipoDoc === "03") return { send: `${baseUrl}/boleta.php` };
    if (tipoDoc === "07") return { send: `${baseUrl}/notacredito.php` };
    throw new Error("Tipo de documento no soportado");
  };

  const formatToPeruTime = (dateString?: string | Date) => {
    if (!dateString) return null;
    const date = new Date(dateString);
    const offset = -5 * 60;
    const peruTime = new Date(date.getTime() + (date.getTimezoneOffset() + offset) * 60000);
    return peruTime.toISOString().slice(0, 19) + "-05:00";
  };

  if (!query.tipoDoc) throw new Error("El campo 'tipoDoc' es requerido");
  if (!query.serie || !query.correlativo) throw new Error("Serie y correlativo requeridos");

  const tipoDoc = query.tipoDoc;
  const serie = query.serie;
  const correlativo = query.correlativo;
  const tipoOperacion = query.tipoOperacion || "0101";
  
  const urls = getUrls(tipoDoc, tipoOperacion);

  const fechaEmision = formatToPeruTime(query.fechaEmision || new Date());
  const fecVencimientoFormatted = query.fecVencimiento 
    ? formatToPeruTime(query.fecVencimiento)
    : fechaEmision;

  const clientData = query.client || {};
  const numDoc = clientData.numDoc || "";
  const tipoDocCliente = clientData.tipoDoc || (String(numDoc).length === 8 ? "1" : "6");

  const client = {
    "tipoDoc": tipoDocCliente,
    "numDoc": numDoc,
    "rznSocial": clientData.rznSocial || "",
    "address": {
      "direccion": clientData.address?.direccion || "-",
      "provincia": "LIMA",
      "departamento": "LIMA",
      "distrito": "LIMA",
      "ubigueo": clientData.address?.ubigeo || "150101"
    }
  };

  const companyData = query.company || {};
  const company = {
    "ruc": companyData.ruc,
    "razonSocial": companyData.razonSocial,
    "nombreComercial": companyData.nombreComercial,
    "address": {
      "direccion": companyData.address?.direccion || "-",
      "provincia": "LIMA",
      "departamento": "LIMA",
      "distrito": "LIMA",
      "ubigueo": companyData.address?.ubigeo || "150101"
    }
  };

  const inputDetails = Array.isArray(query.details) ? query.details : [];
  let mtoOperGravadas = 0;
  let mtoOperExoneradas = 0;
  let mtoOperInafectas = 0;
  let mtoIGV = 0;
  const details: any[] = [];

  inputDetails.forEach((item, index) => {
    const mtoValorUnitario = parseFloat(item.mtoValorUnitario || 0);
    const cantidad = parseFloat(item.cantidad || 0);
    const mtoValorVenta = cantidad * mtoValorUnitario;
    let igvItem = 0;
    let mtoPrecioUnitario = mtoValorUnitario;
    const tipAfeIgv = parseInt(item.tipAfeIgv || "10");

    if (tipAfeIgv === 10) {
      igvItem = Math.round((mtoValorVenta * 0.18) * 100) / 100;
      mtoPrecioUnitario = Math.round((mtoValorUnitario * 1.18) * 100) / 100;
      mtoOperGravadas += mtoValorVenta;
    } else if (tipAfeIgv === 20) {
      mtoOperExoneradas += mtoValorVenta;
    } else {
      mtoOperInafectas += mtoValorVenta;
    }

    mtoIGV += igvItem;

    details.push({
      "codProducto": item.codProducto || `P${(index + 1).toString().padStart(3, '0')}`,
      "unidad": item.unidad || "NIU",
      "descripcion": item.descripcion || "",
      "cantidad": cantidad,
      "mtoValorUnitario": mtoValorUnitario,
      "mtoValorVenta": mtoValorVenta,
      "mtoBaseIgv": mtoValorVenta,
      "porcentajeIgv": tipAfeIgv === 10 ? 18 : 0,
      "igv": igvItem,
      "tipAfeIgv": tipAfeIgv,
      "totalImpuestos": igvItem,
      "mtoPrecioUnitario": mtoPrecioUnitario
    });
  });

  const valorVenta = mtoOperGravadas + mtoOperExoneradas + mtoOperInafectas;
  const subTotal = Math.round((valorVenta + mtoIGV) * 100) / 100;
  const mtoImpVenta = subTotal;

  const legends = [
    {
      "code": "1000",
      "value": query.legends?.[0]?.value || ""
    }
  ];

  // Si es detracción, inyectamos la Leyenda 2006 requerida por SUNAT
  if (tipoOperacion === "1001") {
    legends.push({
      "code": "2006",
      "value": "Operación sujeta al Sistema de Pago de Obligaciones Tributarias"
    });
  }

  let documentoSunat: any = {
    "ublVersion": "2.1",
    "tipoOperacion": tipoOperacion,
    "tipoDoc": tipoDoc,
    "serie": serie,
    "correlativo": correlativo,
    "fechaEmision": fechaEmision,
    "formaPago": { "moneda": "PEN", "tipo": "Contado" },
    "tipoMoneda": "PEN",
    "client": client,
    "company": company,
    "mtoOperGravadas": mtoOperGravadas,
    "mtoOperExoneradas": mtoOperExoneradas,
    "mtoIGV": mtoIGV,
    "totalImpuestos": mtoIGV,
    "valorVenta": valorVenta,
    "subTotal": subTotal,
    "mtoImpVenta": mtoImpVenta,
    "details": details,
    "legends": legends,
    "config": query.config || {},
    "detraccion": query.detraccion || null
  };

  if (tipoDoc === "01") documentoSunat.fecVencimiento = fecVencimientoFormatted;
  
  if (tipoDoc === "07") {
    documentoSunat.tipDocAfectado = query.tipDocAfectado || "01";
    documentoSunat.numDocfectado = query.numDocfectado || "";
    documentoSunat.codMotivo = query.codMotivo || "01";
    documentoSunat.desMotivo = query.desMotivo || "ANULACION DE LA OPERACION";
  }

  const pagosData: any[] = [];
  const serie_correlativo = `${serie}-${correlativo}`;
  const payments = query.payments || [];

  if (payments.length > 0) {
    payments.forEach((p: any) => {
      pagosData.push({
        fecha_emision: fechaEmision,
        serie_correlativo_factura: serie_correlativo,
        metodo_pago: p.metodo_pago,
        monto: tipoDoc === "07" ? -Math.abs(p.monto) : p.monto,
        doc_afectado: query.numDocfectado || null
      });
    });
  } else {
    pagosData.push({
      fecha_emision: fechaEmision,
      serie_correlativo_factura: serie_correlativo,
      metodo_pago: "Contado",
      monto: tipoDoc === "07" ? -Math.abs(mtoImpVenta) : mtoImpVenta,
      doc_afectado: query.numDocfectado || null
    });
  }

  return {
    documentoSunat: documentoSunat,
    urlsApi: urls,
    pagos: pagosData
  };
}
