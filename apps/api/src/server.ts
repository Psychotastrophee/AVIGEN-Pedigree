import app from './app.js';
import { prisma } from './lib/db.js';
const port = Number(process.env.API_PORT || 4000);
const server = app.listen(port, () =>
  console.log(`AVIGEN API listening on http://localhost:${port}`),
);
// Remove expired sign-in sessions every hour so the table doesn't grow forever.
const sweep = setInterval(
  () =>
    void prisma.session
      .deleteMany({ where: { expiresAt: { lte: new Date() } } })
      .catch((err) => console.error('[sessions] cleanup failed', err)),
  60 * 60 * 1000,
);
sweep.unref();
async function shutdown() {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
