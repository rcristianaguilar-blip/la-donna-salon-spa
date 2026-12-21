# Reservas con enlace privado

Pruebas del 21 de diciembre de 2026 sobre la actualización para invitados.

| Escenario | Resultado comprobado |
| --- | --- |
| Reserva sin cuenta | En móvil se muestran dos campos, nombre y celular. No se crea ningún usuario de Auth. |
| Dos reservas con el mismo celular | Los enlaces abren citas distintas. El celular y el identificador de reserva no permiten consultarlas. |
| Enlace privado | Funciona al copiarlo, pegarlo en Reservas o abrirlo en una pestaña nueva. El navegador retira el token de la dirección tras leerlo. |
| Enlaces inválidos | Se rechazaron enlaces alterados, vencidos y revocados. |
| Reprogramar y cancelar | La cita conserva el enlace y su importe acordado. Se respetan los plazos y la revisión. La cancelación libera el horario. |
| Concurrencia | Dos altas de invitados compitieron por el mismo turno. Solo una se guardó. |
| Administración | El acceso sigue exigiendo credenciales y rol. El administrador puede confirmar y mover la cita sin sobrescribir los datos del invitado. |
| Conservación | Se creó una reserva de cuenta antes de la migración local y se comprobó que conservaba su propietario, sus datos y su historial después de aplicarla. |

Se ejecutaron las pruebas unitarias, TypeScript, Next.js, la generación estática, PostgreSQL 17.10 y Chromium con pantalla táctil emulada. La prueba móvil utiliza el paquete de Pages y las consultas SQL locales. Simula Auth y el transporte HTTP. No se utilizó un teléfono físico.

En el proyecto de Supabase se ejecutó la función con el rol anónimo para crear, consultar, mover y cancelar una cita en una transacción de prueba revertida. Se comprobó que no quedaran citas, enlaces ni avisos de prueba. Las llamadas anónimas a cuenta, listado y configuración devolvieron 401. La tabla de reservas devolvió 404 por la API pública. Se rechazaron la consulta por enlace falso y el acceso directo a las huellas.

El análisis de Supabase indicó una advertencia de Auth por [protección de contraseñas filtradas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection), disponible a partir del plan Pro. Se mantiene el plan gratuito. Los invitados no usan contraseña.

## Pruebas de la versión anterior

Ejecución del 19 de diciembre de 2026. La batería local utilizó PostgreSQL 17.10 con btree_gist, las migraciones del repositorio y Chrome con interacción táctil emulada. Se simularon Auth y el transporte HTTP en las pruebas de escritura. La interfaz y las funciones SQL sí se ejecutaron. Las consultas de lectura indicadas al final usaron Supabase real.

| Escenario | Resultado |
| --- | --- |
| Alta por cliente | Una solicitud pendiente en PostgreSQL |
| Cierre y reapertura | Tras volver a iniciar sesión aparece la misma cita |
| Propiedad de reservas | Solo la cuenta propietaria ve la cita en su lista |
| Otra cuenta | Lectura vacía y denegación al editar, cancelar o ignorar la cita al pedir disponibilidad |
| Administrador | Acceso a la agenda, filtros, historial y datos de contacto |
| Acceso directo | RLS y privilegios impiden consultar datos ajenos, asignarse el rol o cambiar el estado sin permiso |
| Simultaneidad | Dos transacciones, una reserva aceptada. Se verificó además la exclusión de PostgreSQL fuera de la función de reserva |
| Cancelación | Se vuelve a ofrecer el horario y otra cuenta puede reservarlo |
| Cambio de diseño | La cita se conserva al recargar con un cambio de CSS |
| Experiencia móvil | Flujo táctil a 375 px, comprobación de anchos entre 320 y 1280 px, administración y cambio de estado |

También pasaron las cinco pruebas unitarias, TypeScript, la compilación de Next y la generación para Pages. Se probaron duración y precio históricos, pausas, bloqueos, confirmación, reprogramación, alta de servicio y profesional, desactivación con citas, invalidación de avisos y activación mediante una invitación simulada. Las comparaciones visuales de portada, servicio y profesional a 375 y 1280 px conservaron la distribución. Se observaron pequeñas diferencias de renderizado en las imágenes.

En Supabase se verificaron 7 servicios, 4 profesionales y 189 inicios semanales para corte con solo día, minuto y disponibilidad. Las consultas anónimas de cuenta, lista y configuración devolvieron HTTP 401. El acceso directo a la tabla de reservas desde la API pública devolvió HTTP 404. Se verificaron las diez tablas con RLS y el analizador de seguridad no reportó alertas en esa revisión.

## Repetir las pruebas

Ejecuta `npm ci`, `npm test`, `npm run typecheck`, `npm run pages` y `npm run test:public`. La última prueba solo lee la API pública.

Para cada una de las siguientes tres pruebas, prepara una instancia PostgreSQL desechable distinta, vacía, en 127.0.0.1 con btree_gist y pgcrypto disponibles, sin roles anon o authenticated. Pasa la conexión por la variable de entorno temporal TEST_DATABASE_URL con permiso para crear roles, extensiones y esquemas. Nunca apuntes estas pruebas a una base compartida. La preparación rechaza destinos que no sean de loopback.

- `npm run test:db` ejecuta roles, políticas, funciones y carreras concurrentes.
- `npm run test:guest` valida la migración desde datos existentes, los enlaces, la concurrencia, los permisos y la cancelación.
- `npm run test:mobile` requiere Chrome instalado o la variable BROWSER_EXECUTABLE apuntando a Chromium y los archivos generados en docs. Usa identidades de prueba y redirige las llamadas a las funciones SQL locales.

La recuperación de la cuenta del administrador depende del correo de Supabase. Las reservas de invitados no requieren correo.
