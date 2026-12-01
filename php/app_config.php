<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

require __DIR__ . '/env.php';

echo json_encode([
  'RECAPTCHA_SITE_KEY' => $_ENV['RECAPTCHA_SITE_KEY'] ?? '',
  'WIESSE_STAFF_PAGE_URL' => $_ENV['WIESSE_STAFF_PAGE_URL'] ?? '',
  'WIESSE_STAFF_IMAGE_BASE_URL' => $_ENV['WIESSE_STAFF_IMAGE_BASE_URL'] ?? '',
  'WIESSE_STAFF_LOGO_URL' => $_ENV['WIESSE_STAFF_LOGO_URL'] ?? ''
]);
