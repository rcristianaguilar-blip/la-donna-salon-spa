# Pruebas de la etapa 2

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

Para cada una de las siguientes dos pruebas, prepara una instancia PostgreSQL desechable distinta, vacía, en 127.0.0.1 con btree_gist disponible, sin roles anon o authenticated. Pasa la conexión por la variable de entorno temporal TEST_DATABASE_URL con permiso para crear roles, extensiones y esquemas. Nunca apuntes estas pruebas a una base compartida. La preparación rechaza destinos que no sean de loopback.

- `npm run test:db` ejecuta roles, políticas, funciones y carreras concurrentes.
- `npm run test:mobile` requiere Chrome instalado y los archivos generados en docs. Usa identidades de prueba y redirige las llamadas a las funciones SQL locales.

La emulación móvil no sustituye una prueba en un teléfono físico. La recepción de correo, los enlaces reales de recuperación y las reservas de cuentas externas requieren verificar la configuración de autenticación y correo en el entorno final. No se insertaron citas de prueba en la agenda del salón.
