# La Donna Salón & Spa

[Web de reservas](https://rcristianaguilar-blip.github.io/la-donna-salon-spa/) · [Resultados de pruebas](tests/RESULTADOS.md)

La aplicación usa React, TypeScript, Tailwind CSS y Next.js. GitHub Pages sirve la versión estática de los mismos componentes desde `main/docs`. Supabase proporciona Auth y PostgreSQL. Cambiar la portada o volver a publicar el sitio deja intactos los datos de Supabase.

## Uso desde el celular

1. Pulsa **Reservar cita**, elige un servicio, profesional, día y hora. La consulta del calendario es pública.
2. Ingresa únicamente tu nombre y tu celular peruano. Revisa los datos y pulsa **Confirmar cita**. Una solicitud pendiente ya ocupa el turno.
3. Pulsa **Copiar enlace privado** y guárdalo en tus notas. Si el navegador restringe el portapapeles, pulsa **Ver enlace** y cópialo manualmente. El salón no lo envía por correo ni por WhatsApp.
4. Abre el enlace desde cualquier dispositivo o pégalo en **Reservas → Consultar reserva**. Puedes ver el estado, reprogramar o cancelar dentro del plazo del salón. El enlace se conserva al reprogramar y vence siete días después de la hora de fin más reciente.
5. En un equipo compartido pulsa **Cerrar reserva** antes de irte. Cada enlace abre únicamente su cita y funciona como una llave. Evita compartirlo. Si lo pierdes, el administrador puede ubicar la cita en su panel y gestionarla una vez verificada tu identidad. No hay búsqueda pública por teléfono.

## Administración

Usa **Reservas → Administración → Iniciar sesión** con la cuenta autorizada. El rol se verifica en PostgreSQL. Nunca se asigna desde metadatos editables del cliente.

- **Reservas** permite filtrar por fecha, profesional, servicio y estado, consultar nombres y teléfonos, confirmar, reprogramar, cancelar, completar y desplegar el historial por cita. Se muestran 50 citas por página.
- **Profesionales** y **Servicios** permiten altas y ediciones. El campo Activo controla la visibilidad y conserva el historial. Usa imágenes del proyecto o una URL HTTPS pública autorizada. El precio queda vacío hasta que el salón lo defina.
- **Horarios** permite activar días, ajustar apertura y cierre, introducir ambos extremos de un descanso y bloquear un período. Resuelve antes las citas futuras incompatibles con la ausencia o desactivación de una persona. Revisa los cuatro perfiles y siete servicios provisionales antes de difundir el QR.
- **Reglas** permite ajustar los días de anticipación para reservar (120 inicialmente) y el plazo mínimo para cambios o cancelaciones (0 minutos inicialmente, siempre antes del inicio). Una reprogramación del cliente vuelve a pendiente. Si mantiene el servicio se conservan la duración y el importe acordados.

## Desarrollo

Usa Node.js 22.18 o posterior compatible y npm. Desde la raíz del repositorio ejecuta lo siguiente.

```sh
npm ci
npm run dev
```

Abre http://localhost:3000. El sitio lee el destino de `src/lib/public-config.ts`. Una reserva desde el servidor de desarrollo también escribe en ese proyecto. Para datos ficticios usa exclusivamente las pruebas aisladas o un entorno propio.

```sh
npm run typecheck
npm test
npm run build
npm run pages
```

La compilación de Next genera `out/`. El comando `pages` genera la carpeta `docs/` con rutas relativas, imágenes, política de seguridad y versiones de recursos. Para publicar, revisa los cambios y envía el código y `docs/` juntos a la rama de Pages. El script no ejecuta SQL. `npm run preview` genera un HTML portátil en `out/index.html` que necesita internet para conectar al servidor. Usa la URL HTTPS publicada para Auth.

## Configuración de Supabase

1. Conserva el proyecto existente. Comprueba el historial en **Database → Migrations** antes de ejecutar SQL. Para una instalación vacía aplica los archivos de [migraciones](supabase/migrations) en orden de versión con la CLI de Supabase o el editor SQL como propietario. No vuelvas a ejecutar la inicialización sobre una base con datos. Comprueba dependencias, copia de seguridad y efecto sobre las citas antes de cada cambio futuro.
2. Mantén el esquema `ld_private` fuera de los esquemas expuestos por la Data API. En `src/lib/public-config.ts` solo corresponden la URL del proyecto, la clave publicable y la URL del sitio. Nunca incluyas claves privilegiadas, tokens de sesión ni contraseñas.
3. En **Authentication → Providers → Email** activa correo con confirmación. En **Authentication → URL Configuration** configura Site URL y la redirección permitida exacta como `https://rcristianaguilar-blip.github.io/la-donna-salon-spa/`. Evita comodines del dominio. Si cambia el alojamiento, actualiza también `siteUrl`, vuelve a compilar y prueba invitación, alta y recuperación.
4. Solo la administración usa el inicio de sesión con correo. Las reservas de invitados funcionan sin SMTP. Los correos de recuperación del administrador siguen dependiendo de la configuración del proyecto.
5. Para la primera administración usa **Authentication → Users → Add user → Send invitation** exclusivamente con el correo aprobado. Como propietario verifica en Auth el correo y el UID del destinatario. Si todavía no hay administrador, ejecuta [first-admin.sql](supabase/first-admin.sql) en el editor SQL sustituyendo el marcador por ese UID. El script exige una invitación, rechaza una segunda alta y el rol requiere correo confirmado. La persona invitada abre el enlace, elige su propia contraseña y accede desde Reservas. Nunca compartas el enlace ni la contraseña. Para revocar el permiso, el propietario puede cambiar el campo activo de ese UID a falso en la tabla privada de administradores.

## Disponibilidad y privacidad

Las once tablas tienen RLS. El visitante consulta `ld_catalog` y `ld_slots`. La segunda función devuelve día, minuto y disponibilidad. La administración se autoriza con el UID de Auth y el rol privado de la cuenta. Las escrituras pasan por funciones con parámetros controlados y ruta de búsqueda fija. El servidor calcula los importes, fechas y estados. Una revisión impide sobrescribir cambios recientes. La restricción GiST por profesional excluye solapamientos en intervalos desde el inicio hasta antes del fin, tanto pendientes como confirmados. Las cancelaciones liberan el turno. Se admiten inicios cada 30 minutos de 08:00 a 22:00, zona America/Lima, siempre con tiempo para terminar.

### Reservas sin cuenta

La migración `ld_guest_links` hace opcional el propietario de Auth para invitados, conserva las claves foráneas anteriores y mantiene los teléfonos en cada cita. El rol anónimo solo puede ejecutar el catálogo, la disponibilidad y la función controlada `ld_guest`. La tabla privada `booking_links` no tiene permisos directos para visitantes ni usuarios autenticados.

La operación de alta genera 32 bytes aleatorios en PostgreSQL y devuelve una sola vez el token original. Solo se persiste su huella SHA-256. El fragmento del enlace se elimina de la barra de direcciones al leerlo. La aplicación envía el token en el cuerpo de una petición POST y solo lo mantiene en memoria mientras se consulta la cita. Cada operación valida vencimiento y revocación. El administrador de la base puede revocar el acceso fijando `revoked_at` a la hora actual para ese identificador en la tabla privada. No publiques enlaces reales en GitHub, registros de errores ni herramientas de analítica.

Se permiten hasta cinco altas por número en un minuto. Esta medida limita ráfagas y no verifica la titularidad del celular. La cita permanece pendiente hasta que el salón la confirme.

El calendario y las listas se actualizan al entrar, volver a enfocar la pestaña y cada 30 segundos mientras están visibles. Después de cada operación se vuelve a consultar la vista pertinente. No se transmite una publicación Realtime de reservas privadas. Las reservas simuladas de la versión anterior siguen siendo datos locales sin identidad comprobada y no se importan.

## Recordatorios y costos

Cada cambio genera historial. La bandeja privada `outbox` identifica cada aviso por cita, revisión y tipo. Se invalidan los avisos pendientes al cambiar la cita. Una confirmación programa avisos a 24 horas y a una hora si la fecha correspondiente sigue en el futuro. No hay envíos activos ni integración con WhatsApp.

Una fase posterior puede usar [Supabase Cron](https://supabase.com/docs/guides/cron) cada cinco minutos para entregar lotes vencidos a una Edge Function. Serían hasta 8 928 llamadas en un mes de 31 días con una llamada por ejecución. Conviene reclamar lotes en una transacción con bloqueo de filas, comprobar de nuevo estado y revisión antes del envío, usar la clave de idempotencia en el proveedor y registrar respuesta, intentos y hora. La tabla por sí sola no garantiza la entrega de un proveedor externo.

El [plan gratuito](https://supabase.com/pricing) incluye 500 MB de base de datos por proyecto y 50 000 usuarios activos por mes. Un proyecto puede pausarse tras una semana de inactividad. Controla las cuotas, realiza copias de seguridad independientes y revisa la disponibilidad antes de operar el salón. No se ha contratado ningún servicio de pago.
