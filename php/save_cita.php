<?php
declare(strict_types=1);

require_once __DIR__ . '/env.php';

date_default_timezone_set('America/Lima');

header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
  http_response_code(405);
  echo json_encode(['ok' => false, 'error' => 'Método no permitido. Usa POST']);
  exit;
}

$DATA_PATH = __DIR__ . '/../data/citas.json';

function getv(array $arr, string $k, string $def=''): string {
  return isset($arr[$k]) ? trim((string)$arr[$k]) : $def;
}

function isoTrim(string $s): string {
  if ($s === '') return $s;
  $s = str_replace(' ', 'T', $s);
  $s = rtrim($s, 'Z');
  if (strlen($s) >= 16) return substr($s, 0, 16);
  return $s;
}

$raw = file_get_contents('php://input');
$in = json_decode($raw ?? '', true);
if (!is_array($in)) $in = $_POST;

$staffId = getv($in, 'staff_id');
$nombre      = getv($in, 'nombre');
$correo      = getv($in, 'correo');
$dni         = getv($in, 'dni');
$telefono    = getv($in, 'telefono');
$direccion   = getv($in, 'direccion');
$comentario  = getv($in, 'comentario');
$fecha_cita  = getv($in, 'fecha_cita');
$estado      = getv($in, 'estado');
$startIso = isoTrim(getv($in, 'start'));
$endIso   = isoTrim(getv($in, 'end'));
$horario  = getv($in, 'horario');
if ((!$startIso || !$endIso) && $horario) {
  $parts = explode('|', $horario);
  if (count($parts) === 2) {
    $startIso = isoTrim($parts[0]);
    $endIso   = isoTrim($parts[1]);
  }
}

$errors = [];
if ($staffId === '') $errors[] = 'profesional requerido';
if ($nombre === '')      $errors[] = 'nombre requerido';
if ($fecha_cita === '')  $errors[] = 'fecha_cita requerida';
if ($startIso === '' || $endIso === '') $errors[] = 'horario (start/end) requerido';
if ($startIso && $endIso && $endIso <= $startIso) $errors[] = 'end debe ser mayor a start';

if ($errors) {
  http_response_code(400);
  echo json_encode(['ok' => false, 'error' => implode('; ', $errors)]);
  exit;
}

require_once __DIR__ . '/schedule.php';
$staff = scheduleStaff();
$registry = scheduleRegistry(json_decode(file_get_contents(SCHEDULE_PATH), true, 512, JSON_THROW_ON_ERROR));
$year = (int)substr($fecha_cita, 0, 4);
$calendar = in_array($year, [scheduleYear(), scheduleYear()+1], true)
  ? (schedulePublished($registry, array_intersect_key($staff, [$staffId=>true]), $year)[$staffId] ?? null)
  : null;
$profesional = $calendar['dailySchedule']['profesional'] ?? '';
if (!$calendar || !scheduleAllows($calendar, $fecha_cita, $profesional, $startIso, $endIso)) {
  http_response_code(409);
  echo json_encode(['ok'=>false, 'error'=>'Horario no disponible. Actualiza el calendario.']);
  exit;
}

$dir = dirname($DATA_PATH);
if (!is_dir($dir)) { @mkdir($dir, 0775, true); }
if (!file_exists($DATA_PATH)) {
  file_put_contents($DATA_PATH, json_encode(['events' => []], JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT));
}

$fp = fopen($DATA_PATH, 'c+');
if (!$fp) {
  http_response_code(500);
  echo json_encode(['ok' => false, 'error' => 'No se pudo abrir citas.json']);
  exit;
}
flock($fp, LOCK_EX);
rewind($fp);
$curr = stream_get_contents($fp);
$data = json_decode($curr ?: '', true);
if (!is_array($data) || !isset($data['events']) || !is_array($data['events'])) {
  $data = ['events' => []];
}


foreach ($data['events'] as $ev) {
  if (scheduleConflict($ev, $staffId, $fecha_cita, $startIso, $endIso)) {
    flock($fp, LOCK_UN);
    fclose($fp);
    http_response_code(409);
    echo json_encode(['ok' => false, 'error' => 'Este horario se cruza con otra cita del profesional']);
    exit;
  }
}

$startHHMM = substr($startIso, 11, 5); 
$endHHMM   = substr($endIso,   11, 5); 

$now = new DateTime('now', new DateTimeZone('America/Lima'));
$createdAt = $now->format('Y-m-d H:i:s');
$estadoFinal = $estado !== '' ? $estado : 'Enviado';

$cita = [
  'id'          => uniqid('cita_', true),
  'staff_id' => $staffId,
  'profesional' => $profesional,
  'nombre'      => $nombre,
  'correo'      => $correo,
  'dni'         => $dni,
  'telefono'    => $telefono,
  'direccion'   => $direccion,
  'comentario'  => $comentario,
  'fecha_cita'  => $fecha_cita,
  'start'       => $startHHMM,
  'end'         => $endHHMM,
  'estado'      => $estadoFinal,
  'createdAt'   => $createdAt
];

$data['events'][] = $cita;

rewind($fp);
ftruncate($fp, 0);
fwrite($fp, json_encode($data, JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_PRETTY_PRINT));
fflush($fp);
flock($fp, LOCK_UN);
fclose($fp);

echo json_encode(['ok' => true]);
