# Project: op archive (monorepo)

## Layout

- `apps/web` — Vite + React website (overpowered.tv)
- `apps/native` — Expo / React Native app for iOS, Android, Android TV, Apple TV (react-native-tvos)
- `packages/core` — shared TypeScript used by both apps:
  - `@op/core`: API types and client, query definitions, helpers, chat replay engine and emote parsing,
    YouTube part math, resume positions and tracker, chat settings, device sync
  - `@op/core/react`: `ArchiveProvider`, data hooks (`useVods`, `useTenant`, ...), `usePrefetch`, `useChatReplay`

Anything that doesn't draw UI belongs in `packages/core`. The apps keep only rendering and
platform glue (DOM scrolling, video players, storage adapters). Don't duplicate logic between apps.

## Do

- Use ESM import syntax (`import x from 'y'`), never require()
- Use TypeScript — all new files are .ts/.tsx
- Static imports are always placed at the very top.
- Keep storage keys and formats in sync with `packages/core/src/sync` (web and native share them).

## Don't

- Don't install new dependencies without asking
- Don't use dynamic imports unless it is a circular dependency.
- Don't use DOM or React Native APIs inside `packages/core`.

## After every file edit

- Run `npm run typecheck` (all workspaces)
- Run `npm run lint` to see any eslint issues
- Run `npm test` when touching `packages/core`
- Do not move on to the next task until all pass
