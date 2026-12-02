# AV Intelligence — React / Glisse migration

## Safety boundary
The existing production application remains the source of truth while the React implementation is built and verified. This migration preview is isolated under `migration/`; it does not replace the current `index.html`, `app.js`, `app.css`, Supabase configuration, schema, or Edge Functions.

## Phase 1 — UI foundation
- Add React 19, Vite, and Glisse.
- Establish the Persian RTL shell, typography, dark cobalt palette, sidebar, toolbar, search, topic filters, and glass surfaces.
- Build output is isolated to `dist/`; it is not wired to the current GitHub Pages deployment yet.

## Phase 2 — data and authentication
- Port the existing Supabase client initialization and auth/session lifecycle.
- Preserve the current profiles role model (admin, instructor, learner), row-level security assumptions, password recovery, and invitation flow.
- Never expose service-role credentials in browser code.

## Phase 3 — feature parity
- Port articles, article authoring/review/publishing, dashboards, documents, profile settings, and admin user management.
- Preserve the current database schema and content. No destructive database migration is part of this UI migration.

## Phase 4 — verification and cutover
- Verify sign-in, password recovery, invite acceptance, admin permissions, article CRUD/status transitions, dashboard visibility, document downloads, RTL, keyboard access, responsive layouts, and browser console/network errors.
- Only after parity checks pass should GitHub Pages be switched to the React build. Keep the legacy implementation available for rollback until the new deployment is confirmed.

## Glisse implementation notes
- Use Glisse components for controls and navigation before hand-rolling equivalents.
- Glass surfaces need meaningful backdrops; do not put every content block behind blur.
- Use the documented value callbacks (`onValueChange`, `onCheckedChange`, `onOpenChange`).
- Keep article reading surfaces mostly opaque for readability.
- Set `dir="rtl"`; Glisse follows writing direction.
