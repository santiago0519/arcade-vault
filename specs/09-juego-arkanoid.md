# SPEC 09 — Juego real de ARKANOID

> **Status:** Aprobado
> **Depends on:** SPEC 06, SPEC 07
> **Date:** 2026-12-19
> **Objective:** Portar a TypeScript el juego de `references/started-games/04-arkanoid/` y jugarlo de verdad en `/juegos/arkanoid/jugar`, como entrada `arkanoid` del catálogo en Supabase, con HUD, pausa, sonido, fin de partida y guardado de puntuación en el leaderboard.

---

## Por qué existe esta spec

`references/started-games/04-arkanoid/` trae un Arkanoid completo en canvas de 800×600, pensado para abrirse como página suelta. Son tres scripts sin dependencias: `game.js` (268 líneas), `levels.js` (5 niveles) y `assets/spritesheet.js` (recortes y carga de la imagen). Usa globales y `getElementById`, registra listeners al cargar y su `requestAnimationFrame` nunca se detiene.

Tiene pala con ratón y teclado, 3 vidas, 5 niveles con velocidad creciente, explosiones animadas y dos sonidos. Su pausa incluye un selector de nivel que conserva la puntuación. Con él se puede recargar un nivel y sumar puntos sin límite, así que el port no lo incluye (ver "Decisions").

Esta spec aplica el patrón fijado por SPEC 06 (motor en TypeScript sin React, Client Component, play-page propia) y SPEC 07 (catálogo y leaderboard en Supabase) a un tercer juego. Es el primero con assets, con sonido y con control táctil.

---

## Scope

**In:**

- Migración SQL versionada `supabase/migrations/<YYYYMMDDHHMMSS>_add_game_arkanoid.sql` con un `insert into public.games` (`id: "arkanoid"`, `title: "ARKANOID"`, `category: "ARCADE"`, `color: "yellow"`, `cover: "cover-arkanoid"`, `sort_order: 2`, descripciones en español). Se aplica con `apply_migration` del MCP (proyecto `imvsthhqtrwbffpzriuz`).
- Portada CSS `cover-arkanoid` en `app/globals.css`, junto a `cover-tetris`: filas de bloques con huecos, pelota y pala, con los colores del spritesheet sobre negro.
- Assets copiados sin modificar a `public/games/arkanoid/`: `spritesheet-breakout.png`, `ball-bounce.mp3` y `break-sound.mp3`.
- Datos de niveles en `app/components/games/arkanoid/levels.ts` y recortes de sprites en `app/components/games/arkanoid/sprites.ts`.
- Motor en `app/components/games/arkanoid/engine.ts`, sin React ni globales de módulo mutables:
  - Pala, pelota, colisiones, vidas, niveles, explosiones y puntuación exactos del original (ver "Reglas").
  - Estilo visual original: sprites sobre fondo negro y HUD del canvas con `Score`, `Nivel` y una pelota por vida.
  - Pala con `←`/`→`, ratón o arrastre del dedo.
  - Sonido de rebote y de rotura, con opción de silenciar.
  - **Se elimina** el overlay de pausa con selector de nivel, los overlays "GAME OVER" y "¡Completaste el juego!", y las teclas `P`/`Escape` dentro del motor.
  - API de control: pausar, reanudar, alternar pausa, silenciar, reiniciar, terminar y destruir.
  - Listeners registrados al crear el motor y eliminados en `destroy()`.
- Client Component `app/components/games/arkanoid/ArkanoidPlayer.tsx`:
  - Mismas clases que `AsteroidsPlayer` (`av-player`, `player-hud`, `hud-stat`, `hud-actions`, `crt`, `crt-screen`, `crt-bottom`, `modal-bd`, `modal`, `input-row`, `toast-saved`, `save-error`) con CSS propio bajo `.av-arkanoid`.
  - `<canvas width={800} height={600}>` dentro de `crt-screen` (ya es 4:3), escalado por CSS al 100 % del ancho.
  - HUD React con Jugador, Puntuación, Vidas y Nivel, alimentado por `onChange`.
  - Botones PAUSA/REANUDAR, SONIDO: SÍ/NO, FIN y SALIR (a `/juegos/arkanoid`). Teclas `P` y `Escape` alternan la pausa. Overlay "EN PAUSA".
  - Modal "FIN DEL JUEGO", con el subtítulo "¡COMPLETASTE EL JUEGO!" si se termina el nivel 5.
  - GUARDAR PUNTUACIÓN con `insertScore({ gameId: "arkanoid", playerName, score })` y estados GUARDANDO… / GUARDADA / NO SE PUDO GUARDAR con reintento. Precarga y guarda el nombre con `av_player_name`.
  - JUGAR DE NUEVO reinicia el motor y VOLVER AL VAULT lleva a `/juegos`.
  - Mensajes dentro del marco CRT mientras cargan los sprites ("CARGANDO…") y si fallan ("NO SE PUDO CARGAR EL JUEGO").
  - Crédito "SPRITES: PETRAHEIM" en `crt-bottom`, visible en todos los anchos. El propio spritesheet pide crédito.
- Play-page propia `app/juegos/arkanoid/jugar/page.tsx`: `<Suspense fallback={<PlayerSkeleton />}>`, `getGame("arkanoid")`, `LoadError` y `notFound()`.
- Diseño de UI (portada, reproductor, mensajes) guiado por el skill `/frontend-design`, según `CLAUDE.md`.

**Out of scope (para futuras specs):**

- Cambios en `asteroides`, `tetris`, `PlayerSkeleton`, `/juegos`, `/juegos/[id]`, `/salon` o la Home.
- Tablas o columnas nuevas, cambios de RLS y validación o seguridad del leaderboard.
- Selector de nivel del original.
- Ángulo de rebote según el punto de impacto en la pala.
- Repetir los niveles tras el 5 o dar un bonus por vidas.
- Control de volumen, música y recordar el silencio entre visitas.
- Mecánicas que no existen en `game.js`: power-ups, saque manual, bloques de varios golpes, enemigos.
- Control táctil en `asteroides` y `tetris`.
- Tests automatizados (el proyecto no tiene test runner).

---

## Data model

### Migración

```sql
insert into public.games
  (id, title, short_description, long_description, category, cover, color, sort_order)
values
  ('arkanoid', 'ARKANOID',
   'Devuelve la pelota y rompe todos los bloques.',
   'Mueve la pala para que la pelota no caiga y rompe todos los bloques de cada nivel. Son cinco niveles con patrones distintos, y la pelota va más rápido en cada uno. Tienes tres vidas para completarlos.',
   'ARCADE', 'cover-arkanoid', 'yellow', 2);
```

Sin tablas nuevas: las puntuaciones usan `public.scores` con `game_id = 'arkanoid'` y `user_id` nulo. `database.types.ts` no cambia.

### Reglas

| Concepto            | Valor                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Pala                | 81×14 en `y = 560`; 400 px/s con teclado; centrada en el puntero con ratón o dedo; nunca sale del canvas                              |
| Pelota              | 16×16; velocidad base `vx = 200`, `vy = -300` px/s multiplicada por la del nivel                                                      |
| Saque               | Automático, desde el centro de la pala, al empezar, al cambiar de nivel y al perder una vida                                          |
| Rebote en la pala   | Solo invierte `vy`; el ángulo no cambia. Exige `vy > 0` y el borde inferior de la pelota entre `paddle.y` y `paddle.y + paddle.h + 8` |
| Rebote en un bloque | Invierte `vy`; máximo un bloque por frame                                                                                             |
| Bloques             | 64×24, rejilla de 10×6 con origen en (80, 80)                                                                                         |
| Puntuación          | +10 por bloque; se acumula entre niveles; máximo 2080                                                                                 |
| Vidas               | 3; se pierde una cuando `ball.y > 600`; no se recuperan al cambiar de nivel                                                           |
| Explosión           | 4 frames en 150 ms, sobre el hueco del bloque                                                                                         |
| Fin de partida      | 0 vidas (`gameover`) o último bloque del nivel 5 (`win`)                                                                              |

| Nivel | Patrón                 | Bloques | Velocidad |
| ----- | ---------------------- | ------- | --------- |
| 1     | Parrilla completa 10×6 | 60      | ×1.00     |
| 2     | Pirámide               | 40      | ×1.10     |
| 3     | Tablero de ajedrez     | 30      | ×1.21     |
| 4     | Filas con huecos       | 39      | ×1.33     |
| 5     | Marco y cruz           | 39      | ×1.46     |

### Original → port

| Original                                                     | Port                                                                                            |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Globales de `game.js` (`paddle`, `ball`, `score`…)           | Estado dentro de `createArkanoidEngine`                                                         |
| `getElementById('game')`                                     | El canvas llega por `opts.canvas`                                                               |
| IIFE global `LEVELS` en `levels.js`                          | Constante exportada y tipada en `levels.ts`, con los mismos patrones, colores y velocidades     |
| `SPRITES`, `EXPLOSION_FRAMES`, `EXPLOSION_DURATION`          | Constantes exportadas en `sprites.ts`, con los mismos recortes                                  |
| `loadSpritesheet(cb)` con imagen global y canvas intermedio  | `Image` creada en la factory desde `/games/arkanoid/spritesheet-breakout.png`; estado `loading` |
| `onerror` solo escribe en consola                            | Estado `error`; el Player muestra el mensaje                                                    |
| `new Audio(...)` a nivel de módulo                           | Creados en la factory desde `/games/arkanoid/*.mp3`                                             |
| `cloneNode().play()` sin capturar errores                    | Igual, con `catch` de la promesa y sin reproducir si está silenciado                            |
| `mousemove` en el canvas                                     | `pointerdown` y `pointermove` en el canvas, con captura de puntero y escala CSS→canvas          |
| `keydown`/`keyup` en `document`                              | Listeners en `window`, creados en la factory y quitados en `destroy()`                          |
| La pala sigue al ratón también en pausa                      | El puntero se ignora si no se está jugando                                                      |
| `click` en el canvas y `drawPauseOverlay()` con selector 1–5 | Se elimina; overlay "EN PAUSA" del Player                                                       |
| `P`/`Escape` en el motor                                     | `pause/resume/togglePause`; las teclas son del Player                                           |
| `drawOverlay('GAME OVER')` y `'¡Completaste el juego!'`      | Se eliminan; `onGameOver(score)` una vez y modal de la plataforma                               |
| Sin reinicio: hay que recargar la página                     | `restart()`                                                                                     |
| `dt` sin límite                                              | `dt` limitado a 50 ms; `lastTime` se reinicia al reanudar y al reiniciar                        |
| Loop que nunca se detiene                                    | Se cancela en pausa, al terminar y en `destroy()`                                               |
| HUD del canvas `Score`, `Nivel` y pelotas de vida            | Se conserva; los mismos valores van al snapshot                                                 |

### API del motor

```ts
// app/components/games/arkanoid/engine.ts — sin "use client", sin imports de React
export const ARKANOID_WIDTH = 800;
export const ARKANOID_HEIGHT = 600;

export type ArkanoidState = 'loading' | 'playing' | 'gameover' | 'win' | 'error';

export interface ArkanoidSnapshot {
  score: number;
  lives: number;
  level: number; // 1..5
  state: ArkanoidState;
  paused: boolean;
}

export interface ArkanoidEngineOptions {
  canvas: HTMLCanvasElement;
  onChange: (snapshot: ArkanoidSnapshot) => void; // solo cuando cambia algún campo
  onGameOver: (finalScore: number) => void; // una vez por partida, también al ganar
}

export interface ArkanoidEngine {
  pause(): void;
  resume(): void;
  togglePause(): void;
  setMuted(muted: boolean): void;
  restart(): void;
  end(): void; // fuerza gameover y llama a onGameOver
  destroy(): void; // cancela el rAF, quita los listeners y anula la carga pendiente
}

export function createArkanoidEngine(opts: ArkanoidEngineOptions): ArkanoidEngine;
```

```ts
// app/components/games/arkanoid/levels.ts
export type BlockColor = 'red' | 'yellow' | 'cyan' | 'magenta' | 'hotpink' | 'green' | 'gray';
export interface ArkanoidLevel {
  speed: number;
  blocks: { col: number; row: number; color: BlockColor }[];
}
export const LEVELS: ArkanoidLevel[]; // 5 niveles
```

### Rutas

| Pantalla                | Ruta                                    | Cambio                                                           |
| ----------------------- | --------------------------------------- | ---------------------------------------------------------------- |
| Reproductor             | `/juegos/arkanoid/jugar`                | Nueva; página propia con `ArkanoidPlayer`                        |
| Detalle                 | `/juegos/arkanoid`                      | Sin archivo nuevo: la sirve `[id]` al existir la fila en `games` |
| Biblioteca, Home, Salón | `/juegos`, `/`, `/salon?juego=arkanoid` | Sin código nuevo: leen `games` y `scores`                        |

Convenciones:

- Todo el código del juego vive en `app/components/games/arkanoid/`. Solo `ArkanoidPlayer.tsx` lleva `"use client"`.
- El motor se crea en un `useEffect` y se destruye en su limpieza; nunca a nivel de módulo.
- `pause()`, `resume()`, `restart()` y `end()` no hacen nada en `loading` ni en `error`. PAUSA y FIN están deshabilitados en esos estados.
- El motor ignora el teclado en `input`/`textarea`/editables. Teclado y puntero solo mueven la pala en `playing` y sin pausa. `keyup` siempre libera la tecla.
- El motor hace `preventDefault()` en `ArrowLeft` y `ArrowRight`. El Player ignora el resto de teclas salvo `P` y `Escape`.
- El canvas lleva `touch-action: none` para que arrastrar el dedo no haga scroll.
- El sonido empieza activado en cada visita. El silencio se mantiene al usar JUGAR DE NUEVO.
- `onChange` no se dispara cada frame: compara con el último snapshot emitido.
- Los nombres de color de `sprites.ts` son los del original, aunque algunos no coinciden con el color que se ve en la imagen.
- Ningún componente importa `@/app/lib/supabase/*`; solo `@/app/lib/games`, `@/app/lib/scores` y `@/app/lib/player-name`.
- Textos de la UI en español; los del canvas se conservan como en el original.
- La puntuación del canvas y la del HUD React se formatean con `toLocaleString('es-ES')`.

---

## Implementation plan

Antes de empezar, leer en `node_modules/next/dist/docs/app/guides/` las guías `server-and-client-boundary.md`, `keeping-pages-static.md` y `migrating-to-cache-components.md` (Next 16 con `cacheComponents`; en la versión instalada la carpeta es `docs/app/`, no `docs/01-app/`).

1. Comprobar con `execute_sql` que no existe la fila `arkanoid`. Escribir la migración `add_game_arkanoid` y aplicarla con `apply_migration`. Añadir `.cover-arkanoid` en `app/globals.css`. Prueba manual: `list_migrations` la incluye; `/juegos`, `/` y `/salon` muestran el juego; `/juegos/arkanoid` muestra Partidas `0` y Mejor global `—`.
2. Copiar los tres assets a `public/games/arkanoid/`. Prueba manual: `/games/arkanoid/spritesheet-breakout.png` y los dos mp3 se abren en el navegador.
3. Crear `levels.ts` y `sprites.ts` con los datos del original. Prueba manual: `npm run build` compila.
4. Crear `engine.ts` con constantes, estado, carga de niveles, movimiento, colisiones, vidas, explosiones y puntuación. Prueba manual: `npm run build` compila.
5. Añadir a `engine.ts` el dibujo con sprites y el HUD del canvas. Prueba manual: `npm run build` compila.
6. Añadir a `engine.ts` la carga de la imagen, el loop, el teclado, el puntero y la API `createArkanoidEngine`, con `setMuted` guardando solo el valor. Prueba manual: `npm run build` compila.
7. Crear `ArkanoidPlayer.tsx` con el canvas en el marco CRT y los mensajes de carga y error, y `app/juegos/arkanoid/jugar/page.tsx`. Prueba manual: se juega con `←`/`→` y con ratón; con la imagen bloqueada en DevTools aparece "NO SE PUDO CARGAR EL JUEGO".
8. Conectar el HUD React a `onChange`. Prueba manual: puntuación, vidas y nivel de la barra coinciden con los del canvas.
9. Añadir PAUSA/REANUDAR, FIN, teclas `P`/`Escape` y overlay "EN PAUSA". Prueba manual: en pausa nada se mueve, tampoco la pala; al reanudar no hay salto.
10. Añadir los sonidos al motor y el botón SONIDO. Prueba manual: suena un rebote y una rotura; con SONIDO: NO no suena nada.
11. Añadir el modal "FIN DEL JUEGO" con `onGameOver`, el subtítulo de victoria, JUGAR DE NUEVO y VOLVER AL VAULT. Prueba manual: perder 3 vidas abre el modal; JUGAR DE NUEVO deja 0 puntos, 3 vidas y nivel 1.
12. Conectar el guardado con `insertScore` y sus estados. Prueba manual: guardar crea una fila en `scores` con `user_id` nulo; con la red cortada aparece "NO SE PUDO GUARDAR" y reintentar funciona.
13. Añadir `touch-action: none`, las reglas responsive de `.av-arkanoid` y el crédito de los sprites. Prueba manual: con emulación táctil la pala sigue al dedo sin hacer scroll; entre 320 y 640 px no hay scroll horizontal.

---

## Acceptance criteria

- [ ] `npm run lint` y `npm run build` terminan sin errores.
- [ ] Existe `supabase/migrations/<timestamp>_add_game_arkanoid.sql`, idéntico al aplicado (aparece en `list_migrations`).
- [ ] `public.games` contiene la fila `arkanoid` con `title: "ARKANOID"`, `category: "ARCADE"`, `color: "yellow"`, `cover: "cover-arkanoid"` y `sort_order: 2`.
- [ ] El juego aparece en `/`, `/juegos` y `/salon`, detrás de TETRIS, con la portada `cover-arkanoid`.
- [ ] `/juegos/arkanoid` enlaza a `/juegos/arkanoid/jugar`.
- [ ] `public/games/arkanoid/` contiene los tres assets y la consola no muestra errores 404 al jugar.
- [ ] `←`/`→` mueven la pala y ninguna de las dos hace scroll de la página.
- [ ] La pala se centra en la posición horizontal del ratón sobre el canvas, también con el canvas reducido por CSS.
- [ ] Con emulación táctil, arrastrar el dedo sobre el canvas mueve la pala y la página no hace scroll.
- [ ] La pala nunca sale del canvas.
- [ ] La pelota rebota en las paredes izquierda, derecha y superior, en la pala y en los bloques.
- [ ] Romper un bloque suma 10 puntos y muestra la explosión en su hueco.
- [ ] Los niveles 1 a 5 empiezan con 60, 40, 30, 39 y 39 bloques.
- [ ] Al romper el último bloque de los niveles 1 a 4 se carga el siguiente y se conservan puntos y vidas.
- [ ] Si la pelota cae se pierde una vida y sale otra desde la pala.
- [ ] Puntuación, vidas y nivel de la barra React coinciden con los del canvas en todo momento.
- [ ] PAUSA, `P` y `Escape` congelan el juego y la pala y muestran "EN PAUSA", sin selector de nivel; REANUDAR continúa sin saltos.
- [ ] Suena `ball-bounce.mp3` al rebotar en paredes y pala, y `break-sound.mp3` al romper un bloque.
- [ ] Con SONIDO: NO no suena ningún efecto, tampoco tras JUGAR DE NUEVO.
- [ ] Al perder la tercera vida se abre el modal "FIN DEL JUEGO" con la puntuación real y el canvas no muestra overlay propio.
- [ ] Al completar el nivel 5 se abre el modal con "¡COMPLETASTE EL JUEGO!" y 2080 puntos.
- [ ] FIN abre el modal con la puntuación actual, sin el subtítulo de victoria, y el juego se detiene.
- [ ] GUARDAR PUNTUACIÓN inserta en `scores` una fila con `game_id = 'arkanoid'`, la puntuación final, el nombre normalizado y `user_id` nulo.
- [ ] Mientras se guarda, el botón muestra "GUARDANDO…" y está deshabilitado; un doble clic crea una sola fila.
- [ ] Si el insert falla aparece "NO SE PUDO GUARDAR" y se puede reintentar.
- [ ] En el campo del nombre se puede escribir un espacio y la letra `P`, y mover el cursor con `←`/`→`, sin que el juego reaccione.
- [ ] JUGAR DE NUEVO reinicia a 0 puntos, 3 vidas y nivel 1 con 60 bloques.
- [ ] Si el spritesheet no carga aparece "NO SE PUDO CARGAR EL JUEGO", con PAUSA y FIN deshabilitados.
- [ ] Tras salir y volver a entrar varias veces, la pelota mantiene su velocidad y cada rebote suena una sola vez.
- [ ] Tras pulsar SALIR durante la partida no suena ningún efecto más.
- [ ] El crédito "SPRITES: PETRAHEIM" se ve en el reproductor a 320 px y en escritorio.
- [ ] Entre 320 y 640 px no hay scroll horizontal y el canvas mantiene 4:3.
- [ ] `asteroides` y `tetris` no tienen cambios de comportamiento.
- [ ] `engine.ts`, `levels.ts` y `sprites.ts` no importan React ni acceden a `window`/`document` a nivel de módulo.

---

## Decisions

- **Sí:** título `ARKANOID` e id `arkanoid`. Decisión del usuario.
- **No:** un nombre propio como `ROMPEMUROS`. Se propuso para evitar la marca registrada; el usuario prefirió el original.
- **Sí:** categoría `ARCADE` y color `yellow`. Decisión del usuario; ningún otro juego los usa.
- **Sí:** `sort_order: 2`. Va detrás de los dos juegos ya integrados.
- **No:** selector de nivel en la pausa. Decisión del usuario; permitía recargar niveles y sumar puntos sin límite en el leaderboard.
- **Sí:** los dos sonidos del original con botón para silenciarlos. Decisión del usuario; el original no tiene forma de apagarlos.
- **No:** guardar el silencio en `localStorage`. Ampliaría el alcance con una clave persistente nueva.
- **Sí:** eventos de puntero para ratón y dedo. Decisión del usuario; un solo código cubre los dos y el juego funciona en móvil.
- **No:** aviso "REQUIERE TECLADO". El juego se controla con el dedo.
- **Sí:** terminar con victoria al completar el nivel 5. Decisión del usuario; es fiel al original.
- **No:** repetir niveles ni dar bonus por vidas. Evitarían el empate en 2080, pero son mecánicas nuevas.
- **Sí:** conservar el rebote de ángulo fijo. Decisión del usuario; es fiel al original.
- **No:** ángulo según el punto de impacto. Permitiría apuntar, pero es una mecánica nueva.
- **Sí:** sprites y colores originales en el canvas. Mismo criterio que SPEC 06 y SPEC 08.
- **Sí:** crédito a Petraheim en `crt-bottom`. La imagen incluye el texto "Credits Appreciated".
- **Sí:** `dt` limitado a 50 ms. El original no lo limita y la pelota podría atravesar la pala tras un parón.
- **Sí:** estados `loading` y `error` en el snapshot. Es el primer juego que espera a un asset antes de empezar.
- **Sí:** `levels.ts` y `sprites.ts` separados del motor. Conserva la división del original y deja `engine.ts` solo con lógica.
- **Sí:** HUD en el canvas y en la barra React a la vez. Patrón de SPEC 06.
- **Sí:** play-page propia `app/juegos/arkanoid/jugar/page.tsx`. Patrón de SPEC 06.
- **Sí:** portar el motor a TypeScript. Permite pausar, leer la puntuación y limpiar listeners al desmontar.
- **No:** iframe ni `next/script` con el código original. Sus globales y listeners se duplicarían al navegar.
- **Sí:** migración versionada aplicada con el MCP. Deja historial en git.
- **No:** tablas o columnas nuevas por juego. `scores` ya sirve a todos.
- **Sí:** fin de partida en el modal de la plataforma y guardado con `insertScore`. Patrón de SPEC 07.
- **Sí:** `onChange` solo cuando cambia el snapshot. Evita 60 renders por segundo.
- **No:** extraer un reproductor o un modal compartido. Es un refactor que merece su propia spec.

---

## Risks

| Riesgo                                                                                | Mitigación                                                                                               |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Todos los que completan el juego empatan a 2080 puntos                                | Riesgo asumido por el usuario; el desempate de SPEC 07 pone primero la partida más antigua               |
| El motor se destruye mientras carga la imagen y el loop arranca después (Strict Mode) | `destroy()` marca el motor como destruido; el callback de carga lo comprueba antes de arrancar           |
| El navegador bloquea el sonido hasta que el usuario interactúa                        | Se captura el rechazo de `play()`; el juego sigue y suena tras la primera pulsación o clic               |
| `cloneNode()` crea un elemento de audio por cada efecto                               | Se acepta; es el comportamiento del original, los sonidos duran poco y los clones se liberan al terminar |
| Coordenadas del puntero incorrectas con el canvas reducido                            | Convertir con `getBoundingClientRect()` y la escala CSS→canvas en cada evento                            |
| El dedo se sale del canvas al arrastrar y la pala deja de seguirlo                    | `setPointerCapture` en `pointerdown`                                                                     |
| `touch-action: none` impide hacer scroll desde el canvas en móvil                     | El canvas es 4:3 a lo ancho; queda página libre por encima y por debajo                                  |
| La pelota sale sola en cuanto carga la página                                         | Se acepta; es el comportamiento del original y la pelota tarda en volver a la pala                       |
| Con `dt` de 50 ms en el nivel 5 la pelota avanza 21,9 px por frame                    | Cabe en la ventana de rebote de 22 px (`paddle.h + 8`); no subir el límite de `dt`                       |
| La licencia exacta del spritesheet y de los mp3 no está en la referencia              | Se da crédito a Petraheim; confirmar la licencia antes de publicar la plataforma                         |
| "Arkanoid" es una marca registrada de un tercero                                      | Riesgo asumido por el usuario; revisar el nombre antes de publicar la plataforma                         |
| Listeners o `requestAnimationFrame` sobreviven al desmontar                           | `destroy()` cancela el rAF y quita los listeners de `window` y del canvas                                |
| Espacio activa un botón con foco durante la partida                                   | `blur` tras clic en los botones                                                                          |
| El juego atrapa el teclado del modal                                                  | El motor ignora `input`/`textarea`/editables, pausa y fin de partida                                     |
| La fila en `games` existe pero la play-page no, y JUGAR AHORA da 404                  | Se crean en la misma spec; no desplegar entre los pasos 1 y 7                                            |
| Leer Supabase fuera de `<Suspense>` rompe el build con `cacheComponents`              | La play-page lee en un componente async dentro de `<Suspense>`                                           |
| Cualquiera puede insertar puntuaciones falsas con la publishable key                  | Riesgo asumido en SPEC 07; la validación va en una spec de seguridad                                     |

---

## What is **not** in this spec

- Cambios en `asteroides`, `tetris` o en las pantallas de catálogo, detalle y salón.
- Tablas nuevas, RLS estricta o seguridad del leaderboard.
- Selector de nivel.
- Ángulo de rebote según el impacto en la pala.
- Repetición de niveles o bonus por vidas.
- Control de volumen, música y silencio recordado entre visitas.
- Mecánicas que no están en `game.js` (power-ups, saque manual, bloques de varios golpes, enemigos).
- Control táctil en otros juegos.
- Tests automatizados.

Cada uno de estos puntos, si se aborda, va en su propia spec.
