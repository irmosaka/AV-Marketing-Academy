# AV Intelligence — React / Glisse migration

## Delivered in this branch
- React 19 + Vite + Glisse 1.0.2 with Persian RTL interface and responsive dark cobalt design.
- Supabase browser client using the existing public publishable key; no service-role key is exposed.
- Existing authentication flow: password login, persistent session, password recovery and password update.
- Existing profiles role model: admin, instructor, learner.
- Knowledge base: article list, search/category filters, Markdown/GFM reader, create/edit draft, submit for review and admin publish.
- Business dashboards: published dashboards, restricted visibility, admin dashboard creation.
- Document center: upload to existing storage bucket and signed-link download.
- Admin user management through the existing protected admin-users Edge Function: list, invite and role updates.
- GitHub Actions build validation and a Pages deployment workflow.

## Data and security boundaries
- No database schema changes or destructive data operations.
- Existing articles, users, profiles, dashboards, documents, storage buckets and Edge Functions remain in place.
- Browser uses only the public Supabase key. Admin actions continue through the server-side Edge Function.
- Existing production root files are retained as rollback source until the React deployment is confirmed.

## Release
- The React build is emitted to dist/ with the GitHub Pages base path /AV-Marketing-Academy/.
- Deployment is automated from main after merge. The legacy root implementation remains in the repository for rollback.
