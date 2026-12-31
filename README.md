# Encuentro de desarrolladores cubanos 2026

Sala interactiva de ElFrontend para el directo del 29 de diciembre. La entrada requiere una invitación personal. Dentro de la sala, todas las personas ven la misma diapositiva. La moderación conduce la charla y conserva el control del reloj y de la Tier List.

![La Habana al atardecer](public/art/havana.webp)

## React Router 7 y Cloudflare Workers

La aplicación usa React Router 7 en modo framework con renderizado en el servidor. Vite compila el cliente y el Worker. El complemento de Cloudflare 1.x permite conservar la configuración en [wrangler.jsonc](wrangler.jsonc). La rama 2.x de ese complemento necesita otro formato de configuración.

| Ruta | Uso |
| --- | --- |
| `/` | Entrada por invitación y acceso a moderación |
| `/horario` | Encuesta pública con un voto por correo verificado |
| `/horario/oficial` | Hora confirmada del directo y equivalencias por país |
| `/horario/resultados` | Recuento privado con la clave de moderación |
| `POST /horario/voto` | Solicitar el código, confirmar la elección o consultar el recuento |
| `/tour` | Reproductor público que se puede compartir por correo |
| `/sorteos` | Inscripción pública y sorteos en directo |
| `/dashboard` | Panel de moderación para inscripciones, premios, ponentes, contenido, votos y directo |
| `/sorteos/live` | WebSocket de solo lectura para el sorteo activo |
| `POST /sorteos/participar` | Verificación por correo e inscripción para todos los sorteos |
| `/sorteos/chat/live` | WebSocket para el chat de espectadores con inscripción verificada |
| `/invitado` | Vista para visitantes con voto en la Tier List y las preguntas rápidas |
| `/screen` | Captura privada 16:9 para OBS o Flive |
| `GET /directo` | Enlace público de YouTube configurado por moderación |
| `POST /invitation` | Valida el enlace y muestra el nombre y avatar antes de entrar |
| `/live` | Canal WebSocket del mismo origen, gestionado por el Worker |
| `/chat/live` | WebSocket para el chat de participantes con invitación o acceso de moderación |

Las rutas de página se definen en [app/routes.js](app/routes.js). El [Worker](src/worker.js) dirige el canal de tiempo real al Durable Object y entrega el resto de las solicitudes dinámicas a React Router. La pantalla de captura espera el primer estado del servidor antes de mostrar la diapositiva. La dirección antigua `/#screen` redirige a la pantalla de captura y también requiere acceso.

## Arranque local

Usa Node.js 24 y npm. Desde la raíz del proyecto ejecuta

```sh
npm ci
node -e "require('node:fs').writeFileSync('.dev.vars','HOST_KEY='+crypto.randomUUID()+'\\n',{flag:'wx',mode:0o600})"
npm run dev
```

Abre la dirección local que muestra Vite. En **Moderar**, introduce el valor de `HOST_KEY` de `.dev.vars`. La clave se mantiene en memoria en esa pestaña. Para probar las invitaciones sin enviar correos, deja `RESEND_API_KEY` sin configurar en local. El diálogo avisará de que falta la clave y podrás copiar cada enlace y abrirlo en una ventana privada.

## Encuesta de horario

La [página del horario oficial](https://encuentro.elfrontend.com/horario/oficial) muestra la hora de inicio del directo y las equivalencias para las ciudades de referencia. Las banderas se sirven localmente y proceden de [Flagpedia](https://flagpedia.net/download/api).

Comparte [la encuesta](https://encuentro.elfrontend.com/horario). Cualquier persona puede votar con un correo verificado. La página muestra los horarios del 29 de diciembre de 2026 en la zona del navegador y permite cambiarla. Las opciones de las 9:30, 10:00 y 11:00 a. m. en Cuba equivalen a las 13:30, 14:00 y 15:00 UTC. El [horario de verano de Cuba se mantuvo en noviembre de 2026](https://www.timeanddate.com/time/zone/cuba/havana). Por eso `src/schedule.js` fija UTC−4 solo para esta fecha. Una sugerencia en hora local se convierte al día 29 en Cuba y se muestra para confirmarla. Si coincide con una opción, se suma a esa opción.

Abre [los resultados](https://encuentro.elfrontend.com/horario/resultados) e introduce la clave habitual de moderación. **Actualizar resultados** vuelve a consultar los totales, el desglose de las otras horas en Cuba y el número de intentos de envío de la encuesta en las últimas 24 horas. **Pausar envío de códigos** detiene las nuevas solicitudes hasta que reanudes los envíos. Los códigos ya enviados conservan su validez. La clave se mantiene en memoria hasta salir o recargar la página.

La encuesta admite un máximo de dos envíos por buzón en 24 horas, separados por al menos un minuto, y dos por IP en diez minutos. Quienes compartan IP comparten ese límite. El máximo global de la encuesta es de diez por minuto y 50 en 24 horas. Todas las ventanas son móviles. El servidor reserva cada intento antes de contactar con Resend y lo cuenta incluso si falla. Los rechazos por límite devuelven HTTP 429 y `Retry-After` sin solicitar el envío. Los contadores son independientes de los demás usos de la cuenta de Resend.

Los códigos duran diez minutos, admiten cinco intentos y solo sirven para la elección indicada. El servidor limita los envíos por correo, IP y volumen total. La instancia `horario-2026` persiste el minuto en Cuba y un identificador firmado por buzón, sin guardar la dirección. El primer voto es definitivo y sobrevive a los reinicios de la sala. Se ignoran los sufijos `+alias`, las mayúsculas y los puntos de Gmail. Quien controle varios buzones independientes podría votar con cada uno. Mantén estable `HOST_KEY` durante la encuesta. El navegador guarda una copia local de la hora elegida y la zona para mostrar el comprobante.

Para probar el circuito completo sin enviar correos, ejecuta `npm run check` y `npm run test:poll` con una clave local y sin `RESEND_API_KEY`. El test usa un servidor HTTP aislado en el puerto 8796 y `POLL_LOCAL_CODES=1` para obtener códigos de prueba. No configures esa variable en producción.

## Invitaciones y ensayo

1. En **Panel de moderación → Ponentes → Invitar** introduce el nombre y el correo. **En lote** admite hasta 100 personas. Pega dos columnas o carga un CSV o TSV con una persona por fila. Se admiten comas, tabulaciones y punto y coma. La cabecera es opcional. Por ejemplo

```csv
nombre,email
Ana Pérez,ana@example.com
Luis Díaz,luis@example.com
```

2. Revisa la lista antes de enviar. Se rechazan direcciones duplicadas y nombres de más de 50 caracteres. Cada persona recibe un correo individual con su enlace. En el resultado puedes copiar cada enlace y reintentar los envíos pendientes. El estado de envío indica que Resend aceptó el correo.
   Para reenviar enlaces, pulsa **Reenviar** junto a una persona en **Ponentes**, o toca las filas de varias y pulsa **Reenviar enlace**. Puedes completar o corregir su correo antes de enviarlo. Conservan su nombre, avatar y votos. Los enlaces anteriores siguen funcionando, salvo que cambies el correo: en ese caso se anulan y se desconecta a quien los esté usando.
3. El enlace muestra el nombre asignado por moderación y un avatar de animal. La persona puede escribir una biografía de hasta 160 caracteres antes de marcar **Estoy listo** y pulsar **Entrar a la sala**. El nombre queda fijo. Al recargar la misma pestaña se recupera el acceso. Para entrar en otro dispositivo hay que abrir el enlace original.
4. La sala empieza en **Modo ensayo**. Los invitados pueden probar los controles de participación, las votaciones y los turnos. **Probar reloj** solo mueve los cronómetros del ensayo.
5. En **Invitar → Visitantes → Crear enlace de visitante**, copia la URL para compartirla. Los visitantes pueden seguir la diapositiva, votar en la Tier List y responder las preguntas rápidas. El voto se guarda por navegador mediante una cookie y se recupera al recargar. Se necesitan cookies habilitadas. El recuento de visitantes se mantiene aparte del de las personas invitadas a la sala.
6. En **Directo → Pantalla limpia para OBS**, crea y copia la URL de captura para OBS o Flive. Es un enlace privado de solo lectura. La pantalla no cuenta como participante.
7. En **Directo → Editar enlace de YouTube**, cambia el [directo del canal](https://www.youtube.com/@ElFrontend/live) por el enlace del evento. La portada y la sala muestran este enlace. Se conserva al empezar y al reiniciar el encuentro.
8. Cuando llegue el momento, pulsa **Empezar encuentro** y confirma **Empezar en directo**. Los participantes siguen conectados, se vuelve a la portada y se inicia el reloj. Se borran los tiempos, votos, posiciones, preguntas y turnos del ensayo. Se conservan las invitaciones, avatares y nombres de los modelos.

## Durante el directo

- **Tiene la palabra** muestra el nombre, el avatar y la biografía de la persona a quien moderación dio el turno. En **Participantes** puedes desplegar las biografías de las personas conectadas. **Mi biografía** permite editar la tuya o borrarla guardando el campo vacío. Los perfiles se conservan al pasar de ensayo a directo y se excluyen de la captura de OBS.
- El botón **Confeti** junto a las flechas de navegación está reservado a moderación. El efecto se ve en toda la sala y en la captura. Se omite en dispositivos con la preferencia de movimiento reducido.
- Las flechas izquierda y derecha cambian de bloque. Arriba y abajo seleccionan la pregunta. La tecla F alterna la presentación. **Pausar** detiene los relojes de encuentro, bloque y turno.
- **Cursores** activa o desactiva los cursores en ese dispositivo. **Elegir** y **Al azar** dan prioridad a las manos levantadas. Se puede indicar un nombre para un invitado externo.
- En la Tier List, selecciona un modelo para votar. Haz clic en un nivel o arrastra la ficha para clasificarlo. Renombrar o retirar un modelo elimina sus votos.
- En **Rápidas → Iniciar ronda**, cada persona puede votar y corregir su respuesta durante 10 segundos. El servidor controla los plazos de las seis preguntas. Este minuto es independiente del reloj principal. Durante la ronda se bloquea el cambio de diapositiva. Al terminar, moderación elige el resultado que se ve en pantalla y cada invitado puede consultar el desglose de las seis preguntas. **Repetir ronda** sustituye los votos de esa ronda tras confirmación.
- **Votos de visitantes** en el panel de moderación muestra los votos por modelo y nivel de cada Tier List y el desglose por respuesta al terminar la ronda. Cada visitante ve el recuento de su grupo en sus controles de votación.
- **Reiniciar encuentro** borra los datos de la sesión y conserva el modo actual, las invitaciones y los nombres de los modelos.

## Patrocinadores

Los patrocinadores están ocultos por defecto. En [Administración de sorteos](https://encuentro.elfrontend.com/admin/sorteos), abre **Patrocinadores → Vista previa privada** para revisar las marcas. Solo moderación puede activar **Mostrar patrocinadores**. El cambio se aplica de inmediato en la portada, la página de sorteos, la sala y la captura de OBS. Se conserva al recargar, empezar el directo o reiniciar el encuentro. La inscripción a sorteos se controla por separado.

La [agenda](src/agenda.js) dura 120 minutos. El orden de los bloques es Inicio, Balance, Empleo, Educación, Anécdotas, Tier List, Rápidas y Cierre. Al mostrar los patrocinadores, después de Inicio se presentan elTOQUE API y Cubapk en una diapositiva compartida de dos minutos, y QvaPay en una diapositiva de tres minutos. Al final hay un minuto de agradecimiento a las seis marcas. Si se ocultan mientras se muestra una de esas diapositivas, la sala vuelve al bloque visible anterior.

El servidor incluye los [recursos de marca](src/brands/index.js) y solo los envía a moderación mientras están ocultos. Para sustituirlos, usa `src/brands/` y conserva las importaciones privadas. El logotipo de elTOQUE es la versión blanca facilitada para el encuentro. Los de [Capo Digital](https://www.capodigital.app/logo.png) y [Telson Security](https://telsonsecurity.com/es) proceden de sus webs. Los símbolos de [Cubapk](https://cubapk.com/assets/logo-icon-DwOW789a.png), [QvaPay](https://www.qvapay.com/assets/qvapay-logo.png) y [Avangenio](https://avangenio.com/logo.svg) se acompañan de sus nombres como en sus cabeceras.

## Sorteos del directo

1. Abre [Sorteos en el panel de moderación](https://encuentro.elfrontend.com/dashboard?seccion=sorteos) con la clave de moderación. En **Nuevo sorteo**, escribe el título y la descripción e indica cuántas personas ganarán. Puedes editar cada premio hasta que se lance. En **Inscritos** puedes consultar los correos verificados.
2. La inscripción comienza cerrada. Pulsa **Abrir inscripción** y comparte [la página pública](https://encuentro.elfrontend.com/sorteos). El registro de sorteos es independiente de la inscripción al encuentro, de la encuesta y de las invitaciones. Cualquier persona que verifique su correo mientras esté abierto obtiene un número y entra en todos los sorteos posteriores. **Cerrar inscripción** bloquea los códigos y confirmaciones de nuevas inscripciones. Puedes reabrir sin perder la lista.
3. En modo ensayo, **Ensayar** prueba la animación con la lista actual en la sala y en la captura. El ensayo no se anuncia en la web pública de sorteos. Al pulsar **Empezar encuentro** en la sala, los premios de prueba vuelven a pendientes, los resultados de ensayo se descartan y la lista de personas verificadas permanece.
4. En directo, pulsa **Lanzar** y revisa el premio antes de **Confirmar lanzamiento**. El servidor toma los registros verificados en ese momento y guarda los ganadores y la hora en una sola transacción. Cada premio se lanza una sola vez. Un correo solo puede ganar una vez dentro de cada sorteo y puede volver a ganar en otro. No se puede lanzar si faltan participantes, hay otro sorteo activo o se están respondiendo las preguntas rápidas.
5. La lista se desplaza en la sala, la captura y la página pública. Se detiene en cada ganador por turno. Recargar recupera la fase actual y no vuelve a seleccionar ganadores. Al terminar, pulsa **Volver a la charla**. En **Resultados** puedes desplegar los correos de los ganadores para entregar los premios. El sistema no envía avisos automáticos de premios.

El **Plan de sorteos** sugiere el primer sorteo en el minuto 20 y reparte los siguientes hasta diez minutos antes del final. Los recordatorios aparecen en la sala de moderación y en el panel cuando avanza el reloj del directo, si hay suficientes personas inscritas y la sala está disponible. Puedes posponer cada aviso cinco minutos o abrir el premio para confirmar el lanzamiento.

Se unifican mayúsculas y sufijos `+alias`, además de los puntos y el dominio `googlemail.com` en Gmail. Una persona con varios buzones independientes puede registrar cada uno. La ruleta y la lista pública de ganadores muestran solo números. El comprobante privado muestra una dirección parcialmente oculta. Los correos completos quedan guardados en la lista privada de participantes y en los resultados de cada premio. Solo moderación recibe las direcciones completas de los ganadores. La cookie HttpOnly conserva el comprobante durante 12 horas. La inscripción sigue vigente aunque caduque la cookie.

Los códigos caducan en diez minutos y admiten cinco intentos. Los envíos tienen un máximo de dos por buzón en 24 horas, separados por un minuto, dos por IP en diez minutos, diez por minuto en total y 50 en 24 horas para los sorteos. La encuesta lleva su propio contador. Ambas funciones y las invitaciones usan la misma cuenta de Resend.

Para probar sin enviar correos, deja vacía `RESEND_API_KEY`, ejecuta `npm run check` y usa `npx wrangler dev --var RAFFLE_LOCAL_CODES:1 --persist-to .wrangler/test` por HTTP local. Los códigos aparecen en la terminal del servidor. Omite esa variable en producción.

## Chat del encuentro

Las personas invitadas y moderación abren el chat con el botón circular de la esquina inferior derecha. Las personas inscritas al sorteo tienen otro chat flotante en **Sorteos** y aparecen con su número de inscripción. Si caduca su sesión y la inscripción está cerrada, pueden volver a comprobar su correo en **Ya estoy inscrito. Entrar al chat**.

Cada sala usa una instancia SQLite de `ChatRoom` y conserva sus últimos 100 mensajes. Al reconectar, el navegador vuelve a cargar el historial de su sala. Los mensajes se envían con la tecla **Intro** o con el botón de la flecha.

La sala y el chat comprueban su conexión cada 15 segundos, al recuperar la red y al volver a la pestaña. Si no hay respuesta en 10 segundos, abren una conexión nueva para que la lista de participantes y los mensajes sigan al día.

## Editor del encuentro

En el panel de moderación, abre **Preguntas y Tier Lists**. Puedes crear Tier Lists, editar sus títulos y descripciones, y agregar, quitar y ordenar hasta 12 modelos por lista. En la diapositiva de Tier List, elige qué lista mostrar con **Tier List activa**. También puedes editar las preguntas de cada sección de conversación y las opciones de voto de **Preguntas rápidas**. Guarda los cambios en cada sección para actualizarlos en las pantallas conectadas.

Cada Tier List conserva sus votos y niveles al cambiar de lista. Los modelos que conservan su nombre mantienen esos datos. Una ronda rápida usa las preguntas y opciones con las que empezó, incluso si editas el contenido para la próxima. El contenido guardado se conserva al empezar el directo y al reiniciar el encuentro.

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
npm run test:raffles
```

Estas pruebas usan la clave de `.dev.vars` y reinician la sala local. La ronda dura un minuto. La prueba de paso a directo usa una sala nueva en el puerto 8793. Ejecuta `npx wrangler dev --port 8793 --persist-to "$(mktemp -d .wrangler/rehearsal.XXXXXX)"` y en otra terminal `npm run test:rehearsal`. Para usar un Chromium ya instalado puedes definir `CHROMIUM_PATH` con la ruta de su ejecutable.

La prueba de sorteos inicia su propio servidor temporal en el puerto 8794. Comprueba el acceso público, la inscripción común, dos lanzamientos simultáneos del mismo premio, la recarga durante la animación, OBS, la privacidad del correo y el paso del ensayo al directo.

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

El dominio del encuentro es `encuentro.elfrontend.com`. El alias `www.encuentro.elfrontend.com` redirige al dominio del encuentro y conserva la ruta y la consulta. En la zona existe una ruta comodín para otro Worker. Conserva las excepciones `encuentro.elfrontend.com/*` y `www.encuentro.elfrontend.com/*` sin script para que los dominios personalizados reciban las solicitudes. El cliente abre `wss://encuentro.elfrontend.com/live`. El acceso por `workers.dev` y las URL de vista previa de Cloudflare están desactivados.

Con la cuenta correcta autenticada, ejecuta `npm run check` y `npm run deploy`. En el primer despliegue configura los dos secretos de producción con los comandos siguientes.

```sh
npx wrangler secret put HOST_KEY
npx wrangler secret put RESEND_API_KEY
```

Usa una clave de moderación aleatoria de al menos 24 caracteres, distinta de la local. La clave de Resend debe permitir envíos desde `encuentro@elfrontend.com`. El [correo](src/email.js) usa las imágenes del dominio de producción. Excluye de Git las claves y `build/`, que puede contener una copia local de `.dev.vars`.

Para limitar la moderación a una red conocida, guarda `ADMIN_ALLOWED_IPS` con `npx wrangler secret put ADMIN_ALLOWED_IPS`. Introduce las IP públicas IPv4 o IPv6 del equipo, separadas por comas. Cuando se configura, el Worker restringe `/dashboard`, el acceso de moderación por WebSocket y la administración de la encuesta. Confirma que la zona conserva la cabecera `CF-Connecting-IP`. En Cloudflare también puedes proteger `/dashboard` con Access y la política de identidad del equipo. Las páginas públicas y los accesos por invitación siguen disponibles.

El Worker añade HSTS por dos años a las respuestas HTTPS que gestiona. Usa **Always Use HTTPS** en Cloudflare para redirigir las visitas HTTP y la configuración HSTS de la zona para cubrir los archivos servidos directamente por Cloudflare.

## Datos y límites

- Un Worker sirve los recursos y dirige `/live` a un único Durable Object con almacenamiento SQLite. Las revisiones impiden que un control desactualizado sobrescriba la decisión más reciente. Los cursores viajan por WebSocket y desaparecen tras tres segundos sin movimiento.
- La sala y el chat de participantes cierran los WebSockets que no completan el acceso en 30 segundos. Cada uno admite hasta 12 conexiones pendientes por red y 48 en total. Cinco claves de moderación incorrectas bloquean nuevos intentos desde esa red durante la ventana móvil de diez minutos. La sala, el chat y la encuesta comparten el contador. Se usa la dirección IPv4 o el prefijo IPv6 /64.
- Los enlaces de invitación y captura caducan a los 30 días. Quien reciba una copia puede usarla, así que deben mantenerse privados. La sala almacena el resumen criptográfico del enlace, el identificador del participante, el nombre, la biografía opcional, el avatar y la fecha de vencimiento. El directorio privado de moderación también registra el correo en las nuevas invitaciones personales y el último acceso. Al crear otra invitación se purgan las vencidas y los datos de participantes sin invitación vigente. Resend procesa el correo del destinatario para el envío.
- El servidor identifica al votante por correo mediante una firma con `HOST_KEY`. Volver a invitar al mismo correo conserva su voto y su avatar mientras la clave sea la misma y haya una invitación vigente. Los demás participantes no reciben direcciones ni votos individuales. La aplicación admite 100 conexiones simultáneas y 500 identificadores por votación.
- Los [avatares](app/components/avatar.jsx) combinan ocho animales, ocho vestimentas, ocho sombreros y ocho gafas. El servidor asigna la combinación al crear el enlace.
- La compilación de producción incluye Cloudflare Web Analytics para medir las visitas y el rendimiento de las páginas.
- Las fuentes se sirven localmente. Sus licencias están en [public/fonts](public/fonts). El logo corresponde a ElFrontend.
