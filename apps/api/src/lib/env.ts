import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// The project's settings live in .env at the repository root, but npm runs the
// API from apps/api. Load the root file explicitly (a .env next to the API, if
// someone adds one, still wins). Values already in the environment are kept.
dotenv.config({
  path: ['.env', fileURLToPath(new URL('../../../../.env', import.meta.url))],
  quiet: true,
});
