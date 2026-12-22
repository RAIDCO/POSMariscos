# Supabase

`migrations/` has every change to the cloud database, in order. The steps are in `docs/RUNBOOK-OPERACION.md`, section 5.

- `npm run cloud:look`: what is in the database now
- `npm run cloud:check`: which migrations are missing
- `npm run cloud:push`: apply them
- `npm run cloud:new some_change`: start a new migration

Never put the database password or a secret key in this folder.
