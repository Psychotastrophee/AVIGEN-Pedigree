import './lib/env.js';
import { prisma } from './lib/db.js';
import { passwordHash } from './lib/auth.js';
import { weakPasswordReason } from './lib/security.js';
async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase(),
    password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 15 || password.includes('replace_with'))
    throw new Error(
      'Set unique ADMIN_EMAIL and ADMIN_PASSWORD (at least 15 characters) in .env before creating the administrator.',
    );
  // The example values from .env.example are public, so they must never become real credentials.
  const weak = weakPasswordReason(password, email);
  if (weak || email.endsWith('@example.com'))
    throw new Error(
      `Choose a private administrator email and a strong, unique ADMIN_PASSWORD. ${weak ?? 'example.com addresses are placeholders.'}`,
    );
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing)
    throw new Error(
      'Account with this email already exists. This script never auto-promotes users. Use a new dedicated admin email.',
    );
  await prisma.user.create({
    data: {
      email,
      name: 'AVIGEN Administrator',
      passwordHash: await passwordHash(password),
      role: 'ADMIN',
    },
  });
  console.log(
    `Administrator created for ${email}. Sign in from /staff/sign-in (not in public navigation). Remove ADMIN_PASSWORD from your environment when done.`,
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
