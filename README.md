# AVIGEN: Avian Genetics & Pedigree Platform

### 🌐 Live site: **[avigen-six.vercel.app](https://avigen-six.vercel.app)**

AVIGEN is a web platform for racing-pigeon breeders. It has a public directory of birds with multi-generation pedigree trees, a genetics calculator for pairings, a private workspace where breeders manage their own loft, an AI assistant, and a staff portal where submissions are reviewed before they become public.

Everything runs online. The website, API, database and uploaded photos are all hosted, so nothing needs to be installed to use it.

| Open                | Link                                     |
| ------------------- | ---------------------------------------- |
| Home                | https://avigen-six.vercel.app            |
| Bird directory      | https://avigen-six.vercel.app/birds      |
| Genetics calculator | https://avigen-six.vercel.app/simulator  |
| Genetics guide      | https://avigen-six.vercel.app/genetics   |
| Create an account   | https://avigen-six.vercel.app/register   |
| API health check    | https://avigen-six.vercel.app/api/health |

A full written report of the project covers its history, architecture, every module and tool, and the security measures. It is at [docs/AVIGEN_Project_Report.docx](docs/AVIGEN_Project_Report.docx).

---

## Features

**For everyone**

- **Bird directory:** search by name, ring number or alias. Each bird has a profile with its photos, race results, source citations and family.
- **Pedigree tree:** an interactive tree of ancestors. Click **+** on a bird to show its parents, and click any bird to open its profile.
- **Genetics calculator:** expected offspring ratios for recessive red and dilute, two well-documented pigeon colour genes. The calculator only gives odds when both parents' genotypes are known; otherwise it says so instead of guessing.
- **Genetics guide:** a plain-language explanation of how these genes are inherited, with scientific references.
- **Ask AVIGEN:** an AI assistant that answers questions about birds, pedigrees and pairings using only the records the visitor is allowed to see.
- **Bird requests:** a visitor who can't find a bird can ask for it to be added.
- **Light and dark mode.**

**For registered breeders** (`/dashboard`)

- A private inventory of birds, with photos, genotypes and notes.
- Collections, breeding pairs and clutch records.
- Saved genetics simulations.
- Submitting a bird for publication in the public directory.
- Profile settings: photo, loft details, password, signed-in devices, data download and account deletion.

**For staff** (`/admin`, administrators only)

- A review queue to approve or reject submitted birds.
- Editing of published records, race results and source citations.
- User roles, genetics rule switches, the bird-request inbox and an audit log of every staff action.

## How it is built

| Part     | Technology                                                                                                       |
| -------- | ---------------------------------------------------------------------------------------------------------------- |
| Website  | React 18, TypeScript, Vite, Tailwind CSS, React Flow (pedigree tree), TanStack Query, React Router, Motion       |
| API      | Node.js, Express 4, TypeScript, Zod validation, Helmet                                                           |
| Database | PostgreSQL on [Neon](https://neon.tech), accessed through [Prisma](https://www.prisma.io)                        |
| Hosting  | [Vercel](https://vercel.com): the website as static files, the API as a serverless function, a daily cleanup job |
| AI       | Any OpenAI-compatible provider, or Claude, configured through environment variables                              |

```text
apps/web/         React website
apps/api/         Express API, sign-in and sessions, genetics engine, AI assistant
packages/shared/  TypeScript types shared by the website and the API
api/index.mjs     Vercel entry point that runs the Express API as a serverless function
prisma/           Database schema, migrations and seed script
scripts/          Maintenance scripts (including the SQLite to Postgres copy)
data/             Source pedigree PDF, design reference and transcribed records
docs/             Project report, architecture, API, genetics and data-source notes
vercel.json       Build settings, URL routing, security headers and the cron job
```

## Security

Security was built into every layer. Section 7 of the [project report](docs/AVIGEN_Project_Report.docx) explains each measure in detail. In short:

- **Passwords** are stored as salted scrypt hashes and compared in constant time. Weak and common passwords are refused.
- **Sessions** use random tokens that are stored only as hashes, in cookies marked `HttpOnly`, `SameSite=Lax` and `Secure`. Members can see their signed-in devices and sign them out.
- **Brute-force protection:** rate limits on sign-in, writes and the assistant, and a 15-minute account lock after 8 wrong passwords.
- **Forged requests:** changes are refused unless they come from the site itself, checked with the `Origin` and `Sec-Fetch-Site` headers.
- **Access control:** every staff endpoint checks the administrator role on the server. Private birds and owner details are never shown to other users, and the admin portal's code is only downloaded by administrators.
- **Input and uploads:** every request is validated with Zod. Photos are checked by their actual file contents, not their name, and GPS and camera metadata are removed before storage.
- **Browser protection:** a Content Security Policy, `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy and HTTPS on every page.
- **AI assistant:** read-only tools limited to what the visitor can already see, a cap on lookups per answer, daily usage limits, and safe rendering of links in replies.
- **Accountability:** every staff action is written to an audit log.
- **Secrets** such as the database password, AI key and cron secret live in Vercel's encrypted environment variables and are never committed.

## Run it on your own computer (optional)

This is only needed if you want to change the code. The live site doesn't depend on your computer.

**Requirements:** Node.js 20.19 or newer (22 LTS recommended), npm 10+, and a PostgreSQL database. A free [Neon](https://neon.tech) database works well.

```powershell
git clone https://github.com/Psychotastrophee/avigen-project.git
cd avigen-project

Copy-Item .env.example .env     # on macOS/Linux: cp .env.example .env
# Edit .env: set DATABASE_URL and DATABASE_URL_UNPOOLED to your Postgres database,
# and ADMIN_EMAIL / ADMIN_PASSWORD to your own values.

npm install          # also generates the Prisma client
npm run setup        # checks the schema, applies migrations, loads the starter pedigree data
npm run admin:create # creates the administrator account from ADMIN_EMAIL / ADMIN_PASSWORD
npm run dev          # starts the website and the API together
```

Then open http://localhost:5173. The API runs on http://localhost:4000/api/health, and staff sign in at http://localhost:5173/staff/sign-in.

To work against the live database, run `vercel env pull .env.local` and copy the two `DATABASE_URL` values into `.env`. Changes you make locally will then appear on the live site.

### Useful commands

| Command                  | What it does                                                |
| ------------------------ | ----------------------------------------------------------- |
| `npm run dev`            | Run the website and API locally                             |
| `npm run build`          | Build the shared types, API and website for production      |
| `npm run check`          | Type-check the API and website                              |
| `npm run lint`           | Check code style with ESLint                                |
| `npm test`               | Run the automated tests                                     |
| `npm run db:migrate`     | Apply database migrations                                   |
| `npm run db:dev`         | Create a new migration after editing `prisma/schema.prisma` |
| `npm run db:seed`        | Load the starter pedigree records and genetics rules        |
| `npm run db:studio`      | Browse the database in Prisma Studio                        |
| `npm run db:copy-sqlite` | Copy an old local SQLite database into Postgres             |
| `npm run admin:create`   | Create an administrator account                             |

### AI assistant settings

The assistant stays hidden until a provider is configured. Set these in `.env` locally, or in the Vercel project's environment variables for the live site:

```text
AI_PROVIDER=gemini            # openai, gemini, groq, mistral, deepseek, openrouter, together, ollama, lmstudio or custom
AI_API_KEY=...
AI_MODEL=...                  # a model that supports tool calling
AI_FALLBACK_MODELS=...        # optional backups, used when a model's free quota runs out
```

For Claude, set `ANTHROPIC_API_KEY` instead. `ASSISTANT_ENABLED=false` switches the assistant off.

## Deployment

The live site deploys automatically: every push to `main` makes Vercel build and publish a new version. Each build:

1. installs dependencies with `npm ci`, which also generates the Prisma client;
2. applies any new database migrations to Neon (`npm run db:migrate`);
3. builds the website and API (`npm run build`).

URLs starting with `/api/` go to the Express API, which runs as a serverless function. Every other URL is served by the React app. A daily job at 03:00 UTC deletes expired sessions.

Environment variables set in Vercel: `DATABASE_URL` and `DATABASE_URL_UNPOOLED` (added by the Neon integration), `TRUST_PROXY=1`, `CRON_SECRET` and the `AI_*` assistant settings.

## Data sources and accuracy

The starter birds were transcribed by hand from a scanned pedigree collection (`data/sources/INFO_COMBINED.pdf`). Each bird links back to the page it came from. These are source-derived records, not an official registry. Seeded birds have no assumed genotypes, and uncertain entries are kept private for staff review. See [docs/SEED_PROVENANCE.md](docs/SEED_PROVENANCE.md).

Genetics references:

- University of Utah, [Pigeon genetics](https://learn.genetics.utah.edu/content/pigeons/)
- OMIA, [Recessive red in pigeons](https://omia.org/OMIA002190/8932/)
- [Scientific study of pigeon pigmentation genes](https://pmc.ncbi.nlm.nih.gov/articles/PMC3990261/) (PubMed Central)

Sample photos of pigeons come from Wikimedia Commons under free licences. They are labelled as samples, and their credits are listed at [/credits](https://avigen-six.vercel.app/credits).

## More documentation

- [docs/AVIGEN_Project_Report.docx](docs/AVIGEN_Project_Report.docx): the full project report
- [docs/ARCHITECTURE_AND_API.md](docs/ARCHITECTURE_AND_API.md): architecture and API endpoints
- [docs/GENETICS.md](docs/GENETICS.md): how the genetics engine works, with test cases
- [docs/SEED_PROVENANCE.md](docs/SEED_PROVENANCE.md): where the starter data came from
