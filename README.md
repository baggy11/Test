# Mise

> *Everything in its place.*

A personal cookbook, meal planner, grocery assistant and nutrition coach — built
so that **cooking is the primary act and nutrition is the feedback loop**, not
the other way round.

Plan meals you actually want to eat. The macros compute themselves. The shopping
list writes itself. Nothing in the happy path asks you to type a calorie.

---

## Quick start

```bash
# 1. Install
npm install

# 2. Configure
cp .env.example .env      # then set DATABASE_URL

# 3. Create the schema and fill it with a real library
npm run db:migrate
npm run db:seed

# 4. Run
npm run dev               # http://localhost:3000
```

The seed creates a demo account with 34 recipes, 127 canonical ingredients,
8 collections, a planned week, a stocked pantry and 12 weeks of body-measurement
history — so the app is fully populated on first run rather than a wall of empty
states.

```
Email     you@mise.app
Password  mise1234
```

**You need a PostgreSQL 14+ database.** Any instance works — local, Docker,
Supabase, Neon, RDS. There are no Postgres extensions to install.

```bash
# Local Postgres via Docker, if you need one
docker run --name mise-db -e POSTGRES_PASSWORD=postgres -p 5432:5432 -d postgres:16
```

---

## What's here

| Area | What it does |
|---|---|
| **Recipe library** | 34 seeded recipes, editorial cards, filter by macro / calories / time / equipment / tag, search by ingredient, favourites, smart and manual collections |
| **Recipe detail** | Live serving scaling (spices scale sub-linearly), checkable ingredients, full-screen **cook mode** with per-step timers, wake lock and swipe navigation |
| **Meal planner** | Week grid with drag-and-drop across days and slots, per-day and per-week macro rollups against your target, copy-a-day, one-tap "mark eaten" |
| **Grocery lists** | Generated from any date range of the plan. Merges grams / pounds / "two chicken breasts" into one line, groups by supermarket aisle, subtracts your pantry, estimates cost, exports and shares |
| **Smart pantry** | What you own, offset against every list you build. "Stock pantry" closes the loop from a finished shop |
| **Today** | Calorie ring, macro meters showing eaten *and* planned, water, steps, activity burn, training streak, week-at-a-glance column chart |
| **Progress** | Weight, body fat, and eight body measurements. Charts with target lines, a measurements table, and a draggable **before/after photo slider** |
| **Coach** | Live macro calculator (Katch-McArdle when body fat is known, Mifflin-St Jeor otherwise) with a plain-English rationale for every number |
| **AI** | Generate a recipe from what's in your fridge · import from a URL or pasted caption · rewrite a recipe for more protein, fewer calories, meal prep, air fryer or Thermomix |
| **Everywhere** | Light and dark themes, ⌘K command palette, `g`-prefixed shortcuts, PWA install, offline recipe reading, full keyboard and screen-reader support |

---

## Commands

```bash
npm run dev          # dev server
npm run build        # production build
npm run start        # serve the production build
npm run typecheck    # tsc --noEmit
npm run test         # vitest — 69 unit tests over the domain logic
npm run lint

npm run db:migrate   # create/apply migrations
npm run db:seed      # populate ingredients, recipes, demo account
npm run db:studio    # Prisma Studio
npm run db:reset     # drop, re-migrate, re-seed
```

---

## Architecture

Full reasoning is in **[PLAN.md](./PLAN.md)**. The short version:

```
src/
  app/            Routes. (auth) · (app) shell · onboarding · offline
  components/
    ui/           Design-system primitives (Radix + shadcn conventions, vendored)
    charts/       Hand-built SVG charts — line, column, ring, sparkline, stat tile
    recipes/ planner/ groceries/ pantry/ progress/ coach/ dashboard/ …
  lib/
    nutrition/    BMR, TDEE, macro targets, recipe nutrition   ← pure
    units/        Conversion, ingredient merging, aisle grouping ← pure
    ai/           Provider gateway, prompts, extraction, matching
    auth/         Session handling
  server/
    actions/      Server Actions, one module per aggregate
    queries/      Cached read models
```

**`lib/nutrition` and `lib/units` are pure.** No React, no Prisma, no `fetch` —
every function is a deterministic function of its inputs. That is what makes
them unit-testable without a database, and those are exactly the modules where a
silent bug would corrupt every number in the product.

### Decisions worth knowing about

**A planned meal and an eaten meal are the same row.** `MealPlanEntry.eaten`
promotes a plan into an intake log. One table means the dashboard reads straight
from the planner and there is no reconciliation drift between "what I planned"
and "what I ate" — the classic failure of this category of app.

**Nutrition targets are dated rows, not columns.** Switching from a cut to a
lean bulk writes a new target and closes the old one, so a chart of March still
shows March's target instead of silently rewriting history.

**Recipe macros are computed from a canonical ingredient table, never
hand-entered.** They cannot drift from the ingredient list, and the seeded
recipes are internally consistent by construction. Per-serving values are
denormalised onto the recipe row and recomputed on every write.

**Conversions are never guessed.** `toGrams` returns `null` when a count unit
has no per-ingredient factor, and the merge layer keeps that line separate
rather than inventing a number. A shopping list that quietly halves a quantity
is worse than one that asks you to add two lines together.

**Dietary exclusions are enforced at the query layer and re-verified after every
AI call.** "No fish, except hake" is expressible as a first-class preference —
a blanket exclusion plus a named allow-list — because that is a real thing
people want and a boolean cannot express it.

**The macro palette was validated, not chosen.** The first palette drawn by eye
failed colour-blindness separation outright (two of the four collapsed to ΔE 3.7
under protanopia). The shipped palette clears the lightness band, chroma floor,
CVD separation, normal-vision floor and contrast checks in **both** themes.

---

## Configuration

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `DIRECT_URL` | no | Non-pooled URL for migrations (needed on Supabase/Neon poolers) |
| `AI_API_KEY` | no | Enables the LLM path. Everything still works without it |
| `AI_BASE_URL` | no | Any OpenAI-compatible endpoint. Default `https://api.openai.com/v1` |
| `AI_MODEL` | no | Default `gpt-4o-mini` |

### Running without an AI key

Every AI surface stays usable, because the fallback does real work rather than
showing a locked state:

- **Website imports work fully** — they parse `schema.org/Recipe` JSON-LD
  directly from the page. No model involved, and more reliable than one.
- **Pasted text** falls back to structural pattern matching (headings,
  quantities, fractions, ranges).
- **Generation** becomes a constrained search over your library — which is what
  "something with chicken and rice under 600 calories" usually means anyway.
- **Rewriting** is the one feature that genuinely needs a model, and the UI says
  so plainly instead of failing quietly.

---

## Deploying

Works anywhere Next.js runs. On Vercel:

1. Set `DATABASE_URL` (and `DIRECT_URL` if your provider pools connections).
2. Deploy. The build runs `prisma generate && prisma migrate deploy && next build`,
   so **migrations apply automatically against whatever database the deployment
   is actually configured with**. That closes the gap where you migrate one
   database by hand and the app talks to another — the failure mode that
   produces `P2021: the table public.users does not exist`.
3. Run `npm run db:seed` once if you want the starter recipe library.

`prisma migrate deploy` is idempotent, so re-running it on every build is a
no-op once the schema is current. It never generates or edits migrations, and
never drops data — it only applies migration files that are already committed.

`DATABASE_URL` is the only variable the app actually requires. Sessions need no
secret — they are random tokens stored as hashes, not signed payloads.

**Change the seeded demo password before exposing a deployment publicly.** The
seed creates `you@mise.app` with a password that is written in this README.

For **Supabase**, use the project's Postgres directly — the schema is plain
PostgreSQL with no Supabase-specific extensions, so it works unchanged. See
[`docs/SUPABASE.md`](./docs/SUPABASE.md).

---

## Testing

69 unit tests cover the parts where a silent bug is most expensive:

```
src/lib/nutrition/targets.test.ts   BMR formulas, formula selection, macro splits,
                                    guardrails, goal projection
src/lib/units/merge.test.ts         conversions, display units, name normalisation,
                                    merging, pantry offsetting, aisle grouping
src/lib/ai/extract.test.ts          ingredient-line parsing, JSON-LD extraction,
                                    free-text parsing, platform detection
```

They are deliberately about *behaviour under awkward input* — "1/4 cup" not
parsing as "1", a range becoming a midpoint, an unknown count unit staying
unknown, a mistyped body fat being rejected rather than trusted.

---

## What isn't built

Stated plainly, because a README that implies completeness is a lie.

- **Notification delivery.** The preference UI and schedule model exist; actually
  sending push notifications needs a push service and platform keys. The settings
  page says so rather than shipping a toggle that does nothing.
- **Video transcription** for Instagram Reels and TikTok. Those platforms require
  authentication to read posts programmatically and their terms restrict
  scraping, so the app routes you to the paste flow — which works reliably — and
  is upfront about why. Whisper-on-audio is the honest long-term answer and is
  specced in [`docs/ROADMAP.md`](./docs/ROADMAP.md).
- **Photo upload storage.** Progress photos accept a URL; a production build needs
  an object store (S3, Supabase Storage, R2) behind a signed-upload endpoint.
- **Barcode scanning, Apple Health / Google Fit sync, smartwatch, community and
  sharing, achievements.** All in the roadmap, none pretended to exist.
- **Real food photography.** The library uses a deterministic gradient placeholder
  system so it looks designed rather than broken. Shipping this publicly needs
  licensed photography — a content problem, not an engineering one.

Social login, magic links and MFA are also absent: first-party session auth was
chosen so the app runs with no external service, and `lib/auth` is a single seam
if you'd rather move to a provider.
