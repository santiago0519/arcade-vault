# SPEC 08 — Juego real de TETRIS

> **Status:** Implementado
> **Depends on:** SPEC 06, SPEC 07
> **Date:** 2026-12-09
> **Objective:** Portar a TypeScript el juego de `references/started-games/03-tetris/` y jugarlo de verdad en `/juegos/tetris/jugar`, como entrada `tetris` del catálogo en Supabase, con HUD, pausa, fin de partida y guardado de puntuación en el leaderboard.

---

## Por qué existe esta spec

`references/started-games/03-tetris/` trae un Tetris completo en canvas (`game.js`, 332 líneas, sin dependencias) pensado para abrirse como página suelta. Usa globales y `getElementById`, registra el teclado en `document` al cargar y arranca solo su `requestAnimationFrame`. Pinta el HUD en el DOM, tiene su propio overlay de pausa y de fin de partida y un selector de tema claro/oscuro.

Tiene tablero de 10×20, pieza fantasma, vista de la siguiente pieza, wall kicks, soft drop, hard drop y niveles. Además de las 7 piezas clásicas incluye una octava, la "tuerca": un 3×3 con el centro hueco. El README no la menciona, pero está en `game.js`. El port no la incluye (ver "Decisions").

Esta spec aplica el patrón fijado por SPEC 06 (motor en TypeScript sin React, Client Component, play-page propia) y SPEC 07 (catálogo y leaderboard en Supabase) a un segundo juego.

---

## Scope

**In:**

- Migración SQL versionada `supabase/migrations/<YYYYMMDDHHMMSS>_add_game_tetris.sql` con un `insert into public.games` (`id: "tetris"`, `title: "TETRIS"`, `category: "PUZZLE"`, `color: "magenta"`, `cover: "cover-tetris"`, `sort_order: 1`, descripciones en español). Se aplica con `apply_migration` del MCP (proyecto `imvsthhqtrwbffpzriuz`).
- Portada CSS `cover-tetris` en `app/globals.css`, junto a `cover-asteroides`: piezas apiladas y una pieza cayendo, con la paleta original, sobre fondo `#0f0f17`. Sin la tuerca.
- Migración `supabase/migrations/<YYYYMMDDHHMMSS>_fix_tetris_description.sql`: corrige `long_description` a siete piezas, porque la primera migración ya estaba aplicada con la tuerca.
- Motor en `app/components/games/tetris/engine.ts`, sin React ni globales de módulo:
  - Tablero 10×20 con bloques de 30 px, las 7 piezas clásicas con la misma probabilidad, rotación horaria con kicks `[0, -1, 1, -2, 2]`, pieza fantasma, soft drop, hard drop y limpieza de líneas.
  - Puntuación, niveles y velocidad exactos del original (ver "Reglas").
  - Estilo visual original: paleta pastel de `game.js` y colores del tema oscuro de `style.css`.
  - Un solo canvas 800×600 con el tablero centrado, `SCORE`, `LINES` y `LEVEL` a la izquierda y `NEXT` a la derecha.
  - **Se elimina** el overlay de pausa y "GAME OVER", el botón "Reiniciar", el HUD en DOM, la tecla `P` dentro del motor y el selector de tema.
  - API de control: pausar, reanudar, alternar pausa, reiniciar, terminar y destruir.
  - Listeners registrados al crear el motor y eliminados en `destroy()`.
- Client Component `app/components/games/tetris/TetrisPlayer.tsx`:
  - Mismas clases que `AsteroidsPlayer` (`av-player`, `player-hud`, `hud-stat`, `hud-actions`, `crt`, `crt-screen`, `crt-bottom`, `modal-bd`, `modal`, `input-row`, `toast-saved`, `save-error`) con CSS propio bajo `.av-tetris`.
  - `<canvas width={800} height={600}>` dentro de `crt-screen` (ya es 4:3), escalado por CSS al 100 % del ancho.
  - HUD React con Jugador, Puntuación, Líneas y Nivel, alimentado por `onChange`.
  - Botones PAUSA/REANUDAR, FIN y SALIR (a `/juegos/tetris`). Teclas `P` y `Escape` alternan la pausa. Overlay "EN PAUSA".
  - Modal "FIN DEL JUEGO": GUARDAR PUNTUACIÓN con `insertScore({ gameId: "tetris", playerName, score })` y estados GUARDANDO… / GUARDADA / NO SE PUDO GUARDAR con reintento. Precarga y guarda el nombre con `av_player_name`. JUGAR DE NUEVO reinicia el motor y VOLVER AL VAULT lleva a `/juegos`.
  - Aviso "REQUIERE TECLADO" en dispositivos táctiles sin puntero fino.
- Play-page propia `app/juegos/tetris/jugar/page.tsx`: `<Suspense fallback={<PlayerSkeleton />}>`, `getGame("tetris")`, `LoadError` y `notFound()`.
- Diseño de UI (portada, reproductor, aviso) guiado por el skill `/frontend-design`, según `CLAUDE.md`.

**Out of scope (para futuras specs):**

- Cambios en `asteroides`, `PlayerSkeleton`, `/juegos`, `/juegos/[id]`, `/salon` o la Home.
- Tablas o columnas nuevas, cambios de RLS y validación o seguridad del leaderboard.
- Controles táctiles.
- Sonido.
- Tema claro del original.
- La tuerca, la octava pieza del original.
- Mecánicas que no existen en `game.js`: guardar pieza (hold), bolsa de 7, lock delay, rotación antihoraria, T-spins, combos.
- Borrar la portada `cover-tetro`.
- Arkanoid (`references/started-games/04-arkanoid`).
- Tests automatizados (el proyecto no tiene test runner).

---

## Data model

### Migración

```sql
insert into public.games
  (id, title, short_description, long_description, category, cover, color, sort_order)
values
  ('tetris', 'TETRIS',
   'Encaja las piezas, completa líneas y no llegues arriba.',
   'Ocho piezas caen sobre un tablero de 10×20, entre ellas la tuerca, un anillo con el centro hueco. Muévelas, gíralas o déjalas caer de golpe para completar líneas. Cada diez líneas sube el nivel y la caída se acelera.',
   'PUZZLE', 'cover-tetris', 'magenta', 1);
```

Corrección posterior, al dejar fuera la tuerca (`fix_tetris_description`):

```sql
update public.games
set long_description = 'Siete piezas caen sobre un tablero de 10×20. Muévelas, gíralas o déjalas caer de golpe para completar líneas. Cada diez líneas sube el nivel y la caída se acelera.'
where id = 'tetris';
```

Sin tablas nuevas: las puntuaciones usan `public.scores` con `game_id = 'tetris'` y `user_id` nulo. `database.types.ts` no cambia.

### Reglas

| Concepto           | Valor                                                                |
| ------------------ | -------------------------------------------------------------------- |
| Líneas             | 1, 2, 3 o 4 líneas suman 100, 300, 500 u 800, multiplicado por nivel |
| Soft drop          | +1 punto por fila bajada                                             |
| Hard drop          | +2 puntos por fila recorrida                                         |
| Caída por gravedad | 0 puntos                                                             |
| Nivel              | `floor(líneas / 10) + 1`                                             |
| Intervalo          | `max(100, 1000 − (nivel − 1) × 90)` ms                               |
| Fin de partida     | La pieza nueva colisiona al aparecer en la fila superior             |

Los puntos de una limpieza usan el nivel anterior a sumar esas líneas.

### Original → port

| Original (`game.js`, `index.html`)                | Port                                                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Globales (`board`, `current`, `score`…)           | Estado dentro de `createTetrisEngine`                                                      |
| `getElementById` de canvas, HUD y overlay         | El canvas llega por `opts.canvas`; el DOM lo pinta React                                   |
| Canvas `#board` 300×600                           | Región de 300×600 en `x = 250` de un canvas 800×600                                        |
| Canvas `#next-canvas` 120×120                     | Recuadro `NEXT` de 120×120 dibujado a la derecha del tablero                               |
| `#score`, `#lines`, `#level` en el DOM            | Texto `SCORE`, `LINES`, `LEVEL` en el canvas y campos del snapshot para el HUD React       |
| Color de rejilla leído con `getComputedStyle`     | Constantes: fondo `#0f0f17`, tablero `#1a1a25`, rejilla `#22222e`, borde `#2a2a3a`         |
| `keydown` en `document`                           | Listener creado en la factory y quitado en `destroy()`                                     |
| `preventDefault()` solo en Espacio                | También en las cuatro flechas                                                              |
| Autorepetición del teclado al mantener una tecla  | Igual                                                                                      |
| `P` y `togglePause()` con overlay "PAUSA"         | `pause/resume/togglePause`; las teclas y el overlay son del Player                         |
| `endGame()` con overlay "GAME OVER" y "Reiniciar" | Dibuja el tablero final y llama a `onGameOver(score)` una vez                              |
| `init()`                                          | `restart()`                                                                                |
| `dt` sin límite, gravedad con `dropAccum`         | `dt` limitado a 50 ms; mismo acumulador; `lastTime` se reinicia al reanudar y al reiniciar |
| Tema claro/oscuro con `localStorage.tetris-theme` | Se elimina; solo tema oscuro                                                               |
| Panel `CONTROLS`                                  | No se dibuja; los controles van en el `aria-label` del canvas y en el aviso de teclado     |

### API del motor

```ts
// app/components/games/tetris/engine.ts — sin "use client", sin imports de React
export const TETRIS_WIDTH = 800;
export const TETRIS_HEIGHT = 600;

export type TetrisState = 'playing' | 'gameover';

export interface TetrisSnapshot {
  score: number;
  lines: number;
  level: number;
  state: TetrisState;
  paused: boolean;
}

export interface TetrisEngineOptions {
  canvas: HTMLCanvasElement;
  onChange: (snapshot: TetrisSnapshot) => void; // solo cuando cambia algún campo
  onGameOver: (finalScore: number) => void; // una vez por partida
}

export interface TetrisEngine {
  pause(): void;
  resume(): void;
  togglePause(): void;
  restart(): void;
  end(): void; // fuerza game over y llama a onGameOver
  destroy(): void; // cancela el rAF y quita los listeners
}

export function createTetrisEngine(opts: TetrisEngineOptions): TetrisEngine;
```

### Rutas

| Pantalla                | Ruta                                  | Cambio                                                           |
| ----------------------- | ------------------------------------- | ---------------------------------------------------------------- |
| Reproductor             | `/juegos/tetris/jugar`                | Nueva; página propia con `TetrisPlayer`                          |
| Detalle                 | `/juegos/tetris`                      | Sin archivo nuevo: la sirve `[id]` al existir la fila en `games` |
| Biblioteca, Home, Salón | `/juegos`, `/`, `/salon?juego=tetris` | Sin código nuevo: leen `games` y `scores`                        |

Convenciones:

- Todo el código del juego vive en `app/components/games/tetris/`. Solo `TetrisPlayer.tsx` lleva `"use client"`.
- El motor se crea en un `useEffect` y se destruye en su limpieza; nunca a nivel de módulo.
- El motor ignora el teclado en `input`/`textarea`/editables, en pausa y en `gameover`.
- El motor hace `preventDefault()` en `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown` y `Space`. `KeyX` también rota.
- `onChange` no se dispara cada frame: compara con el último snapshot emitido.
- Ningún componente importa `@/app/lib/supabase/*`; solo `@/app/lib/games`, `@/app/lib/scores` y `@/app/lib/player-name`.
- Textos de la UI en español; los del canvas se conservan como en el original.
- La puntuación del canvas y la del HUD React se formatean con `toLocaleString('es-ES')`.

---

## Implementation plan

Antes de empezar, leer en `node_modules/next/dist/docs/01-app/` la guía de límites servidor/cliente, `keeping-pages-static.md` y `migrating-to-cache-components.md` (Next 16 con `cacheComponents`).

1. Comprobar con `execute_sql` que no existe la fila `tetris`. Escribir la migración `add_game_tetris` y aplicarla con `apply_migration`. Añadir `.cover-tetris` en `app/globals.css`. Prueba manual: `list_migrations` la incluye; `/juegos`, `/` y `/salon` muestran el juego; `/juegos/tetris` muestra Partidas `0` y Mejor global `—`.
2. Crear `engine.ts` con constantes, piezas, estado, colisión, rotación, bloqueo, limpieza de líneas y puntuación. Prueba manual: `npm run build` compila.
3. Añadir a `engine.ts` el dibujo en 800×600 (tablero, fantasma, pieza actual y paneles laterales). Prueba manual: `npm run build` compila.
4. Añadir a `engine.ts` el loop, el teclado y la API `createTetrisEngine`. Prueba manual: `npm run build` compila.
5. Crear `TetrisPlayer.tsx` con el canvas en el marco CRT y `app/juegos/tetris/jugar/page.tsx`. Prueba manual: se juega con flechas, `X` y Espacio, la página no hace scroll y el canvas muestra tablero, `SCORE`, `LINES`, `LEVEL` y `NEXT`.
6. Conectar el HUD React a `onChange`. Prueba manual: los valores de la barra coinciden con los del canvas.
7. Añadir PAUSA/REANUDAR, FIN, teclas `P`/`Escape` y overlay "EN PAUSA". Prueba manual: en pausa nada se mueve; al reanudar no hay salto.
8. Añadir el modal "FIN DEL JUEGO" con `onGameOver`, JUGAR DE NUEVO y VOLVER AL VAULT. Prueba manual: llenar el tablero abre el modal; JUGAR DE NUEVO deja el tablero vacío.
9. Conectar el guardado con `insertScore` y sus estados. Prueba manual: guardar crea una fila en `scores` con `user_id` nulo; con la red cortada aparece "NO SE PUDO GUARDAR" y reintentar funciona.
10. Añadir el aviso "REQUIERE TECLADO" y las reglas responsive de `.av-tetris`. Prueba manual: con emulación táctil se ve el aviso; entre 320 y 640 px no hay scroll horizontal.

---

## Acceptance criteria

- [ ] `npm run lint` y `npm run build` terminan sin errores.
- [ ] Existe `supabase/migrations/<timestamp>_add_game_tetris.sql`, idéntico al aplicado (aparece en `list_migrations`).
- [ ] `public.games` contiene la fila `tetris` con `title: "TETRIS"`, `category: "PUZZLE"`, `color: "magenta"`, `cover: "cover-tetris"` y `sort_order: 1`.
- [ ] El juego aparece en `/`, `/juegos` y `/salon`, detrás de ASTEROIDES, con la portada `cover-tetris`.
- [ ] `/juegos/tetris` enlaza a `/juegos/tetris/jugar`.
- [ ] `←`/`→` mueven la pieza, `↑` y `X` la rotan en sentido horario, `↓` la baja una fila y `Espacio` la deja caer y la fija.
- [ ] Una pieza pegada a la pared rota desplazándose hasta 2 columnas.
- [ ] Aparecen las 7 piezas clásicas, sin la tuerca, con los colores de `game.js`.
- [ ] La pieza fantasma marca dónde aterrizará la pieza actual y `NEXT` muestra la que sale después.
- [ ] Limpiar 1, 2, 3 o 4 líneas en nivel 1 suma 100, 300, 500 u 800 puntos, además de los puntos de caída.
- [ ] Soft drop suma 1 punto por fila y hard drop 2 puntos por fila recorrida.
- [ ] Al completar 10 líneas el nivel pasa a 2 y la pieza cae cada 910 ms.
- [ ] Pulsar flechas o Espacio durante la partida no hace scroll de la página.
- [ ] Puntuación, líneas y nivel de la barra React coinciden con los del canvas en todo momento.
- [ ] PAUSA, `P` y `Escape` congelan el juego y muestran "EN PAUSA"; REANUDAR continúa sin saltos.
- [ ] Cuando una pieza nueva no cabe se abre el modal "FIN DEL JUEGO" con la puntuación real y el canvas no muestra overlay propio.
- [ ] FIN abre el mismo modal con la puntuación actual y el juego se detiene.
- [ ] GUARDAR PUNTUACIÓN inserta en `scores` una fila con `game_id = 'tetris'`, la puntuación final, el nombre normalizado y `user_id` nulo.
- [ ] Mientras se guarda, el botón muestra "GUARDANDO…" y está deshabilitado; un doble clic crea una sola fila.
- [ ] Si el insert falla aparece "NO SE PUDO GUARDAR" y se puede reintentar.
- [ ] En el campo de iniciales se puede escribir un espacio sin que el juego reaccione.
- [ ] JUGAR DE NUEVO reinicia a tablero vacío, 0 puntos, 0 líneas y nivel 1.
- [ ] Tras salir y volver a entrar varias veces, una pulsación de `←` mueve la pieza una sola columna.
- [ ] Con emulación táctil (`pointer: coarse`) se ve "REQUIERE TECLADO".
- [ ] Entre 320 y 640 px no hay scroll horizontal y el canvas mantiene 4:3.
- [ ] `asteroides` no tiene cambios de comportamiento.
- [ ] `engine.ts` no importa React ni accede a `window`/`document` a nivel de módulo.

---

## Decisions

- **Sí:** título `TETRIS` e id `tetris`. Decisión del usuario.
- **No:** nombres propios como `CAÍDA` o `BLOQUES`. Se propusieron para evitar la marca registrada; el usuario prefirió el original.
- **Sí:** portar solo las 7 piezas clásicas. Decisión del usuario durante la implementación (2026-12-18); sustituye a la de portar las 8.
- **No:** la tuerca. Queda comentada en `engine.ts`.
- **Sí:** un solo canvas 800×600 con paneles laterales. Decisión del usuario; encaja en `crt-screen` sin CSS de marco nuevo.
- **No:** segundo canvas para la siguiente pieza en React, ni un marco CRT vertical.
- **Sí:** paleta original. Decisión del usuario.
- **No:** colores neón de la plataforma dentro del canvas.
- **Sí:** categoría `PUZZLE`, color `magenta` y `sort_order: 1`. Decisión del usuario.
- **Sí:** solo teclado con aviso en táctiles, y sin sonido. Decisión del usuario; el original no tiene ninguno de los dos.
- **Sí:** HUD en el canvas y en la barra React a la vez. Patrón de SPEC 06.
- **Sí:** play-page propia `app/juegos/tetris/jugar/page.tsx`. Patrón de SPEC 06.
- **Sí:** portar el motor a TypeScript. Permite pausar, leer la puntuación y limpiar listeners al desmontar.
- **No:** iframe ni `next/script` con el código original. Sus globales y listeners se duplicarían al navegar.
- **Sí:** migración versionada aplicada con el MCP. Deja historial en git.
- **No:** tablas o columnas nuevas por juego. `scores` ya sirve a todos.
- **Sí:** fin de partida en el modal de la plataforma y guardado con `insertScore`. Patrón de SPEC 07.
- **Sí:** `onChange` solo cuando cambia el snapshot. Evita 60 renders por segundo.
- **Sí:** portada nueva `cover-tetris`. El nombre de la clase sigue al id del juego.
- **No:** reutilizar `cover-tetro`, la portada del antiguo juego simulado.
- **Sí:** copiar bajo `.av-tetris` las reglas que hoy tiene `.av-asteroids`. Evita tocar el juego existente.
- **No:** extraer un reproductor o un modal compartido. Es un refactor que merece su propia spec.

---

## Risks

| Riesgo                                                                                | Mitigación                                                                                                 |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| El 2026-12-09 la base respondió `Database is possibly not accessible`                 | Reactivar o revisar el proyecto en Supabase antes del paso 1                                               |
| Listeners o `requestAnimationFrame` sobreviven al desmontar (navegación, Strict Mode) | `destroy()` cancela el rAF y quita los listeners; el `useEffect` lo llama en la limpieza                   |
| Teclas de juego hacen scroll o activan botones con foco                               | `preventDefault()` mientras se juega; `blur` tras clic en los botones                                      |
| El juego atrapa el teclado del modal                                                  | El motor ignora `input`/`textarea`/editables, pausa y `gameover`                                           |
| Salto de `dt` al reanudar                                                             | Reiniciar `lastTime` al reanudar; limitar `dt` a 50 ms                                                     |
| Mantener Espacio fija varias piezas seguidas por la autorepetición                    | Se acepta; es el comportamiento del original                                                               |
| El canvas 800×600 reducido en pantallas estrechas deja bloques y texto muy pequeños   | El HUD React repite puntuación, líneas y nivel; el juego requiere teclado, así que el móvil no es objetivo |
| La fila en `games` existe pero la play-page no, y JUGAR AHORA da 404                  | Se crean en la misma spec; no desplegar entre los pasos 1 y 5                                              |
| Leer Supabase fuera de `<Suspense>` rompe el build con `cacheComponents`              | La play-page lee en un componente async dentro de `<Suspense>`                                             |
| "Tetris" es una marca registrada de un tercero                                        | Riesgo asumido por el usuario; revisar el nombre antes de publicar la plataforma                           |
| Cualquiera puede insertar puntuaciones falsas con la publishable key                  | Riesgo asumido en SPEC 07; la validación va en una spec de seguridad                                       |

---

## What is **not** in this spec

- Cambios en `asteroides` o en las pantallas de catálogo, detalle y salón.
- Tablas nuevas, RLS estricta o seguridad del leaderboard.
- Controles táctiles.
- Sonido.
- Tema claro.
- La tuerca.
- Mecánicas que no están en `game.js` (hold, bolsa de 7, lock delay, T-spins, combos).
- Arkanoid.
- Tests automatizados.

Cada uno de estos puntos, si se aborda, va en su propia spec.
