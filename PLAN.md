# Mise — Implementation Plan

> **Mise** (from *mise en place*, "everything in its place") — a personal cookbook,
> nutrition coach, meal planner and grocery assistant.

This document is the design record: what we're building, how it's architected, and
*why* each significant decision was made. It was written before the code.

---

## 1. Product thesis

The brief asks for a blend of Fitia, MyFitnessPal, Samsung Food, Paprika, Notion,
Apple Health and Pinterest. Those apps pull in different directions, so the product
needs a spine. Ours is:

> **Cooking is the primary act. Nutrition is the feedback loop.**

Most fitness apps invert this — they make you *log* food, and cooking is an
afterthought. That's why they feel like homework. Mise treats the recipe as the
atomic unit: you plan meals you actually want to eat, and macros are computed as a
consequence rather than typed in by hand. Logging is a single tap on something you
already planned.

Three consequences that shape every screen:

1. **No manual macro entry anywhere in the happy path.** Plan a meal → macros are
   known. Mark it eaten → it's logged. The nutrition dashboard is downstream of the
   planner, never a separate data-entry chore.
2. **The library is a cookbook, not a database.** Big photography, serif titles,
   editorial collections. It should feel closer to Pinterest and a good cookbook
   than to a food-log search box.
3. **The app knows the cook.** Preferences (no fish except hake, loves Greek /
   Italian / Asian, air fryer, Thermomix, protein desserts) are first-class filters
   on every surface — not a settings page nobody visits.

### Positioning against the "ugly fitness aesthetic"

The brief is emphatic about this, so it's an explicit design constraint:

| Typical fitness app | Mise |
|---|---|
| Neon green / electric blue | Warm neutral sand + a single restrained saffron accent |
| Progress bars everywhere | Numbers set in a proper typographic hierarchy; rings and bars used sparingly |
| Dense data tables | Editorial cards, generous whitespace |
| "CRUSH YOUR GOALS" copy | Quiet, factual, second-person copy |
| Gamified badges | Streaks shown as a calm calendar, not a trophy case |

---

## 2. The user this is built for

The app ships pre-configured for the brief's stated profile, so onboarding is
*confirmation*, not interrogation.

| Input | Value |
|---|---|
| Height | 177 cm |
| Weight | 71.5 kg |
| Body fat | ~16 % → target 12–13 % |
| Training | Weight training daily, 8–12k steps, occasional cardio |
| Goal | Lose belly fat, keep muscle, build chest + glutes, V-taper |
| Target weight after lean bulk | 75 kg |

### Nutrition strategy chosen: **recomp-leaning cut, then lean bulk**

At 177 cm / 71.5 kg / ~16 % body fat, lean mass is ≈ 60 kg. The goal set
("lose belly fat" *and* "build a larger chest and glutes") is a body-recomposition
request, not a pure cut. A hard deficit would stall the hypertrophy half of the goal.

The app therefore models **phases** rather than one static calorie number:

- **Phase 1 — Lean cut** to ~12–13 % body fat. Moderate deficit (≈ 18 %), protein
  held at **2.2 g/kg bodyweight** to protect lean mass while training daily. Fat
  floored at 0.8 g/kg for hormonal health; carbs take the remainder, because daily
  lifting is glycogen-hungry and the brief explicitly rejects restrictive diets.
- **Phase 2 — Lean bulk** to 75 kg. Small surplus (≈ 10 %), same protein floor,
  carbs raised to fuel training volume.

Both phases are computed by the macro calculator, and the user can override every
number — the calculator produces *recommendations*, not a locked contract.

Formula choice: **Mifflin-St Jeor** for BMR. Katch-McArdle is more accurate when
body-fat percentage is genuinely known, so the app uses **Katch-McArdle when a
body-fat measurement exists** and falls back to Mifflin-St Jeor otherwise. This is a
real accuracy win here, since body fat *is* known (~16 %).

### Food preference model

Hard constraints are encoded as data, not vibes:

- `dislikedIngredients: ["fish"]` with an explicit **allow-list exception for hake**.
  Every recipe carries an `containsFish` derived flag; hake recipes are tagged
  `fish:hake` and stay visible. This is the one preference the app must never get
  wrong, so it's enforced at the query layer *and* in the AI prompt contract.
- Loved proteins, cuisines, and equipment (air fryer, Thermomix) drive ranking, not
  filtering — they float relevant recipes up rather than hiding everything else,
  which keeps the library from feeling repetitive.

---

## 3. Architecture

### 3.1 Stack and why

| Layer | Choice | Rationale |
|---|---|---|
| Framework | **Next.js 15, App Router** | Server Components keep the recipe library fast with large datasets; Server Actions remove a whole API tier for mutations. |
| Language | **TypeScript**, strict | Non-negotiable for a domain this arithmetic-heavy. |
| Styling | **Tailwind CSS v4** | CSS-first `@theme` config means design tokens live in CSS custom properties, which is what makes theme switching cheap and flicker-free. |
| Components | **Radix primitives + shadcn/ui conventions** | Accessibility (focus traps, ARIA, keyboard nav) that we'd otherwise get wrong. We vendor the components rather than depend on a component library so they can be restyled without fighting anyone. |
| Motion | **Framer Motion** | Layout animations and shared-element transitions are the difference between "nice" and "premium". |
| Data | **PostgreSQL + Prisma** | Relational is the correct shape: recipes ↔ ingredients ↔ plans ↔ lists are all many-to-many. Prisma gives typed queries end-to-end. |
| Auth | **First-party session auth** (see 3.3) | |
| AI | **Provider-agnostic gateway** (see 3.4) | |
| Validation | **Zod** | One schema shared by Server Action input, form validation and AI structured-output parsing. |

### 3.2 Directory layout

```
src/
  app/                      Routes (App Router)
    (marketing)/            Public landing
    (auth)/                 Sign in / sign up / onboarding
    (app)/                  Authenticated shell
      today/                Dashboard — the daily home
      recipes/              Library + detail + cook mode
      planner/              Weekly / monthly planner
      groceries/            Shopping lists
      pantry/               Smart pantry
      progress/             Body metrics + photos
      coach/                Macro calculator + AI tools
      settings/
    api/                    Only for things Server Actions can't do
  components/
    ui/                     Design-system primitives (vendored shadcn style)
    charts/                 Custom SVG chart primitives
    recipes/ planner/ ...   Feature components
  lib/
    nutrition/              Pure domain logic — BMR, TDEE, macro splits
    units/                  Unit conversion + ingredient merging
    ai/                     Provider gateway, prompts, structured schemas
    auth/                   Session handling
    db.ts                   Prisma singleton
  server/
    actions/                Server Actions, one module per aggregate
    queries/                Cached read models
```

**Rule enforced throughout: `lib/` is pure.** No React, no Prisma, no `fetch`.
Everything in `lib/nutrition` and `lib/units` is a deterministic function of its
inputs, which is what makes it unit-testable without a database — and those are
exactly the parts where a bug silently corrupts every number in the app.

### 3.3 Authentication decision

The brief asks for Supabase. We use **PostgreSQL as the database (Supabase-compatible)
but implement session auth in-app** rather than depending on Supabase Auth. Reasoning:

- The schema is plain Postgres with no Supabase-specific extensions, so pointing
  `DATABASE_URL` at a Supabase project works with zero code changes. Supabase's value
  here is managed Postgres + storage, and we keep both options open.
- Depending on Supabase Auth would make the app unrunnable without a Supabase project
  and API keys. A new contributor could not `npm run dev`. That's a real cost for a
  product that should be easy to work on.
- The implementation is conservative and standard: bcrypt password hashing,
  opaque random session tokens stored **hashed** in the database, `HttpOnly` +
  `SameSite=Lax` + `Secure` cookies, sliding expiry, server-side revocation.

`docs/SUPABASE.md` documents the swap for anyone who wants managed auth instead.

> **Honest note:** first-party auth means no social login, no magic links, no MFA out
> of the box. Those are the things a hosted provider gives you for free. If this ships
> as a real SaaS, moving to a provider (Supabase Auth, Clerk, WorkOS) is the right call
> — the `lib/auth` seam exists so that swap touches one module.

### 3.4 AI gateway

`lib/ai` exposes three capabilities — `generateRecipe`, `importRecipe`,
`improveRecipe` — behind one interface with two implementations:

1. **`OpenAICompatibleProvider`** — talks to any OpenAI-shaped `/chat/completions`
   endpoint (OpenAI, Groq, Together, OpenRouter, a local Ollama). Configured by
   `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL`. No vendor SDK, so switching providers is
   an env change.
2. **`HeuristicProvider`** — a deterministic, dependency-free fallback that runs when
   no API key is configured. It does real work: parses recipe markup
   (JSON-LD `schema.org/Recipe`, microdata, then heuristic text parsing) for imports,
   and does template-based composition against the ingredient database for generation.

The fallback matters. It means **every AI surface in the app is usable with no API
key**, imports from most recipe websites work without spending a token, and the
tests are deterministic. When a key *is* present the LLM path takes over and quality
goes up.

All model output is parsed through Zod schemas before it touches the database. An LLM
returning malformed JSON is an expected condition, not an exception — the gateway
retries once with the validation error fed back, then falls back to the heuristic.

#### On importing from Instagram / TikTok / YouTube

The brief calls this "extremely important", so it deserves a straight answer.

- **Websites and blogs: fully implemented.** Most recipe sites publish JSON-LD, and
  we parse it directly — this path is reliable and needs no AI.
- **YouTube: implemented via description + caption text**, which is where creators
  usually put the recipe.
- **Instagram / TikTok / Facebook: implemented as caption-based extraction**, and the
  app is explicit in the UI about what it can and can't reach. These platforms
  require authentication for programmatic access and their terms restrict scraping.
  We do not ship a scraper that pretends otherwise.
- **Paste-anything: fully implemented and the recommended path** for those platforms.
  Copy the caption, paste it in, and extraction runs on the text. This is the
  workflow that actually works reliably, so the UI leads with it rather than burying
  it behind a URL box that fails.

Video *transcription* (Whisper on the audio track) is the honest long-term answer for
Reels and TikToks. It's specified in `docs/ROADMAP.md` but not built, because it needs
media download infrastructure that is out of scope here.

### 3.5 Performance strategy

- Recipe library renders as a **Server Component** with filtering pushed into SQL;
  the client only hydrates the interactive filter bar.
- `next/image` with blur placeholders and explicit `sizes` for the photo-heavy grid.
- Recipe nutrition is **denormalized onto the recipe row** and recomputed on write.
  Summing ingredient macros on every read would make the library query O(recipes ×
  ingredients) — this is the one place denormalization clearly earns its keep.
- Planner and grocery mutations use **optimistic updates** via `useOptimistic`, so
  drag-and-drop and checkbox ticks feel instant.
- Service worker caches the app shell and visited recipes for **offline reading and
  cook mode** — the case that actually matters, since kitchens have bad Wi-Fi.

---

## 4. Data model

Fifteen core entities. Full definitions in `prisma/schema.prisma`.

```
User ─┬─ Profile              1:1   body stats, goals, preferences
      ├─ NutritionTarget      1:N   dated history, so changing goals doesn't rewrite the past
      ├─ Session              1:N
      ├─ Recipe               1:N   authored / imported / AI-generated
      ├─ Favorite             N:M   → Recipe
      ├─ Collection ── CollectionRecipe  N:M → Recipe
      ├─ CookLog              1:N   "recently cooked", ratings
      ├─ MealPlanEntry        1:N   (date, slot) → Recipe
      ├─ ShoppingList ── ShoppingListItem
      ├─ PantryItem           1:N
      ├─ BodyMeasurement      1:N
      ├─ ProgressPhoto        1:N
      ├─ DailyLog             1:N   water, steps, burn, weight
      └─ AiGeneration         1:N   audit trail of every AI call

Recipe ─┬─ RecipeIngredient   N:M   → Ingredient, with quantity + unit
        └─ RecipeStep         1:N

Ingredient                    canonical food + per-100 g macros + aisle + cost
```

### Decisions worth defending

**`MealPlanEntry.eaten` instead of a separate food-log table.** A planned meal and an
eaten meal are the same event at different times. One table means the dashboard reads
from the planner directly, and there's no reconciliation logic between "what I planned"
and "what I ate" — the classic source of drift in these apps.

**Nutrition targets are dated rows, not columns on Profile.** When the user switches
from cut to lean bulk, historical charts must still show the target that applied *at
the time*. Overwriting a column would silently rewrite history.

**Ingredients are canonical and shared; `RecipeIngredient` holds quantity + unit.**
This is what makes grocery-list merging possible: three recipes calling for chicken
breast in grams, ounces and "2 breasts" all resolve to the same `Ingredient` row and
sum correctly. Without a canonical layer, merging degrades to string matching.

**`Ingredient.gramsPerUnit` is a JSON map, not a column.** Conversions are
per-ingredient and irregular — a "clove" of garlic, a "breast" of chicken, a "cup" of
rice all need different factors, and volume→mass needs density. A JSON map keyed by
unit handles this without twenty nullable columns.

**Recipe `tags` and `mealTypes` are Postgres arrays with GIN indexes**, not a join
table. They're read-heavy, write-rare, and always queried as containment
(`tags @> ARRAY['air-fryer']`). A join table would add two hops for no benefit.

---

## 5. Design system

### Color

Built in **OKLCH**, because perceptual uniformity means a single lightness ramp looks
even across every hue — which is what stops a multi-colour macro chart from having one
band that visually shouts.

- **Base**: warm sand-neutral. Not cold grey. This is the single biggest lever on the
  "doesn't look like a fitness app" requirement.
- **Accent**: saffron. One accent, used sparingly, for primary action only.
- **Macros**: muted terracotta (protein), wheat (carbs), olive (fat), sage (fiber).
  Distinguishable without being loud, and they hold up in both themes.
- **Dark mode is a separate designed palette**, not an inversion. Surfaces lift with
  elevation the way iOS does; pure black is avoided because it makes photography look
  cut out.

### Typography

- **UI**: system stack (`-apple-system` / `Segoe UI` / `Inter`). Native rendering,
  zero network cost, zero layout shift.
- **Recipe titles and editorial headings**: an old-style **serif** stack
  (Iowan Old Style → Palatino → Georgia). This is the deliberate cookbook signal, and
  it's the detail that most separates this from a fitness app at a glance.
- **Numbers**: tabular figures everywhere (`font-variant-numeric: tabular-nums`) so
  macro columns don't jitter as values change.

No web fonts are downloaded. The tradeoff is less brand distinctiveness than a custom
typeface; the payoff is instant first paint, no FOUT, and an app that works fully
offline. For a daily-use tool that's the right trade.

### Motion

Spring-based, short (150–350 ms), and always interruptible. Shared-element transitions
carry recipe cards into the detail view. Everything respects
`prefers-reduced-motion` — the whole motion layer is gated on one hook.

---

## 6. Build order

1. Scaffold, tokens, design system primitives
2. Schema + migration + canonical ingredient database
3. Pure domain logic (nutrition, units, merging) **with tests first** — everything
   downstream depends on these being right
4. Auth, onboarding, app shell, command palette
5. Recipe library, detail, cook mode, collections
6. Meal planner with drag-and-drop
7. Grocery list + pantry
8. Dashboard + progress tracking
9. AI gateway and its three surfaces
10. PWA, offline, keyboard shortcuts
11. Verify: typecheck, unit tests, production build, smoke test

---

## 7. Scope boundaries

Stated plainly, because a plan that pretends everything is done is not a plan.

**Built and working end-to-end:** design system, auth, onboarding, recipe library with
all filters, recipe detail + scaling + cook mode, collections and favorites, weekly
meal planner with drag-and-drop, grocery generation with unit merging, pantry,
nutrition dashboard, macro calculator, progress tracking with before/after slider,
AI generate / import / improve (heuristic + LLM paths), PWA and offline shell,
command palette and keyboard shortcuts.

**Deliberately deferred** (documented in `docs/ROADMAP.md`): barcode scanning, voice
cooking mode, Apple Health / Google Fit sync, smartwatch, native push notifications
(the preference UI and scheduling model exist; delivery needs a push service and
platform keys), community and sharing, video transcription for Reels/TikTok, and
multi-user social features.

**Requires configuration to reach full quality:** the AI features run on the heuristic
provider until `AI_API_KEY` is set. Recipe photography uses a generated gradient
placeholder system until real images are supplied — a production launch needs licensed
food photography, which is a content problem rather than an engineering one.
