<?php
// 1. Suprimir warnings para asegurar una respuesta JSON limpia.
error_reporting(0);
ini_set('display_errors', 0);

require 'vendor/autoload.php';
// Nota: Las siguientes dos líneas no son necesarias si usas autoload.
// require __DIR__ . '/Factura.php';
// require __DIR__ . '/efectivo.php';

use Greenter\Model\Response\BillResult;
use Greenter\Model\Sale\FormaPagos\FormaPagoContado;
use Greenter\Model\Sale\Invoice;
use Greenter\Model\Sale\Legend;
use Greenter\Model\Sale\SaleDetail;
use Greenter\See;
use Greenter\Ws\Services\SunatEndpoints;

// Establecer la zona horaria a la de Perú
date_default_timezone_set('America/Lima');

// Permitir solicitudes desde cualquier origen
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization");

// Responder a las solicitudes OPTIONS (preflight de CORS)
if ($_SERVER['REQUEST_METHOD'] == 'OPTIONS') {
    http_response_code(200);
    exit;
}

// Función para enviar una respuesta JSON
function send_json_response($data, $status_code = 200) {
    http_response_code($status_code);
    header('Content-Type: application/json');
    echo json_encode($data);
    exit;
}

try {
    // Obtener los datos JSON de la solicitud
    $json_data = file_get_contents('php://input');
    if ($json_data === false || empty($json_data)) {
        throw new Exception("No se recibieron datos en la solicitud.", 400);
    }
    
    // Decodificar el JSON completo que envía n8n
    $n8n_data = json_decode($json_data, true);
    if (json_last_error() !== JSON_ERROR_NONE) {
        throw new Exception("JSON inváido: " . json_last_error_msg(), 400);
    }

    // 2. Extraer correctamente el objeto 'documentoSunat' del interior del JSON recibido.
    $data = $n8n_data['documentoSunat'] ?? null;
    if ($data === null) {
        throw new Exception("El objeto 'documentoSunat' no se encontró en los datos recibidos.", 400);
    }

    // Obtener credenciales y configuración
    $config = $data['config'];
    $see = new See();
    $see->setService($config['entorno'] === 'beta' ? SunatEndpoints::FE_BETA : SunatEndpoints::FE_PRODUCCION);
    
    $certificate_content = base64_decode($config['certificado']);
    if ($certificate_content === false) {
        throw new Exception('El certificado no está en formato base64 válido.', 400);
    }

    $see->setCertificate($certificate_content);
    $see->setCredentials($config['usuario_sol'], $config['clave_sol']);

    // Cliente
    $client = new \Greenter\Model\Client\Client();
    $client->setTipoDoc($data['client']['tipoDoc'])
        ->setNumDoc($data['client']['numDoc'])
        ->setRznSocial($data['client']['rznSocial'])
        ->setAddress((new \Greenter\Model\Client\Address())
            ->setDireccion($data['client']['address']['direccion'] ?? null));

    // Comprobante
    $invoice = (new Invoice())
        ->setUblVersion($data['ublVersion'])
        ->setTipoOperacion($data['tipoOperacion'])
        ->setTipoDoc($data['tipoDoc'])
        ->setSerie($data['serie'])
        ->setCorrelativo($data['correlativo'])
        ->setFechaEmision(new DateTime($data['fechaEmision']))
        ->setFormaPago(new FormaPagoContado())
        ->setTipoMoneda($data['tipoMoneda'])
        ->setClient($client)
        ->setMtoOperGravadas($data['mtoOperGravadas'])
        ->setMtoIGV($data['mtoIGV'])
        ->setTotalImpuestos($data['totalImpuestos'])
        ->setValorVenta($data['valorVenta'])
        ->setSubTotal($data['subTotal'])
        ->setMtoImpVenta($data['mtoImpVenta'])
        ->setCompany((new \Greenter\Model\Company\Company())
            ->setRuc($data['company']['ruc'])
            ->setRazonSocial($data['company']['razonSocial'])
            ->setNombreComercial($data['company']['nombreComercial'])
            ->setAddress((new \Greenter\Model\Company\Address())
                ->setUbigueo($data['company']['address']['ubigueo'])
                ->setDepartamento($data['company']['address']['departamento'])
                ->setProvincia($data['company']['address']['provincia'])
                ->setDistrito($data['company']['address']['distrito'])
                ->setUrbanizacion('-')
                ->setDireccion($data['company']['address']['direccion'])
                ->setCodLocal('0000')));

    // Items
    $items = [];
    foreach ($data['details'] as $detail) {
        $item = (new SaleDetail())
            ->setCodProducto($detail['codProducto'])
            ->setUnidad($detail['unidad'])
            ->setCantidad($detail['cantidad'])
            ->setDescripcion($detail['descripcion'])
            ->setMtoBaseIgv($detail['mtoBaseIgv'])
            ->setPorcentajeIgv($detail['porcentajeIgv'])
            ->setIgv($detail['igv'])
            ->setTipAfeIgv($detail['tipAfeIgv'])
            ->setTotalImpuestos($detail['totalImpuestos'])
            ->setMtoValorVenta($detail['mtoValorVenta'])
            ->setMtoValorUnitario($detail['mtoValorUnitario'])
            ->setMtoPrecioUnitario($detail['mtoPrecioUnitario']);
        $items[] = $item;
    }
    $invoice->setDetails($items);

    // Leyendas
    $legends = [];
    foreach ($data['legends'] as $legend) {
        $legends[] = (new Legend())
            ->setCode($legend['code'])
            ->setValue($legend['value']);
    }
    $invoice->setLegends($legends);

    // Envío a SUNAT
    $result = $see->send($invoice);

    // Generar XML para la respuesta
    $xml = $see->getXmlSigned($invoice);

    // Guardar el XML en una variable
    $xml_content_for_db = $xml;
    $xml_base64_for_db = base64_encode($xml_content_for_db);

    // Preparar respuesta JSON
    $response_data = [
        'xml_request_base64' => $xml_base64_for_db,
    ];

    if ($result->isSuccess()) {
        $cdr = $result->getCdrResponse();
        $cdr_base64 = base64_encode($result->getCdrZip());
        $response_data['sunat_success'] = true;
        $response_data['sunat_cdr_zip_base64'] = $cdr_base64;
        $response_data['sunat_response'] = [
            'code' => $cdr->getCode(),
            'description' => $cdr->getDescription(),
            'notes' => $cdr->getNotes()
        ];
    } else {
        $error = $result->getError();
        $response_data['sunat_success'] = false;
        $response_data['sunat_error'] = [
            'code' => $error->getCode(),
            'message' => $error->getMessage()
        ];
    }
    
    send_json_response($response_data);

} catch (Exception $e) {
    send_json_response([
        'estado_sunat' => 'ERROR',
        'mensaje_sunat' => $e->getMessage()
    ], $e->getCode() >= 400 ? $e->getCode() : 500);
}
?>