# SPEC 10 — Juego real de SNAKE

> **Status:** Implementado
> **Depends on:** SPEC 06, SPEC 07
> **Date:** 2026-12-19
> **Objective:** Crear un Snake con las frutas de `references/source-assets/snake-assets/` y jugarlo de verdad en `/juegos/snake/jugar`, como entrada `snake` del catálogo en Supabase, con HUD, pausa, control táctil, fin de partida y guardado de puntuación en el leaderboard.

---

## Por qué existe esta spec

A diferencia de los tres juegos anteriores, aquí no hay un `game.js` que portar. La referencia solo trae gráficos:

- `fruits.png`: hoja de 3790×442 px con fondo transparente y tres filas de alimentos (vectorial, pixelada y fotográfica).
- `sprites.js`: atlas con los 22 recortes de la fila pixelada.

Por eso el motor, las reglas, la puntuación y el dibujo de la serpiente se definen en esta spec.

Se han contrastado los 22 recortes con los píxeles de la imagen. Las coordenadas son correctas, pero **los 22 nombres están mal asignados**: `banana` recorta una manzana y `apple` una naranja. El port conserva las coordenadas y corrige los nombres (ver "Referencia → port").

Esta spec aplica el patrón fijado por SPEC 06 (motor en TypeScript sin React, Client Component, play-page propia) y SPEC 07 (catálogo y leaderboard en Supabase) a un cuarto juego.

---

## Scope

**In:**

- Migración SQL versionada `supabase/migrations/<YYYYMMDDHHMMSS>_add_game_snake.sql` con un `insert into public.games` (`id: "snake"`, `title: "SNAKE"`, `category: "ARCADE"`, `color: "green"`, `cover: "cover-snake"`, `sort_order: 3`, descripciones en español). Se aplica con `apply_migration` del MCP (proyecto `imvsthhqtrwbffpzriuz`).
- Portada CSS `cover-snake` en `app/globals.css`: serpiente pixelada verde en ángulo hacia una fruta, sobre fondo oscuro con rejilla tenue. Sustituye a la regla `.cover-snake` que quedó del antiguo juego simulado y que hoy no usa nadie.
- `fruits.png` copiado sin modificar a `public/games/snake/fruits.png`.
- Recortes de las frutas en `app/components/games/snake/sprites.ts`, con los nombres corregidos.
- Motor en `app/components/games/snake/engine.ts`, sin React ni globales de módulo mutables:
  - Tablero de 20×14 celdas, movimiento por pasos, crecimiento, colisiones, niveles y puntuación (ver "Reglas").
  - Serpiente y tablero dibujados por código en pixel art verde sobre negro. Frutas con los sprites de la referencia.
  - HUD en la franja superior del canvas con `PUNTOS`, `NIVEL` y `FRUTAS`.
  - Control con flechas, `W`/`A`/`S`/`D` y deslizamiento del dedo sobre el canvas.
  - API de control: pausar, reanudar, alternar pausa, reiniciar, terminar y destruir.
  - Listeners registrados al crear el motor y eliminados en `destroy()`.
- Client Component `app/components/games/snake/SnakePlayer.tsx`:
  - Mismas clases que `AsteroidsPlayer` (`av-player`, `player-hud`, `hud-stat`, `hud-actions`, `crt`, `crt-screen`, `crt-bottom`, `modal-bd`, `modal`, `input-row`, `toast-saved`, `save-error`) con CSS propio bajo `.av-snake`.
  - `<canvas width={800} height={600}>` dentro de `crt-screen` (ya es 4:3), escalado por CSS al 100 % del ancho.
  - HUD React con Jugador, Puntuación, Nivel y Frutas, alimentado por `onChange`.
  - Botones PAUSA/REANUDAR, FIN y SALIR (a `/juegos/snake`). Teclas `P` y `Escape` alternan la pausa. Overlay "EN PAUSA".
  - Modal "FIN DEL JUEGO", con el subtítulo "¡LLENASTE EL TABLERO!" si la serpiente ocupa las 280 celdas.
  - GUARDAR PUNTUACIÓN con `insertScore({ gameId: "snake", playerName, score })` y estados GUARDANDO… / GUARDADA / NO SE PUDO GUARDAR con reintento. Precarga y guarda el nombre con `av_player_name`.
  - JUGAR DE NUEVO reinicia el motor y VOLVER AL VAULT lleva a `/juegos`.
  - Mensajes dentro del marco CRT mientras carga la imagen ("CARGANDO…") y si falla ("NO SE PUDO CARGAR EL JUEGO").
  - Crédito "SPRITES: GOOGLE SNAKE" en `crt-bottom`, visible en todos los anchos.
- Play-page propia `app/juegos/snake/jugar/page.tsx`: `<Suspense fallback={<PlayerSkeleton />}>`, `getGame("snake")`, `LoadError` y `notFound()`.
- Diseño de UI (portada, reproductor, mensajes) guiado por el skill `/frontend-design`, según `CLAUDE.md`.

**Out of scope (para futuras specs):**

- Cambios en `asteroides`, `tetris`, `arkanoid`, `PlayerSkeleton`, `/juegos`, `/juegos/[id]`, `/salon` o la Home.
- Tablas o columnas nuevas, cambios de RLS y validación o seguridad del leaderboard.
- Sonido.
- Atravesar las paredes.
- Frutas especiales, con caducidad o con distinto valor.
- Vidas, obstáculos, mapas o modos de juego alternativos.
- Cruceta de botones en pantalla.
- Animación interpolada entre celdas.
- Las filas vectorial y fotográfica de `fruits.png`.
- Cambiar "Serpentina" en los datos fijos de `app/data/home.ts`.
- Tests automatizados (el proyecto no tiene test runner).

---

## Data model

### Migración

```sql
insert into public.games
  (id, title, short_description, long_description, category, cover, color, sort_order)
values
  ('snake', 'SNAKE',
   'Come, crece y no choques con nada.',
   'Guía a la serpiente por el tablero y come todo lo que aparezca. Con cada bocado crece un poco más. Cada cinco bocados sube el nivel: la serpiente va más rápido y cada bocado vale más. Si chocas con una pared o con tu propio cuerpo, se acaba la partida.',
   'ARCADE', 'cover-snake', 'green', 3);
```

Sin tablas nuevas: las puntuaciones usan `public.scores` con `game_id = 'snake'` y `user_id` nulo. `database.types.ts` no cambia.

### Reglas

| Concepto              | Valor                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| Canvas                | 800×600: franja de HUD de 800×40 arriba y tablero de 800×560 debajo                              |
| Tablero               | 20 columnas × 14 filas, celdas de 40 px, origen en (0, 40)                                       |
| Inicio                | 3 segmentos en la fila 7, columnas 3 a 5 (desde 0), cabeza en la 5; avanza sola hacia la derecha |
| Movimiento            | Una celda por paso, sin interpolación                                                            |
| Intervalo por paso    | `max(70, 160 − (nivel − 1) × 10)` ms; el tope se alcanza en el nivel 10                          |
| Giros                 | Cola de 2 giros como máximo, uno por paso                                                        |
| Giro no válido        | Se ignora si repite o invierte la última dirección encolada (o la actual, si la cola está vacía) |
| Fruta                 | Siempre una; sprite al azar entre los 22; celda libre al azar, todas con la misma probabilidad   |
| Crecimiento           | Al comer, la serpiente crece un segmento en ese mismo paso                                       |
| Puntuación            | `10 × nivel` por fruta, con el nivel anterior a contarla                                         |
| Nivel                 | `floor(frutas / 5) + 1`, sin tope                                                                |
| Choque                | La cabeza entraría en una pared o en un segmento del cuerpo                                      |
| Celda de la cola      | Entrar en la celda que la cola deja libre en ese paso no es un choque                            |
| Fin de partida        | Un choque (`gameover`) o las 280 celdas ocupadas (`win`); no hay vidas                           |
| Dibujo tras el choque | La serpiente se queda en su última posición válida                                               |

Ejemplos: 5 frutas suman 50 puntos y 10 frutas suman 150. Llenar el tablero son 277 frutas y 78 120 puntos.

### Dibujo

| Elemento | Valor                                                                                                             |
| -------- | ----------------------------------------------------------------------------------------------------------------- |
| Fondo    | `#0a0f0a`, rejilla `#142014`, línea de 2 px `#2b7a38` entre HUD y tablero                                         |
| Cuerpo   | Cuadrado `#3fa34d` con borde inferior `#2b7a38` y 1 px de separación por lado                                     |
| Cabeza   | Cuadrado `#5fd068` con dos ojos orientados según la dirección                                                     |
| Frutas   | Escala uniforme 0,2 (cada píxel del dibujo ocupa 2×2), centradas en la celda, con `imageSmoothingEnabled = false` |
| Texto    | `bold 18px monospace`, blanco                                                                                     |

### Referencia → port

| Referencia                             | Port                                                                    |
| -------------------------------------- | ----------------------------------------------------------------------- |
| `window.SPRITE_ATLAS`                  | Constante exportada y tipada en `sprites.ts`                            |
| `sources.fruits`                       | `/games/snake/fruits.png`, cargada con una `Image` creada en la factory |
| Coordenadas `x`, `y`, `w`, `h`         | Sin cambios                                                             |
| Nombres de los 22 recortes             | Corregidos según la imagen (lista de abajo)                             |
| Filas `y = 3–128` e `y = 312–440`      | No se usan                                                              |
| Serpiente, tablero, reglas y controles | No existen en la referencia; los define esta spec                       |

Nombres correctos, en el orden del atlas (`x` creciente): `apple`, `banana`, `pineapple`, `grape`, `pumpkin`, `turnip`, `eggplant`, `strawberry`, `cherry`, `carrot`, `mushroom`, `broccoli`, `watermelon`, `pepper`, `kiwi`, `lemon`, `orange`, `peach`, `peanut`, `raspberry`, `tomato`, `bowl`.

### API del motor

```ts
// app/components/games/snake/engine.ts — sin "use client", sin imports de React
export const SNAKE_WIDTH = 800;
export const SNAKE_HEIGHT = 600;

export type SnakeState = 'loading' | 'playing' | 'gameover' | 'win' | 'error';

export interface SnakeSnapshot {
  score: number;
  level: number;
  fruits: number; // frutas comidas en la partida
  state: SnakeState;
  paused: boolean;
}

export interface SnakeEngineOptions {
  canvas: HTMLCanvasElement;
  onChange: (snapshot: SnakeSnapshot) => void; // solo cuando cambia algún campo
  onGameOver: (finalScore: number) => void; // una vez por partida, también al ganar
}

export interface SnakeEngine {
  pause(): void;
  resume(): void;
  togglePause(): void;
  restart(): void;
  end(): void; // fuerza gameover y llama a onGameOver
  destroy(): void; // cancela el rAF, quita los listeners y anula la carga pendiente
}

export function createSnakeEngine(opts: SnakeEngineOptions): SnakeEngine;
```

```ts
// app/components/games/snake/sprites.ts
export interface FruitSprite {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
export const FRUIT_SPRITES: FruitSprite[]; // 22 recortes
```

### Rutas

| Pantalla                | Ruta                                 | Cambio                                                           |
| ----------------------- | ------------------------------------ | ---------------------------------------------------------------- |
| Reproductor             | `/juegos/snake/jugar`                | Nueva; página propia con `SnakePlayer`                           |
| Detalle                 | `/juegos/snake`                      | Sin archivo nuevo: la sirve `[id]` al existir la fila en `games` |
| Biblioteca, Home, Salón | `/juegos`, `/`, `/salon?juego=snake` | Sin código nuevo: leen `games` y `scores`                        |

Convenciones:

- Todo el código del juego vive en `app/components/games/snake/`. Solo `SnakePlayer.tsx` lleva `"use client"`.
- El motor se crea en un `useEffect` y se destruye en su limpieza; nunca a nivel de módulo.
- El loop usa `requestAnimationFrame` con un acumulador de tiempo. `dt` se limita a 50 ms, así que hay como máximo un paso por frame.
- `lastTime` se reinicia al reanudar y al reiniciar. `restart()` también vacía el acumulador y la cola de giros.
- `pause()`, `resume()`, `restart()` y `end()` no hacen nada en `loading` ni en `error`. PAUSA y FIN están deshabilitados en esos estados.
- El motor ignora el teclado en `input`/`textarea`/editables. Teclado y puntero solo actúan en `playing` y sin pausa.
- El motor lee `event.code` y hace `preventDefault()` en las cuatro flechas. Ignora las pulsaciones con `Ctrl`, `Alt` o `Meta`, para no romper atajos como `Ctrl+W`.
- El deslizamiento usa eventos de puntero que no sean de ratón, con captura. Se gira en el eje dominante al recorrer 24 px CSS, sin esperar a levantar el dedo. Tras cada giro el origen pasa a la posición actual, para poder encadenar giros.
- El canvas lleva `touch-action: none` para que deslizar el dedo no haga scroll.
- `onChange` no se dispara cada frame: compara con el último snapshot emitido.
- Ningún componente importa `@/app/lib/supabase/*`; solo `@/app/lib/games`, `@/app/lib/scores` y `@/app/lib/player-name`.
- Textos de la UI y del canvas en español.
- La puntuación del canvas y la del HUD React se formatean con `toLocaleString('es-ES')`.

---

## Implementation plan

Antes de empezar, leer en `node_modules/next/dist/docs/app/guides/` las guías `server-and-client-boundary.md`, `keeping-pages-static.md` y `migrating-to-cache-components.md` (Next 16 con `cacheComponents`).

1. Comprobar con `execute_sql` que no existe la fila `snake`. Escribir la migración `add_game_snake` y aplicarla con `apply_migration`. Sustituir `.cover-snake` en `app/globals.css`. Prueba manual: `list_migrations` la incluye; `/juegos`, `/` y `/salon` muestran el juego; `/juegos/snake` muestra Partidas `0` y Mejor global `—`.
2. Copiar `fruits.png` a `public/games/snake/` y crear `sprites.ts`. Prueba manual: `/games/snake/fruits.png` se abre en el navegador y `npm run build` compila.
3. Crear `engine.ts` con constantes, estado inicial, paso de la serpiente, cola de giros, colisiones, frutas, niveles y puntuación. Prueba manual: `npm run build` compila.
4. Añadir a `engine.ts` el dibujo del tablero, la serpiente, la fruta y el HUD del canvas. Prueba manual: `npm run build` compila.
5. Añadir a `engine.ts` la carga de la imagen, el loop, el teclado y la API `createSnakeEngine`. Prueba manual: `npm run build` compila.
6. Crear `SnakePlayer.tsx` con el canvas en el marco CRT y los mensajes de carga y error, y `app/juegos/snake/jugar/page.tsx`. Prueba manual: se juega con flechas y `WASD` sin hacer scroll; con la imagen bloqueada en DevTools aparece "NO SE PUDO CARGAR EL JUEGO".
7. Conectar el HUD React a `onChange`. Prueba manual: puntuación, nivel y frutas de la barra coinciden con los del canvas.
8. Añadir PAUSA/REANUDAR, FIN, teclas `P`/`Escape` y overlay "EN PAUSA". Prueba manual: en pausa nada se mueve y las flechas no encolan giros; al reanudar no hay salto.
9. Añadir el modal "FIN DEL JUEGO" con `onGameOver`, el subtítulo de victoria, JUGAR DE NUEVO y VOLVER AL VAULT. Prueba manual: chocar con una pared abre el modal; JUGAR DE NUEVO deja 0 puntos, nivel 1 y 3 segmentos.
10. Conectar el guardado con `insertScore` y sus estados. Prueba manual: guardar crea una fila en `scores` con `user_id` nulo; con la red cortada aparece "NO SE PUDO GUARDAR" y reintentar funciona.
11. Añadir el deslizamiento al motor y `touch-action: none` al canvas. Prueba manual: con emulación táctil, deslizar en las cuatro direcciones gira la serpiente y la página no hace scroll.
12. Añadir las reglas responsive de `.av-snake` y el crédito de los sprites. Prueba manual: entre 320 y 640 px no hay scroll horizontal y el crédito se ve.

---

## Acceptance criteria

- [ ] `npm run lint` y `npm run build` terminan sin errores.
- [ ] Existe `supabase/migrations/<timestamp>_add_game_snake.sql`, idéntico al aplicado (aparece en `list_migrations`).
- [ ] `public.games` contiene la fila `snake` con `title: "SNAKE"`, `category: "ARCADE"`, `color: "green"`, `cover: "cover-snake"` y `sort_order: 3`.
- [ ] El juego aparece en `/`, `/juegos` y `/salon`, detrás de ARKANOID, con la portada `cover-snake`.
- [ ] `app/globals.css` contiene una sola definición de `.cover-snake`.
- [ ] `/juegos/snake` enlaza a `/juegos/snake/jugar`.
- [ ] `public/games/snake/fruits.png` existe y la consola no muestra errores 404 al jugar.
- [ ] La partida empieza con 3 segmentos que avanzan hacia la derecha.
- [ ] Las flechas y `W`/`A`/`S`/`D` giran la serpiente, y las flechas no hacen scroll de la página.
- [ ] Pulsar la dirección contraria a la marcha no gira la serpiente ni termina la partida.
- [ ] Yendo a la derecha, pulsar `↑` y `←` dentro del mismo paso hace los dos giros en dos pasos seguidos.
- [ ] Con emulación táctil, deslizar el dedo sobre el canvas gira la serpiente y la página no hace scroll.
- [ ] Siempre hay exactamente una fruta en el tablero y nunca aparece sobre la serpiente.
- [ ] Las frutas se ven completas, sin restos de los sprites vecinos, y dentro de su celda.
- [ ] Cada nombre de `FRUIT_SPRITES` corresponde al alimento que se ve en su recorte.
- [ ] Comer una fruta alarga la serpiente un segmento.
- [ ] Las 5 primeras frutas suman 10 puntos cada una y las 5 siguientes 20 cada una (150 puntos con 10 frutas).
- [ ] Tras la quinta fruta el nivel pasa a 2 y la serpiente avanza una celda cada 150 ms en lugar de cada 160 ms.
- [ ] Chocar con cualquiera de las cuatro paredes o con el cuerpo termina la partida.
- [ ] La cabeza puede entrar en la celda que la cola deja libre en ese mismo paso.
- [ ] Puntuación, nivel y frutas de la barra React coinciden con los del canvas en todo momento.
- [ ] PAUSA, `P` y `Escape` congelan el juego y muestran "EN PAUSA"; REANUDAR continúa sin saltos.
- [ ] Al chocar se abre el modal "FIN DEL JUEGO" con la puntuación real y el canvas no muestra overlay propio.
- [ ] Al ocupar las 280 celdas se abre el modal con "¡LLENASTE EL TABLERO!" (se puede comprobar reduciendo temporalmente el tablero en local).
- [ ] FIN abre el modal con la puntuación actual, sin el subtítulo de victoria, y el juego se detiene.
- [ ] GUARDAR PUNTUACIÓN inserta en `scores` una fila con `game_id = 'snake'`, la puntuación final, el nombre normalizado y `user_id` nulo.
- [ ] Mientras se guarda, el botón muestra "GUARDANDO…" y está deshabilitado; un doble clic crea una sola fila.
- [ ] Si el insert falla aparece "NO SE PUDO GUARDAR" y se puede reintentar.
- [ ] En el campo del nombre se pueden escribir un espacio y las letras `W`, `A`, `S`, `D` y `P`, y mover el cursor con `←`/`→`, sin que el juego reaccione.
- [ ] JUGAR DE NUEVO reinicia a 0 puntos, 0 frutas, nivel 1 y 3 segmentos.
- [ ] Si `fruits.png` no carga aparece "NO SE PUDO CARGAR EL JUEGO", con PAUSA y FIN deshabilitados.
- [ ] Tras salir y volver a entrar varias veces, la serpiente sigue avanzando una celda cada 160 ms en el nivel 1.
- [ ] El crédito "SPRITES: GOOGLE SNAKE" se ve en el reproductor a 320 px y en escritorio.
- [ ] Entre 320 y 640 px no hay scroll horizontal y el canvas mantiene 4:3.
- [ ] `asteroides`, `tetris` y `arkanoid` no tienen cambios de comportamiento.
- [ ] `engine.ts` y `sprites.ts` no importan React ni acceden a `window`/`document` a nivel de módulo.

---

## Decisions

- **Sí:** título `SNAKE`, id `snake`, categoría `ARCADE` y color `green`. Decisión del usuario; ningún otro juego usa el verde.
- **No:** `SERPIENTE` o `SERPENTINA`. Se propusieron como alternativas en español.
- **Sí:** `sort_order: 3`. Va detrás de los tres juegos ya integrados.
- **Sí:** morir al chocar con la pared, con una sola vida. Decisión del usuario; son las reglas clásicas.
- **No:** tablero toroidal. Haría las partidas más largas y fáciles.
- **Sí:** subir de nivel cada 5 frutas, con más velocidad y `10 × nivel` puntos por fruta. Decisión del usuario.
- **Sí:** de 160 a 70 ms por paso, con tope en el nivel 10. Por debajo de 70 ms apenas hay tiempo de reacción en un tablero de 20×14.
- **No:** tope de nivel. El multiplicador sigue premiando las partidas largas cuando la velocidad ya no sube.
- **Sí:** deslizar el dedo en táctiles. Decisión del usuario; el juego funciona en móvil sin UI nueva.
- **No:** cruceta en pantalla ni aviso "REQUIERE TECLADO". El deslizamiento cubre el móvil.
- **Sí:** tablero de 20×14 con celdas de 40 px. Decisión del usuario; las celdas miden unos 15 px en un móvil de 320 px.
- **No:** tablero de 25×18 con celdas de 32 px. Quedarían en unos 12 px en ese móvil.
- **Sí:** pixel art verde sobre negro. Decisión del usuario; combina con las frutas pixeladas.
- **No:** neón de la plataforma ni césped a cuadros dentro del canvas.
- **Sí:** los 22 alimentos con el mismo valor. Decisión del usuario; solo aportan variedad visual.
- **No:** fruta especial con caducidad. Exige temporizador y otra regla de puntuación.
- **Sí:** sin sonido. Decisión del usuario; la referencia no trae audio.
- **Sí:** corregir los nombres del atlas. Los 22 describen un alimento distinto del que recortan.
- **Sí:** escala 0,2 para las frutas. Cada píxel del dibujo ocupa 2×2 exactos y no hay bordes irregulares.
- **Sí:** cola de 2 giros. Sin ella se pierde el segundo giro de una pulsación rápida, o se puede invertir la marcha y morir.
- **Sí:** la serpiente arranca sola. Mismo criterio que ARKANOID; tarda unos 2,4 s en llegar a la pared.
- **Sí:** estado `win` al llenar el tablero. Sin celdas libres no se puede colocar otra fruta, así que la partida tiene que acabar.
- **Sí:** estados `loading` y `error` en el snapshot. Patrón de SPEC 09 para juegos que esperan a un asset.
- **Sí:** sustituir la regla `.cover-snake` existente. El nombre debe seguir al id, y dos reglas iguales se mezclarían. SPEC 07 la conservó solo por no ampliar su alcance.
- **Sí:** crédito en `crt-bottom`. Patrón de SPEC 09; `sprites.js` indica el origen de la imagen.
- **Sí:** copiar `fruits.png` entera. Evita generar un archivo nuevo y mantiene válidas las coordenadas del atlas.
- **Sí:** HUD en el canvas y en la barra React a la vez. Patrón de SPEC 06.
- **Sí:** play-page propia `app/juegos/snake/jugar/page.tsx`. Patrón de SPEC 06.
- **Sí:** migración versionada aplicada con el MCP. Deja historial en git.
- **No:** tablas o columnas nuevas por juego. `scores` ya sirve a todos.
- **Sí:** fin de partida en el modal de la plataforma y guardado con `insertScore`. Patrón de SPEC 07.
- **Sí:** `onChange` solo cuando cambia el snapshot. Evita 60 renders por segundo.
- **No:** extraer un reproductor o un modal compartido. Es un refactor que merece su propia spec.

---

## Risks

| Riesgo                                                                                | Mitigación                                                                                         |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Las frutas proceden del Snake de Google, extraídas por The Spriters Resource          | Se da crédito, pero no equivale a un permiso; confirmar la licencia o cambiarlas antes de publicar |
| `references/source-assets/` aún no está en git                                        | Incluirlo en el primer commit; el juego solo depende de la copia en `public/games/snake/`          |
| El motor se destruye mientras carga la imagen y el loop arranca después (Strict Mode) | `destroy()` marca el motor como destruido; el callback de carga lo comprueba antes de arrancar     |
| Dos giros rápidos invierten la marcha y la serpiente choca consigo misma              | Cada giro se valida contra el último encolado, no contra la dirección actual                       |
| Comprobar el choque antes de mover la cola da muertes falsas                          | La celda que la cola deja libre no cuenta; criterio de aceptación específico                       |
| Buscar celda libre por azar y reintento se eterniza con el tablero casi lleno         | Elegir al azar sobre la lista de celdas libres                                                     |
| La serpiente empieza a moverse en cuanto carga la página                              | Se acepta; hay unos 2,4 s hasta la pared y JUGAR DE NUEVO está a un clic                           |
| Brócoli y pimiento son verdes, como la serpiente                                      | Tienen otra silueta, otro tono y margen dentro de la celda; revisarlo en el paso 6                 |
| `touch-action: none` impide hacer scroll desde el canvas en móvil                     | El canvas es 4:3 a lo ancho; queda página libre por encima y por debajo                            |
| El dedo tapa el tablero o se sale del canvas al deslizar                              | El gesto vale en cualquier punto del canvas; `setPointerCapture` en `pointerdown`                  |
| Listeners o `requestAnimationFrame` sobreviven al desmontar                           | `destroy()` cancela el rAF y quita los listeners de `window` y del canvas                          |
| Salto al reanudar o al volver de otra pestaña                                         | Reiniciar `lastTime` al reanudar; limitar `dt` a 50 ms                                             |
| Espacio activa un botón con foco durante la partida                                   | `blur` tras clic en los botones                                                                    |
| El juego atrapa el teclado del modal                                                  | El motor ignora `input`/`textarea`/editables, pausa y fin de partida                               |
| La fila en `games` existe pero la play-page no, y JUGAR AHORA da 404                  | Se crean en la misma spec; no desplegar entre los pasos 1 y 6                                      |
| Leer Supabase fuera de `<Suspense>` rompe el build con `cacheComponents`              | La play-page lee en un componente async dentro de `<Suspense>`                                     |
| Cualquiera puede insertar puntuaciones falsas con la publishable key                  | Riesgo asumido en SPEC 07; la validación va en una spec de seguridad                               |

---

## What is **not** in this spec

- Cambios en `asteroides`, `tetris`, `arkanoid` o en las pantallas de catálogo, detalle y salón.
- Tablas nuevas, RLS estricta o seguridad del leaderboard.
- Sonido.
- Paredes que se atraviesan.
- Frutas especiales o con distinto valor.
- Vidas, obstáculos, mapas o modos alternativos.
- Cruceta de botones en pantalla.
- Movimiento interpolado entre celdas.
- Las filas vectorial y fotográfica de `fruits.png`.
- Cambios en los datos fijos de la Home.
- Tests automatizados.

Cada uno de estos puntos, si se aborda, va en su propia spec.
