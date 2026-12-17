# Local database structure

Run these commands from the repository root in PowerShell with dependencies installed.

```powershell
npm.cmd run db:migrate:local
npm.cmd run db:structure
Start-Process .\tmp\database-structure.html
```

The first command applies pending migrations to local `dnd_content` and `dnd_players`. The second reads
schema metadata from both local Wrangler D1 bindings and regenerates an offline
report. Re-run it after schema changes. The report excludes application rows and
internal SQLite, Cloudflare and migration tables.

Start at `character`. Follow **Referenced by** to child tables, or click a foreign
key to visit its parent. Expand a table's SQL to inspect constraints, indexes and
triggers. Shared references use edition-qualified IDs checked by the Worker.

## Schema sources

- [Authentication](players/schema.ts) contains the existing Better Auth tables.
- [Characters](players/characters.ts) contains the single-class character model.
- [Compendium](content/schema.ts) stores entries, grants, choices, levels and kits.
- [Migrations](players/migrations) include SQL triggers alongside Drizzle tables.

Create a draft before adding the six original scores. Completing the draft
locks the scores and generation method. Image rows hold metadata only.

## 2024 Champion build

Run `npm run dev`, sign in locally and open Dashboard. The builder starts at
level 4 with Dwarf, Soldier, Fighter, Champion and Alert. Swap the standard
array, choose Soldier increases and select training, languages and equipment.
The level 1–20 reference is available in the Compendium. Level-up and general
feat selection are outside this builder.

The [resolver](../shared/compendium.ts) combines grants with player choices.
The Worker validates choices and writes a single D1 batch, including starting
gear, currency and health. These are mutable snapshots. Reading a sheet never
reissues a kit. Automatic traits, proficiencies, saves, effective abilities,
AC and maximum HP are resolved from content on read. The original Brann
fixture is supported without rewriting its rows. The sheet uses fixed HP gains.

Content is adapted and summarized from the System Reference Document 5.2.1
by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd under
the Creative Commons Attribution 4.0 International License at
https://creativecommons.org/licenses/by/4.0/.

Run `node --test` for the in-memory migration and constraint tests.

## Compendium references

Run `npm run db:migrate:local` and `npm run dev`, then sign in and open
`/dashboard?view=compendium&edition=2024` or change the year to 2014.
Run `npm run db:structure` for the local schema viewer.

The content database separates reference articles from executable builder rules.
Each article has an edition, section, source book and page where available.
Names can recur across editions and publications. The initial import covers
both Player’s Handbooks and selected supplements. Variants count separately.

Rules excerpts and adaptations use Wizards of the Coast’s [System Reference
Documents](https://www.dndbeyond.com/srd) 5.1 and 5.2 under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Text was split into
sections, reformatted and summarized. Additional data sources include
[5e-bits](https://github.com/5e-bits/5e-database) and publication indexes and
mechanical metadata from [5etools](https://github.com/5etools-mirror-3/5etools-src).
For entries outside the SRDs, consult the cited book for full rules.
