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

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
  header('Allow: GET');
  http_response_code(405);
  echo json_encode(['ok' => false, 'error' => 'Método no permitido']);
  exit;
}

$resources = [
  'contact-inquiries' => [
    'url' => 'CONTACT_INQUIRIES_API_URL',
    'key' => 'CONTACT_INQUIRIES_API_KEY'
  ],
  'newsletter-subscribers' => [
    'url' => 'NEWSLETTER_SUBSCRIBERS_API_URL',
    'key' => 'NEWSLETTER_SUBSCRIBERS_API_KEY'
  ]
];
$type = (string)($_GET['type'] ?? '');
if (!isset($resources[$type])) {
  http_response_code(400);
  echo json_encode(['ok' => false, 'error' => 'Tipo de formulario no válido']);
  exit;
}

$apiUrl = trim((string)($_ENV[$resources[$type]['url']] ?? ''));
$apiKey = (string)($_ENV[$resources[$type]['key']] ?? '');
$urlParts = parse_url($apiUrl);
if ($apiUrl === '' || !is_array($urlParts) || !in_array($urlParts['scheme'] ?? '', ['http', 'https'], true) || empty($urlParts['host'])) {
  http_response_code(500);
  echo json_encode(['ok' => false, 'error' => $resources[$type]['url'] . ' no es una URL válida']);
  exit;
}
if ($apiKey === '') {
  http_response_code(500);
  echo json_encode(['ok' => false, 'error' => $resources[$type]['key'] . ' no configurado']);
  exit;
}

$limit = filter_var($_GET['limit'] ?? '100', FILTER_VALIDATE_INT, [
  'options' => ['min_range' => 1, 'max_range' => 500]
]);
$offset = filter_var($_GET['offset'] ?? '0', FILTER_VALIDATE_INT, [
  'options' => ['min_range' => 0]
]);
if ($limit === false || $offset === false) {
  http_response_code(400);
  echo json_encode(['ok' => false, 'error' => 'limit debe estar entre 1 y 500 y offset no puede ser negativo']);
  exit;
}

$query = ['limit' => $limit, 'offset' => $offset];
foreach (['since', 'until'] as $field) {
  if (!isset($_GET[$field])) {
    continue;
  }
  if (!is_string($_GET[$field]) || trim($_GET[$field]) === '' || strlen($_GET[$field]) > 64) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => $field . ' no es válido']);
    exit;
  }
  $query[$field] = trim($_GET[$field]);
}

$requestUrl = $apiUrl . (strpos($apiUrl, '?') === false ? '?' : '&') . http_build_query($query);
$headers = [
  'Accept: application/json',
  'X-API-Key: ' . $apiKey
];

$body = false;
$httpCode = 0;
$requestError = null;
if (function_exists('curl_init')) {
  $curl = curl_init($requestUrl);
  curl_setopt_array($curl, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CUSTOMREQUEST => 'GET',
    CURLOPT_CONNECTTIMEOUT => 8,
    CURLOPT_TIMEOUT => 20,
    CURLOPT_HTTPHEADER => $headers
  ]);
  $body = curl_exec($curl);
  $requestError = curl_error($curl) ?: null;
  $httpCode = (int)curl_getinfo($curl, CURLINFO_HTTP_CODE);
  curl_close($curl);
} else {
  $context = stream_context_create([
    'http' => [
      'method' => 'GET',
      'header' => implode("\r\n", $headers),
      'timeout' => 20,
      'ignore_errors' => true
    ]
  ]);
  $body = @file_get_contents($requestUrl, false, $context);
  $requestError = $body === false ? (error_get_last()['message'] ?? 'No se pudo conectar con la API') : null;
  if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $match)) {
    $httpCode = (int)$match[1];
  }
}

if ($body === false || $body === '') {
  http_response_code(502);
  echo json_encode([
    'ok' => false,
    'error' => 'No se pudo consultar la API de formularios',
    'detail' => $requestError
  ]);
  exit;
}

$decoded = json_decode((string)$body, true);
if (!is_array($decoded) || json_last_error() !== JSON_ERROR_NONE) {
  http_response_code(502);
  echo json_encode([
    'ok' => false,
    'error' => 'La API de formularios devolvió una respuesta inválida',
    'upstream_status' => $httpCode
  ]);
  exit;
}
if ($httpCode < 400 && (!isset($decoded['data']) || !is_array($decoded['data']))) {
  http_response_code(502);
  echo json_encode(['ok' => false, 'error' => 'La API no devolvió una lista de registros']);
  exit;
}

http_response_code($httpCode >= 400 ? $httpCode : 200);
echo json_encode($decoded, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
