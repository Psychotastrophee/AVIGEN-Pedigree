# AVIGEN / SQLite Windows quick start

**This edition uses SQLite and requires NO Docker or PostgreSQL.**

Open PowerShell INSIDE the extracted `avigen-project` directory.

```powershell
Copy-Item .env.example .env
npm install
npm run setup
```

This creates a SQLite database at `prisma/avigen.db` and loads the PDF-derived sample birds.

If you want staff access, edit `.env` and replace `ADMIN_EMAIL` and `ADMIN_PASSWORD` with your own email and a long unique password. Then run:

```powershell
npm run admin:create
npm run dev
```

Open http://localhost:5173/ to see the website. Staff login: http://localhost:5173/staff/sign-in.

To confirm the database is ready, visit http://localhost:4000/api/meta or run:

```powershell
npm run db:studio
```

If the terminal displays `Error: The requested module '@prisma/client' does not provide an export named 'Sex'`, run `npm run db:generate` from the project root, and restart `npm run dev`.

If you have the old ZIP: extract this project into a NEW folder. Your old `.env` points to PostgreSQL and cannot be reused without changing `DATABASE_URL` to `file:./avigen.db`.

The app database is self-contained. Back up `prisma/avigen.db` before resetting anything.

## React Flow v12 startup fix (November 9, 2026)

This archive corrected `apps/web/src/components/PedigreeGraph.tsx` (now replaced by
`PedigreeTree.tsx`) to use the
**named** `ReactFlow` export from `@xyflow/react`. It fixes:

`Uncaught SyntaxError: The requested module '@xyflow/react' does not provide an export named 'default'`

When upgrading from an older ZIP, you can either use this archive in a fresh
folder or change only the import in that file; neither option requires
resetting the SQLite database. Restart the dev server and hard-refresh the browser.

If Vite continues serving an old optimized dependency, stop the dev server,
run `npm run dev -w @avigen/web -- --force` in a fresh terminal (with the API
running separately), or delete `node_modules/.vite` and `apps/web/node_modules/.vite`
if those caches exist, then run `npm run dev` again.
