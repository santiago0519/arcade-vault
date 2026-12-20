# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Arcade Vault: an online platform to play retro games and compete for the highest score. Playable canvas games include `asteroides`, `tetris`, `arkanoid` and `snake`, and there may be more: when you need the list of implemented games, look it up in `references/implemented-games.md`. The catalog and leaderboards live in Supabase. UI text, specs and code comments are in Spanish.

## Workflow: spec-driven development

Features start as a spec in `specs/NN-slug.md`, written in Spanish, and are then implemented from it. Before changing a feature, read its spec: the "Decisions" section explains why things are the way they are.

These project skills are started by the user (`disable-model-invocation`):

- `/spec`: designs a new spec. From `Klerith/fernando-skills`, stored in `.agents/skills/` and pinned in `skills-lock.json`; don't edit it by hand.
- `/spec-impl NN-slug`: implements an approved spec. Same source. Creates the `spec-NN-slug` branch automatically (`specs/.spec-config.yml`).
- `/add-game <reference folder or description>`: our own skill, in `.claude/skills/add-game/`. Writes the spec for a new game, which is then built with `/spec-impl`. It writes no code.

Spec status goes `Borrador` → `Aprobado` → `Implementado`. The user approves specs.

## Next.js version caveat

This uses Next.js 16.5.3 with React 19.3, which differs from older Next.js conventions. Per `AGENTS.md`, read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code, and heed deprecation notices. `next dev` writes the blocks in `AGENTS.md`; commit them rather than removing them.

## Architecture

App Router, import alias `@/*` → repo root.

- `cacheComponents` and `partialPrefetching` are on: anything that reads `params`, `searchParams`, cookies or Supabase must run in an async component inside `<Suspense>` with a skeleton fallback.
- In server components that catch data errors, call `unstable_rethrow(error)` first, then render `LoadError`.
- Tailwind CSS v4 runs through a Turbopack rule in `next.config.ts`, not PostCSS.

### Routes

- `/`: landing page
- `/juegos`: library
- `/juegos/[id]`: game detail with top 10
- `/juegos/<id>/jugar`: one static play page per game; there is no generic play route
- `/salon?juego=<id>`: hall of fame, top 12
- `/acerca-de`: about page and contact form, which posts to `/api/contact` (Resend; validation in `app/lib/contact.ts`)
- `/acceso`: login form, visual only. There is no real authentication yet.

### Data (Supabase)

- `app/lib/games.ts`: server-only reads (catalog, stats, leaderboard), fresh on every request.
- `app/lib/scores.ts`: client-only score insert. Player names are normalized and remembered in `localStorage` by `app/lib/player-name.ts`.
- Components use those modules, never `app/lib/supabase/*` directly.
- Tables: `public.games` and `public.scores`. RLS allows public SELECT on both and public INSERT on `scores` only. `scores.user_id` stays null until auth exists.
- Schema and catalog changes are versioned in `supabase/migrations/` and applied with the Supabase MCP server (`.mcp.json`); the file must match what was applied. Regenerate `app/lib/supabase/database.types.ts` if the schema changes.
- `app/data/games.ts` holds only types and categories, not the catalog. `app/data/home.ts` is static landing content, including made-up activity and top players.

### Games

Each game has a React-free engine (`app/components/games/<id>/engine.ts`) mounted by a Client Component (`<Name>Player.tsx`) that provides the HUD, pause, game-over modal and score saving. The full contract is in `.claude/skills/add-game/platform-contract.md`; read it before touching or adding a game. A new game also needs a `games` row (migration), a `.cover-<id>` class in `app/globals.css` and its play page. Assets go in `public/games/<id>/`.

### Environment

Copy `.env.example` to `.env.local`. The app needs `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; the contact form needs `RESEND_API_KEY` and `CONTACT_TO_EMAIL` (`CONTACT_FROM_EMAIL` is optional).

## Formatting hook

After every Write/Edit, `.claude/hooks/format-and-lint.mjs` removes blank lines from code, JSON and CSS files, then runs Prettier and `eslint --fix`. Files may therefore differ from what you wrote: that is expected, so don't put the blank lines back. The hook never blocks; its errors only go to stderr.

## References

`references/` holds the original prototypes (`templates/`, `started-games/`, `source-assets/`). It is read-only source material, excluded from lint and formatting. The `CLAUDE.md` files inside it describe those prototypes, not this app.

## Styles

Usa siempre /frontend-design para diseñar la interfaz de usuario.

The theme (neon colors, pixel and mono fonts) is defined as tokens in `app/globals.css`, along with most component styles as plain classes (`av-*`, `btn`, `crt`, `modal`…). Reuse those tokens and classes before adding new ones. Pages must not scroll horizontally between 320 and 640 px.
