// Vercel entry point: every /api/* request is routed here (see vercel.json) and
// handled by the Express app, compiled to apps/api/dist by the build step.
import app from '../apps/api/dist/app.js';

export default app;
