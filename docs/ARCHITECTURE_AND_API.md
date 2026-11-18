# Architecture, privacy, and REST API

## Architecture

```text
React 18 + TypeScript (Vite, Tailwind, React Flow / Dagre)
    |
    | fetch(..., credentials: include)
    v
Express REST API (Zod validation, cookie sessions, role checks)
    |                           |
    v                           v
Prisma ORM / SQLite     Restricted local photo store
    |
    v
Self-referencing Bird graph / relationships / audit logs

Separate API calculation: science-reviewed single-locus pigeon genetics engine.
```

The same pedigree node represents one Bird row reused across pedigree queries. `fatherId` and `motherId` reference `Bird.id`. A graph query performs breadth-first ancestry traversal to a capped depth of 9. Nodes are deliberately non-draggable. Hidden parents are represented by dotted `More` branches. Users can switch between horizontal and vertical views; expanded depth automatically favors vertical layout.

## Public endpoints

```text
GET    /api/health
GET    /api/meta
GET    /api/birds?q=&sex=&country=&color=&page=&pageSize=&hasPedigree=
GET    /api/birds/:id
GET    /api/birds/:id/pedigree?depth=5
GET    /api/genetics/rules
POST   /api/genetics/simulate  {ruleKey, sireGenotype, damGenotype, save?}
GET    /api/media/:id         (checks bird visibility)
```

## Authentication endpoints

```text
POST   /api/auth/register     {name,email,password}
POST   /api/auth/login        {email,password}      (public users only)
POST   /api/auth/staff-login  {email,password}      (admin role only)
POST   /api/auth/logout
GET    /api/auth/me
GET    /api/auth/sessions     (requires login)
```

All private endpoints require a session cookie.

## Breeder endpoints

```text
GET    /api/birds/mine
POST   /api/birds             (new private bird; admin creates approved public bird)
PATCH  /api/birds/:id        (owner can edit drafts; staff can edit verified records)
DELETE /api/birds/:id        (owner unpublished bird only, if no dependent records)
POST   /api/birds/:id/genotypes  {ruleKey,genotype,evidence}
POST   /api/birds/:id/submit
POST   /api/media/birds/:id  (multipart/form-data; field "images")
DELETE /api/media/:id
GET    /api/collections
POST   /api/collections
PATCH  /api/collections/:id
DELETE /api/collections/:id
POST   /api/collections/:id/birds
DELETE /api/collections/:id/birds/:birdId
GET    /api/breeding/pairs
POST   /api/breeding/pairs
POST   /api/breeding/pairs/:id/clutches
PATCH  /api/breeding/clutches/:id
POST   /api/breeding/clutches/:id/offspring
GET    /api/genetics/mine
```

## Admin endpoints

```text
GET    /api/admin/stats
GET    /api/admin/birds?status=PENDING&q=
POST   /api/admin/birds/:id/review    {decision:"APPROVE"|"REJECT",note?}
POST   /api/admin/birds/:id/archive
POST   /api/admin/birds/:id/race-results
DELETE /api/admin/race-results/:id
POST   /api/admin/birds/:id/sources
GET    /api/admin/users
PATCH  /api/admin/users/:id/role  {role:"USER"|"ADMIN"}
GET    /api/admin/genetics/rules
PATCH  /api/admin/genetics/rules/:id  {enabled:boolean}
GET    /api/admin/audit
```

## Access control rules

| Action                           | Anonymous | User          | Admin           |
| -------------------------------- | --------- | ------------- | --------------- |
| Read verified public birds       | Yes       | Yes           | Yes             |
| Read other breeder private birds | No        | No            | Yes             |
| Create bird                      | No        | Private draft | Verified public |
| Edit published bird              | No        | No            | Yes             |
| Approve public publishing        | No        | No            | Yes             |
| Manage own collections           | No        | Yes           | Yes             |
| Configure user roles             | No        | No            | Yes             |

User sessions use `scrypt` salted password hashes, random opaque session tokens, and SHA-256 token hashes at rest. Cookie settings: HTTP-only, SameSite=Lax, Secure in production. Origin gating is performed on state-changing requests and permissions are rechecked server-side. Local files are served only through a permission-gated endpoint. Administrator privileges must be explicitly bootstrapped or granted by another admin. User-role changes revoke active sessions.

## Future improvements

- Staff MFA and email account verification; password reset
- Image signature validation and malware scanning
- Dedicated import queue / transcription UI for arbitrary new PDF layouts
- Pagination for administrator result lists beyond the first 20 records
- More scientifically reviewed pigeon loci, linkage analysis and genotype evidence workflow
- Optional multilingual public frontend
