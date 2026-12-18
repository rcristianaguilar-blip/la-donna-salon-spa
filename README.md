# La Donna Salón & Spa

Interfaz de reservas de demostración en español para celular y escritorio. La aplicación usa Next.js con Pages Router, React, TypeScript y Tailwind CSS. Todos los recursos visuales se sirven localmente.

## Prueba rápida

Abre `docs/index.html` con Chrome, Edge, Firefox o Safari. Si lo abriste desde un ZIP, primero extrae los archivos. Este HTML incorpora los componentes React, sus estilos y las imágenes. No necesita instalación ni conexión. En celulares que solo muestran el texto o una vista previa del adjunto, abre el archivo descargado con un navegador que ejecute JavaScript.

1. Pulsa **Reservar cita** y elige el servicio. La tarjeta se despliega con una fotografía y la duración.
2. Toca un número o desliza el retrato para cambiar de profesional.
3. Elige un día y una hora. Las flechas y el gesto lateral permiten cambiar de semana.
4. Introduce un nombre y un celular peruano de prueba. Usa datos ficticios.
5. Revisa el resumen y confirma. En **Mis reservas** puedes modificar la cita o eliminarla para liberar el horario. En pantallas pequeñas esta opción se llama **Reservas**.

La reserva es simulada. No se envía al salón, no se realiza ningún pago ni se envían mensajes. Al volver a abrir la página, los datos personales se deben ingresar de nuevo.

## Instalación de Next.js

Utiliza Node.js LTS 22.18 o posterior y npm. Para la primera instalación se requiere conexión al registro de npm. Abre una terminal en la carpeta donde está `package.json`.

```sh
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000). Para probar en un teléfono conectado a la misma red privada, inicia el servidor con `npm run dev -- --hostname 0.0.0.0` y visita la IP local de la computadora en el puerto 3000. Detén el servidor con Ctrl+C al terminar.

## Verificación y compilación

| Comando | Resultado |
| --- | --- |
| `npm test` | Pruebas de intervalos, bloqueos, fechas de Lima y validación del formulario. |
| `npm run typecheck` | Comprobación con TypeScript. |
| `npm run build` | Compilación y exportación estática de Next.js a `out/`. Se sirve desde la raíz de un servidor HTTP. |
| `npm run preview` | Recrea el HTML portátil en `out/index.html` con los mismos componentes, Tailwind y esbuild. |

Los dos últimos comandos usan la misma carpeta. Copia el HTML portátil a otra ubicación antes de ejecutar otra exportación si deseas conservarlo.

## Actualización de la demo en GitHub Pages

La versión portátil está en `docs/index.html`. Para publicar una modificación en ese archivo, sigue estos pasos.

1. Edita el catálogo o los componentes y ejecuta `npm test` y `npm run preview`.
2. Abre `out/index.html` y prueba una reserva.
3. Copia el resultado a `docs/index.html` con el siguiente comando desde la raíz del proyecto.

```sh
node -e "require('node:fs').copyFileSync('out/index.html','docs/index.html')"
```

4. Guarda los cambios de código y el HTML en la rama predeterminada. Cuando GitHub Pages use esa rama y la carpeta `/docs`, publicará los cambios en la misma dirección. Conserva el nombre del repositorio para que los enlaces y códigos QR continúen funcionando.

## Edición del catálogo

En `src/data/salon.ts` se encuentran los datos de ejemplo.

- `hours` define apertura, cierre e intervalo en minutos desde medianoche, junto con la zona horaria `America/Lima`. Por ejemplo, 8 × 60 equivale a las 8 a. m.
- `services` contiene nombre, descripción y duración en minutos. No se asignaron precios.
- `professionals` contiene los cuatro perfiles. Cada arreglo `blocked` incluye pausas ilustrativas que se repiten todos los días. El par `[780, 840]` bloquea desde la 1 p. m. hasta las 2 p. m. Usa `[]` si no hay pausas. Las especialidades son orientativas. Los cuatro pueden realizar cualquiera de los servicios.
- Conserva los identificadores al renombrar personas o servicios. Las fotos se encuentran en `public/media/` y su nombre coincide con el identificador seguido de `.webp`. El logotipo se redibujó en `logo.svg` según la imagen facilitada. Las fotografías son ilustrativas y no representan al personal real.

La agenda abre todos los días y admite inicios cada 30 minutos entre las 8 a. m. y las 10 p. m., siempre que el tratamiento termine antes del cierre o justo a esa hora. Una cita de 8 a 8:45 ocupa también el inicio de las 8:30. Otra persona puede atender a las 8. Una cita de 120 minutos puede empezar a más tardar a las 8 p. m. Los días sin intervalos libres y las horas pasadas se desactivan.

## Organización y límites de la demostración

- `src/pages/` contiene las páginas de Next.js y los metadatos.
- `src/components/Salon.tsx` coordina el flujo. Los demás componentes separan portada, servicios, equipo, calendario, formulario, comprobante y lista de reservas.
- `src/styles/globals.css` contiene Tailwind, los estilos adaptables, los movimientos y la preferencia de movimiento reducido.
- `src/lib/agenda.ts` calcula intervalos, fechas y validaciones. `tests/agenda.test.mjs` prueba esas reglas.
- `src/lib/repository.ts` guarda únicamente ID de la cita, profesional, servicio, fecha, hora y duración. La clave de almacenamiento es `la-donna.agenda.v1`. El nombre y el celular permanecen en memoria. Las pestañas compatibles coordinan las escrituras con Web Locks. Si el navegador bloquea el almacenamiento, la agenda dura solo durante la sesión de la página.
- Los horarios solo se comparten donde el navegador permite el mismo almacenamiento. No hay sincronización entre dispositivos, navegadores ni copias del HTML.

## Etapas posteriores

Para la etapa 2, sustituye el repositorio local por una capa de acceso a datos asíncrona y vuelve a validar la disponibilidad en una transacción del servidor. Para la etapa 3, añade el envío de confirmaciones por WhatsApp únicamente tras una reserva persistida y con la autorización del cliente. Las dos integraciones quedan fuera de esta versión.
