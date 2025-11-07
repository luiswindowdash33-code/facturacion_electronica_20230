<?php
// MODO DE DEPURACIÓN GLOBAL: CAPTURAR TODO
error_reporting(E_ALL);
ini_set('display_errors', 0); // No mostrar errores en la salida
ini_set('log_errors', 1);

// Establecer un manejador de errores personalizado para convertir warnings en excepciones
set_error_handler(function($severity, $message, $file, $line) {
    if (!(error_reporting() & $severity)) {
        return false;
    }
    throw new ErrorException($message, 0, $severity, $file, $line);
});

// Función para enviar una respuesta JSON y terminar la ejecución de forma segura
function send_json_response($data, $statusCode = 200) {
    // Si hay algún buffer de salida, lo limpiamos para asegurar una salida JSON pura
    if (ob_get_level()) {
        ob_end_clean();
    }
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    header("Access-Control-Allow-Origin: *");
    header("Access-Control-Allow-Methods: POST, GET, OPTIONS");
    header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    exit; // Detener la ejecución inmediatamente después de enviar la respuesta
}

// Manejar preflight requests de CORS
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    send_json_response(null, 204); // No Content
}

// Iniciar el buffer de salida para capturar cualquier salida inesperada
ob_start();

// Envolver TODA la lógica en un bloque try-catch para capturar cualquier error
try {
    // Todas las dependencias dentro del try-catch, usando __DIR__ para rutas absolutas
    require_once __DIR__ . '/../vendor/autoload.php';
    require_once __DIR__ . '/../services/ErrorHandler.php';

    // Usar las clases necesarias
    use Greenter\Ws\Services\SunatEndpoints;
    use Greenter\See;
    use Greenter\Model\Sale\Invoice;
    use Greenter\Model\Sale\SaleDetail;
    use Greenter\Model\Sale\Legend;
    use Greenter\Model\Sale\PaymentTerms;
    use Greenter\Model\Company\Company;
    use Greenter\Model\Company\Address;
    use Greenter\Model\Client\Client;
    
    // El resto de tu lógica de negocio
    $jsonInput = file_get_contents('php://input');
    if (empty($jsonInput)) {
        throw new Exception("El cuerpo de la solicitud (body) está vacío.", 400);
    }
    
    $data = json_decode($jsonInput, true);
    if (json_last_error() !== JSON_ERROR_NONE) {
        throw new Exception('JSON inválido: ' . json_last_error_msg(), 400);
    }
    
    // N8N puede envolver el JSON en un objeto 'body'. Lo desenvolvemos si existe.
    if (isset($data['body']) && is_array($data['body'])) {
        $data = $data['body'];
    }

    $docData = $data['documentoSunat'] ?? $data;

    if (!isset($docData['config'])) {
        throw new Exception("Estructura JSON no reconocida. No se encontró la sección 'config'.", 400);
    }
    $config = $docData['config'];

    // Lógica de Greenter
    $see = new See();
    $see->setCertificate($config['certificado']);
    $endpoint = ($config['entorno'] === 'produccion') ? SunatEndpoints::FE_PRODUCCION : SunatEndpoints::FE_BETA;
    $see->setService($endpoint);
    $see->setClaveSOL($docData['company']['ruc'], $config['usuario_sol'], $config['clave_sol']);

    $company = (new Company())
            ->setRuc($docData['company']['ruc'])
            ->setRazonSocial($docData['company']['razonSocial'])
            ->setNombreComercial($docData['company']['nombreComercial'])
            ->setAddress((new Address())
                ->setUbigueo($docData['company']['address']['ubigueo'])
                ->setDepartamento($docData['company']['address']['departamento'])
                ->setProvincia($docData['company']['address']['provincia'])
                ->setDistrito($docData['company']['address']['distrito'])
                ->setDireccion($docData['company']['address']['direccion']));

    $client = (new Client())
           ->setTipoDoc($docData['client']['tipoDoc'])
           ->setNumDoc($docData['client']['numDoc'])
           ->setRznSocial($docData['client']['rznSocial']);
    
    $details = array_map(function($itemData) {
        return (new SaleDetail())
             ->setCodProducto($itemData['codProducto'])
             ->setUnidad($itemData['unidad'])
             ->setDescripcion($itemData['descripcion'])
             ->setCantidad($itemData['cantidad'])
             ->setMtoValorUnitario($itemData['mtoValorUnitario'])
             ->setMtoValorVenta($itemData['mtoValorVenta'])
             ->setMtoBaseIgv($itemData['mtoBaseIgv'])
             ->setPorcentajeIgv($itemData['porcentajeIgv'])
             ->setIgv($itemData['igv'])
             ->setTipAfeIgv($itemData['tipAfeIgv'])
             ->setTotalImpuestos($itemData['totalImpuestos'])
             ->setMtoPrecioUnitario($itemData['mtoPrecioUnitario']);
    }, $docData['details']);
    
    $legends = array_map(function($legendData) {
        return (new Legend())
               ->setCode($legendData['code'])
               ->setValue($legendData['value']);
    }, $docData['legends']);

    $invoice = (new Invoice())
            ->setUblVersion($docData['ublVersion'])
            ->setTipoOperacion($docData['tipoOperacion'])
            ->setTipoDoc($docData['tipoDoc'])
            ->setSerie($docData['serie'])
            ->setCorrelativo($docData['correlativo'])
            ->setFechaEmision(new DateTime($docData['fechaEmision']))
            ->setTipoMoneda($docData['tipoMoneda'])
            ->setCompany($company)
            ->setClient($client)
            ->setMtoOperGravadas($docData['mtoOperGravadas'])
            ->setMtoOperExoneradas($docData['mtoOperExoneradas'] ?? 0)
            ->setMtoIGV($docData['mtoIGV'])
            ->setTotalImpuestos($docData['mtoImpVenta'])
            ->setValorVenta($docData['mtoOperGravadas'] + ($docData['mtoOperExoneradas'] ?? 0))
            ->setSubTotal($docData['mtoImpVenta'])
            ->setMtoImpVenta($docData['mtoImpVenta'])
            ->setDetails($details)
            ->setLegends($legends);

    if (isset($docData['formaPago'])) {
        $invoice->setFormaPago((new PaymentTerms())
                ->setMoneda($docData['formaPago']['moneda'])
                ->setTipo($docData['formaPago']['tipo']));
    }

    $result = $see->send($invoice);
    $xml_firmado = $see->getXmlSigned($invoice);

    if ($result->isSuccess()) {
        $cdr = $result->getCdrResponse();
        send_json_response([
            'estado_sunat' => 'ACEPTADO',
            'mensaje_sunat' => $cdr->getDescription(),
            'xml_request_base64' => base64_encode($xml_firmado),
            'hash_cdr' => $result->getCdrHash(),
            'xml_cdr_base64' => base64_encode($result->getCdrZip())
        ]);
    } else {
        $error = $result->getError();
        $errorHandler = new ErrorHandler();
        $analisis = $errorHandler->clasificarError($error->getCode(), $error->getMessage(), $docData['tipoDoc'], $docData['serie'], $docData['correlativo']);
        send_json_response([
            'estado_sunat' => 'RECHAZADO',
            'mensaje_sunat' => $error->getMessage(),
            'codigo_error' => $error->getCode(),
            'analisis_detallado' => $analisis['error']
        ], 400);
    }

} catch (Throwable $e) {
    // Si CUALQUIER cosa falla (incluyendo 'require_once'), se captura aquí
    $statusCode = ($e instanceof \Exception && $e->getCode() >= 400 && $e->getCode() < 500) ? $e->getCode() : 500;
    
    // Loguear el error detallado en el servidor para nuestra depuración
    error_log("💥 EXCEPCIÓN GLOBAL CAPTURADA: " . $e->getMessage() . " en " . $e->getFile() . ":" . $e->getLine());
    
    // Enviar una respuesta JSON de error limpia y válida
    send_json_response([
        'estado_sunat' => 'ERROR_APLICACION_PHP',
        'mensaje_error' => $e->getMessage(),
        'archivo' => basename($e->getFile()),
        'linea' => $e->getLine()
    ], $statusCode);
}
?>