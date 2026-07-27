# Roadmap

What isn't built, why, and roughly what each would take. Ordered by value per
unit of effort rather than by how exciting it sounds.

---

## Near term

### Photo upload and storage
**Why it matters:** the recipe library is photo-led by design, and progress
photos are half the point of the progress screen. Both currently take a URL.

**What it needs:** an object store (S3 / R2 / Supabase Storage), a signed-upload
endpoint, client-side resize before upload, and `next/image` remote patterns
tightened from `**` to the actual CDN host. Private bucket, signed reads,
paths scoped by user id.

### Notification delivery
**Why it's not done:** the preference UI and schedule model are built and stored;
delivery needs VAPID keys, a push subscription table, a `push` handler in the
service worker, and a scheduler (cron or a queue) to fan out at the right local
time. That is infrastructure, not UI, and shipping a toggle that silently does
nothing would be worse than the current honest banner.

**Non-obvious part:** reminders are per-user *local* time. Store an IANA timezone
on the profile and schedule against it, or everyone west of Greenwich gets
their "lunch" reminder at breakfast.

### Recipe editing UI
`saveRecipe` already handles create *and* update, and every AI surface goes
through it. What's missing is only the form. It should reuse the ingredient
matcher so hand-typed ingredients resolve to canonical rows the same way
imports do.

---

## Medium term

### Video transcription for Reels and TikTok
**The honest answer to the brief's "extremely important" import requirement.**

Instagram, TikTok and Facebook require authentication to read posts
programmatically, and their terms restrict scraping. The app therefore does not
ship a scraper that pretends otherwise — it routes to the paste flow, which
works reliably.

The real solution is transcription: pull the audio track, run Whisper, feed the
transcript plus the caption to the extractor. That needs media download
infrastructure, a job queue (transcription is far too slow for a request cycle),
and a considered position on each platform's terms. Worth doing properly, not
worth faking.

### Barcode scanning
`BarcodeDetector` where available, ZXing as the fallback. The blocker isn't the
scanner — it's the food database. Barcodes need a product-level source (Open
Food Facts is the obvious open option) mapped onto the canonical ingredient
table, plus a story for the many products that won't be in it.

### Apple Health / Google Fit
Read steps, active energy and weight; write nothing at first. Apple Health has no
web API, so this means a thin native shell (or a Shortcuts-based import) rather
than anything in the browser. Google Fit's REST API is straightforward by
comparison. `DailyLog` is already shaped for it.

### Voice cooking mode
The Web Speech API covers "next", "back", "repeat" and "start timer", which is
95% of the value. It should degrade silently where unsupported and never be the
only way to do anything — a kitchen is a noisy place and recognition will fail.

---

## Longer term

### Weekly AI nutrition coach
A scheduled job that reviews the week — adherence, weight trend, protein
consistency, training days — and writes a short brief with one concrete
suggestion. The value is in restraint: one specific, actionable observation beats
a wall of generated encouragement, and the fastest way to make people ignore it
is to send it every day.

### Community, sharing and challenges
Recipe sharing needs a public/private model (`Recipe.isPublic` exists and
imported recipes are already private by default), plus moderation and an
attribution story for imported content. Non-trivial product and policy work, not
just features.

### Smartwatch
A watch app is mostly the cook-mode timer and a water tap. Both are already
modelled; this is a native surface, not a web one.

---

## Scaling notes

Things that are fine now and will not be at 10,000 recipes or 10,000 users:

- **The command palette loads a 500-recipe index per session.** Correct at this
  size, wrong at scale — move to server-side search (Postgres full-text, or
  Meilisearch/Typesense) when the library outgrows a single fetch.
- **`searchRecipes` re-ranks in JavaScript after the SQL query.** Fine while the
  result set is bounded at 60. Past that, the affinity score belongs in SQL as a
  computed column or a materialised view.
- **Recipe nutrition is denormalised onto the recipe row.** Correct, but it means
  changing an `Ingredient`'s macros leaves every recipe using it stale. Needs a
  background recompute job triggered on ingredient writes.
- **`AiGeneration` stores full input and output payloads.** Good for provenance,
  and it will become the largest table in the database. Needs a retention policy.
