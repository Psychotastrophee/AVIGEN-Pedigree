import app from './app.js';
import { prisma } from './lib/db.js';
const port = Number(process.env.API_PORT || 4000);
const server = app.listen(port, () =>
  console.log(`AVIGEN API listening on http://localhost:${port}`),
);
async function shutdown() {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
