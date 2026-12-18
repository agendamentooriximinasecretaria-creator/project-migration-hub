# Project guidance

## Source of truth and development workflow

- GitHub `main` is the canonical source of application code.
- Before changing anything, inspect the current implementation, callers, tests, and the latest commit.
- Make only the requested or demonstrably necessary changes. Preserve existing workflows, tenant isolation, permissions, and data.
- Implement source-code changes in this repository. Do not use the Lovable editor to modify application code.
- Use Lovable only to inspect the synchronized preview and perform visual or functional homologation. A GitHub commit syncing to Lovable is not the same as publishing production.
- Never rewrite published history, force-push, rebase, amend, or squash commits already pushed.

## Database, migrations, and production data

- The production data plane is the user-connected external Supabase project.
- Do not add or edit `supabase/migrations/` or `drizzle/`, execute DDL, alter RLS policies, triggers, functions, grants, Auth configuration, or production data without explicit user approval.
- Before any approved schema change, reconcile the complete remote migration history with the SQL sources in Git. Do not blindly apply or mark a baseline as applied.
- Preserve existing organizations and all business data. Do not create demonstration tenants or test records in the connected database without approval.
- Never derive roles, tenant identity, or authorization from editable user metadata or request payloads.

## Application architecture and security

- Preserve the imported CAD Visita domain module under `src/cad`; new pages use TanStack file routes and the navigation adapter, not React Router.
- Keep server-controlled user creation authenticated and role-checked.
- Keep `SUPABASE_SERVICE_ROLE_KEY` and all secret credentials in server-only runtime secrets. Never expose them through browser code, `VITE_*` variables, committed files, or logs.
- Do not edit generated files whose headers say they are automatically generated.
- Retain the source offline workflow only on published origins; never register app-shell workers in development or preview.
- Retrieved and cached citizen/case data is sensitive. Do not broaden offline storage, retention, or cross-tenant reuse without an explicit security review.
