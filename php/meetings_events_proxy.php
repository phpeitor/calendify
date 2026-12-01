<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

require __DIR__ . '/env.php';

session_start();
$expiresAt = (int)($_SESSION['calendify_expires_at'] ?? 0);
if (empty($_SESSION['calendify_auth']) || $expiresAt <= time()) {
  http_response_code(401);
  echo json_encode(['ok' => false, 'error' => 'Sesión requerida']);
  exit;
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$allowedMethods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
if (!in_array($method, $allowedMethods, true)) {
  header('Allow: GET, POST, PUT, PATCH, DELETE');
  http_response_code(405);
  echo json_encode(['ok' => false, 'error' => 'Método no permitido']);
  exit;
}

$apiUrl = trim((string)($_ENV['MEETINGS_EVENTS_API_URL'] ?? 'http://127.0.0.1/wiesse-law/api/meetings-events.php'));
$apiKey = (string)($_ENV['MEETINGS_EVENTS_API_KEY'] ?? '');
$urlParts = parse_url($apiUrl);
if ($apiUrl === '' || !is_array($urlParts) || !in_array($urlParts['scheme'] ?? '', ['http', 'https'], true) || empty($urlParts['host'])) {
  http_response_code(500);
  echo json_encode(['ok' => false, 'error' => 'MEETINGS_EVENTS_API_URL no es una URL válida']);
  exit;
}
if ($apiKey === '') {
  http_response_code(500);
  echo json_encode(['ok' => false, 'error' => 'MEETINGS_EVENTS_API_KEY no configurado']);
  exit;
}

$rawBody = '';
if ($method !== 'GET' && $method !== 'DELETE') {
  $rawBody = file_get_contents('php://input') ?: '';
  if (strlen($rawBody) > 12000) {
    http_response_code(413);
    echo json_encode(['ok' => false, 'error' => 'La solicitud es demasiado grande']);
    exit;
  }
  $payload = json_decode($rawBody, true);
  if (!is_array($payload)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Datos JSON inválidos']);
    exit;
  }
}

$query = $_GET;
if ($method !== 'GET') {
  $query = isset($_GET['id']) ? ['id' => (string)$_GET['id']] : [];
}
if ($query) {
  $apiUrl .= (strpos($apiUrl, '?') === false ? '?' : '&') . http_build_query($query);
}

$headers = [
  'Accept: application/json',
  'X-API-Key: ' . $apiKey
];
if ($rawBody !== '') {
  $headers[] = 'Content-Type: application/json';
}

$body = false;
$httpCode = 0;
$requestError = null;
if (function_exists('curl_init')) {
  $curl = curl_init($apiUrl);
  curl_setopt_array($curl, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CUSTOMREQUEST => $method,
    CURLOPT_TIMEOUT => 20,
    CURLOPT_HTTPHEADER => $headers
  ]);
  if ($rawBody !== '') {
    curl_setopt($curl, CURLOPT_POSTFIELDS, $rawBody);
  }
  $body = curl_exec($curl);
  $requestError = curl_error($curl) ?: null;
  $httpCode = (int)curl_getinfo($curl, CURLINFO_HTTP_CODE);
  curl_close($curl);
} else {
  $context = stream_context_create([
    'http' => [
      'method' => $method,
      'header' => implode("\r\n", $headers),
      'content' => $rawBody,
      'timeout' => 20,
      'ignore_errors' => true
    ]
  ]);
  $body = file_get_contents($apiUrl, false, $context);
  $requestError = $body === false ? (error_get_last()['message'] ?? 'No se pudo conectar al endpoint') : null;
  if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $match)) {
    $httpCode = (int)$match[1];
  }
}

if ($body === false || $body === '') {
  http_response_code(502);
  echo json_encode(['ok' => false, 'error' => 'No se pudo consultar el endpoint de reuniones y eventos', 'detail' => $requestError]);
  exit;
}

$decoded = json_decode((string)$body, true);
if (!is_array($decoded) || json_last_error() !== JSON_ERROR_NONE) {
  http_response_code(502);
  echo json_encode(['ok' => false, 'error' => 'Respuesta inválida del endpoint de reuniones y eventos']);
  exit;
}

http_response_code($httpCode >= 400 ? $httpCode : 200);
echo json_encode($decoded, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
