# Sistem Pengawakan Pegawai

React + TypeScript + Vite + Tailwind CSS v4 workforce management frontend, maintained in Google Antigravity and configured for standalone Vercel deployment.

## Development Server & Commands

- Install dependencies: `pnpm install --frozen-lockfile` (or `corepack pnpm install --frozen-lockfile`)
- Start local dev server: `pnpm dev` (default port `8443`, configurable via `PORT`)
- TypeScript check: `pnpm typecheck`
- Automated tests: `pnpm test`
- Production build: `pnpm build` (runs `tsc --noEmit && vite build`, outputs to `dist/`)
- Preview production bundle: `pnpm preview`
- Format source: `pnpm format`

Node.js `22.x` and pnpm `10.34.3` are pinned in `.mise.toml` and `package.json`. Synchronize `pnpm-lock.yaml` after any dependency change.

## Architecture Overview (Full-Stack Vercel + Neon)

- `api/index.ts` — Vercel Serverless Function entrypoint dispatching `/api/*` to `server/app.ts`.
- `server/` — Server-only domain routes (`routes/*.ts`), auth/RBAC/CSRF/security helpers (`lib/`), and lookup utilities. Never import `server/` or `db/` inside `src/` client bundles.
- `db/` — Drizzle ORM schema (`schema.ts`), Neon pooled/direct client (`index.ts`), versioned SQL migrations (`migrations/`), and programmatic migration/role seeder (`migrate.ts`).
- `scripts/` — CLI utilities (`bootstrap-admin.ts`, idempotent `seed-sotk.ts`, isolated `seed-test-fixtures.ts`, and `verify-api-db.ts`).
- `src/` — Frontend SPA (`services/api.ts` + `services/auth.ts` backed by server cookies + CSRF; zero bundled mock employee PII in `dist/`).
- `tsconfig.server.json` — TypeScript strict validation for `api/`, `db/`, `server/`, and `scripts/` (executed alongside client checks via `pnpm typecheck`).

## Project Structure

- `src/main.tsx` — React entrypoint; imports `src/styles/digisisto-design-system.css` once and mounts `src/App.tsx`.
- `src/App.tsx` — Lightweight `RouterProvider` shell only; never place page JSX or business logic here.
- `src/styles/` — Centralized single-source-of-truth stylesheet (`digisisto-design-system.css` containing Poppins font import, Tailwind CSS v4 `@theme` design tokens, global shell, shared `.ds-*`/`.ui-*` component classes, and responsive rules).
- `src/components/ui/` — Shared primitives (`Badge`/`StatusBadge`, `Button`/`PrimaryButton`/`SecondaryButton`, `Card`, `DataTable`, `EmptyState`, `FormField`, `Icon`, `IconButton`, `Input`, `LoadingState`, `Modal`, `Pagination`, `SearchInput`, `Select`, `Toast`).
- `src/components/layout/` — Shared shell (`AppLayout`, `AppHeader`/`TopNavigation`, `PageHeader`, `AppFooter`).
- `src/components/shared/` — Domain-shared UI (`AssignmentTimeline`, `Breadcrumb`, `ConfirmationDialog`, `FilterBar`/`FilterToolbar`, `PageContainer`, `SectionHeader`, `StatCard`, `TabStrip`, `WorkforceDialogs`).
- `src/pages/` — Route-level page components only.
- `src/features/` — Domain-specific hooks and feature views (`auth`, `employees`, `external-positions`, `formations`, `excel-import`, `overview`).
- `src/context/` & `src/hooks/` — Cross-page state (`AuthContext`, `WorkforceContext`, `useWorkforceState`).
- `src/routes/` — Centralized React Router data routes (`config.tsx`, `index.tsx`).
- `src/constants/` — Navigation metadata (`navigation.ts`) and shared appearance classes (`appearance.ts`).
- `src/services/` — Persistence and auth/API boundary (`storage.ts`, `auth.ts`).
- `src/data/mock/` — Mock workforce datasets (`workforce.ts`).
- `src/types/` — Shared TypeScript types (`auth.ts`, `workforce.ts`).
- `src/utils/` — Pure calculation and export helpers (`workforce.ts`, `csv.ts`).
- `index.html` — Standalone Vite HTML shell.
- `vite.config.ts` — Standalone Vite configuration with `@/` alias for `src/`.
- `vercel.json` — Vercel Vite preset and SPA rewrite config (`/(.*) -> /index.html`).

## Permanent AI Development Rules

Every future task MUST follow these 15 rules:

1. **Read existing code before writing new code.** Inspect the relevant files, hooks, types, and styles before editing.
2. **Reuse existing components before creating new components.** Check `src/components/ui/` and `src/components/shared/` first. Ensure `className` props extend rather than accidentally replace base styles.
3. **Reuse centralized design tokens.** Use semantic tokens and `.ds-*` / `.ui-*` component classes from `src/styles/digisisto-design-system.css` (`bg-primary`, `text-text-secondary`, `border-border`, `bg-surface`, etc.) instead of hardcoded hex colors or inline font declarations.
4. **Never duplicate global CSS.** `src/styles/digisisto-design-system.css` is the single global CSS entrypoint imported once in `src/main.tsx`. Put global element rules inside `@layer base` and shared component classes inside `@layer components` in that file only; never create page-specific stylesheets or CSS modules.
5. **Never create a separate design system for a new page.** Preserve Poppins (`font-sans`), the compact typography scale, and the `800px` `md` breakpoint.
6. **Always reuse the shared application layout.** All routes render inside `src/components/layout/AppLayout.tsx`. Never duplicate headers, footers, navigation, or providers.
7. **Register new routes centrally.** Add route definitions in `src/routes/config.tsx` and navigation metadata in `src/constants/navigation.ts`. Use React Router data routing only.
8. **Separate business logic from presentation.** Keep state, filtering, persistence, and domain calculations in `src/hooks/`, `src/features/*/use*.ts`, `src/services/`, and `src/utils/`.
9. **Keep `App.tsx` lightweight.** `App.tsx` must only mount `RouterProvider`.
10. **Never rewrite the entire application unnecessarily.** Make targeted, reviewable changes.
11. **Never modify unrelated files.** Keep diffs focused on the task scope.
12. **Preserve existing functionality.** Keep Indonesian UI labels, existing localStorage keys (`pengawakan-positions`, `pengawakan-imports`, `pengawakan-sheet-v1`), and payload formats intact unless an explicit migration is approved.
13. **Validate changes with TypeScript checking and production builds.** Always run `pnpm typecheck`, `pnpm test`, and `pnpm build` after code changes.
14. **Document significant architectural decisions.** Update `README.md` and `AGENTS.md` when adding patterns, boundaries, or conventions.
15. **Request approval before destructive changes or major architectural decisions.** Never implement a new backend, authentication system, external API, or delete/migrate persistent data structures without explicit user approval.

## Extension Guides

### Adding a New Page
1. Create `<Domain>Page.tsx` in `src/pages/` reusing existing UI/shared components.
2. Add domain hooks and subcomponents in `src/features/<domain>/`.
3. Add types in `src/types/`, constants in `src/constants/`, and mock data in `src/data/mock/` if needed.
4. Register the route under `AppLayout` children in `src/routes/config.tsx`.
5. Add navigation entry (`navItems`), title (`titles`), and subtitle (`subtitles`) in `src/constants/navigation.ts`.
6. Add tests in `tests/architecture.test.cjs` and run `pnpm typecheck && pnpm test && pnpm build`.

### Adding a Reusable Component
1. Verify no existing component in `src/components/ui/` or `src/components/shared/` already covers the use case.
2. Place generic primitives in `src/components/ui/` and domain-coupled shared blocks in `src/components/shared/`.
3. Accept and forward `className` so callers extend base classes cleanly, support native accessibility attributes (`aria-*`, disabled/focus states), and style using tokens and classes from `src/styles/digisisto-design-system.css`.

### Adding a Service
1. Place storage or HTTP/API adapters in `src/services/`.
2. Never access `localStorage` or `fetch` directly inside UI components; call service functions from hooks in `src/hooks/` or `src/features/*/`.
3. Preserve `STORAGE_KEYS` compatibility boundaries (`pengawakan-positions`, `pengawakan-imports`, `pengawakan-sheet-v1`).

### Adding a Feature
1. Group feature UI and its state hook under `src/features/<feature-name>/`.
2. Keep local view state inside the feature hook; promote state to `useWorkforceState` / `WorkforceContext` only when shared across pages.
3. Validate with `pnpm typecheck`, `pnpm test`, and `pnpm build`.
