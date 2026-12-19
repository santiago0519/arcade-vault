# Contrato de integración de un juego en Arcade Vault

Patrón fijado por SPEC 06 y SPEC 07. Modelo resuelto: `asteroides`. Sustituye `<id>` por el slug del juego y `<Name>` por su nombre en PascalCase.

## Estructura de archivos

```
app/components/games/<id>/engine.ts          # motor, sin React
app/components/games/<id>/<Name>Player.tsx   # Client Component
app/juegos/<id>/jugar/page.tsx               # play-page propia
app/globals.css                              # clase .cover-<id> (+ reglas .av-<id>)
supabase/migrations/<YYYYMMDDHHMMSS>_add_game_<id>.sql
public/games/<id>/...                        # solo si el juego tiene assets
```

No se toca: `/juegos`, `/juegos/[id]`, `/salon`, la Home, `PlayerSkeleton`. Leen `games` y `scores` de Supabase y muestran el juego nuevo y su ranking sin cambios.

## Motor — `engine.ts`

Referencia: `app/components/games/asteroides/engine.ts`.

- Sin `"use client"`, sin imports de React, sin `window`/`document` a nivel de módulo. Todo el estado vive dentro de la factory.
- API:

```ts
export const <ID>_WIDTH = ...;  export const <ID>_HEIGHT = ...;
export type <Name>State = 'playing' | 'gameover' /* + estados propios */;
export interface <Name>Snapshot { score: number; state: <Name>State; paused: boolean; /* campos propios del HUD */ }
export interface <Name>EngineOptions {
  canvas: HTMLCanvasElement;
  onChange: (s: <Name>Snapshot) => void;   // solo cuando cambia algún campo
  onGameOver: (finalScore: number) => void; // una sola vez por partida
}
export interface <Name>Engine {
  pause(): void; resume(): void; togglePause(): void;
  restart(): void; end(): void; destroy(): void;
}
export function create<Name>Engine(opts: <Name>EngineOptions): <Name>Engine;
```

- Loop con `requestAnimationFrame`; `dt` limitado (como el original, 50 ms en Asteroides); `lastTime` se reinicia al reanudar y al reiniciar para evitar saltos.
- `onChange` compara con el último snapshot emitido; nunca 60 renders por segundo. Redondea valores continuos (p. ej. temporizadores a 0.1 s).
- `onGameOver` se notifica una sola vez (flag `gameOverNotified`, se resetea en `restart()`).
- Listeners de teclado registrados al crear el motor y eliminados en `destroy()`. `destroy()` cancela el rAF.
- El teclado se ignora si el foco está en `input`, `textarea` o elemento editable, si está en pausa o si el estado es `gameover`. `keyup` siempre libera la tecla.
- `preventDefault()` en las teclas de juego (flechas, Espacio…) para que la página no haga scroll.
- Se **eliminan** del original: overlay de "GAME OVER", botones o teclas de reinicio, y cualquier HUD en DOM. El fin de partida lo gestiona la plataforma.
- Si el juego usa ratón o puntero sobre el canvas, convertir coordenadas con `getBoundingClientRect()` y el factor de escala CSS→canvas, y quitar los listeners en `destroy()`.
- Assets (imágenes, audio): cargarlos dentro de la factory desde `/games/<id>/...`, no a nivel de módulo, y esperar a que estén listos antes de arrancar el loop.

## Player — `<Name>Player.tsx`

Referencia: `app/components/games/asteroides/AsteroidsPlayer.tsx`.

- `'use client'`, prop `{ title: string }`.
- Mismas clases que Asteroides, con JSX propio: `av-player`, `player-hud`, `hud-stat` (`.l`/`.v`), `hud-actions`, `crt`, `crt-screen`, `crt-bottom`, `modal-bd`, `modal`, `input-row`, `toast-saved`, `save-error`. El CSS específico del juego lleva el prefijo `av-<id>`.
- `<canvas width={W} height={H}>` dentro de `crt-screen` (4:3), escalado por CSS al 100 % del ancho. Si el canvas no es 4:3, decidir en la spec cómo encajarlo (letterbox o marco propio) sin romper `crt-screen`.
- Motor creado en `useEffect([])` y destruido en su limpieza (Strict Mode monta dos veces). `onChange: setSnap`.
- HUD React alimentado por el snapshot: Jugador (`name`), Puntuación y los campos propios del juego.
- Botones PAUSA/REANUDAR, FIN y SALIR (`<Link href="/juegos/<id>">`). Teclas `P` y `Escape` alternan la pausa (ignorar repeticiones, editables y `gameover`). Los botones hacen `blur` tras el clic para que Espacio no los pulse.
- Overlay "EN PAUSA" como en Asteroides.
- Aviso "REQUIERE TECLADO" con `useSyncExternalStore` sobre `(pointer: coarse)` sin `(any-pointer: fine)`, si el juego es solo de teclado. Snapshot de servidor: `false`.
- `onGameOver` abre el modal "FIN DEL JUEGO" con la puntuación real y rellena el campo con `loadPlayerName()`.
- Guardado:
  - `normalizePlayerName(name)` → `await insertScore({ gameId: '<id>', playerName, score })` → `savePlayerName(playerName)`.
  - Estados `idle | saving | saved | error`; botón "GUARDANDO…" deshabilitado, "▸ PUNTUACIÓN GUARDADA_" o "NO SE PUDO GUARDAR" con reintento.
  - `savingRef` como cerrojo síncrono contra doble clic.
  - Placeholder "TU NOMBRE", `maxLength` 10.
- JUGAR DE NUEVO → `engine.restart()`; VOLVER AL VAULT → `/juegos`.
- Ningún componente importa `@/app/lib/supabase/*`; solo `@/app/lib/scores` y `@/app/lib/player-name`.

## Play-page — `app/juegos/<id>/jugar/page.tsx`

Referencia: `app/juegos/asteroides/jugar/page.tsx`.

- Export por defecto que devuelve `<Suspense fallback={<PlayerSkeleton />}>` con un componente async interno.
- El componente async hace `getGame('<id>')` (de `@/app/lib/games`) en `try/catch`: en error llama a `unstable_rethrow(e)`, registra y muestra `LoadError` con `retryHref`; si el juego es `null`, `notFound()`; si existe, `<Name>Player title={game.title}/>`.
- Con `cacheComponents` toda lectura de Supabase vive dentro de `<Suspense>`.

## Supabase — alta del juego

- Migración versionada `supabase/migrations/<YYYYMMDDHHMMSS>_add_game_<id>.sql`, con la fecha/hora real en el nombre:

```sql
insert into public.games
  (id, title, short_description, long_description, category, cover, color, sort_order)
values
  ('<id>', '<TÍTULO>', '<short>', '<long>', '<ARCADE|PUZZLE|SHOOTER|VERSUS>', 'cover-<id>', '<color>', <n>);
```

- Se aplica una sola vez con `apply_migration` del MCP de Supabase (proyecto `imvsthhqtrwbffpzriuz`), y el archivo SQL debe ser idéntico a lo aplicado (aparece en `list_migrations`).
- `short_description` y `long_description` describen solo lo que el juego tiene.
- No hay tablas ni columnas nuevas: las puntuaciones usan `public.scores` con `game_id = '<id>'`. `database.types.ts` solo se regenera si el esquema cambia.
- RLS ya está activa con SELECT público en ambas tablas e INSERT público en `scores`. No hace falta tocar políticas.
- Verificación: `execute_sql` → `select id, sort_order from public.games`; tras jugar, `select * from public.scores where game_id = '<id>'` con `user_id` nulo.

## Portada — `.cover-<id>`

- En `app/globals.css`, dentro de `/* ===== Cover art generators (pure CSS) ===== */`, junto a `.cover-asteroides`.
- CSS puro (gradientes, `::before`/`::after`, o SVG inline en un data URI), coherente con el estilo del juego. Nombre idéntico a `games.cover`.
- Reglas específicas del player bajo un bloque comentado y con prefijo `.av-<id>`.

## Lo que ya funciona sin tocar

- `/juegos` y la Home muestran la tarjeta al leer `getGames()`.
- `/juegos/<id>` (ruta `[id]`) muestra detalle, "Partidas", "Mejor global" y top 10; su botón JUGAR AHORA enlaza a `/juegos/<id>/jugar`, por lo que **la play-page es obligatoria**.
- `/salon?juego=<id>` muestra la pestaña y el top 12.

## Lecturas y herramientas obligatorias

- Antes de escribir código de Next: leer lo relevante de `node_modules/next/dist/docs/01-app/` (Next 16 con `cacheComponents`; ver `AGENTS.md`).
- UI nueva (portada, modal, estados): guiada por `/frontend-design` (`CLAUDE.md`).

## Criterios de aceptación reutilizables

- [ ] `npm run lint` y `npm run build` sin errores.
- [ ] `games` contiene la fila del juego, con `cover` = clase CSS existente; aparece en `/juegos`, Home y `/salon` tras recargar, sin reconstruir.
- [ ] El archivo de migración existe y coincide con `list_migrations`.
- [ ] `/juegos/<id>` enlaza a `/juegos/<id>/jugar` y esta se juega con los controles definidos; las teclas de juego no hacen scroll.
- [ ] La puntuación del HUD React coincide con la del canvas en todo momento.
- [ ] PAUSA, `P` y `Escape` congelan el juego y muestran "EN PAUSA"; REANUDAR continúa sin saltos.
- [ ] Al terminar la partida se abre el modal "FIN DEL JUEGO" con la puntuación real; FIN lo abre con la actual; el canvas no muestra overlay propio.
- [ ] GUARDAR inserta una fila en `scores` (`game_id = '<id>'`, puntuación final, nombre normalizado, `user_id` nulo); doble clic crea una sola fila; si falla, "NO SE PUDO GUARDAR" y se puede reintentar.
- [ ] Se puede escribir un espacio en el campo de iniciales sin que el juego reaccione.
- [ ] JUGAR DE NUEVO reinicia a estado inicial.
- [ ] Tras entrar y salir varias veces, una pulsación crea una sola acción (sin listeners ni loops duplicados).
- [ ] Entre 320 y 640 px no hay scroll horizontal (`scrollWidth === innerWidth`) y el canvas mantiene su proporción.
- [ ] `asteroides` y el resto de juegos integrados siguen funcionando igual.
- [ ] `engine.ts` no importa React ni accede a `window`/`document` a nivel de módulo.

## Riesgos comunes

| Riesgo                                                                   | Mitigación                                                                   |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Listeners o rAF sobreviven al desmontar (navegación, Strict Mode)        | `destroy()` cancela rAF y quita listeners; criterio de aceptación específico |
| Flechas/Espacio hacen scroll o pulsan botones con foco                   | `preventDefault` en teclas de juego; `blur` tras clic en botones             |
| El juego atrapa el teclado del modal                                     | Ignorar `input`/`textarea`/editables, pausa y `gameover`                     |
| Salto de `dt` al reanudar                                                | Reiniciar `lastTime`; limitar `dt`                                           |
| `setState` en cada frame                                                 | `onChange` solo si el snapshot cambia                                        |
| Juego en `games` sin play-page → JUGAR AHORA da 404                      | Spec obliga a crear la play-page en el mismo trabajo                         |
| Leer Supabase fuera de `<Suspense>` rompe el build con `cacheComponents` | Lecturas solo en componentes async dentro de `<Suspense>`                    |
| Seguridad del leaderboard (RLS abierta, nombres libres)                  | Riesgo asumido en SPEC 07; la validación va en una spec futura               |
| Canvas no 4:3 dentro de `crt-screen`                                     | Decidir letterbox o marco propio en la spec                                  |
