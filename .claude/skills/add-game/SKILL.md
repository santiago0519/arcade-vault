---
name: add-game
description: Diseña la spec para añadir un juego jugable a Arcade Vault con su leaderboard en Supabase, portándolo desde references/started-games/ o desde una idea original. Solo escribe la spec; se implementa con /spec-impl.
disable-model-invocation: true
argument-hint: '<carpeta de references/started-games o descripción del juego>'
allowed-tools: Read, Glob, Grep, Write, AskUserQuestion, Bash(ls:*), Bash(date:*), mcp__supabase__list_tables, mcp__supabase__execute_sql
---

# /add-game — Spec para integrar un juego nuevo en Arcade Vault

Produce `specs/NN-juego-<id>.md`: la spec de un juego jugable con motor propio, play-page, alta en Supabase y guardado de puntuaciones en el leaderboard. Sigue el patrón fijado por SPEC 06 (Asteroides) y SPEC 07 (catálogo y leaderboard en Supabase).

**Esta skill solo escribe la spec.** No crea código, no crea migraciones, no escribe en Supabase. La implementación se hace después con `/spec-impl NN-juego-<id>`.

## Session context

- Fecha: !`date +%F`
- Specs existentes: !`ls specs/`
- Juegos de referencia: !`ls references/started-games/`
- Juegos ya integrados: !`ls app/components/games/`

## Referencia obligatoria: la skill /spec

Esta skill **no define por su cuenta cómo se escribe una spec**: sigue el método de `/spec`. Antes de analizar el juego o escribir nada, **lee con Read estos dos archivos** (no ejecutes `/spec`, solo léelos como referencia):

- `.agents/skills/spec/SKILL.md`: método, fases, reglas de guardado y errores comunes.
- `.agents/skills/spec/template.md`: forma y reglas de cada sección de la spec.

Si alguno no existe, avisa al usuario y detente: no improvises el formato.

De ahí se hereda, y tiene prioridad sobre los archivos de apoyo cuando haya conflicto de forma:

- Estructura y orden de secciones: cabecera, Scope (In / Out), Data model, Implementation plan, Acceptance criteria, Decisions, Risks, "What is **not** in this spec".
- Reglas del template: un solo objetivo en una frase; pasos del plan que dejan el sistema funcional y se pueden commitear solos (si un paso pide más de 30–50 líneas, dividirlo; el último paso no es "probar todo"); criterios booleanos y verificables; decisiones con motivo; sin TODOs; sin código largo, solo fragmentos que ilustren estructuras; markdown estándar.
- Reglas de la fase 3 de `/spec` (escribir de golpe si no falta información; sección por sección solo si falta) y su lista de errores comunes (criterios no verificables, pasos fuera de scope, nombres no confirmados, saltarse Decisions).
- Reglas de guardado de la fase 4 (ver más abajo).
- Si el juego no cabe en una frase o toca más de tres áreas, proponer dividirlo en varias specs.

## Archivos de apoyo (léelos antes de escribir)

- [platform-contract.md](platform-contract.md): el patrón de integración (motor, player, play-page, Supabase, portada). Es la fuente de verdad de las partes fijas.
- [porting.md](porting.md): checklist para analizar un `game.js` de referencia y traducirlo.
- [spec-template.md](spec-template.md): plantilla de la spec con placeholders `{{...}}`. Es la plantilla de `/spec` ya particularizada para juegos.

## Command flow

### Phase 0 — Leer la referencia de /spec

1. Lee `.agents/skills/spec/SKILL.md` y `.agents/skills/spec/template.md` (ver sección anterior).
2. Lee `platform-contract.md`, `porting.md` y `spec-template.md`.
3. Lee el archivo de memoria del proyecto (`CLAUDE.md`, y si no existe `AGENTS.md`, `GEMINI.md` o `README.md`) y, siguiendo la fase 1 de `/spec`, **al menos las dos specs más recientes** de `specs/` para copiar su idioma y el texto exacto de estados y títulos de sección. Si hay specs 06 y 07, léelas siempre.

### Phase 1 — Identificar el origen

1. Interpreta `$ARGUMENTS`:
   - Si coincide con una carpeta de `references/started-games/` (por nombre completo o parcial, p. ej. `tetris` → `03-tetris`), lee **todos** sus archivos: `README.md`, `CLAUDE.md`, `index.html`, `*.js`, `*.css`, niveles y lista de assets.
   - Si no, es un juego original descrito por el usuario. No recrees un juego comercial concreto (nombre, personajes, arte, música o niveles); si el usuario pide eso, propón una variante original.
   - Si no hay argumento, pregunta cuál es el juego.
2. Fija el `id` (slug en minúsculas, el que irá en `games.id` y en la ruta). Comprueba que no existe:
   - `app/components/games/<id>/` y `app/juegos/<id>/` (Glob).
   - `select id, sort_order from public.games order by sort_order` con `mcp__supabase__execute_sql` (solo lectura).
3. Calcula el siguiente número de spec `NN` a partir de `specs/`.

### Phase 2 — Analizar la referencia

Si hay código de referencia, recórrelo con la checklist de `porting.md` y construye la tabla **"original → port"** (qué hace el original y cómo se resuelve en la plataforma). Si el juego es original, define en su lugar las mecánicas, la puntuación y el tamaño de canvas.

### Phase 3 — Aclarar con preguntas

Sigue la fase 2 de `/spec`: detecta ambigüedades y pregunta, no asumas. Usa `AskUserQuestion` (máximo 4 preguntas por tanda) solo para decisiones que cambian la spec y que no se resuelven con el contrato; ofrece 2–4 opciones concretas con tu recomendación primero. Para de preguntar cuando puedas responder sin suponer: qué archivos aparecen o cambian, cuál es el primer y el último paso ejecutable, y cómo se verifica que está terminado. Si una respuesta abre otro tema grande (p. ej. multijugador), propón dejarlo en su propia spec. Candidatas:

- Título, categoría (`ARCADE | PUZZLE | SHOOTER | VERSUS`), color (`cyan | magenta | yellow | green`) y `sort_order`.
- Campos del snapshot y del HUD React (puntuación, vidas, nivel, líneas…).
- Estilo visual: original del juego o colores neón de la plataforma.
- Controles (teclado, ratón) y qué hacer en dispositivos táctiles.
- Cómo encajar un canvas que no es 4:3 dentro del marco CRT.
- Sonido y assets: incluir o dejar fuera de alcance.
- Mecánicas del original que se dejan fuera.

No preguntes lo que el contrato ya decide (play-page propia, `insertScore`, modal de la plataforma, migración versionada, etc.). Da una recomendación en la primera opción.

### Phase 4 — Escribir la spec

1. Parte de `spec-template.md` y sustituye **todos** los `{{...}}`. Aplica `platform-contract.md` en Scope, Data model, Implementation plan, Acceptance criteria, Decisions y Risks. Contrasta el resultado con `.agents/skills/spec/template.md` (ya leído en la fase 0): misma estructura, mismas reglas por sección.
2. Cabecera: estado inicial equivalente a `Draft` en el idioma de las specs existentes (`Borrador`; nunca `Aprobado` automático), `Depends on: SPEC 06, SPEC 07`, fecha leída de la session context (nunca inventada), objetivo en una frase.
3. Incluye la tabla "original → port" en el Data model o en Scope.
4. Añade a Risks los riesgos propios del juego (assets, canvas no 4:3, ratón, loops, etc.).
5. En Out of scope lista lo que se dejó fuera, y repítelo en "What is **not** in this spec".
6. Textos de UI y de la spec en español.

### Phase 5 — Guardar y cerrar

Aplica las reglas de la fase 4 de `/spec`:

1. Escribe `specs/NN-juego-<id>.md` directamente, sin pedir permiso ni confirmar el nombre. Solo pregunta si el archivo ya existe.
2. Comprueba que cada spec citada en `Depends on` existe en `specs/`; si no, avísalo en lugar de dejar una referencia rota.
3. Comprueba que no quedan placeholders: busca `{{` en el archivo.
4. Si `specs/.spec-config.yml` no existe, créalo con el contenido por defecto de `/spec` (`AutoCreateBranch: true`, con sus comentarios, tal como aparece en `.agents/skills/spec/SKILL.md`). Si existe, no lo toques.
5. Confirma al usuario: ruta del archivo, que está en `Borrador` y que debe pasarlo a `Aprobado` tras releerlo, id y decisiones tomadas, puntos abiertos, y el siguiente paso `/spec-impl NN-juego-<id>`.
6. **Detente ahí.** No propongas implementar ni escribas código.

## Hard rules

- No escribas la spec sin haber leído antes `.agents/skills/spec/SKILL.md` y `.agents/skills/spec/template.md` en esta ejecución.
- Solo se escribe `specs/NN-juego-<id>.md` (y `specs/.spec-config.yml` si falta). Nada de código, migraciones ni cambios en la base.
- No asumas decisiones que el usuario no confirmó; pregunta en la fase 3.
- Una play-page propia por juego (`app/juegos/<id>/jugar/page.tsx`). No hay ruta genérica de reproducción.
- No tocar `asteroides`, `PlayerSkeleton`, `/juegos/[id]`, `/salon`, `/juegos` ni la Home: ya leen de Supabase.
- Sin tablas nuevas por juego: las puntuaciones van a `public.scores` con `game_id = '<id>'`.
- Solo mecánicas que existen en el original o que el usuario pidió.
- La spec debe exigir leer `node_modules/next/dist/docs/01-app/` y usar `/frontend-design` para la UI (ver `CLAUDE.md`).
- No inventes estadísticas ni datos de ejemplo en el catálogo.

## Arguments

`$ARGUMENTS` = nombre de una carpeta de `references/started-games/` (`03-tetris`, `tetris`) o una descripción libre de un juego original.
