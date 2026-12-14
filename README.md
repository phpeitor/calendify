# Calendify 📅

[![forthebadge](http://forthebadge.com/images/badges/made-with-javascript.svg)](https://www.linkedin.com/in/drphp/)
[![forthebadge](http://forthebadge.com/images/badges/built-with-love.svg)](https://www.linkedin.com/in/drphp/)

<a href="https://www.instagram.com/amvsoft.tech/">
  <img src="https://cdn.dribbble.com/userupload/12985227/file/original-5a3bf8e49bf410f5e3a847d8ac725fc7.jpg" alt="Instagram" width="600">
</a>

Calendify es una aplicación web ligera para publicar disponibilidad de citas y administrar operaciones internas. Usa páginas HTML/CSS/JavaScript, endpoints PHP y archivos JSON; no requiere una base de datos ni un proceso de compilación.

> **Alcance de persistencia:** el almacenamiento JSON es adecuado para una instalación pequeña y de baja concurrencia. Para cargas concurrentes, auditoría o alta disponibilidad, migra la persistencia a una base de datos transaccional.

## Funcionalidades

- Calendario visual con disponibilidad por profesional.
- Registro de citas desde formulario modal.
- Validación de campos y prevención de citas duplicadas por profesional, fecha y hora de inicio.
- Consulta de DNI usando endpoints configurables desde `.env`.
- Persistencia de citas en `data/citas.json`, servida por `php/get_data.php`.
- Administración de citas, voluntarios, staff, usuarios, teléfonos, reuniones y eventos.
- Integración del staff, el blog y reuniones/eventos con las API de Wiesse & Consultores mediante proxies PHP.
- Consulta autenticada de consultas de contacto y suscriptores del newsletter.
- Cambio de estado de citas: `Enviado`, `Confirmado`, `Anulado`.
- Cancelación de reuniones/eventos por cambio de estado, conservando el registro.
- Sesión PHP de 60 minutos para las páginas administrativas.
- Layout compartido de navegación, pie de página y diálogos.

## Arquitectura

El navegador se comunica con PHP para las operaciones que requieren acceso al servidor. Las credenciales y claves de integración permanecen en `.env`; el frontend recibe únicamente configuración pública.

```mermaid
flowchart LR
    Visitor[Visitante] --> PublicUI["index.html<br/>Calendario y formulario"]
    Staff[Staff] --> Login["login.html"]
    Login --> Auth["PHP de autenticación"]
    Auth --> Session["Sesión PHP"]
    Session --> AdminUI["Páginas administrativas"]
    PublicUI --> ReadAPI["php/get_data.php"]
    PublicUI --> BookingAPI["php/save_cita.php"]
    AdminUI --> LocalAPI["Endpoints PHP y proxies"]
    ReadAPI --> JSON[("data/*.json")]
    BookingAPI --> JSON
    LocalAPI --> JSON
    LocalAPI --> External["APIs de Wiesse & Consultores"]
```

### Flujo de registro de citas

```mermaid
sequenceDiagram
    actor Visitante
    participant UI as Calendario (app.js)
    participant Read as php/get_data.php
    participant Save as php/save_cita.php
    participant JSON as data/citas.json

    UI->>Read: GET programación y citas
    Read->>JSON: Lee los archivos JSON
    Read-->>UI: Citas públicas saneadas y programación
    Visitante->>UI: Completa y envía el formulario
    UI->>Save: POST con los datos de la cita
    Save->>JSON: Bloquea, valida duplicado y persiste
    alt Cita duplicada
        Save-->>UI: HTTP 409
    else Guardado correcto
        Save-->>UI: JSON { ok: true }
    end
```

### Flujo administrativo e integración externa

```mermaid
sequenceDiagram
    actor Staff
    participant Browser as Navegador
    participant Auth as PHP de autenticación
    participant Proxy as Proxy PHP
    participant API as API Wiesse

    Staff->>Browser: Envía credenciales
    Browser->>Auth: POST /php/auth_login.php
    Auth-->>Browser: Sesión HTTP-only (60 minutos)
    Browser->>Auth: GET /php/auth_check.php
    Auth-->>Browser: Estado de sesión
    Browser->>Proxy: GET/POST/PUT/PATCH/DELETE
    Proxy->>API: Reenvía solicitud con X-API-Key
    API-->>Proxy: JSON y código HTTP
    Proxy-->>Browser: Respuesta JSON
```

    ### Mantenimiento del staff

    `staff.html` carga `js/staff-page.js`, que realiza las operaciones CRUD mediante `php/staff_proxy.php`. El proxy valida la sesión de Calendify y reenvía las solicitudes a `STAFF_API_URL` con `STAFF_API_KEY` en `X-API-Key`; la clave nunca se entrega al navegador. Wiesse valida y persiste los registros. Calendify no mantiene una copia local del staff.

    El contrato del API usa `name`, `role`, `description`, `linkedin`, `whatsapp`, `email`, `image`, `status` y `sort_order`. Para desarrollo local, el endpoint es `http://127.0.0.1/wiesse-law/api/staff.php`.

`data/` no debe servirse directamente. En Apache, los archivos `.htaccess` bloquean el acceso web a los JSON; las citas públicas se filtran en `php/get_data.php`. Las escrituras de citas usan bloqueo de archivo (`flock`), pero JSON no ofrece transacciones entre múltiples operaciones ni reemplaza una base de datos.

## Diagramas como código

Los mapas y flujos de este documento usan Mermaid en bloques Markdown cercados. GitHub renderiza Mermaid de forma nativa; en VS Code puede verse con la vista previa Markdown y una extensión compatible si la versión instalada no lo renderiza directamente. Mantener el código del diagrama junto a la explicación hace que los cambios sean revisables en pull requests.

Para diagramas más especializados pueden usarse PlantUML o Graphviz si el renderizador del proyecto los soporta. GitHub no renderiza sus bloques de código de forma nativa; en ese caso, exporta a SVG/PNG, agrega texto alternativo y conserva el fuente editable. Estas herramientas son opcionales y no son dependencias de ejecución de Calendify.

## Estructura

```text
calendify/
├── index.html                  # Página pública principal y calendario
├── login.html                  # Login con Rive y reCAPTCHA
├── citas.html                  # Listado privado de citas
├── phones.html                 # Página privada de teléfonos
├── users.html                  # Página privada de usuarios
├── volunteers.html             # Página privada de voluntarios
├── meetings.html               # CRUD privado de reuniones y eventos
├── staff.html                  # Mantenimiento privado del staff
├── css/
│   ├── backend.css               # Tema del panel y modo oscuro
│   ├── main.css                  # Estilos de la página pública
│   └── ...
├── js/
│   ├── app.js                    # Calendario y registro público de citas
│   ├── auth-guard.js             # Protección de páginas privadas
│   ├── citas-page.js             # Administración de citas
│   ├── layout.js                 # Fragmentos, sesión y configuración pública
│   ├── login-redirect.js         # Redirección de sesiones existentes
│   ├── meetings-page.js          # Reuniones y eventos
│   ├── staff-page.js             # Mantenimiento del staff
│   ├── volunteers-page.js        # Consulta de voluntarios
│   ├── users-page.js             # Búsqueda de usuarios por DNI
│   ├── phones-page.js            # Agrupación de teléfonos por DNI
│   └── .htaccess                 # Bloquea archivos JSON servidos desde js/
├── data/
│   ├── citas.json                # Persistencia de citas (403 directo)
│   ├── programacion.json         # Horarios y disponibilidad base
│   └── .htaccess                 # Deniega el acceso web al directorio
├── layout/
│   ├── header.html
│   ├── footer.html
│   └── dialog.html
├── php/
│   ├── app_config.php            # Configuración pública permitida para el frontend
│   ├── auth_*.php                # Inicio, validación y cierre de sesión
│   ├── env.php                   # Carga .env
│   ├── get_data.php              # Lectura controlada y saneada de JSON
│   ├── save_cita.php             # Validación y escritura de citas
│   ├── update_estado_cita.php    # Cambio de estado autenticado
│   ├── meetings_events_proxy.php # Proxy autenticado de reuniones/eventos
│   ├── staff_proxy.php          # Proxy autenticado del CRUD de staff en Wiesse
│   └── volunteers_proxy.php     # Proxy de consulta de voluntarios
├── resources/
│   └── login.riv                 # Animación del formulario de acceso
├── .env.example                  # Plantilla de configuración sin secretos
├── images/
├── fonts/
└── README.md
```

## Requisitos y dependencias

- Apache 2.4 recomendado; los controles `.htaccess` deben estar habilitados.
- PHP 7.4 o superior.
- Extensiones PHP `json` y `session`.
- cURL recomendado para llamadas a servicios externos; los proxies incluyen una alternativa basada en streams.
- Navegador moderno con JavaScript habilitado.
- Permiso de escritura para el usuario del servidor web sobre los archivos de datos que modifica la aplicación.
- No se requiere Composer, npm ni motor de base de datos para ejecutar la aplicación.

Si se usa Nginx, los archivos `.htaccess` no se aplican: replica sus reglas de denegación para `data/` y los JSON de `js/` en la configuración del servidor antes de publicar.

## Configuración

Crear `.env` a partir de `.env.example` y configurarlo para cada entorno. No copiar credenciales reales al repositorio.

```env
USUARIO_LOGIN="usuario-administrador"
PASSWORD_LOGIN="reemplazar-por-un-secreto-unico"

RECAPTCHA_SITE_KEY=""
RECAPTCHA_SECRET=""

VOLUNTEERS_API_KEY=""
VOLUNTEERS_API_URL="https://wiesse.example.com/api/volunteers.php"

MEETINGS_EVENTS_API_KEY=""
MEETINGS_EVENTS_API_URL="https://wiesse.example.com/api/meetings-events.php"

STAFF_API_KEY=""
STAFF_API_URL="http://127.0.0.1/wiesse-law/api/staff.php"

BLOG_POSTS_API_KEY=""
BLOG_POSTS_API_URL="https://wiesse.example.com/api/blog-posts.php"

CONTACT_INQUIRIES_API_KEY=""
CONTACT_INQUIRIES_API_URL="https://wiesse.example.com/api/contact-inquiries.php"

NEWSLETTER_SUBSCRIBERS_API_KEY=""
NEWSLETTER_SUBSCRIBERS_API_URL="https://wiesse.example.com/api/newsletter-subscribers.php"

WIESSE_STAFF_PAGE_URL="https://wiesse.example.com/index.html#equipo"
WIESSE_STAFF_IMAGE_BASE_URL="https://wiesse.example.com/images"
WIESSE_STAFF_LOGO_URL="https://wiesse.example.com/images/logo.png"
```

| Variable | Uso | Exposición |
| --- | --- | --- |
| `USUARIO_LOGIN`, `PASSWORD_LOGIN` | Credenciales del panel administrativo. | Solo servidor |
| `RECAPTCHA_SITE_KEY` | Clave pública de reCAPTCHA para el formulario de acceso. | Pública |
| `RECAPTCHA_SECRET` o `RECAPTCHA_SECRET_KEY` | Verificación de reCAPTCHA en el servidor. | Solo servidor |
| `VOLUNTEERS_API_KEY`, `VOLUNTEERS_API_URL` | Acceso del proxy de voluntarios a la API Wiesse. | Solo servidor |
| `MEETINGS_EVENTS_API_KEY`, `MEETINGS_EVENTS_API_URL` | Acceso del proxy de reuniones/eventos a la API Wiesse. La clave debe coincidir en ambos sistemas. | Solo servidor |
| `STAFF_API_KEY`, `STAFF_API_URL` | Acceso del mantenimiento de staff a la API Wiesse; la clave debe coincidir con `STAFF_API_KEY` del servidor Wiesse. | Solo servidor |
| `BLOG_POSTS_API_KEY`, `BLOG_POSTS_API_URL` | Acceso del proxy CRUD del blog a la API Wiesse. La clave debe coincidir en ambos sistemas; si se omite, se reutiliza `MEETINGS_EVENTS_API_KEY`. | Solo servidor |
| `CONTACT_INQUIRIES_API_KEY`, `CONTACT_INQUIRIES_API_URL` | Acceso de solo lectura a las consultas del formulario de contacto. | Solo servidor |
| `NEWSLETTER_SUBSCRIBERS_API_KEY`, `NEWSLETTER_SUBSCRIBERS_API_URL` | Acceso de solo lectura a las suscripciones del newsletter. | Solo servidor |
| `WIESSE_STAFF_PAGE_URL` | Página pública del equipo, normalmente con el ancla `#equipo`. | Pública |
| `WIESSE_STAFF_IMAGE_BASE_URL` | Directorio público que contiene los retratos del equipo. | Pública |
| `WIESSE_STAFF_LOGO_URL` | URL completa del logo mostrado en la tarjeta del calendario. | Pública |

Las variables `API_DNI_URL` y `API_DNI_URL_2` que aparecen en `.env.example` no se cargan desde `.env` al navegador: `js/app.js` lee `window.API_DNI_URL` y `window.API_DNI_URL_2`, y usa sus endpoints predeterminados si esas propiedades no existen. Las entradas `API_RUC_URL`, `API_RUC_URL_2` e `IP_API_URL` tampoco se consumen actualmente; definirlas solo en `.env` no cambia el comportamiento de la aplicación.

`php/app_config.php` publica únicamente la site key de reCAPTCHA y las URL públicas del staff. No devolver claves API, contraseñas ni secretos desde ese endpoint. En cPanel, usa el dominio y la ruta pública definitivos en las tres variables `WIESSE_STAFF_*`; si Wiesse se instala en una subcarpeta, conserva esa subcarpeta en las URL.

La aplicación carga `.env` desde la raíz del proyecto mediante `php/env.php`. Protege ese archivo para que no sea descargable, limita permisos de lectura al usuario del servidor y no lo incluyas en commits, backups públicos ni capturas compartidas.

## Ejecución Local

Con Apache, ubicar el proyecto dentro del `DocumentRoot`, por ejemplo:

```text
C:\Apache24\htdocs\calendify
```

Crear el archivo local de configuración si aún no existe:

```powershell
Copy-Item .env.example .env
```

Completar `.env` con valores locales y abrir:

```text
http://127.0.0.1/calendify/index.html
```

También se puede usar el servidor integrado de PHP para pruebas funcionales básicas:

```bash
php -S 127.0.0.1:8000
```

Abrir `http://127.0.0.1:8000/index.html`. El servidor integrado no procesa `.htaccess`; úsalo solo en un entorno local controlado y valida las reglas de acceso con Apache antes de desplegar.

## Despliegue en cPanel

1. Publicar los archivos de la aplicación bajo el `DocumentRoot` del dominio o subdominio.
2. Crear `.env` en la raíz de la aplicación a partir de `.env.example`; configurar credenciales, claves API y URL HTTPS de producción.
3. Confirmar que el directorio `data/` no sea accesible por HTTP y que el usuario de PHP pueda escribir únicamente los archivos de datos que necesita.
4. Mantener los `.htaccess` incluidos y comprobar las reglas del hosting. No usar permisos `777`; aplicar el mínimo permiso compatible con el usuario PHP.
5. Configurar las URL públicas del staff y el logo con el dominio y subdirectorio correctos.
6. Confirmar que las API de voluntarios y reuniones acepten conexiones HTTPS desde el hosting y que las claves coincidan.
7. Validar el acceso al login, la lectura del calendario, el registro de una cita de prueba y las respuestas `401`/`403` esperadas antes de abrir el sitio al público.

Las rutas locales `127.0.0.1` no sirven como URL de producción: deben sustituirse por el dominio accesible desde el servidor cPanel. No publiques `.env` ni incluyas sus valores en logs o capturas.

## Autenticación

Las credenciales se leen desde `.env` mediante `php/env.php`.

- `login.html` valida contra `php/auth_login.php`.
- `auth_login.php` crea una sesión PHP con duración de 60 minutos.
- `auth_check.php` verifica si la sesión sigue activa.
- `auth_logout.php` destruye la sesión.
- `js/auth-guard.js` redirige a `login.html` si la sesión no existe o expiró.

Páginas privadas:

- `citas.html`
- `phones.html`
- `users.html`
- `volunteers.html`
- `staff.html`
- `meetings.html`

Página pública:

- `index.html`

Si el usuario ya tiene sesión activa y visita `login.html`, se redirige automáticamente a `citas.html`.

## reCAPTCHA

El login carga reCAPTCHA v3 usando el site key configurado en el DOM o en `.env`. Al enviar el formulario, el frontend genera un token con `grecaptcha.execute(...)` y lo envía a `auth_login.php`.

La validación real ocurre en servidor solo si existe `RECAPTCHA_SECRET` o `RECAPTCHA_SECRET_KEY` en `.env`. Sin ese secreto, el endpoint omite la verificación server-side; configura ambas claves de reCAPTCHA antes de habilitar el login en producción.

## Rive

El login usa `resources/login.riv` con:

- Artboard: `Harold`
- State machine: `State Machine 1`
- Inputs booleanos: `Happy`, `Angry`

Estados esperados:

- Login correcto: `Happy=true`, `Angry=false`
- Login incorrecto: `Happy=false`, `Angry=true`
- Interacción con password: `Happy=false`, `Angry=false`

## Datos

Los JSON viven en `data/` y no se pueden abrir por URL (`403`). Se sirven con `php/get_data.php?file=<nombre>`:

- Con sesión activa: devuelve el JSON completo.
- Sin sesión, `citas` devuelve únicamente `staff_id`, `profesional`, `fecha_cita`, `start`, `end` y `estado`.
- `programacion` devuelve las agendas habilitadas del staff activo en `professionals`.
- `file` fuera de `citas` / `programacion` responde `400`.

### Programación

En el menú **Programación**, el personal con sesión activa puede editar el horario del profesional, los días de atención y los cierres por fecha o rango. La vista anual cuenta días de atención, incluidos los ya transcurridos, sin descontar reservas. Los cambios se publican al pulsar **Guardar cambios** y se conservan en `data/programacion.json`. El servidor necesita permisos para crear y reemplazar archivos en `data/`.

Cada profesional tiene un registro independiente por año en `professionals[].years`. El selector permite editar el año actual y el siguiente. Los años nuevos empiezan sin reservas habilitadas. Puedes copiar horario, días, duración y color del año anterior antes de guardar. Se respetan los feriados registrados en 2026. Desde 2027, `php/schedule.php` calcula los feriados nacionales de Perú, incluidos Jueves y Viernes Santo mediante `easter_days` (extensión Calendar de PHP). Revisar las fechas fijas si cambia la normativa. Desmarcar un feriado permite atender ese día si coinciden el horario semanal y los demás bloqueos.

Selecciona un integrante activo, define su horario, duración en minutos, color y feriados, marca **Aceptar nuevas reservas** y guarda. Cada agenda se identifica por `staff_id`. Los nuevos integrantes comienzan sin disponibilidad pública. Al desactivar un integrante se conserva su configuración. El calendario y el guardado consultan la API pública definida en `STAFF_API_URL`. Si falla, se interrumpen las nuevas reservas hasta recuperar la conexión.

Los turnos comienzan a la hora de apertura y deben terminar a más tardar al cierre. Se permiten reservas simultáneas para profesionales distintos. Las citas guardan el ID y el nombre al reservar. Las antiguas de Dr. Carlos Wiesse Crespo se vinculan a `staff-carlos-wiesse` al leerlas sin reescribir el historial. Para probar las reglas sin guardar datos, ejecutar `php tests/schedule.php`.

### Citas

Las citas se persisten en `data/citas.json` bajo la clave `events`.

Campos principales:

- `id`
- `profesional`
- `nombre`
- `correo`
- `dni`
- `telefono`
- `direccion`
- `comentario`
- `fecha_cita`
- `start`
- `end`
- `estado`
- `createdAt`

## Endpoints PHP

| Endpoint | Método | Responsabilidad / control |
| --- | --- | --- |
| `php/get_data.php` con `file=citas` o `file=programacion` | `GET` | Lectura permitida de JSON. Las citas se filtran para sesiones no autenticadas. |
| `php/programacion.php` | `GET`, `PUT` | Consulta y edición de la programación con sesión activa. |
| `php/save_cita.php` | `POST` | Recibe `staff_id` y valida la disponibilidad. Responde `409` si el horario no está habilitado o se cruza con otra cita del profesional. |
| `php/update_estado_cita.php` | `POST` | Cambia el estado de una cita; requiere sesión válida. |
| `php/volunteers_proxy.php?since=...&until=...&limit=...` | `GET` | Consulta voluntarios mediante la API externa usando la clave configurada en el servidor. Fechas ISO 8601; límite entre 1 y 500. |
| `php/meetings_events_proxy.php` | `GET`, `POST`, `PUT`, `PATCH`, `DELETE` | Proxy a reuniones/eventos; requiere sesión válida y `MEETINGS_EVENTS_API_KEY`. |
| `php/blog_posts_proxy.php` | `GET`, `POST`, `PUT`, `PATCH`, `DELETE` | Proxy del CRUD de publicaciones; `GET?assets=1&folder=...` lista imágenes de `staff`, `blog`, `meet` o `reuniones` y videos disponibles. Requiere sesión válida y `BLOG_POSTS_API_KEY` (o `MEETINGS_EVENTS_API_KEY` como alternativa). |
| `php/staff_proxy.php` | `GET`, `POST`, `PUT`, `PATCH`, `DELETE` | Proxy autenticado usado por `staff.html` para el CRUD Wiesse configurado en `STAFF_API_URL`; requiere `STAFF_API_KEY`. |
| `php/form_submissions_proxy.php?type=contact-inquiries` o `type=newsletter-subscribers` | `GET` | Consulta formularios y suscriptores; requiere sesión válida y las claves API correspondientes. Paginación de 1 a 500 registros. |
| `php/auth_login.php` | `POST` | Valida credenciales y, si está configurado, el token de reCAPTCHA; crea una sesión de 60 minutos. |
| `php/auth_check.php` | `GET` | Informa si la sesión sigue activa. |
| `php/auth_logout.php` | `POST` | Cierra la sesión. |
| `php/app_config.php` | `GET` | Devuelve únicamente configuración pública del navegador. |

Los endpoints devuelven JSON y códigos HTTP para errores de método, validación, sesión e integración. Los códigos más relevantes para el cliente son `400` (solicitud inválida), `401` (sesión requerida), `405` (método no permitido), `409` (cita duplicada) y `502` (error de upstream).

`staff.html` administra los campos del API Wiesse (`name`, `role`, `description`, `linkedin`, `whatsapp`, `email`, `image`, `status` y `sort_order`). Configura `STAFF_API_KEY` con el mismo valor en Calendify y Wiesse; el endpoint PHP es `http://127.0.0.1/wiesse-law/api/staff.php`. La clave y la llamada al host local permanecen en el servidor PHP.

Los selectores usan el catálogo autenticado de imágenes de Wiesse: Staff y retratos de autor usan `images/staff/`; las publicaciones usan `images/blog/`; los eventos usan `images/meet/`; y las reuniones usan `images/reuniones/`. Al cambiar el tipo de registro, el selector de reuniones/eventos cambia también de carpeta.

En reuniones/eventos, la interfaz cancela mediante `PATCH` del estado a `cancelado`; no elimina el registro de la API. Configura `MEETINGS_EVENTS_API_KEY` en Calendify y Wiesse & Consultores con el mismo valor. Define `MEETINGS_EVENTS_API_URL` con la URL accesible desde el servidor Calendify; la clave solo se envía desde PHP.

En Blog, la interfaz permite crear, editar, publicar como borrador o publicado, y eliminar. Configura `BLOG_POSTS_API_KEY` con el mismo valor en Calendify y Wiesse & Consultores; si aún no defines una clave específica, ambos lados usan `MEETINGS_EVENTS_API_KEY`. La lectura pública de publicaciones publicadas sigue disponible sin clave.

Las páginas de Consultas y Suscriptores son de solo lectura. Configura sus URL públicas y claves API en `.env`; usa el dominio HTTPS real desde cPanel y mantén cada clave idéntica a la correspondiente variable de la API Wiesse.

## Seguridad

- Mantener `.env` fuera del control de versiones y verificar desde el navegador que no se pueda descargar.
- Reemplazar las credenciales de ejemplo por valores únicos y robustos; nunca reutilizar credenciales de desarrollo.
- Usar HTTPS en producción y mantener actualizado PHP y el servidor web.
- Subir los `.htaccess` de `data/` y `js/`. En Nginx, traducir sus reglas a la configuración del servidor.
- Verificar que `data/citas.json`, `data/programacion.json` y `js/*.json` no sean accesibles directamente.
- `php/update_estado_cita.php` y los proxies administrativos exigen una sesión válida. Asegurar que todo endpoint que exponga datos personales aplique autenticación en el servidor; un guard del frontend no es un control de acceso.
- Mantener las claves API solo en PHP y no devolverlas desde `php/app_config.php`.
- Dar al proceso PHP permiso de escritura solo sobre los datos que lo requieren; no usar `777`.
- El formulario de citas es público. Añadir limitación de solicitudes y monitoreo en el servidor antes de exponerlo a tráfico no confiable.
- Migrar a almacenamiento transaccional si se requiere concurrencia, auditoría o recuperación robusta.
- No guardar backups, volcados ni archivos temporales dentro del `DocumentRoot`.

## Mantenimiento

- Mantener `data/citas.json` respaldado si se usa como fuente de datos real.
- Revisar que `resources/login.riv` conserve los nombres de artboard, state machine e inputs si se reemplaza el asset.
- Si se modifica el bundle del login, actualizar el query string en `login.html` para evitar caché del navegador.
- Mantener sincronizados los contratos y las claves de API entre Calendify y Wiesse.
- Revisar las respuestas y logs de los servicios externos al cambiar sus endpoints.

## Validación local

No hay un runner de pruebas automatizadas ni un paso de compilación configurado. Desde la raíz del proyecto, ejecutar comprobaciones de sintaxis para los archivos modificados:

```bash
php -l php/save_cita.php
php -l php/meetings_events_proxy.php
node --check js/app.js
node --check js/layout.js
node --check js/meetings-page.js
git diff --check
```

Antes de desplegar, realizar una prueba de humo en Apache: acceso público al calendario, creación de una cita de prueba, login/logout, carga de voluntarios y operaciones autorizadas de reuniones/eventos. Verificar además los códigos de acceso denegado indicados en la sección de seguridad.
