# AVIGEN blank-screen fix — React Flow v12

## Cause

The frontend imported React Flow as a default export, which is not supported
by `@xyflow/react` v12. Vite therefore displayed the AVIGEN startup error:

`The requested module .../@xyflow_react.js does not provide an export named 'default'`

## Corrected source

File: `apps/web/src/components/PedigreeGraph.tsx` (since replaced by `PedigreeTree.tsx`, which keeps the named import)

Before:

```tsx
import ReactFlow, {
  Background,
  Controls,
  MarkerType,
  Position,
  Handle,
  type Node,
  type Edge,
  type NodeProps,
} from '@xyflow/react';
```

After:

```tsx
import {
  ReactFlow,
  Background,
  Controls,
  MarkerType,
  Position,
  Handle,
  type Node,
  type Edge,
  type NodeProps,
} from '@xyflow/react';
```

## Restart

1. Stop `npm run dev` with Ctrl+C.
2. Start it again with `npm run dev`.
3. Open `http://localhost:5173/` and press Ctrl+Shift+R.

There is **no need to delete `prisma/avigen.db`, reset the database, or reinstall SQLite**.

## Verification status

The failing import has been corrected and the archive source checked for
other default imports of `@xyflow/react`. An end-to-end browser run is not
possible in the packaging environment without npm registry access; run
`npm run check` on Windows to confirm the complete build dependencies.
