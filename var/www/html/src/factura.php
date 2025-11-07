<?php
// Script de diagnóstico definitivo.
if (ob_get_level()) ob_end_clean();
header('Content-Type: application/json; charset=utf-8');
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");

if ($_SERVER['REQUEST_METHOD'] == 'OPTIONS') {
    http_response_code(204);
    exit;
}

echo json_encode(['status' => 'OK', 'mensaje' => 'El script factura.php en la ruta correcta se esta ejecutando.']);
exit;
?>