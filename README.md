# Encuentro de desarrolladores cubanos 2026

Sala interactiva de ElFrontend para el directo del 29 de diciembre. La página de entrada muestra la misma diapositiva a todas las personas conectadas. La moderación conduce la charla y conserva el control del reloj y de la Tier List.

![La Habana al atardecer](public/art/havana.webp)

## Arranque local

Usa Node.js 24 y npm. Desde la raíz del proyecto ejecuta

```sh
npm ci
node -e "require('node:fs').writeFileSync('.dev.vars','HOST_KEY='+crypto.randomUUID()+'\\n',{flag:'wx',mode:0o600})"
npm run dev
```

Abre la dirección local de Wrangler. En **Moderar**, introduce el valor de `HOST_KEY` que está después del signo igual en `.dev.vars`. Para ensayar, abre la misma dirección en otra ventana de incógnito y elige un alias. La clave de moderación debe tener al menos 24 caracteres y conviene generarla aleatoriamente. Se mantiene en memoria en la pestaña del moderador y se vuelve a pedir al recargar.

## Durante el directo

1. Abre **Pantalla limpia** para capturar la diapositiva 16:9 desde OBS o Flive. La ruta de captura es `/#screen`. Comparte la raíz del sitio con quienes participen.
2. Pulsa **Iniciar**. Las flechas izquierda y derecha cambian de bloque, arriba y abajo seleccionan la pregunta y la tecla F alterna la presentación. El reloj registra tiempo total, tiempo del bloque y turno. Pausar detiene los tres.
3. El público elige un alias para compartir el cursor dentro de la diapositiva, votar o pedir la palabra. **Cursores** desactiva el envío y la visualización en ese dispositivo. Se puede seguir la charla sin alias.
4. **Elegir** muestra a quienes usan alias, con prioridad para las manos levantadas. También admite invitados externos. **Al azar** elige primero entre quienes pidieron turno y después entre los demás participantes con alias.
5. En la Tier List, selecciona un modelo para abrir su votación. Una persona puede rectificar su voto mientras siga seleccionado. Haz clic en un nivel o arrastra la ficha para fijar la clasificación. El moderador decide el resultado con los votos a la vista. Los modelos iniciales son ejemplos editables. Al renombrar o retirar un modelo se eliminan sus votos.
6. Pausa al terminar. **Reiniciar encuentro** borra tiempos, turnos, votos y posiciones para todos después de confirmar. Conserva la lista de modelos.

Los siete bloques y los 120 minutos previstos se configuran en [agenda.js](public/agenda.js). La app acompaña al directo. El audio y el vídeo se gestionan por separado.

## Verificación y despliegue

```sh
npm run check
```

El comando ejecuta las pruebas unitarias y valida el paquete de Wrangler sin publicarlo. Para una prueba de integración usa una sala local de prueba en otro terminal. **La prueba reinicia esa sala.**

```sh
npm run dev -- --port 8792 --persist-to .wrangler/test
# In another terminal
npm run test:live
```

Para publicar en tu cuenta de Cloudflare, autentica Wrangler y verifica primero la cuenta de destino. Usa una clave distinta a la de desarrollo. No incluyas la clave en la URL ni en Git.

```sh
npx wrangler login
npx wrangler whoami
npm run deploy
npx wrangler secret put HOST_KEY
```

Hasta configurar el secreto, el servidor rechaza el acceso de moderación. Antes del directo, prueba la URL HTTPS publicada desde dos dispositivos y verifica la pantalla limpia. Reinicia la sesión de ensayo.

## Datos y límites

- Un Worker sirve los recursos y dirige `/live` a un único Durable Object con almacenamiento SQLite. Las revisiones impiden que un control desactualizado sobrescriba la decisión más reciente. Los cursores viajan por WebSocket y desaparecen tras tres segundos sin movimiento.
- El proyecto no contiene la lista de inscritos ni utiliza las respuestas privadas del formulario. Los alias los eligen los participantes. El alias de quien habla y los votos por identificador aleatorio de navegador permanecen en el estado del encuentro hasta reiniciarlo. Los alias de conexión y las manos levantadas son temporales.
- La sala es pública. Los alias no acreditan identidad. La votación es informal, con un voto por modelo e identificador de navegador. Borrar datos del navegador permite volver a votar. Límites actuales de la aplicación de 100 conexiones simultáneas y 500 identificadores de votación por sesión.
- Se utilizan recursos locales. Las licencias de las fuentes están en [public/fonts](public/fonts). El logo corresponde a ElFrontend.
