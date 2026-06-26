/**
 * @fileOverview Transformador de datos fiel al script JS proporcionado por el usuario.
 * Procesa el JSON del frontend y devuelve la estructura final (documentoSunat, urlsApi, pagos).
 * Incluye redondeo a 2 decimales y lógica especial para DETRACCIONES (1001).
 */

export function transformInvoiceData(query: any) {
  // --- FUNCIÓN DE REDONDEO A 2 DECIMALES ---
  const round = (num: number) => Math.round((num + Number.EPSILON) * 100) / 100;

  // --- CONFIGURACIÓN DE URLs ---
  const getUrls = (tipoDoc: string, tipoOperacion: string) => {
    const baseUrl = "http://localhost/FACTURACION-SUNAT/public";
    
    // Si es una factura con detracción (1001)
    if (tipoDoc === "01" && tipoOperacion === "1001") {
        return { send: `${baseUrl}/factura_detraccion.php` };
    }

    if (tipoDoc === "01") {
      return { send: `${baseUrl}/factura.php` };
    } else if (tipoDoc === "03") {
      return { send: `${baseUrl}/boleta.php` };
    } else if (tipoDoc === "07") {
      return { send: `${baseUrl}/notacredito.php` };
    }
    throw new Error("Tipo de documento no soportado");
  };

  // --- FUNCIÓN PARA FORMATEAR FECHAS ---
  const formatToPeruTime = (dateString?: string | Date) => {
    if (!dateString) return null;
    const date = new Date(dateString);
    const offset = -5 * 60; // GMT-5
    const peruTime = new Date(date.getTime() + (date.getTimezoneOffset() + offset) * 60000);
    return peruTime.toISOString().slice(0, 19) + "-05:00";
  };

  // --- VALIDACIÓN ---
  if (!query.tipoDoc) throw new Error("El campo 'tipoDoc' es requerido");
  if (!query.serie || !query.correlativo) throw new Error("Los campos 'serie' y 'correlativo' son requeridos");

  const tipoDoc = query.tipoDoc;
  const serie = query.serie;
  const correlativo = query.correlativo;
  const tipoOperacion = query.tipoOperacion || "0101";
  const urls = getUrls(tipoDoc, tipoOperacion);

  // --- FECHAS ---
  const fechaEmision = formatToPeruTime(query.fechaEmision || new Date());
  const fecVencimientoFormatted = query.fecVencimiento ? formatToPeruTime(query.fecVencimiento) : fechaEmision;

  // --- CLIENTE ---
  const clientData = query.client || {};
  const numDoc = clientData.numDoc || "";
  const tipoDocCliente = clientData.tipoDoc || (numDoc.length === 8 ? "1" : "6");

  const client = {
    "tipoDoc": tipoDocCliente,
    "numDoc": String(numDoc),
    "rznSocial": clientData.rznSocial || "",
    "address": {
      "direccion": clientData.address?.direccion || "Direccion cliente",
      "provincia": clientData.address?.provincia || "LIMA",
      "departamento": clientData.address?.departamento || "LIMA",
      "distrito": clientData.address?.distrito || "LIMA",
      "ubigueo": clientData.address?.ubigeo || "150101"
    }
  };

  // --- EMPRESA ---
  const companyData = query.company || {};
  const company = {
    "ruc": String(companyData.ruc || "20415800369"),
    "razonSocial": companyData.razonSocial || "LUIS LOPEZ SAC",
    "nombreComercial": companyData.nombreComercial || "LUIS LOPEZ SAC",
    "address": {
      "direccion": companyData.address?.direccion || "Direccion empresa",
      "provincia": companyData.address?.provincia || "LIMA",
      "departamento": companyData.address?.departamento || "LIMA",
      "distrito": companyData.address?.distrito || "LIMA",
      "ubigueo": companyData.address?.ubigeo || "150101"
    }
  };

  const configData = query.config || {};

  // --- DETLLES ---
  const inputDetails = Array.isArray(query.details) ? query.details : [];
  if (inputDetails.length === 0) throw new Error("Debe proporcionar al menos un ítem en los detalles");

  let mtoOperGravadas = 0;
  let mtoOperExoneradas = 0;
  let mtoIGV = 0;
  const details: any[] = [];

  inputDetails.forEach((item, index) => {
    const mtoValorUnitario = parseFloat(item.mtoValorUnitario || 0);
    const cantidad = parseFloat(item.cantidad || 0);
    const mtoValorVenta = round(cantidad * mtoValorUnitario);
    let igvItem = 0;
    let mtoPrecioUnitario = mtoValorUnitario;
    const tipAfeIgv = parseInt(item.tipAfeIgv || "10");

    if (tipAfeIgv === 10) {
      igvItem = round(mtoValorVenta * 0.18);
      mtoPrecioUnitario = round(mtoValorUnitario * 1.18);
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
      "mtoValorUnitario": round(mtoValorUnitario),
      "mtoValorVenta": round(mtoValorVenta),
      "mtoBaseIgv": round(mtoValorVenta),
      "porcentajeIgv": tipAfeIgv === 10 ? 18 : 0,
      "igv": round(igvItem),
      "tipAfeIgv": tipAfeIgv,
      "totalImpuestos": round(igvItem),
      "mtoPrecioUnitario": round(mtoPrecioUnitario)
    });
  });

  // --- CÁLCULOS FINALES REDONDEADOS ---
  const valorVenta = round(mtoOperGravadas + mtoOperExoneradas);
  const subTotal = round(valorVenta + mtoIGV);
  const mtoImpVenta = subTotal;

  // --- LEYENDAS ---
  const legends = [{
    "code": "1000",
    "value": query.legends?.find((l: any) => l.code === "1000")?.value || `SON ${mtoImpVenta.toFixed(2)} SOLES`
  }];

  // Si es detracción, agregar leyenda obligatoria 2006 (SPOT)
  if (tipoOperacion === "1001") {
      legends.push({
          "code": "2006",
          "value": "Operación sujeta al Sistema de Pago de Obligaciones Tributarias con el Gobierno Central"
      });
  }

  // --- DOCUMENTO SUNAT ---
  let documentoSunat: any;

  if (tipoDoc === "01") {
    documentoSunat = {
      "ublVersion": "2.1",
      "fecVencimiento": fecVencimientoFormatted,
      "tipoOperacion": tipoOperacion,
      "tipoDoc": tipoDoc,
      "serie": serie,
      "correlativo": correlativo,
      "fechaEmision": fechaEmision,
      "formaPago": { "moneda": "PEN", "tipo": "Contado" },
      "tipoMoneda": "PEN",
      "client": client,
      "company": company,
      "mtoOperGravadas": round(mtoOperGravadas),
      "mtoOperExoneradas": round(mtoOperExoneradas),
      "mtoIGV": round(mtoIGV),
      "totalImpuestos": round(mtoIGV),
      "valorVenta": round(valorVenta),
      "subTotal": round(subTotal),
      "mtoImpVenta": round(mtoImpVenta),
      "details": details,
      "legends": legends,
      "config": configData
    };

    // Agregar objeto detracción si corresponde
    if (tipoOperacion === "1001" && query.detraccion) {
        documentoSunat.detraccion = {
            "codBienDetraccion": query.detraccion.codBienDetraccion,
            "codMedioPago": "001",
            "ctaBanco": String(query.detraccion.ctaBanco).replace(/[^0-9]/g, ''), // Limpieza estricta de guiones
            "percent": parseInt(query.detraccion.percent, 10),
            "mount": Math.round(query.detraccion.mount) // Redondeo a entero exacto según solicitud
        };
    }
  } else if (tipoDoc === "03") {
    documentoSunat = {
      "ublVersion": "2.1",
      "tipoOperacion": "0101",
      "tipoDoc": tipoDoc,
      "serie": serie,
      "correlativo": correlativo,
      "fechaEmision": fechaEmision,
      "formaPago": { "moneda": "PEN", "tipo": "Contado" },
      "tipoMoneda": "PEN",
      "client": client,
      "company": company,
      "mtoOperGravadas": round(mtoOperGravadas),
      "mtoIGV": round(mtoIGV),
      "valorVenta": round(valorVenta),
      "totalImpuestos": round(mtoIGV),
      "subTotal": round(subTotal),
      "mtoImpVenta": round(mtoImpVenta),
      "details": details,
      "legends": legends,
      "config": configData
    };
  } else if (tipoDoc === "07") {
    const guias = query.guias ? query.guias.map((g: any) => ({
      "tipoDoc": g.tipoDoc || "09",
      "nroDoc": g.nroDoc || "0001-213"
    })) : [];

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
      "guias": guias,
      "client": client,
      "company": company,
      "mtoOperGravadas": round(mtoOperGravadas),
      "mtoIGV": round(mtoIGV),
      "totalImpuestos": round(mtoIGV),
      "mtoImpVenta": round(mtoImpVenta),
      "details": details,
      "legends": legends,
      "config": configData
    };
  }

  // --- PAGOS ---
  const pagosData: any[] = [];
  const serie_correlativo_factura = `${serie}-${correlativo}`;

  if (tipoDoc === "01" || tipoDoc === "03") {
    const payments = query.payments || [];
    if (payments.length > 0) {
      payments.forEach((p: any) => {
        pagosData.push({
          fecha_emision: fechaEmision,
          serie_correlativo_factura: serie_correlativo_factura,
          metodo_pago: p.metodo_pago,
          monto: round(p.monto),
          doc_afectado: null
        });
      });
    } else {
      pagosData.push({
        fecha_emision: fechaEmision,
        serie_correlativo_factura: serie_correlativo_factura,
        metodo_pago: documentoSunat.formaPago.tipo,
        monto: round(mtoImpVenta),
        doc_afectado: null
      });
    }
  } else if (tipoDoc === "07") {
    const payments = query.payments || [];
    if (payments.length > 0) {
      payments.forEach((p: any) => {
        pagosData.push({
          fecha_emision: fechaEmision,
          serie_correlativo_factura: serie_correlativo_factura,
          metodo_pago: p.metodo_pago || 'Contado',
          monto: -Math.abs(round(p.monto || mtoImpVenta)),
          doc_afectado: query.numDocfectado || null
        });
      });
    } else {
      pagosData.push({
        fecha_emision: fechaEmision,
        serie_correlativo_factura: serie_correlativo_factura,
        metodo_pago: 'Contado',
        monto: -Math.abs(round(mtoImpVenta)),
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
