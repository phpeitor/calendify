<?php
declare(strict_types=1);
require_once __DIR__ . '/../php/schedule.php';

function expectSchedule(bool $ok, string $message): void {
  if (!$ok) throw new RuntimeException($message);
}

$config = scheduleConfig([
  'dailySchedule'=>['profesional'=>'Prueba', 'startTime'=>'09:00', 'endTime'=>'19:00',
    'startDate'=>'2026-01-01', 'endDate'=>'2026-12-31'],
  'automatic'=>true, 'events'=>[], 'weekdays'=>range(1,5),
  'exceptions'=>['2027-01-05']
]);
$calendar = scheduleCalendar($config, 2026);
$allows = fn($day, $start, $end) => scheduleAllows($calendar, $day, 'Prueba', $day.'T'.$start, $day.'T'.$end);
$holidays = scheduleHolidays(2027);
expectSchedule(count($holidays) === 16 && isset($holidays['2027-03-25'], $holidays['2027-03-26']), 'Semana Santa');
expectSchedule($allows('2027-01-04','09:00','09:45'), 'Apertura');
expectSchedule(!$allows('2027-01-04','18:45','19:30'), 'Fuera de horario');
expectSchedule(!$allows('2027-01-04','09:15','10:00'), 'Inicio desalineado');
expectSchedule(!$allows('2027-01-05','09:00','09:45'), 'Cierre manual');
expectSchedule(!$allows('2027-01-03','09:00','09:45'), 'Domingo');
expectSchedule(!$allows('2027-03-25','09:00','09:45'), 'Feriado');
$config['openHolidays'] = ['2027-03-25'];
expectSchedule(scheduleAllows(scheduleCalendar($config, 2026), '2027-03-25', 'Prueba', '2027-03-25T09:00', '2027-03-25T09:45'), 'Excepción de feriado');
expectSchedule(scheduleCalendar($config, 2027)['dailySchedule']['endDate'] === '2028-12-31', 'Renovación');
$config['automatic'] = false;
expectSchedule(scheduleCalendar($config, 2026)['dailySchedule']['endDate'] === '2026-12-31', 'Vigencia manual');
$legacy = scheduleRegistry($config);
expectSchedule($legacy[LEGACY_STAFF_ID]['duration'] === 45, 'Migración de la agenda anterior');
$legacy['segunda'] = array_merge($legacy[LEGACY_STAFF_ID], [
  'staff_id'=>'segunda', 'automatic'=>true, 'duration'=>30, 'exceptions'=>[]
]);
$legacy[LEGACY_STAFF_ID]['automatic'] = true;
$active = [LEGACY_STAFF_ID=>['name'=>'Nuevo nombre'], 'segunda'=>['name'=>'Otro'], 'sin-configurar'=>['name'=>'Pendiente']];
$published = schedulePublished($legacy, $active);
expectSchedule(count($published) === 2 && $published[LEGACY_STAFF_ID]['dailySchedule']['profesional'] === 'Nuevo nombre', 'Staff activo y nombre actualizado');
$second = scheduleCalendar($legacy['segunda'], 2026);
$second['dailySchedule']['profesional'] = 'Otro';
expectSchedule(scheduleAllows($second, '2027-01-05', 'Otro', '2027-01-05T09:00', '2027-01-05T09:30'), 'Bloqueo independiente y duración');
expectSchedule(!scheduleAllows($second, '2027-01-05', 'Otro', '2027-01-05T09:00', '2027-01-05T09:45'), 'Duración incorrecta');
$old = ['profesional'=>'Dr. Carlos Wiesse Crespo', 'fecha_cita'=>'2027-01-04', 'start'=>'09:00', 'end'=>'09:45'];
expectSchedule(scheduleConflict($old, LEGACY_STAFF_ID, '2027-01-04','09:30','10:00'), 'Reserva anterior sin ID');
expectSchedule(!scheduleConflict($old, 'segunda', '2027-01-04','09:00','09:30'), 'Reservas simultáneas');
expectSchedule(!scheduleConflict($old, LEGACY_STAFF_ID, '2027-01-04','09:45','10:30'), 'Reservas contiguas');
$legacy['segunda']['enabled'] = false;
unset($active[LEGACY_STAFF_ID]);
expectSchedule(schedulePublished($legacy, $active) === [], 'Desactivados o sin horario');
$annual = ['staff_id'=>'segunda', 'years'=>[2027=>$legacy['segunda']]];
$annual['years'][2027]['enabled'] = true;
expectSchedule(scheduleForYear($annual, 2026) === null, 'Sin disponibilidad retroactiva');
expectSchedule(scheduleForYear($annual, 2027)['dailySchedule']['endDate'] === '2027-12-31', 'Fin del año seleccionado');
expectSchedule(scheduleForYear($annual, 2028) === null, 'Sin renovación implícita');
echo "OK\n";
