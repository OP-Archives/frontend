# Project: op archive (monorepo)

## Layout

- `apps/web` — Vite + React website (overpowered.tv)
- `apps/native` — Expo / React Native app for iOS, Android, Android TV, Apple TV (react-native-tvos)
- `packages/core` — shared, platform-agnostic TypeScript: API types, API client, helpers, device sync

Put anything that doesn't touch the DOM or React Native in `packages/core`, so both apps share it.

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
