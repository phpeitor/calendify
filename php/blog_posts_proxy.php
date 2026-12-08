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

$apiUrl = trim((string)($_ENV['BLOG_POSTS_API_URL'] ?? 'http://127.0.0.1/wiesse-law/api/blog-posts.php'));
$apiKey = (string)($_ENV['BLOG_POSTS_API_KEY'] ?? '');
if ($apiKey === '') {
  $apiKey = (string)($_ENV['MEETINGS_EVENTS_API_KEY'] ?? '');
}
$urlParts = parse_url($apiUrl);
if ($apiUrl === '' || !is_array($urlParts) || !in_array($urlParts['scheme'] ?? '', ['http', 'https'], true) || empty($urlParts['host'])) {
  http_response_code(500);
  echo json_encode(['ok' => false, 'error' => 'BLOG_POSTS_API_URL no es una URL válida']);
  exit;
}
$sitePath = str_replace('\\', '/', dirname(dirname(str_replace('\\', '/', (string)($urlParts['path'] ?? '/')))));
$sitePath = ($sitePath === '.' || $sitePath === '/') ? '' : '/' . trim($sitePath, '/');
$assetBaseUrl = $urlParts['scheme'] . '://' . $urlParts['host'];
if (isset($urlParts['port'])) {
  $assetBaseUrl .= ':' . $urlParts['port'];
}
$assetBaseUrl .= $sitePath;
if ($apiKey === '') {
  http_response_code(500);
  echo json_encode(['ok' => false, 'error' => 'BLOG_POSTS_API_KEY no configurado']);
  exit;
}

$rawBody = '';
if ($method !== 'GET' && $method !== 'DELETE') {
  $rawBody = file_get_contents('php://input') ?: '';
  if (strlen($rawBody) > 16000) {
    http_response_code(413);
    echo json_encode(['ok' => false, 'error' => 'La solicitud es demasiado grande']);
    exit;
  }
  if (!is_array(json_decode($rawBody, true))) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Datos JSON inválidos']);
    exit;
  }
}

$query = [];
if ($method === 'GET') {
  if (isset($_GET['folder']) &&
      (!is_string($_GET['folder']) || !in_array($_GET['folder'], ['staff', 'blog', 'meet', 'reuniones'], true))) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'La carpeta de imágenes no es válida']);
    exit;
  }
  foreach (['id', 'limit', 'offset', 'assets', 'folder'] as $field) {
    if (isset($_GET[$field])) {
      $query[$field] = (string)$_GET[$field];
    }
  }
} elseif (isset($_GET['id'])) {
  $query['id'] = (string)$_GET['id'];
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
  $body = file_get_contents($apiUrl, false, $context);
  $requestError = $body === false ? (error_get_last()['message'] ?? 'No se pudo conectar con la API') : null;
  if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $match)) {
    $httpCode = (int)$match[1];
  }
}

if ($body === false || $body === '') {
  http_response_code(502);
  echo json_encode([
    'ok' => false,
    'error' => 'No se pudo consultar la API del blog',
    'detail' => $requestError
  ]);
  exit;
}

$decoded = json_decode((string)$body, true);
if (!is_array($decoded) || json_last_error() !== JSON_ERROR_NONE) {
  http_response_code(502);
  echo json_encode([
    'ok' => false,
    'error' => 'La API del blog devolvió una respuesta inválida',
    'upstream_status' => $httpCode
  ]);
  exit;
}

if ($method === 'GET' && isset($_GET['assets']) && isset($decoded['data']) && is_array($decoded['data'])) {
  foreach (['images' => './images/', 'videos' => './resources/'] as $type => $prefix) {
    if (!isset($decoded['data'][$type]) || !is_array($decoded['data'][$type])) {
      continue;
    }
    foreach ($decoded['data'][$type] as &$asset) {
      if (is_array($asset) && isset($asset['path']) && is_string($asset['path']) && strpos($asset['path'], $prefix) === 0) {
        $asset['preview_url'] = rtrim($assetBaseUrl, '/') . '/' . substr($asset['path'], 2);
      }
    }
    unset($asset);
  }
}

http_response_code($httpCode >= 400 ? $httpCode : 200);
echo json_encode($decoded, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
