# Portar un juego de `references/started-games/`

Checklist para analizar un `game.js` suelto (pensado para abrirse como página) y convertirlo en un motor `engine.ts` que cumpla `platform-contract.md`.

## Checklist de análisis

Anota cada punto en la tabla "original → port" de la spec.

| #   | Qué buscar                                                                             | Qué hacer en el port                                                                                                  |
| --- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 1   | Globales a nivel de módulo (`canvas`, `ctx`, `let score`, `state`…)                    | Moverlas dentro de `create<Name>Engine`. `canvas` llega por `opts.canvas`; `ctx = canvas.getContext('2d')`            |
| 2   | `getElementById` / acceso al DOM                                                       | Eliminarlo. El DOM lo pinta React                                                                                     |
| 3   | Listeners en `window`, `document` o canvas (`keydown`, `keyup`, `click`, `mousemove`…) | Registrarlos en la factory y quitarlos en `destroy()`. Aplicar reglas de teclado del contrato                         |
| 4   | Loop `requestAnimationFrame` que arranca solo                                          | Arrancar desde la factory; guardar `rafId`; `pause`/`destroy` lo cancelan; reiniciar `lastTime` al reanudar           |
| 5   | Cálculo de `dt`                                                                        | Conservar la física; limitar `dt` como el original (o a 50 ms si no lo hace)                                          |
| 6   | Tamaño del canvas y relación de aspecto                                                | Fijar resolución interna; decidir encaje en `crt-screen` (4:3)                                                        |
| 7   | HUD dibujado en canvas                                                                 | Conservarlo si el usuario lo decide; el HUD React va en paralelo                                                      |
| 8   | HUD en elementos DOM (`#score`, `#level`…)                                             | Pasar esos valores al snapshot (`onChange`) y pintarlos en el `hud-stat` de React                                     |
| 9   | Overlay de game over, botón o tecla de reinicio                                        | Eliminarlos. Se llama a `onGameOver(finalScore)` una vez; el modal de la plataforma gestiona el resto                 |
| 10  | Pausa propia (`P`, `Escape`)                                                           | Quitarla del motor y exponer `pause/resume/togglePause`; las teclas las maneja el Player                              |
| 11  | Puntuación                                                                             | Copiar tabla y reglas exactas; documentarlas en la spec y en los criterios de aceptación                              |
| 12  | Estado inicial y reinicio (`init()`, `initGame()`)                                     | `restart()` = reinicializar + reanudar loop + resetear `gameOverNotified`                                             |
| 13  | Ratón o táctil                                                                         | Convertir coordenadas por escala CSS→canvas; si el original es de ratón, el aviso de teclado no aplica                |
| 14  | Assets (imágenes, spritesheets, audio, niveles)                                        | Copiar a `public/games/<id>/`, cargar desde `/games/<id>/...` dentro de la factory; sonido solo si la spec lo incluye |
| 15  | Aleatoriedad y temporizadores (`setTimeout`, `setInterval`)                            | Pasarlos al loop con `dt`, o cancelarlos en `destroy()`                                                               |
| 16  | Mecánicas del original que no se quieren                                               | Listarlas en Out of scope                                                                                             |

## Qué se conserva siempre

Física, constantes, puntuación, niveles y estilo visual del original (salvo decisión contraria del usuario). Lo que cambia es el envoltorio: ciclo de vida, entrada, HUD, fin de partida y guardado.

## Referencias disponibles

### `02-asteroids` — ya portado (ejemplo resuelto)

- `game.js` (510 líneas): globales, listeners en `window`, loop automático, overlay de game over con Espacio para reiniciar.
- Resuelto en `app/components/games/asteroides/` (SPEC 06). Úsalo como modelo de motor, snapshot, Player y modal.

### `03-tetris`

- Archivos: `game.js` (332 líneas), `index.html`, `style.css`, `README.md`, `CLAUDE.md`.
- Tablero 10×20, bloque 30 px → canvas `#board` de 300×600, más `#next-canvas` para la pieza siguiente.
- HUD en DOM (`#score`, `#lines`, `#level`) → pasar al snapshot.
- `#overlay` y `#restart-btn` → eliminar; usar el modal de la plataforma.
- Puntuación: `LINE_SCORES = [0, 100, 300, 500, 800] × nivel`, +2 por fila en hard drop, +1 por soft drop.
- Entrada en `document` (flechas, Arriba/X rotar, Espacio hard drop con `preventDefault`) y `P` para pausa.
- Gravedad por acumulador `dropAccum` / `dropInterval` en ms.
- Puntos a decidir: canvas 300×600 (vertical) dentro del marco CRT 4:3; dónde dibujar la pieza siguiente; si el HUD React muestra puntuación, líneas y nivel.

### `04-arkanoid`

- Archivos: `game.js` (268 líneas), `levels.js` (IIFE `LEVELS`), `assets/spritesheet-breakout.png`, `assets/spritesheet.js` (`SPRITES`, `EXPLOSION_FRAMES`, `loadSpritesheet(cb)`), `assets/sounds/*.mp3`, `index.html` con 3 scripts, `specs/`.
- Globales: `paddle`, `ball`, `blocks`, `explosions`, `lives = 3`, `score` (+10 por bloque), `gameState`, `currentLevel`, `isPaused`.
- Objetos `Audio` creados a nivel de módulo → mover a la factory.
- Listeners: `click` y `mousemove` en el canvas (pala con ratón), `keydown`/`keyup` en `document`.
- La pausa del canvas incluye selector de nivel con clics → decidir si se conserva o se deja fuera.
- Game over dibujado en canvas, loop que nunca se detiene, arranque asíncrono tras `loadSpritesheet`.
- Puntos a decidir: copia de assets a `public/games/arkanoid/`, sonido dentro o fuera de alcance, control con ratón y teclado, aviso de teclado (no aplica si hay ratón), conversión de coordenadas del ratón con el escalado CSS.

## Juego original (sin referencia)

Define en la spec: resolución del canvas, bucle de actualización, controles, puntuación, condición de fin de partida, campos del snapshot y estilo visual. Aplica el mismo contrato.
