# Why this edition exists

## Symptoms reported on Windows

- `prisma/schema.prisma` gave `P1012` and dozens of `This line is not a valid definition within a generator` errors.
- The generated Prisma client was absent, resulting in `@prisma/client did not initialize yet` and `@prisma/client does not provide an export named Sex`.
- `docker` was not installed, so the PostgreSQL container could not start.

## Changes in this corrected SQLite edition

1. Rewrote every Prisma generator, datasource, enum, and model block into valid multiline Prisma schema syntax.
2. Switched the Prisma provider from `postgresql` to `sqlite`, keeping all 18 models and relation definitions.
3. Replaced the PostgreSQL migration with a SQLite migration (`prisma/migrations/20261109000000_init/migration.sql`).
4. Changed `DATABASE_URL` in `.env.example` to `file:./avigen.db` (resolved relative to `prisma/schema.prisma`).
5. Removed the PostgreSQL Docker Compose setup.
6. Updated the root `setup` script to validate the schema first, then generate client, migrate, and load the source-derived pedigree records.
7. Added SQLite-specific Windows instructions and Git ignore rules for local database files.

## Verification performed for this edition

- Applied the checked-in SQL migration with SQLite's actual database engine (Python sqlite3) with foreign keys enabled: 18 tables created.
- Inserted all 95 source-derived pedigree identities and linked 88 parent records into a temporary SQLite database: `PRAGMA foreign_key_check` had no errors.
- Parsed all 37 `.ts`/`.tsx` files using TypeScript's source parser: no syntax errors.
- Checked the Prisma schema formatting and presence of expected models, enums, migration files, and setup scripts.

**Not yet verified in this environment:** installing npm dependencies, successful Prisma CLI validation/client generation, complete TypeScript type-check, and starting both services together. These require dependencies that could not be fetched here. Run `npm run setup`, `npm run check`, and `npm run test` on your Windows machine and report any error verbatim.

No existing local bird database was migrated: your earlier log shows setup stopped before it could create one. The new SQLite file is created by `npm run setup`.
