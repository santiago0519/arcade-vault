# SPEC {{NN}} — Juego real de {{TÍTULO}}

> **Status:** Borrador
> **Depends on:** SPEC 06, SPEC 07
> **Date:** {{YYYY-MM-DD}}
> **Objective:** {{Portar/crear el juego `<id>` y jugarlo de verdad en `/juegos/<id>/jugar`, como entrada del catálogo en Supabase, con HUD, pausa, fin de partida y guardado de puntuación en el leaderboard.}}

---

## Por qué existe esta spec

{{Qué es el juego, de dónde viene (`references/started-games/<carpeta>/` o idea original) y qué lo hace jugable hoy o no. Resumen del original: archivos, tamaño, mecánicas.}}

Esta spec aplica el patrón fijado por SPEC 06 (motor en TypeScript sin React, Client Component, play-page propia) y SPEC 07 (catálogo y leaderboard en Supabase) a un juego nuevo.

---

## Scope

**In:**

- Migración SQL versionada `supabase/migrations/<YYYYMMDDHHMMSS>_add_game_{{id}}.sql` con un `insert into public.games` (`id: "{{id}}"`, `title: "{{TÍTULO}}"`, `category: "{{CAT}}"`, `color: "{{color}}"`, `cover: "cover-{{id}}"`, `sort_order: {{n}}`, descripciones en español con solo mecánicas reales). Se aplica con `apply_migration` del MCP (proyecto `imvsthhqtrwbffpzriuz`).
- Portada CSS `cover-{{id}}` en `app/globals.css`, junto a `cover-asteroides`: {{descripción visual}}.
- Motor en `app/components/games/{{id}}/engine.ts`, sin React ni globales de módulo:
  - {{Entidades, física, constantes y puntuación exactas del original.}}
  - {{Estilo visual: original / neón.}}
  - {{HUD del canvas que se conserva.}}
  - **Se elimina** {{overlay de game over, reinicio propio, HUD en DOM, pausa propia…}}: el fin de partida lo gestiona la plataforma.
  - API de control: pausar, reanudar, alternar pausa, reiniciar, terminar y destruir.
  - Listeners registrados al crear el motor y eliminados en `destroy()`.
- Client Component `app/components/games/{{id}}/{{Name}}Player.tsx`:
  - Mismas clases que `AsteroidsPlayer` (`av-player`, `player-hud`, `hud-stat`, `hud-actions`, `crt`, `crt-screen`, `crt-bottom`, `modal-bd`, `modal`, `input-row`, `toast-saved`, `save-error`) con CSS propio bajo `.av-{{id}}`.
  - `<canvas width={{{W}}} height={{{H}}}>` dentro de `crt-screen`; {{encaje 4:3 / letterbox}}.
  - HUD React con Jugador, Puntuación{{, campos propios}}, alimentado por `onChange`.
  - Botones PAUSA/REANUDAR, FIN y SALIR (a `/juegos/{{id}}`). Teclas `P` y `Escape` alternan la pausa. Overlay "EN PAUSA".
  - Modal "FIN DEL JUEGO": GUARDAR PUNTUACIÓN con `insertScore({ gameId: "{{id}}", playerName, score })` y estados GUARDANDO… / GUARDADA / NO SE PUDO GUARDAR con reintento; precarga y guardado del nombre con `av_player_name`; JUGAR DE NUEVO reinicia el motor; VOLVER AL VAULT lleva a `/juegos`.
  - {{Aviso "REQUIERE TECLADO" si el juego es solo de teclado.}}
- Play-page propia `app/juegos/{{id}}/jugar/page.tsx`: `<Suspense fallback={<PlayerSkeleton />}>`, `getGame("{{id}}")`, `LoadError`, `notFound()`.
- Diseño de UI guiado por el skill `/frontend-design`, según `CLAUDE.md`.

**Out of scope (para futuras specs):**

- Cambios en `asteroides`, `PlayerSkeleton`, `/juegos`, `/juegos/[id]`, `/salon` o la Home.
- Tablas o columnas nuevas, cambios de RLS y validación o seguridad del leaderboard.
- {{Controles táctiles / sonido / assets / mecánicas del original que se dejan fuera.}}
- Tests automatizados (el proyecto no tiene test runner).

---

## Data model

### Migración

```sql
insert into public.games
  (id, title, short_description, long_description, category, cover, color, sort_order)
values
  ('{{id}}', '{{TÍTULO}}', '{{short}}', '{{long}}', '{{CAT}}', 'cover-{{id}}', '{{color}}', {{n}});
```

Sin tablas nuevas: las puntuaciones usan `public.scores` con `game_id = '{{id}}'` y `user_id` nulo. `database.types.ts` no cambia.

### Original → port

| Original (`{{archivo}}`) | Port  |
| ------------------------ | ----- |
| {{…}}                    | {{…}} |

### API del motor

```ts
// app/components/games/{{id}}/engine.ts — sin "use client", sin imports de React
export const {{ID}}_WIDTH = {{W}};
export const {{ID}}_HEIGHT = {{H}};

export type {{Name}}State = {{'playing' | 'gameover' …}};

export interface {{Name}}Snapshot {
  score: number;
  state: {{Name}}State;
  paused: boolean;
  {{campos propios}}
}

export interface {{Name}}EngineOptions {
  canvas: HTMLCanvasElement;
  onChange: (snapshot: {{Name}}Snapshot) => void; // solo cuando cambia algún campo
  onGameOver: (finalScore: number) => void;       // una vez por partida
}

export interface {{Name}}Engine {
  pause(): void;
  resume(): void;
  togglePause(): void;
  restart(): void;
  end(): void;     // fuerza game over y llama a onGameOver
  destroy(): void; // cancela el rAF y quita los listeners
}

export function create{{Name}}Engine(opts: {{Name}}EngineOptions): {{Name}}Engine;
```

### Rutas

| Pantalla                | Ruta                                  | Cambio                                                           |
| ----------------------- | ------------------------------------- | ---------------------------------------------------------------- |
| Reproductor             | `/juegos/{{id}}/jugar`                | Nueva; página propia con `{{Name}}Player`                        |
| Detalle                 | `/juegos/{{id}}`                      | Sin archivo nuevo: la sirve `[id]` al existir la fila en `games` |
| Biblioteca, Home, Salón | `/juegos`, `/`, `/salon?juego={{id}}` | Sin código nuevo: leen `games` y `scores`                        |

Convenciones:

- Todo el código del juego vive en `app/components/games/{{id}}/`. Solo `{{Name}}Player.tsx` lleva `"use client"`.
- El motor se crea en un `useEffect` y se destruye en su limpieza; nunca a nivel de módulo.
- El motor ignora el teclado en `input`/`textarea`/editables, en pausa y en `gameover`; hace `preventDefault()` en {{teclas de juego}}.
- `onChange` no se dispara cada frame: compara con el último snapshot emitido.
- Ningún componente importa `@/app/lib/supabase/*`; solo `@/app/lib/games`, `@/app/lib/scores` y `@/app/lib/player-name`.
- Textos de la UI en español; los del canvas se conservan como en el original.

---

## Implementation plan

Antes de empezar, leer en `node_modules/next/dist/docs/app/guides/` las guías `server-and-client-boundary.md`, `keeping-pages-static.md` y `migrating-to-cache-components.md` (Next 16 con `cacheComponents`).

1. Escribir la migración `add_game_{{id}}` y aplicarla con `apply_migration`; añadir `.cover-{{id}}` en `app/globals.css`. Prueba manual: `execute_sql` devuelve la fila; `list_migrations` la incluye; `/juegos`, `/` y `/salon` muestran el juego; `/juegos/{{id}}` abre el detalle con Partidas `0`, Mejor global `—`.
2. Crear `engine.ts` portando {{original}} con la API de `create{{Name}}Engine`. Prueba manual: `npm run build` compila sin errores de tipos.
3. Crear `{{Name}}Player.tsx` con el canvas en el marco CRT y `app/juegos/{{id}}/jugar/page.tsx`. Prueba manual: se juega con {{controles}}, la página no hace scroll al pulsarlos y el HUD del canvas se ve.
4. Conectar el HUD React a `onChange`. Prueba manual: los valores de la barra coinciden con los del canvas.
5. Botones PAUSA/REANUDAR y FIN, teclas `P`/`Escape`, overlay "EN PAUSA". Prueba manual: en pausa nada se mueve; al reanudar no hay salto.
6. Modal "FIN DEL JUEGO" con `onGameOver`, guardado con `insertScore`, estados guardando/guardado/error, JUGAR DE NUEVO y VOLVER AL VAULT. Prueba manual: guardar crea una fila en `scores` (`execute_sql`) con `user_id` nulo; con la red cortada aparece "NO SE PUDO GUARDAR" y reintentar funciona; `/salon?juego={{id}}` y el detalle muestran la puntuación al recargar.
7. {{Aviso de teclado y}} escalado del canvas en móvil. Prueba manual: entre 320 y 640 px no hay scroll horizontal.
8. Comprobar limpieza al navegar (entrar y salir varias veces), ejecutar `npm run lint` y `npm run build`, y revisar que `asteroides` sigue igual.

---

## Acceptance criteria

- [ ] `npm run lint` y `npm run build` terminan sin errores.
- [ ] Existe `supabase/migrations/<timestamp>_add_game_{{id}}.sql`, idéntico al aplicado (aparece en `list_migrations`).
- [ ] `public.games` contiene la fila `{{id}}` con `title`, `category`, `color`, `cover` y `sort_order` de esta spec.
- [ ] El juego aparece en `/`, `/juegos` y `/salon` con la portada `cover-{{id}}`, y su detalle `/juegos/{{id}}` enlaza a `/juegos/{{id}}/jugar`.
- [ ] En `/juegos/{{id}}/jugar` {{criterios de jugabilidad: controles, mecánicas, puntuación exacta}}.
- [ ] Pulsar las teclas de juego durante la partida no hace scroll de la página.
- [ ] Puntuación{{ y campos propios}} de la barra React coinciden con el HUD del canvas en todo momento.
- [ ] PAUSA, `P` y `Escape` congelan el juego y muestran "EN PAUSA"; REANUDAR continúa sin saltos.
- [ ] Al terminar la partida se abre el modal "FIN DEL JUEGO" con la puntuación real y el canvas no muestra overlay de reinicio.
- [ ] FIN abre el mismo modal con la puntuación actual y el juego se detiene.
- [ ] GUARDAR PUNTUACIÓN inserta en `scores` una fila con `game_id = '{{id}}'`, la puntuación final, el nombre normalizado y `user_id` nulo.
- [ ] Mientras se guarda, el botón muestra "GUARDANDO…" y está deshabilitado; un doble clic crea una sola fila.
- [ ] Si el insert falla aparece "NO SE PUDO GUARDAR" y se puede reintentar.
- [ ] En el campo de iniciales se puede escribir un espacio sin que el juego reaccione.
- [ ] JUGAR DE NUEVO reinicia {{estado inicial}}.
- [ ] Tras salir y volver a entrar varias veces, una pulsación crea una sola acción (sin listeners ni loops duplicados).
- [ ] {{Con emulación táctil se ve "REQUIERE TECLADO".}}
- [ ] Entre 320 y 640 px no hay scroll horizontal y el canvas mantiene su proporción.
- [ ] `asteroides` y los demás juegos integrados no tienen cambios de comportamiento.
- [ ] `engine.ts` no importa React ni accede a `window`/`document` a nivel de módulo.

---

## Decisions

- **Sí:** play-page propia `app/juegos/{{id}}/jugar/page.tsx`. Patrón de SPEC 06.
- **Sí:** portar el motor a TypeScript. Permite pausar, leer la puntuación y limpiar listeners al desmontar.
- **No:** iframe ni `next/script` con el código original. Sus globales y listeners se duplicarían al navegar.
- **Sí:** migración versionada con `insert into public.games` aplicada con el MCP. Deja historial en git.
- **No:** tablas o columnas nuevas por juego. `scores` ya sirve a todos.
- **Sí:** fin de partida en el modal de la plataforma y guardado con `insertScore`. Patrón de SPEC 07.
- **No:** overlay de game over ni reinicio propio del original.
- **Sí:** `onChange` solo cuando cambia el snapshot. Evita 60 renders por segundo.
- {{Decisiones propias del juego: estilo visual, controles, encaje del canvas, assets, sonido… con su motivo.}}

---

## Risks

| Riesgo                                                                                | Mitigación                                                                                                                  |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Listeners o `requestAnimationFrame` sobreviven al desmontar (navegación, Strict Mode) | `destroy()` cancela el rAF y quita los listeners; el `useEffect` lo llama en la limpieza. Criterio de aceptación específico |
| Teclas de juego hacen scroll o activan botones con foco                               | `preventDefault()` mientras se juega; `blur` tras clic en los botones                                                       |
| El juego atrapa el teclado del modal                                                  | El motor ignora `input`/`textarea`/editables, pausa y `gameover`                                                            |
| Salto de `dt` al reanudar                                                             | Reiniciar `lastTime` al reanudar; limitar `dt`                                                                              |
| `setState` en cada frame                                                              | `onChange` solo emite si el snapshot cambia                                                                                 |
| La fila en `games` existe pero la play-page no, y JUGAR AHORA da 404                  | Se crean en la misma spec; el paso 3 lo comprueba                                                                           |
| Leer Supabase fuera de `<Suspense>` rompe el build con `cacheComponents`              | La play-page lee en un componente async dentro de `<Suspense>`                                                              |
| Cualquiera puede insertar puntuaciones falsas con la publishable key                  | Riesgo asumido en SPEC 07; la validación va en una spec de seguridad                                                        |
| {{Riesgos propios: assets, canvas no 4:3, ratón, temporizadores…}}                    | {{…}}                                                                                                                       |

---

## What is **not** in this spec

- Cambios en `asteroides` o en las pantallas de catálogo, detalle y salón.
- Tablas nuevas, RLS estricta o seguridad del leaderboard.
- {{Lo que se dejó fuera: controles táctiles, sonido, mecánicas del original…}}
- Tests automatizados.

Cada uno de estos puntos, si se aborda, va en su propia spec.
