<?php
declare(strict_types=1);

const SCHEDULE_PATH = __DIR__ . '/../data/programacion.json';
const LEGACY_STAFF_ID = 'staff-carlos-wiesse';

// La consulta pública de Staff no necesita credenciales administrativas.
function scheduleStaff(): array {
  require_once __DIR__ . '/env.php';
  $url = $_ENV['STAFF_API_URL'] ?? 'http://127.0.0.1/wiesse-law/api/staff.php';
  $staff = [];
  $offset = 0;
  do {
    $page = $url . (strpos($url, '?') === false ? '?' : '&') . 'limit=500&offset=' . $offset;
    if (function_exists('curl_init')) {
      $curl = curl_init($page);
      curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER=>true, CURLOPT_TIMEOUT=>8, CURLOPT_FAILONERROR=>true]);
      $body = curl_exec($curl);
      curl_close($curl);
    } else {
      $body = @file_get_contents($page, false, stream_context_create(['http'=>['timeout'=>8]]));
    }
    $result = json_decode($body ?: '', true);
    if (!is_array($result['data'] ?? null)) {
      http_response_code(503);
      echo json_encode(['error'=>'No se pudo consultar el staff activo. Inténtalo de nuevo.']);
      exit;
    }
    foreach ($result['data'] as $person) {
      $id = (string)($person['id'] ?? '');
      if ($id !== '' && ($person['status'] ?? '') === 'activo' && !empty($person['name'])) {
        $staff[$id] = ['id'=>$id, 'name'=>$person['name']];
      }
    }
    $offset += count($result['data']);
  } while (!empty($result['has_more']) && $result['data']);
  return $staff;
}

function scheduleRegistry(array $data): array {
  if (isset($data['professionals'])) return array_column($data['professionals'], null, 'staff_id');
  // El formato anterior solo se utilizó para el Dr. Wiesse.
  if (!isset($data['dailySchedule'])) throw new RuntimeException('Programación inválida');
  $data['staff_id'] = LEGACY_STAFF_ID;
  $data['enabled'] = true;
  $data['duration'] = 45;
  unset($data['dailySchedule']['profesional'], $data['dailySchedule']['title']);
  return [LEGACY_STAFF_ID=>scheduleConfig($data)];
}

function scheduleBookingId(array $event): string {
  return (string)($event['staff_id'] ?? (($event['profesional'] ?? '') === 'Dr. Carlos Wiesse Crespo' ? LEGACY_STAFF_ID : ''));
}

function scheduleForYear(array $record, int $year): ?array {
  if (isset($record['years'])) {
    if (!isset($record['years'][$year])) return null;
    $config = $record['years'][$year];
  } else {
    // Compatibilidad con los registros anteriores a la separación anual.
    $config = $record;
    if ($year < (int)$config['dailySchedule']['startDate'] || $year > (int)$config['dailySchedule']['endDate']) return null;
    foreach (['exceptions','openHolidays','events'] as $key) {
      $config[$key] = array_values(array_filter($config[$key] ?? [], static function($entry) use ($year) {
        return (int)(is_array($entry) ? $entry['start'] : $entry) === $year;
      }));
    }
  }
  $config['staff_id'] = $record['staff_id'];
  $config['automatic'] = false;
  $config['dailySchedule']['startDate'] = "$year-01-01";
  $config['dailySchedule']['endDate'] = "$year-12-31";
  return scheduleConfig($config);
}

function schedulePublished(array $registry, array $staff, ?int $year = null): array {
  $year = $year ?? scheduleYear();
  $published = [];
  foreach ($staff as $id=>$member) {
    if (!isset($registry[$id])) continue;
    $config = scheduleForYear($registry[$id], $year);
    if (empty($config['enabled'])) continue;
    $config['dailySchedule']['profesional'] = $member['name'];
    $published[$id] = scheduleCalendar($config, $year);
  }
  return $published;
}

function scheduleConflict(array $event, string $id, string $date, string $start, string $end): bool {
  if (scheduleBookingId($event) !== $id || ($event['fecha_cita'] ?? '') !== $date) return false;
  $time = static function ($value) {
    return scheduleMinutes(substr($value, strpos($value, 'T') === false ? 0 : 11, 5));
  };
  $from = $time($event['start']);
  $to = empty($event['end']) ? $from + 45 : $time($event['end']);
  return $time($start) < $to && $time($end) > $from;
}

function scheduleYear(): int {
  return (int)(new DateTimeImmutable('now', new DateTimeZone('America/Lima')))->format('Y');
}

function scheduleMinutes(string $time): int {
  return (int)substr($time, 0, 2) * 60 + (int)substr($time, 3, 2);
}

function scheduleHolidays(int $year): array {
  $days = [
    '01-01'=>'Año Nuevo', '05-01'=>'Día del Trabajo', '06-07'=>'Día de la Bandera',
    '06-29'=>'San Pedro y San Pablo', '07-23'=>'Día de la Fuerza Aérea del Perú',
    '07-28'=>'Fiestas Patrias', '07-29'=>'Fiestas Patrias', '08-06'=>'Batalla de Junín',
    '08-30'=>'Santa Rosa de Lima', '10-08'=>'Combate de Angamos', '11-01'=>'Todos los Santos',
    '12-08'=>'Inmaculada Concepción', '12-09'=>'Batalla de Ayacucho', '12-25'=>'Navidad'
  ];
  $easter = (new DateTimeImmutable("$year-03-21"))->modify('+' . easter_days($year) . ' days');
  $days[$easter->modify('-3 days')->format('m-d')] = 'Jueves Santo';
  $days[$easter->modify('-2 days')->format('m-d')] = 'Viernes Santo';
  ksort($days);
  $result = [];
  foreach ($days as $day => $title) $result["$year-$day"] = $title;
  return $result;
}

function scheduleConfig(array $config): array {
  return $config + ['automatic'=>false, 'weekdays'=>range(1,7), 'duration'=>45, 'exceptions'=>[], 'openHolidays'=>[], 'events'=>[]];
}

function scheduleCalendar(array $config, ?int $year = null): array {
  $daily = $config['dailySchedule'];
  $year = $year ?? scheduleYear();
  if ($config['automatic']) {
    $daily['startDate'] = max($daily['startDate'], "$year-01-01");
    $daily['endDate'] = ($year + 1) . '-12-31';
  }
  $events = [];
  $closed = [];
  foreach ($config['events'] as $event) {
    $date = substr($event['start'], 0, 10);
    if (($event['title'] ?? '') === 'FERIADO' && in_array($date, $config['openHolidays'], true)) continue;
    if (!empty($event['allDay'])) $closed[$date] = true;
    $events[] = $event;
  }
  $add = static function ($date, $title) use (&$closed, &$events) {
    if (isset($closed[$date])) return;
    $closed[$date] = true;
    $events[] = ['title'=>$title, 'start'=>$date, 'allDay'=>true, 'color'=>'#ffc107'];
  };
  $firstYear = ($config['staff_id'] ?? '') === LEGACY_STAFF_ID ? max(2027, $year) : $year;
  for ($y = $firstYear; $y <= (int)$daily['endDate']; $y++) {
    foreach (scheduleHolidays($y) as $date => $name) {
      if ($date <= $daily['endDate'] && !in_array($date, $config['openHolidays'], true)) {
        $add($date, 'FERIADO');
      }
    }
  }
  foreach ($config['exceptions'] as $date) $add($date, 'Sin atención');
  return ['dailySchedule'=>$daily, 'events'=>$events, 'weekdays'=>$config['weekdays'],
    'staff_id'=>$config['staff_id'] ?? '', 'duration'=>$config['duration']];
}

function scheduleAllows(array $calendar, string $day, string $pro, string $start, string $end): bool {
  $daily = $calendar['dailySchedule'];
  if ($day < $daily['startDate'] || $day > $daily['endDate'] || $pro !== $daily['profesional']) return false;
  if (!preg_match('/^\d{4}-\d{2}-\d{2}$/D', $day)) return false;
  $date = DateTimeImmutable::createFromFormat('!Y-m-d', $day);
  if (!$date || $date->format('Y-m-d') !== $day || !in_array((int)$date->format('N'), $calendar['weekdays'], true)) return false;
  foreach ($calendar['events'] as $event) {
    if (!empty($event['allDay']) && $event['start'] === $day) return false;
  }
  foreach ([$start, $end] as $iso) {
    if (substr($iso, 0, 11) !== $day.'T' || !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D', substr($iso, 11))) return false;
  }
  $first = scheduleMinutes($daily['startTime']);
  $minutes = scheduleMinutes(substr($start, 11));
  $duration = $calendar['duration'];
  return $minutes >= $first && ($minutes - $first) % $duration === 0
    && scheduleMinutes(substr($end, 11)) === $minutes + $duration && $end <= $day.'T'.$daily['endTime'];
}
