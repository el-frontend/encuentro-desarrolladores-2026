# Encuentro de desarrolladores cubanos 2026

Sala interactiva de ElFrontend para el directo del 29 de diciembre. La entrada requiere una invitación personal. Dentro de la sala, todas las personas ven la misma diapositiva. La moderación conduce la charla y conserva el control del reloj y de la Tier List.

![La Habana al atardecer](public/art/havana.webp)

## React Router 7 y Cloudflare Workers

La aplicación usa React Router 7 en modo framework con renderizado en el servidor. Vite compila el cliente y el Worker. El complemento de Cloudflare 1.x permite conservar la configuración en [wrangler.jsonc](wrangler.jsonc). La rama 2.x de ese complemento necesita otro formato de configuración.

| Ruta | Uso |
| --- | --- |
| `/` | Entrada por invitación y acceso a moderación |
| `/tour` | Reproductor público que se puede compartir por correo |
| `/invitado` | Vista de la presentación con un enlace de solo lectura |
| `/screen` | Captura privada 16:9 para OBS o Flive |
| `GET /directo` | Enlace público de YouTube configurado por moderación |
| `POST /invitation` | Valida el enlace y muestra el nombre y avatar antes de entrar |
| `/live` | Canal WebSocket del mismo origen, gestionado por el Worker |

Las rutas de página se definen en [app/routes.js](app/routes.js). El [Worker](src/worker.js) dirige el canal de tiempo real al Durable Object y entrega el resto de las solicitudes dinámicas a React Router. La pantalla de captura espera el primer estado del servidor antes de mostrar la diapositiva. La dirección antigua `/#screen` redirige a la pantalla de captura y también requiere acceso.

## Arranque local

Usa Node.js 24 y npm. Desde la raíz del proyecto ejecuta

```sh
npm ci
node -e "require('node:fs').writeFileSync('.dev.vars','HOST_KEY='+crypto.randomUUID()+'\\n',{flag:'wx',mode:0o600})"
npm run dev
```

Abre la dirección local que muestra Vite. En **Moderar**, introduce el valor de `HOST_KEY` de `.dev.vars`. La clave se mantiene en memoria en esa pestaña. Para probar las invitaciones sin enviar correos, deja `RESEND_API_KEY` sin configurar en local. El diálogo avisará de que falta la clave y podrás copiar cada enlace y abrirlo en una ventana privada.

## Invitaciones y ensayo

1. En **Moderar → Invitar** introduce el nombre y el correo. **En lote** admite hasta 100 personas. Pega dos columnas o carga un CSV o TSV con una persona por fila. Se admiten comas, tabulaciones y punto y coma. La cabecera es opcional. Por ejemplo

```csv
nombre,email
Ana Pérez,ana@example.com
Luis Díaz,luis@example.com
```

2. Revisa la lista antes de enviar. Se rechazan direcciones duplicadas y nombres de más de 24 caracteres. Cada persona recibe un correo individual con su enlace. En el resultado puedes copiar cada enlace y reintentar los envíos pendientes. El estado de envío indica que Resend aceptó el correo.
3. El enlace muestra el nombre asignado por moderación y un avatar de animal. La persona puede escribir una biografía de hasta 160 caracteres antes de marcar **Estoy listo** y pulsar **Entrar a la sala**. El nombre queda fijo. Al recargar la misma pestaña se recupera el acceso. Para entrar en otro dispositivo hay que abrir el enlace original.
4. La sala empieza en **Modo ensayo**. Los invitados pueden probar los controles de participación, las votaciones y los turnos. **Probar reloj** solo mueve los cronómetros del ensayo.
5. En **Invitar → Solo ver → Crear enlace de invitado**, copia la URL y compártela con los espectadores. Quienes la abran seguirán la diapositiva y los resultados que muestre el moderador. Pueden ver los perfiles, mostrar u ocultar los cursores de los demás, usar la pantalla completa y abrir YouTube. El servidor impide que voten, pidan turno, envíen su cursor o editen perfiles. Los espectadores quedan fuera de la lista de participantes.
6. En **Pantalla limpia → Crear enlace de captura**, copia la URL completa para OBS o Flive. Es un enlace privado de solo lectura. La pantalla no cuenta como participante.
7. El lápiz junto a **Ver en YouTube** permite cambiar el [directo del canal](https://www.youtube.com/@ElFrontend/live) por el enlace del evento. La portada y la sala muestran este enlace. Se conserva al empezar y al reiniciar el encuentro.
8. Cuando llegue el momento, pulsa **Empezar encuentro** y confirma **Empezar en directo**. Los participantes siguen conectados, se vuelve a la portada y se inicia el reloj. Se borran los tiempos, votos, posiciones, preguntas y turnos del ensayo. Se conservan las invitaciones, avatares y nombres de los modelos.

## Durante el directo

- **Tiene la palabra** muestra el nombre, el avatar y la biografía de la persona a quien moderación dio el turno. En **Participantes** puedes desplegar las biografías de las personas conectadas. **Mi biografía** permite editar la tuya o borrarla guardando el campo vacío. Los perfiles se conservan al pasar de ensayo a directo y se excluyen de la captura de OBS.
- El botón **Confeti** junto a las flechas de navegación está reservado a moderación. El efecto se ve en toda la sala y en la captura. Se omite en dispositivos con la preferencia de movimiento reducido.
- Las flechas izquierda y derecha cambian de bloque. Arriba y abajo seleccionan la pregunta. La tecla F alterna la presentación. **Pausar** detiene los relojes de encuentro, bloque y turno.
- **Cursores** activa o desactiva los cursores en ese dispositivo. **Elegir** y **Al azar** dan prioridad a las manos levantadas. Se puede indicar un nombre para un invitado externo.
- En la Tier List, selecciona un modelo para votar. Haz clic en un nivel o arrastra la ficha para clasificarlo. Renombrar o retirar un modelo elimina sus votos.
- En **Rápidas → Iniciar ronda**, cada persona puede votar y corregir su respuesta durante 10 segundos. El servidor controla los plazos de las seis preguntas. Este minuto es independiente del reloj principal. Durante la ronda se bloquea el cambio de diapositiva. Al terminar, moderación elige el resultado que se ve en pantalla y cada invitado puede consultar el desglose de las seis preguntas. **Repetir ronda** sustituye los votos de esa ronda tras confirmación.
- **Reiniciar encuentro** borra los datos de la sesión y conserva el modo actual, las invitaciones y los nombres de los modelos.

Los ocho bloques y los 120 minutos previstos se configuran en [agenda.js](src/agenda.js). Se reservan cinco minutos para la ronda y sus resultados y cinco para el cierre. El audio y el vídeo se gestionan por separado.

## Verificación local

```sh
npm run check
```

Este comando ejecuta las pruebas unitarias, compila la aplicación y simula el despliegue con Wrangler. Para ensayar el paquete generado usa `npm run preview`.

Para probar la integración y la interfaz con Chromium, ejecuta primero `npm run check` y luego `npm run dev:test`. Este último comando sirve el paquete generado en el puerto 8792 y aísla los datos en `.wrangler/test`. Con ese servidor activo ejecuta en otra terminal

```sh
npx playwright install chromium
npm run test:live
npm run test:ui
npm run test:round
```

Estas pruebas usan la clave de `.dev.vars` y reinician la sala local. La ronda dura un minuto. La prueba de paso a directo usa una sala nueva en el puerto 8793. Ejecuta `npx wrangler dev --port 8793 --persist-to "$(mktemp -d .wrangler/rehearsal.XXXXXX)"` y en otra terminal `npm run test:rehearsal`. Para usar un Chromium ya instalado puedes definir `CHROMIUM_PATH` con la ruta de su ejecutable.

## Tour público

El botón **¿Cómo funciona?** abre el video sin salir de la sala. **Copiar enlace** comparte [el tour](https://encuentro.elfrontend.com/tour) sin incluir la invitación. Esta página no abre una conexión a la sala. Para participar sigue haciendo falta el enlace personal.

El Worker lee únicamente `tour.mp4`, `tour-movil.mp4`, `tour.webm`, `tour.jpg` y `tour.es.vtt` del bucket privado `elfrontend-encuentro-2026` mediante el binding `TOUR`. En pantallas de hasta 800 píxeles el reproductor prefiere el MP4 ligero. La descarga conserva el original. Para probar el reproductor localmente, ejecuta estos comandos desde el proyecto con `TOUR_DIR` apuntando al directorio con los archivos.

```sh
for file in tour.mp4 tour-movil.mp4 tour.webm tour.jpg tour.es.vtt; do
  npx wrangler r2 object put "elfrontend-encuentro-2026/$file" --file "$TOUR_DIR/$file" --local
done
```

Para actualizar el video en producción, usa `--remote` en lugar de `--local` en los archivos que quieras sustituir. El Worker sirve los archivos con una hora de caché y admite solicitudes parciales para adelantar la reproducción.

## Despliegue

El dominio personalizado es `encuentro.elfrontend.com`. En la zona existe una ruta comodín para otro Worker. Conserva la excepción `encuentro.elfrontend.com/*` sin script para que el dominio personalizado reciba las solicitudes. El cliente abre `wss://encuentro.elfrontend.com/live`. El acceso por `workers.dev` y las URL de vista previa de Cloudflare están desactivados.

Con la cuenta correcta autenticada, ejecuta `npm run check` y `npm run deploy`. En el primer despliegue configura los dos secretos de producción con los comandos siguientes.

```sh
npx wrangler secret put HOST_KEY
npx wrangler secret put RESEND_API_KEY
```

Usa una clave de moderación aleatoria de al menos 24 caracteres, distinta de la local. La clave de Resend debe permitir envíos desde `encuentro@elfrontend.com`. El [correo](src/email.js) usa las imágenes del dominio de producción. Excluye de Git las claves y `build/`, que puede contener una copia local de `.dev.vars`.

## Datos y límites

- Un Worker sirve los recursos y dirige `/live` a un único Durable Object con almacenamiento SQLite. Las revisiones impiden que un control desactualizado sobrescriba la decisión más reciente. Los cursores viajan por WebSocket y desaparecen tras tres segundos sin movimiento.
- Los enlaces de invitación y captura caducan a los 30 días. Quien reciba una copia puede usarla, así que deben mantenerse privados. La sala almacena el resumen criptográfico del enlace, un identificador derivado del correo, el nombre, la biografía opcional, el avatar y la fecha de vencimiento. Al crear otra invitación se purgan las vencidas y las biografías de participantes sin invitación vigente. Resend procesa el correo del destinatario para el envío.
- El servidor identifica al votante por correo mediante una firma con `HOST_KEY`. Volver a invitar al mismo correo conserva su voto y su avatar mientras la clave sea la misma y haya una invitación vigente. Los demás participantes no reciben direcciones ni votos individuales. La aplicación admite 100 conexiones simultáneas y 500 identificadores por votación.
- Los [avatares](app/components/avatar.jsx) combinan ocho animales, ocho vestimentas, ocho sombreros y ocho gafas. El servidor asigna la combinación al crear el enlace.
- Se utilizan recursos locales. Las licencias de las fuentes están en [public/fonts](public/fonts). El logo corresponde a ElFrontend.
