# AVIGEN bird display names and illustrative photos — patch

## Install on your existing SQLite-based AVIGEN project

1. Stop `npm run dev` and back up `prisma/avigen.db` (or whatever path your `.env` DATABASE_URL uses).
2. Copy everything **inside** this patch's `avigen-project/` folder into your EXISTING `avigen-project/` folder. Allow overwriting the matching source files. Do **not** remove any other files or your database.
3. In PowerShell from the project root run:

```powershell
npx tsx scripts/refresh-seed-display-names.ts
npm run dev
```

The optional data file `data/sample-data/pedigree-transcriptions.json` is updated too, so a fresh seed uses the corrected wording. Running `npm run db:seed` will not rename existing birds; the dedicated refresh command updates existing starter rows safely.

## Accuracy policy

- Existing registered IDs, sex, ancestry and ring numbers are unchanged. The patch corrects presentation labels that are clearly abbreviations/descriptions and retains the original PDF text in searchable aliases.
- Do not infer real bird nicknames from pedigree labels; source descriptions such as "Son of ..." remain descriptions.
- Illustrations are **generic racing pigeon artwork**, not photographs of the registered individuals. If a breeder uploads a real photo to a bird record it takes priority automatically.
- Illustration selection only uses recorded color/pattern values. For unknown colors it uses neutral blue-check imagery, and does NOT claim the pigeon is blue.
- The public directory, personal inventory, ancestry nodes, ancestor drawer and bird articles all share the same image display component.
- No schema migration or fresh SQLite database is needed. Existing user records are not renamed.
