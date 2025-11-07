<?php
// Script de diagnóstico final.
// Limpia cualquier salida accidental que pueda haber ocurrido antes.
if (ob_get_level()) ob_end_clean();

// Configura las cabeceras para una respuesta JSON y CORS.
header('Content-Type: application/json; charset=utf-8');
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");

// Maneja las solicitudes pre-vuelo (preflight) de CORS.
if ($_SERVER['REQUEST_METHOD'] == 'OPTIONS') {
    http_response_code(204);
    exit;
}

// Devuelve un JSON simple y válido.
echo json_encode([
    'status' => 'OK', 
    'mensaje' => 'El servidor PHP en Fly.io esta funcionando y responde con JSON.'
]);

// Termina la ejecución para asegurar que nada más se envíe.
exit;
?>