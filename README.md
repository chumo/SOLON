# Solon · Lectura musical

Web app 100 % client side (HTML + CSS + JS sin dependencias) para entrenar la lectura de notas en el pentagrama.

## Ejecutar

Sirve la carpeta con cualquier servidor estático (los módulos ES y Web MIDI no funcionan con `file://`):

```sh
npx http-server -p 8737 -c-1
# abre http://localhost:8737
```

Para usarla en móvil/tableta, publícala en cualquier hosting estático con HTTPS (GitHub Pages, Netlify, Cloudflare Pages…). Se puede instalar como app (PWA) y funciona sin conexión.

## Cómo funciona

- **Idiomas**: español e inglés, con el interruptor ES · EN de la pantalla de jugadores, del mapa o de Ajustes (se recuerda en el navegador; por defecto, el idioma del sistema).
- **Jugadores**: sin cuentas; cada jugador tiene su progreso en `localStorage` (clave `solon:v1`).
- **Mapa**: 6 mundos y 34 niveles (clave de sol → clave de fa → gran pentagrama → alteraciones → dos notas / dos manos → acordes con inversiones y bajo). Cada mundo termina con un jefe.
- **Partida**: tiempo límite por imagen, 3 vidas, estrellas = vidas restantes, puntos con bonus de rapidez y multiplicador por racha, XP, rangos, logros y racha diaria.
- **Entrada**: teclado táctil de una octava, teclado del ordenador (A W S E D F T G Y H U J) o teclado **MIDI** (Web MIDI: Chrome, Edge, Opera; no disponible en Safari/iOS). Con MIDI se puede exigir la octava exacta.
- **Piano acústico o teclado con altavoces**: durante la partida, pulsa **Micrófono** y permite el acceso. Toca una nota a la vez, también en los ejercicios de acordes. El ajuste de octava exacta también se aplica al micrófono. El audio se analiza en tu dispositivo, sin grabarse ni enviarse, y el micrófono se apaga al salir del nivel o cambiar de pestaña. Requiere HTTPS o localhost.
- **Exportar/importar**: en Ajustes → descargar archivo `.json` o copiar un código `SL1:…`; se importa desde la pantalla de jugadores o desde Ajustes (combinar, reemplazar o crear copia).

## Estructura

```
index.html, css/styles.css, sw.js, manifest.webmanifest, icon.svg
js/main.js      pantallas (jugadores, mapa, resultados, ajustes, importar)
js/game.js      pantalla de juego, temporizador y evaluación
js/levels.js    mundos, niveles y generador de preguntas
js/staff.js     render SVG del pentagrama
js/pad.js       teclado táctil
js/midi.js      Web MIDI · js/audio.js  sonido (Web Audio)
js/microphone.js  entrada de micrófono y detección de notas
js/storage.js   persistencia, exportación e importación
js/progress.js  XP, rangos, logros, desbloqueos
js/i18n.js      textos en español e inglés
```

Las claves de sol y fa son trazados de dominio público de Wikimedia Commons.
