# Local database structure

Run these commands from the repository root in PowerShell with dependencies installed.

```powershell
npm.cmd run db:migrate:local
npm.cmd run db:structure
Start-Process .\tmp\database-structure.html
```

The first command applies pending migrations to local `dnd_players`. The second reads
schema metadata from both local Wrangler D1 bindings and regenerates an offline
report. Re-run it after schema changes. The report excludes application rows and
internal SQLite, Cloudflare and migration tables.

Start at `character`. Follow **Referenced by** to child tables, or click a foreign
key to visit its parent. Expand a table's SQL to inspect constraints, indexes and
triggers. Shared content references are IDs that require Worker validation when
the content catalog is implemented.

## Schema sources

- [Authentication](players/schema.ts) contains the existing Better Auth tables.
- [Characters](players/characters.ts) contains the single-class character model.
- [Migrations](players/migrations) include SQL triggers alongside Drizzle tables.

Create a draft before adding the six original scores. Completing the draft
locks the scores and generation method. Current modifiers, bonuses and passive
values are derived by the future rules layer. Image rows hold storage metadata.
The upload path, shared catalog and ability improvement model are still pending.

Run `node --test` for the in-memory migration and constraint tests.
