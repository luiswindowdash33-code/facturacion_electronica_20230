/**
 * @fileOverview Transformador de datos fiel al script JS de n8n proporcionado por el usuario.
 * Procesa el JSON del frontend y devuelve la estructura final (documentoSunat, urlsApi, pagos).
 */

export function transformInvoiceData(query: any) {
  // --- CONFIGURACIÓN DE URLs SEGÚN TIPO DE DOCUMENTO ---
  const getUrls = (tipoDoc: string) => {
    // Usamos localhost para las rutas locales de PHP
    const baseUrl = "http://localhost/FACTURACION-SUNAT/public";
    if (tipoDoc === "01") return { send: `${baseUrl}/factura.php` };
    if (tipoDoc === "03") return { send: `${baseUrl}/boleta.php` };
    if (tipoDoc === "07") return { send: `${baseUrl}/notacredito.php` };
    throw new Error("Tipo de documento no soportado");
  };

  // --- FUNCIÓN PARA FORMATEAR FECHAS ---
  const formatToPeruTime = (dateString?: string | Date) => {
    if (!dateString) return null;
    const date = new Date(dateString);
    const offset = -5 * 60; // Offset en minutos para GMT-5 (Lima, Perú)
    const peruTime = new Date(date.getTime() + (date.getTimezoneOffset() + offset) * 60000);
    return peruTime.toISOString().slice(0, 19) + "-05:00";
  };

  // --- VALIDACIÓN INICIAL ---
  if (!query.tipoDoc) {
    throw new Error("El campo 'tipoDoc' es requerido");
  }

  if (!query.serie || !query.correlativo) {
    throw new Error("Los campos 'serie' y 'correlativo' son requeridos");
  }

  const tipoDoc = query.tipoDoc;
  const serie = query.serie;
  const correlativo = query.correlativo;
  const urls = getUrls(tipoDoc);

  // --- GENERACIÓN DE FECHAS ---
  const fechaEmision = formatToPeruTime(query.fechaEmision || new Date());
  const fecVencimientoFormatted = query.fecVencimiento 
    ? formatToPeruTime(query.fecVencimiento)
    : fechaEmision;

  // --- DATOS DEL CLIENTE ---
  const clientData = query.client || {};
  const numDoc = clientData.numDoc || "";
  const tipoDocCliente = clientData.tipoDoc || (String(numDoc).length === 8 ? "1" : "6");

  const client = {
    "tipoDoc": tipoDocCliente,
    "numDoc": numDoc,
    "rznSocial": clientData.rznSocial || "",
    "address": {
      "direccion": clientData.address?.direccion || "Direccion cliente",
      "provincia": clientData.address?.provincia || "LIMA",
      "departamento": clientData.address?.departamento || "LIMA",
      "distrito": clientData.address?.distrito || "LIMA",
      "ubigueo": clientData.address?.ubigeo || "150101"
    }
  };

  // --- DATOS DE LA EMPRESA ---
  const companyData = query.company || {};
  const company = {
    "ruc": companyData.ruc || 20415800369,
    "razonSocial": companyData.razonSocial || "LUIS LOPEZ SAC",
    "nombreComercial": companyData.nombreComercial || "LUIS LOPEZ SAC",
    "address": {
      "direccion": companyData.address?.direccion || "Direccion empresa",
      "provincia": companyData.address?.provincia || "LIMA",
      "departamento": companyData.address?.departamento || "LIMA",
      "distrito": companyData.address?.distrito || "LIMA",
      "ubigueo": companyData.address?.ubigueo || "150101"
    }
  };

  // --- CONFIG DATA ---
  const configData = query.config || {};

  // --- PROCESAMIENTO DE DETALLES ---
  const inputDetails = Array.isArray(query.details) ? query.details : [];
  if (inputDetails.length === 0) throw new Error("Debe proporcionar al menos un ítem en los detalles");

  let mtoOperGravadas = 0;
  let mtoOperExoneradas = 0;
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
    }

    mtoIGV += igvItem;

    details.push({
      "codProducto": item.codProducto || `P${(index + 1).toString().padStart(3, '0')}`,
      "unidad": item.unidad || "NIU",
      "descripcion": item.descripcion || `Producto ${index + 1}`,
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

  // --- CÁLCULOS FINALES ---
  const valorVenta = mtoOperGravadas + mtoOperExoneradas;
  const subTotal = Math.round((valorVenta + mtoIGV) * 100) / 100;
  const mtoImpVenta = subTotal;

  const legends = [
    {
      "code": "1000",
      "value": query.legends?.[0]?.value || `SON ${mtoImpVenta.toFixed(2)} SOLES`
    }
  ];

  // --- ESTRUCTURAS ESPECÍFICAS SEGÚN TIPO DE DOCUMENTO ---
  let documentoSunat: any;

  if (tipoDoc === "01") {
    documentoSunat = {
      "ublVersion": "2.1",
      "fecVencimiento": fecVencimientoFormatted,
      "tipoOperacion": query.tipoOperacion || "0101",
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
      "config": configData,
      "detraccion": query.detraccion || null
    };
  } else if (tipoDoc === "03") {
    documentoSunat = {
      "ublVersion": "2.1",
      "tipoOperacion": query.tipoOperacion || "0101",
      "tipoDoc": tipoDoc,
      "serie": serie,
      "correlativo": correlativo,
      "fechaEmision": fechaEmision,
      "formaPago": { "moneda": "PEN", "tipo": "Contado" },
      "tipoMoneda": "PEN",
      "client": client,
      "company": company,
      "mtoOperGravadas": mtoOperGravadas,
      "mtoIGV": mtoIGV,
      "valorVenta": valorVenta,
      "totalImpuestos": mtoIGV,
      "subTotal": subTotal,
      "mtoImpVenta": mtoImpVenta,
      "details": details,
      "legends": legends,
      "config": configData,
      "detraccion": query.detraccion || null
    };
  } else if (tipoDoc === "07") {
    documentoSunat = {
      "ublVersion": "2.1",
      "tipoDoc": tipoDoc,
      "serie": serie,
      "correlativo": correlativo,
      "fechaEmision": fechaEmision,
      "tipDocAfectado": query.tipDocAfectado || "01",
      "numDocfectado": query.numDocfectado || `${query.serieReferencia || "F001"}-${query.correlativoReferencia || "1"}`,
      "codMotivo": query.codMotivo || "01",
      "desMotivo": query.desMotivo || "ANULACION DE LA OPERACION",
      "tipoMoneda": "PEN",
      "client": client,
      "company": company,
      "mtoOperGravadas": mtoOperGravadas,
      "mtoIGV": mtoIGV,
      "totalImpuestos": mtoIGV,
      "mtoImpVenta": mtoImpVenta,
      "details": details,
      "legends": legends,
      "config": configData
    };
  }

  // --- PROCESAMIENTO DE PAGOS ---
  const pagosData: any[] = [];
  const serie_correlativo = `${serie}-${correlativo}`;

  if (tipoDoc === "01" || tipoDoc === "03") {
    const payments = query.payments || [];
    if (payments.length > 0) {
      payments.forEach((p: any) => {
        pagosData.push({
          fecha_emision: fechaEmision,
          serie_correlativo: serie_correlativo,
          metodo_pago: p.metodo_pago,
          monto: p.monto,
          doc_afectado: null
        });
      });
    } else {
      pagosData.push({
        fecha_emision: fechaEmision,
        serie_correlativo: serie_correlativo,
        metodo_pago: "Contado",
        monto: mtoImpVenta,
        doc_afectado: null
      });
    }
  } else if (tipoDoc === "07") {
    const payments = query.payments || [];
    if (payments.length > 0) {
        payments.forEach((payment: any) => {
          pagosData.push({
            fecha_emision: fechaEmision,
            serie_correlativo: serie_correlativo,
            metodo_pago: payment.metodo_pago || 'Contado',
            monto: -Math.abs(payment.monto || mtoImpVenta),
            doc_afectado: query.numDocfectado || null
          });
        });
      } else {
        pagosData.push({
          fecha_emision: fechaEmision,
          serie_correlativo: serie_correlativo,
          metodo_pago: 'Contado',
          monto: -Math.abs(mtoImpVenta),
          doc_afectado: query.numDocfectado || null
        });
      }
  }

  return {
    documentoSunat: documentoSunat,
    urlsApi: urls,
    pagos: pagosData
  };
}
