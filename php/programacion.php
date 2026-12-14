<?php
declare(strict_types=1);
require_once __DIR__ . '/schedule.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
session_start();

function scheduleError(int $code, string $message): void {
  http_response_code($code);
  echo json_encode(['error'=>$message]);
  exit;
}

if (empty($_SESSION['calendify_auth']) || ($_SESSION['calendify_expires_at'] ?? 0) <= time()) {
  scheduleError(401, 'Inicia sesión para administrar la programación.');
}
$method = $_SERVER['REQUEST_METHOD'];
if (!in_array($method, ['GET', 'PUT'], true)) scheduleError(405, 'Método no permitido.');
$current = scheduleYear();
$year = filter_var($_GET['year'] ?? ($method === 'GET' ? $current+1 : null), FILTER_VALIDATE_INT);
if (!in_array($year, [$current, $current+1], true)) scheduleError(422, 'Selecciona el año a programar.');
$holidays = scheduleHolidays($year);
session_write_close();
$staff = scheduleStaff();
if (!$staff) scheduleError(409, 'No hay integrantes activos. Activa un profesional en Staff.');
if ($method === 'PUT') {
  $lock = fopen(sys_get_temp_dir().'/calendify-'.sha1(SCHEDULE_PATH).'.lock', 'c');
  if (!$lock || !flock($lock, LOCK_EX)) scheduleError(503, 'Intenta guardar nuevamente.');
}
$raw = file_get_contents(SCHEDULE_PATH);
$registry = scheduleRegistry(json_decode($raw, true, 512, JSON_THROW_ON_ERROR));
$version = hash('sha256', $raw);
$id = $_GET['staff_id'] ?? ($method === 'GET' ? (string)array_key_first($staff) : '');
if (!is_string($id) || !isset($staff[$id])) scheduleError(422, 'Selecciona un profesional activo.');
$record = $registry[$id] ?? ['staff_id'=>$id, 'years'=>[]];
$previous = scheduleForYear($record, $year-1);
$config = scheduleForYear($record, $year) ?? scheduleConfig([
  'staff_id'=>$id, 'enabled'=>false, 'automatic'=>false, 'weekdays'=>range(1,5),
  'dailySchedule'=>['startDate'=>"$year-01-01", 'endDate'=>"$year-12-31",
    'startTime'=>'09:00', 'endTime'=>'18:00', 'color'=>'#315baf']
]);
if ($method === 'PUT') {
  if (explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0] !== 'application/json') scheduleError(415, 'Se requiere JSON.');
  $input = json_decode(file_get_contents('php://input', false, null, 0, 65536), true);
  if (!is_array($input)) scheduleError(400, 'Formato inválido.');
  if (($input['version'] ?? '') !== $version) scheduleError(409, 'La programación cambió. Recarga antes de editar.');
  foreach (['startTime','endTime'] as $field) {
    if (!is_string($input[$field] ?? null) || !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D', $input[$field])) {
      scheduleError(422, 'Revisa las horas de atención.');
    }
    $config['dailySchedule'][$field] = $input[$field];
  }
  if (!is_bool($input['enabled'] ?? null) || !is_int($input['duration'] ?? null)
    || $input['duration'] < 5 || $input['duration'] > 480
    || !is_string($input['color'] ?? null) || !preg_match('/^#[a-f0-9]{6}$/iD', $input['color'])) {
    scheduleError(422, 'Revisa la disponibilidad, duración y color.');
  }
  $config['enabled'] = $input['enabled'];
  $config['duration'] = $input['duration'];
  $config['dailySchedule']['color'] = $input['color'];
  if (scheduleMinutes($input['endTime']) - scheduleMinutes($input['startTime']) < $config['duration']) {
    scheduleError(422, 'El horario debe permitir al menos una cita completa.');
  }
  if (empty($input['weekdays']) || !is_array($input['weekdays'])) scheduleError(422, 'Selecciona días de atención.');
  foreach ($input['weekdays'] as $day) {
    if (!is_int($day) || $day < 1 || $day > 7) scheduleError(422, 'Día no válido.');
  }
  $config['weekdays'] = array_values(array_unique($input['weekdays']));
  foreach (['exceptions','openHolidays'] as $field) {
    if (!is_array($input[$field] ?? null)) scheduleError(422, 'Lista de fechas inválida.');
    $dates = [];
    foreach ($input[$field] as $date) {
      if (!is_string($date) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $date, $parts)
        || !checkdate((int)$parts[2], (int)$parts[3], (int)$parts[1])
        || (int)$parts[1] !== $year || ($field === 'openHolidays' && !isset($holidays[$date]))) {
        scheduleError(422, 'Revisa las fechas seleccionadas.');
      }
      $dates[$date] = true;
    }
    ksort($dates);
    $config[$field] = array_keys($dates);
  }
  // Publicar el JSON completo evita que el calendario lea una escritura parcial.
  if (!isset($record['years'])) {
    $years = [];
    for ($y=(int)$record['dailySchedule']['startDate']; $y <= (int)$record['dailySchedule']['endDate']; $y++) {
      $years[$y] = scheduleForYear($record, $y);
    }
    $record = ['staff_id'=>$id, 'years'=>$years];
  }
  $record['years'][$year] = $config;
  foreach ($record['years'] as $y=>$entry) {
    unset($record['years'][$y]['automatic'], $record['years'][$y]['staff_id']);
  }
  ksort($record['years']);
  $registry[$id] = $record;
  $json = json_encode(['professionals'=>array_values($registry)], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)."\n";
  $temp = tempnam(dirname(SCHEDULE_PATH), 'schedule-');
  if (!$temp || file_put_contents($temp, $json) !== strlen($json) || !rename($temp, SCHEDULE_PATH)) {
    if ($temp && is_file($temp)) unlink($temp);
    scheduleError(500, 'No se pudo guardar la programación.');
  }
  $version = hash('sha256', $json);
}

// Para 2026 respetar los feriados ya registrados en el calendario original.
$manual = array_column(array_filter($config['events'], fn($e) => ($e['title'] ?? '') === 'FERIADO'), 'start');
if ($id === LEGACY_STAFF_ID) {
  $holidays = array_filter($holidays, fn($date) => $date >= '2027-01-01' || in_array($date, $manual, true), ARRAY_FILTER_USE_KEY);
}
$members = array_values($staff);
foreach ($members as $i=>$person) {
  $members[$i]['enabled'] = isset($registry[$person['id']]) && !empty(scheduleForYear($registry[$person['id']], $year)['enabled']);
}
echo json_encode(compact('current', 'previous', 'members', 'config', 'year', 'holidays', 'version'), JSON_UNESCAPED_UNICODE);
