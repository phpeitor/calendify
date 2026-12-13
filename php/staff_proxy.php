<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

require __DIR__ . '/env.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$publicList = $method === 'GET' && ($_GET['view'] ?? '') === 'navbar' && !isset($_GET['id']);
if (!$publicList) {
  session_start();
  $expiresAt = (int)($_SESSION['calendify_expires_at'] ?? 0);
  if (empty($_SESSION['calendify_auth']) || $expiresAt <= time()) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'Sesión requerida']);
    exit;
  }
}
$allowedMethods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
if (!in_array($method, $allowedMethods, true)) {
  header('Allow: GET, POST, PUT, PATCH, DELETE');
  http_response_code(405);
  echo json_encode(['ok' => false, 'error' => 'Método no permitido']);
  exit;
}

$apiUrl = trim((string)($_ENV['STAFF_API_URL'] ?? 'http://127.0.0.1/wiesse-law/api/staff.php'));
$apiKey = (string)($_ENV['STAFF_API_KEY'] ?? '');
$urlParts = parse_url($apiUrl);
if ($apiUrl === '' || !is_array($urlParts) ||
    !in_array($urlParts['scheme'] ?? '', ['http', 'https'], true) || empty($urlParts['host'])) {
  http_response_code(500);
  echo json_encode(['ok' => false, 'error' => 'STAFF_API_URL no es una URL válida']);
  exit;
}
if (!$publicList && $apiKey === '') {
  http_response_code(500);
  echo json_encode(['ok' => false, 'error' => 'STAFF_API_KEY no configurado']);
  exit;
}

$query = [];
if (isset($_GET['id'])) {
  if (!is_string($_GET['id']) || trim($_GET['id']) === '' || strlen($_GET['id']) > 200) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'id no es válido']);
    exit;
  }
  $query['id'] = trim($_GET['id']);
}
if ($method === 'GET') {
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
  $query['limit'] = $limit;
  $query['offset'] = $offset;
}
if ($query) {
  $apiUrl .= (strpos($apiUrl, '?') === false ? '?' : '&') . http_build_query($query);
}

$rawBody = '';
if ($method !== 'GET' && $method !== 'DELETE') {
  $rawBody = file_get_contents('php://input') ?: '';
  if (strlen($rawBody) > 16000) {
    http_response_code(413);
    echo json_encode(['ok' => false, 'error' => 'La solicitud es demasiado grande']);
    exit;
  }
  if (!is_array(json_decode($rawBody, true)) || substr(ltrim($rawBody), 0, 1) !== '{') {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Datos JSON inválidos']);
    exit;
  }
}

$headers = ['Accept: application/json'];
if (!$publicList) {
  $headers[] = 'X-API-Key: ' . $apiKey;
}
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
    CURLOPT_CONNECTTIMEOUT => 8,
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
  $body = @file_get_contents($apiUrl, false, $context);
  $requestError = $body === false ? (error_get_last()['message'] ?? 'No se pudo conectar con la API') : null;
  if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $match)) {
    $httpCode = (int)$match[1];
  }
}

if ($body === false || $body === '') {
  http_response_code(502);
  echo json_encode([
    'ok' => false,
    'error' => 'No se pudo consultar la API del staff',
    'detail' => $publicList ? null : $requestError
  ]);
  exit;
}

$decoded = json_decode((string)$body, true);
if (!is_array($decoded) || json_last_error() !== JSON_ERROR_NONE) {
  http_response_code(502);
  echo json_encode([
    'ok' => false,
    'error' => 'La API del staff devolvió una respuesta inválida',
    'upstream_status' => $httpCode
  ]);
  exit;
}

if ($publicList) {
  if ($httpCode >= 400 || !is_array($decoded['data'] ?? null)) {
    http_response_code(502);
    echo json_encode(['error' => 'No se pudo cargar el staff']);
    exit;
  }
  $members = [];
  foreach ($decoded['data'] as $member) {
    if (($member['status'] ?? '') === 'activo') {
      $members[] = array_intersect_key($member, ['name' => true, 'role' => true, 'image' => true]);
    }
  }
  $decoded = [
    'data' => $members,
    'next' => !empty($decoded['has_more']) && $decoded['data'] ? $offset + count($decoded['data']) : null
  ];
}
http_response_code($httpCode >= 400 ? $httpCode : 200);
echo json_encode($decoded, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
