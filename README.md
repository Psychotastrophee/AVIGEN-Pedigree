# AVIGEN — Avian Genetics & Pedigree Platform

**Complete source-code project** for a React + TypeScript website, Express + TypeScript REST API, SQLite/Prisma database, pedigree explorer, public review workflow, genetics calculator and private breeder workspace.

The design follows the attached `data/sources/reference_design.html`: off-white canvas, black typography, tangerine accents, oatmeal cards, and tabbed folder-inspired panels.

> **Development transparency:** This SQLite edition fixes the malformed Prisma schema from the earlier archive, replaces the PostgreSQL baseline with a valid SQLite migration, and removes the Docker dependency. The SQL migration was executed against SQLite with foreign-key checks. Full npm installation, Prisma client generation, and a live browser/API integration test could not be performed in this packaging environment; complete these steps on your machine before deployment.

## 1. Requirements

- Node.js **20.19+** (Node 22 LTS recommended) and npm 10+
- **No Docker, PostgreSQL, or separate SQLite server required**
- About 1 GB free for node modules, local SQLite file, and build artifacts
- A recent browser (Chrome, Firefox, or Edge)

## 2. Run locally (Windows PowerShell)

```powershell
# 1. Extract the ZIP and open terminal in the avigen-project folder
cd path\to\avigen-project

# 2. Environment settings
Copy-Item .env.example .env

# 3. Install workspace dependencies
npm install

# 4. Generate Prisma Client, create prisma/avigen.db and seed the PDF records
# Nothing else needs to be installed or started to serve the database.
npm run setup

# 5. Create a separate administrator account.
# First edit ADMIN_EMAIL and ADMIN_PASSWORD in .env (use a strong unique secret).
npm run admin:create

# 6. Run frontend and API together
npm run dev
```

Open:

- **Frontend**: http://localhost:5173
- **API**: http://localhost:4000/api/health
- **Public registration**: http://localhost:5173/register
- **Staff login (never linked publicly)**: http://localhost:5173/staff/sign-in
- **Admin dashboard after staff sign-in**: http://localhost:5173/admin

For Linux/macOS, use `cp .env.example .env` instead of PowerShell's `Copy-Item`.

**If you previously tried the PostgreSQL ZIP:** replace your old `.env` file with this edition's `.env.example` (or change `DATABASE_URL` to `file:./avigen.db`) and retain only the API settings and admin credentials you want. Do not combine the old PostgreSQL `prisma/migrations/` with the new SQLite baseline. Do not copy `node_modules` from the old project. The database is automatically created at `prisma/avigen.db` when `npm run setup` succeeds.**

**Important:** `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env.example` are placeholders, not an account. Change them before invoking `npm run admin:create`. That command refuses to promote an existing public account and does not create a default insecure password.

### Database commands

| Command               | Action                                                                |
| --------------------- | --------------------------------------------------------------------- |
| `npm run db:generate` | Generate type-safe Prisma client                                      |
| `npm run db:migrate`  | Apply checked-in SQLite baseline migration                            |
| `npm run db:dev`      | Develop a new migration after editing Prisma schema                   |
| `npm run db:seed`     | Idempotently populate source-derived pedigree data and genetics rules |
| `npm run db:studio`   | View/edit database through Prisma Studio                              |
| `npm run test`        | Run automated genetics and pedigree data validation tests             |
| `npm run build`       | Compile shared types, API, and production frontend                    |
| `npm run check`       | Type-check backend and frontend                                       |

**SQLite backup:** Stop `npm run dev`, then copy `prisma/avigen.db` to a safe location. Do not delete the file unless you intentionally want to reset all local data. The database is not bundled in a new ZIP after you create users, so replacing project folders without a backup may lose your own edits.

## 3. Project layout

```text
apps/web/       React 18 + TypeScript + Vite + Tailwind + React Flow
apps/api/       Express REST API, authentication, admin/user operations, genetics engine
packages/shared/ Shared API entity TypeScript types
prisma/         schema.prisma, checked-in baseline SQLite migration, seed.ts, avigen.db (created at setup)
data/           Source PDF, HTML reference, curated transcription JSON
docs/           Architecture, seed policy, API, security and deployment notes
uploads/        Private image file store (never publicly served as a static directory)
```

### Public routes

`/` home · `/birds` searchable index · `/birds/:id` detailed article · `/birds/:id/pedigree` generation tree · `/simulator` genetics calculator · `/genetics` educational guide.

### Breeder routes

`/register`, `/login`, `/dashboard`: personal bird inventory, multiple photo uploads, collections, breeding pairs, clutch records, submission for publication, and saved simulations.

### Staff routes

`/staff/sign-in`, `/admin`: separate sign-in, role protected review queue, public records, race results, source citations, user roles, genetics rule enable/disable, and audit trail.

## 4. Pedigree seed data and verification

`data/sources/INFO_COMBINED.pdf` is the supplied 11-page scanned collection. `data/sample-data/pedigree-transcriptions.json` has **95 transcribed identity entries**, mostly ancestry from visible boxes on pages 3, 4, 5 and 10, plus several additional title-level records on other pages. Each seeded bird receives a `PedigreeSource` link to the original page.

Examples:

- Page 3: **Blue Hope**, PK 25-927541 F, with sire/dam and multiple predecessor generations.
- Page 4: **Golden Hera**, NL 25-6420988 F, with two source-listed race results.
- Page 5: **Star Harry**, PK-2023-113-1018 F, and ancestors; repeated pedigree variants occur on pp. 6–7.
- Page 10: **Silver Stone**, BE 23-6183621 M, with multi-generation ancestry.
- Page 9 repeats the ring number **PK 25-927541 F** with a conflicting heading **BLUE BLADE** instead of page 3's BLUE HOPE; the alternate name is not silently asserted as a verified alias.

**Caution:** This is _source-derived starter data_, not an official registration service. Text was manually read from scanned documents and may need rechecking against higher-resolution originals. Some printed IDs are incomplete or unusual (e.g. `24-28` on Golden Hera's dam). That record is marked **PENDING / PRIVATE** for staff review. Ring labels, names and ancestry should not be mistaken for independent verification of identity, ownership, pedigree authenticity or genetic composition. Seeded birds have **no inferred genotype data**.

See `docs/SEED_PROVENANCE.md`.

## 5. Genetics engine boundaries

Implemented **pigeon-specific single-locus** calculators:

1. **Recessive red**: E/E, E/e, e/e, autosomal recessive (OMIA evidence).
2. **Dilute**: D/D, D/d, d/d male ZZ; D/W, d/W female ZW, sex-linked recessive (University of Utah material).

The engine returns 0–100% expected genotype/phenotype ratios **only when both genotype inputs are known**. `unknown`, unsupported loci, or unmodeled multi-locus interactions result in an explicit `insufficient` status and _no probabilities_. It never guesses genetic odds from observable pigeon color alone. Combined patterns, sex-linked locus linkage, epistasis, racing speed, inbreeding risk, health and offspring viability are outside the two-rule calculator.

See `docs/GENETICS.md` for scientific references and test cases.

## 6. Photos and private data

Breeders can record per-locus genotypes with a required evidence note; those records remain **unverified** unless entered or reviewed by an administrator. The pairing lab can choose birds from inventory or directory and only auto-fills administrator-verified genotypes; otherwise it displays unknown.

Bird galleries accept up to 8 files per upload (PNG, JPG, WebP, 5 MB each). Files are saved with random filenames under `uploads/`. Unlike a public static folder, `/api/media/:id` checks the requesting user's access to the bird before serving a photo. Accepted file MIME types are constrained; a production deployment should additionally scan uploads and verify actual file signatures.

New public-user bird entries are **PRIVATE/DRAFT**, not published. Submission sets `PENDING/PRIVATE`. Administrator approval atomically sets `VERIFIED/PUBLIC`, rejection keeps records private. Published records require administrator editing. Admin logs capture approvals and edits. Common ancestor references share the same primary key; parents are self-referencing foreign keys (`fatherId`, `motherId`).

## 7. Deployment notes

This project is optimized for **local development** and can be adapted for production. Before publishing publicly:

- Use TLS/HTTPS and a trusted reverse proxy; set `WEB_ORIGIN` to the public frontend origin.
- Inject a new strong production `DATABASE_URL`; rotate development/database passwords.
- Use a private, backed-up database and media storage; set up database backups and restoration drills.
- Add multifactor authentication to staff login, email verification, password reset flows, security monitoring, and image-content scanning before operating with real users.
- Keep Node, Prisma, Express, and other dependencies patched, and run `npm audit`.
- Set `VITE_API_URL` at frontend build time to the externally reachable API origin (e.g. through environment variables or `apps/web/.env.production`).
- Configure cross-site cookies correctly if frontend and API use different registrable domains. Same-site origins are easiest.
- Do not place `.env` into source control or distribute real staff passwords.

`NODE_ENV=production` changes session cookies to `Secure`, requiring HTTPS. `WEB_ORIGIN` gates cross-origin browser requests. This is **not** a claim that the starter is production-certified.

## 8. Tests & troubleshooting

```powershell
npm run test
npm run check
npm run build
```

Tests cover autosomal and Z-linked inheritance, unknown genotypes, seed genealogy integrity, and an optional API integration suite. To run integration tests, supply an isolated `TEST_DATABASE_URL` pointing to a migrated **test-only** SQLite file, e.g. `file:./avigen-test.db` (relative to the Prisma schema directory); never reuse a live database.

- **`Can't reach database`**: check that `prisma/avigen.db` exists, `.env` has `DATABASE_URL="file:./avigen.db"`, and `npm run setup` completed successfully.
- **`@prisma/client did not initialize` or `no export named Sex`**: close `npm run dev`, run `npm run db:generate` from the project root, and start again. This requires a successfully validated schema.
- **`P1012`, Prisma schema parsing errors**: make sure you extracted this SQLite edition, not the older ZIP. `generator`, `datasource`, `enum` and `model` fields must appear on separate lines. Run `npm run db:validate` before `npm run setup`.
- **`No birds yet`**: run `npm run db:seed`.
- **`Failed to fetch`**: ensure `npm run dev` starts both services on ports 5173 and 4000; verify `WEB_ORIGIN` and `VITE_API_URL`.
- **Staff sign-in fails**: ensure `npm run admin:create` succeeded with new credentials and you're on `/staff/sign-in`, not `/login`.
- **Upload failure**: ensure the server can write to the root `uploads/` directory.

## 9. Attribution and source references

- University of Utah Genetics Science Learning Center: https://learn.genetics.utah.edu/content/pigeons/
- Recessive red OMIA entry: https://omia.org/OMIA002190/8932/
- Scientific pigmentation study: https://pmc.ncbi.nlm.nih.gov/articles/PMC3990261/
- Uploaded pedigree source and design reference are retained under `data/sources/` for provenance.

AVIGEN's software code in this archive is generated for this project; source documents retain their respective owners' rights.

## 10. Migrating from the original ZIP (important)

1. Stop the running terminal with `Ctrl+C`.
2. Extract this **new** ZIP into a **new empty folder**. Do not overwrite pieces of the old project and leave a PostgreSQL migration behind.
3. Copy `.env.example` to `.env` in the new folder. Set strong `ADMIN_EMAIL` and `ADMIN_PASSWORD` values.
4. Open PowerShell in the new `avigen-project` directory, run `npm install`, then `npm run db:validate` followed by `npm run setup`.
5. Run `npm run admin:create`, then `npm run dev`, and open `http://localhost:5173/`.

The original ZIP never created a working PostgreSQL database on your computer, based on the reported errors. **Do not try to reuse a PostgreSQL database URL** in the SQLite edition. If you have an unrelated SQLite database already, AVIGEN does not modify it: it creates its own `prisma/avigen.db`.
