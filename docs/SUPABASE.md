# Running Mise on Supabase

The schema is **plain PostgreSQL** — no Supabase-specific extensions, no RLS
policies, no `auth.users` coupling. Pointing the app at a Supabase project is a
configuration change, not a code change.

## Database only (recommended, zero code changes)

1. Create a Supabase project.
2. In **Project Settings → Database → Connection string**, copy both URLs.
3. Set them in `.env`:

```env
# Pooled (pgBouncer, port 6543) — what the app uses at runtime
DATABASE_URL="postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1"

# Direct (port 5432) — Prisma migrations need a non-pooled connection
DIRECT_URL="postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres"
```

4. Apply the schema and seed:

```bash
npm run db:deploy
npm run db:seed
```

That's it. Auth, sessions and every feature work unchanged.

> **Why `connection_limit=1` on the pooled URL:** serverless functions each open
> their own pool. Without the limit, a traffic spike exhausts Supabase's
> connection budget and every request starts failing at once.

## Swapping in Supabase Auth

Mise ships first-party session auth (bcrypt + hashed opaque tokens in
`HttpOnly` cookies) so that a fresh clone runs with no external service. If you
want managed auth instead — social login, magic links, MFA — the seam is
`src/lib/auth/`.

**What you'd change:**

1. `src/lib/auth/session.ts` — replace `getSession()` with a Supabase server
   client reading the Supabase cookie. Keep the `cache()` wrapper; it is what
   stops a page issuing one identity query per component.
2. `src/lib/auth/guards.ts` — unchanged. It only calls `getSession()`.
3. `src/server/actions/auth.ts` — replace `signUp` / `signIn` / `signOut` with
   Supabase equivalents.
4. `src/middleware.ts` — check the Supabase cookie name instead of
   `mise_session`.
5. **Keep the `User` table.** Every other model has a foreign key to it. On first
   sign-in, upsert a `User` row keyed on the Supabase user id and carry on.
   Do *not* try to point those foreign keys at `auth.users` — it lives in a
   different schema and Prisma will fight you the whole way.

`src/lib/db.ts`, every Server Action and every query stay exactly as they are.

## Storage for progress photos

`saveProgressPhoto` takes a URL, so it already works with any object store.

```ts
// Sketch: signed upload, then persist the public URL
const supabase = createClient(url, serviceRoleKey);
const { data } = await supabase.storage
  .from("progress-photos")
  .createSignedUploadUrl(`${userId}/${crypto.randomUUID()}.jpg`);
```

Two things to get right, both of which are easy to miss:

- Make the bucket **private** and serve through signed URLs. Progress photos are
  about as sensitive as user content gets, and a public bucket with guessable
  paths is a data leak waiting to happen.
- Scope every object path by user id and verify ownership on read.
