# CLAUDE.md

Guidance for AI assistants working in this repository.

## What this is

**Sonari** is a marketing + commission site for "Sonari" — a service that
produces a one-of-a-kind song written for *one specific person*, paid for by
someone who loves them. The product positioning: a song is generated at the
intersection of three axes — the recipient's **primary Life Driver**, their
**generational sonic era** (the music of their formative years, ~ages 12–25),
and their **personal story**.

The repo also hosts **AlignIQ**, a standalone self-assessment that measures the
same three Life Drivers (Appetite, Approval, Ambition) and produces a
personalized archetype report. AlignIQ is deliberately independent of the song
commission flow — keep it that way unless asked otherwise.

Both are positioned as products of "The Compass Institute."

## Tech stack

- **React 19** + **react-router-dom 7** (client-side routing, `BrowserRouter`)
- **Vite 8** build tool (`@vitejs/plugin-react`), ESM (`"type": "module"`)
- **Netlify** hosting + **Netlify Functions** (serverless, Web `Request`/`Response` API)
- **Plain CSS** — no CSS framework. Global `src/index.css` (design tokens as CSS
  variables: `--gold`, `--cream`, `--deep`, etc.) plus component-scoped CSS files.
- No TypeScript, no test framework, no linter config. JS + JSX only.
- External services: **Resend** (email), **Anthropic API** (lyric generation),
  **APIPASS** (Suno song rendering).

## Commands

```bash
npm run dev      # Vite dev server on :5173
npm run build    # production build → dist/
npm run preview  # preview the production build
```

There is **no test or lint command**. Verify changes by running `npm run dev`
and exercising the UI, and `npm run build` to confirm the bundle compiles.

To exercise Netlify Functions locally you need the Netlify CLI
(`netlify dev`), since `/api/*` paths are served by functions, not Vite. The
functions also require environment variables (see below) to do anything real.

## Routes (`src/App.jsx`)

| Path               | Page                       | Purpose                                  |
|--------------------|----------------------------|------------------------------------------|
| `/`                | `pages/Home.jsx`           | Marketing landing page                   |
| `/commission`      | `pages/Commission.jsx`     | 5-step intake form → orders a song       |
| `/assessment`      | `pages/AssessmentPage.jsx` | AlignIQ assessment (intro → demographics → questions → results) |
| `/test/assessment` | `pages/AssessmentTest.jsx` | Dev/QA harness for the Assessment component |

`netlify.toml` redirects all unmatched paths to `/index.html` (SPA fallback).

## Directory map

```
src/
  main.jsx                 # entry: BrowserRouter + App
  App.jsx                  # route table
  index.css                # global styles + design tokens
  pages/                   # one file per route (+ matching .css where needed)
  components/
    IntakeForm/            # the 5 commission steps (StepRecipient, StepCharacter[Enhanced],
                           #   StepMoments, StepSound, StepGift)
    Assessment/            # Assessment (flow), AssessmentScreen (questions),
                           #   AssessmentResults (report), index.js barrel, Assessment.css
  data/                    # questions_{18_24,25_34,35_44,45_plus}.json — 62-question banks
  utils/
    formData.js            # dropdown option lists for the commission form
    eras.js                # birth year → musical era (client-side display)
    assessmentScoring.js   # AlignIQ scoring (question→driver map, normalization, ranking)
    archetypeDefinitions.js# 6 three-driver archetypes + getArchetype()
netlify/functions/         # serverless backend (see pipeline below)
aligniq_questions_*.md     # human-readable source-of-truth for the question banks
index.html                 # HTML shell, loads Google Fonts (Cormorant Garamond, Jost, Pinyon Script)
```

## The song commission pipeline

This is the most important workflow to understand. The form posts once; the
backend chains three functions. **The commission UI does not wait for the
chain** — it flips to a confirmation screen immediately and fires the request
with `keepalive: true`, because the chain routinely takes 15–20s.

```
Commission.jsx  ──POST /api/submit-order──▶  submit-order.js
                                              │
                                              ├─▶ Resend: email the order to the operator
                                              │
                                              ├─▶ POST /api/analyze-submission ──▶ Anthropic API
                                              │      returns { lyrics, title, style }
                                              │
                                              └─▶ POST /api/create-song ────────▶ APIPASS (Suno)
                                                     starts async render, returns taskId
                                                     callbackUrl → song-webhook
                                                                          │
APIPASS (when render done) ──POST /.netlify/functions/song-webhook──▶ song-webhook.js
                                                                          └─▶ Resend: email the MP3/cover link
```

Function-by-function:

- **`submit-order.js`** (`/api/submit-order`) — orchestrator. Emails the full
  order to the operator via Resend, then chains to `analyze-submission`, then
  (if lyrics came back) to `create-song`. Failures in the chain are logged but
  don't fail the request.
- **`analyze-submission.js`** (`/api/analyze-submission`) — calls the Anthropic
  API (`claude-sonnet-4-6`) with a tool-use schema (`write_song`) to return
  `{ lyrics, title, style }`. Contains the **canonical songwriting system
  prompt** (fixed 11-section song structure), the **era → sonic-hint map**, and
  the **vocal-style → Suno descriptor map**. This is where most song-quality
  tuning happens.
- **`create-song.js`** (`/api/create-song`) — posts lyrics/title/style to
  APIPASS (`suno/generate`, model `V5`). Encodes recipient/sender/title into the
  webhook callback URL as query params so the webhook needs no datastore.
- **`song-webhook.js`** (`/.netlify/functions/song-webhook`) — APIPASS calls
  this when the render finishes; on `state === 'success'` it emails the audio +
  cover-art links to `NOTIFY_EMAIL`.

`netlify.toml` raises the timeout on `submit-order` and `analyze-submission` to
26s (default 10s would cut the Anthropic call off mid-chain).

### Conventions in the pipeline

- Functions use the **Netlify Functions v2 / Web API** form: `export default
  async (req, context) => Response` with `export const config = { path: '...' }`.
- **`gender` vs `vocalGender`**: `gender` is the *recipient's* gender;
  `vocalGender` is the *singing voice* the buyer chose (Step 4 — which column
  they picked). Older submissions may lack `vocalGender`, so both
  `submit-order.js` and `analyze-submission.js` fall back to `gender`. Preserve
  this fallback.
- **Vocal descriptors never leak the customer-facing label or artist anchors to
  Suno** — only the long descriptor strings in `VOCAL_DESCRIPTORS` /
  `VOCAL_DESCRIPTORS_GENDERED` are sent. "Melodic Rap & Sing" is the one label
  shared across genders and is resolved at runtime by `getDescriptor`.
- Never put real artist names into the Suno `style` string (the system prompt
  enforces this).

### Required environment variables (Netlify dashboard, not committed)

| Var                 | Used by                                   |
|---------------------|-------------------------------------------|
| `RESEND_API_KEY`    | submit-order, song-webhook                |
| `ANTHROPIC_API_KEY` | analyze-submission                        |
| `APIPASS_API_KEY`   | create-song                               |
| `NOTIFY_EMAIL`      | song-webhook (where finished songs go)    |
| `URL`               | submit-order (site base for internal chain; falls back to the prod URL) |

Note: operator notification addresses are currently **hardcoded** in
`submit-order.js` (`to: ['stevewgriffin@gmail.com']`) and the APIPASS callback
base URL is hardcoded in `create-song.js`. Be aware when changing deploys.

## The Commission intake form

`Commission.jsx` is a 5-step wizard (`StepRecipient`, `StepCharacter`,
`StepMoments`, `StepSound`, `StepGift`).

- Step state and answers **persist in `localStorage`** (`sonari-step`,
  `sonari-data`) so a refresh doesn't lose progress; both are cleared on submit
  or "Start over".
- Per-step required-field validation lives in `getMissing(step, data)`. If you
  add or rename a field, update both `INITIAL` and `getMissing`.
- Option lists (relationships, drivers, occasions, vocal styles, tempos,
  feelings, birth decades) live in `src/utils/formData.js`. The vocal-style
  `id` is the **canonical key that must match** the keys in
  `analyze-submission.js`'s descriptor maps — keep them in sync.
- `StepCharacterEnhanced.jsx` exists alongside `StepCharacter.jsx`; the wizard
  currently imports `StepCharacter`. Check imports before assuming which is live.

## The AlignIQ assessment

- **62 Likert (1–5) questions per age band.** Four question banks in
  `src/data/*.json`, keyed by age range (`18-24`, `25-34`, `35-44`, `45+`); the
  same question IDs carry age-appropriate wording. The `aligniq_questions_*.md`
  files at repo root are the human-readable source of truth — keep JSON and MD
  in step if you edit questions.
- `AssessmentScreen.jsx` randomizes question order with a **deterministic
  seeded shuffle** keyed off `respondentId` (same respondent → same order) and
  auto-saves progress to `localStorage` (`aligniq-*` keys).
- **Scoring** (`utils/assessmentScoring.js`): `QUESTION_DOMAIN_MAP` maps each
  question ID → driver (Appetite/Approval/Ambition) + subdomain, with some
  reverse-scored items (`6 - value`). Scores normalize to 0–100 and rank the
  three drivers. **Note the known mismatch:** the file comments document
  18/18/26 questions, but the map currently defines only 54 entries (18
  Appetite, 16 Approval, 20 Ambition) of the 62 question IDs. Scoring
  normalizes by *answered* counts so it still produces a ranking, but unmapped
  IDs log `Unknown question ID` warnings and don't contribute — don't assume the
  map is exhaustive; verify before relying on counts.
- **Archetypes** (`utils/archetypeDefinitions.js`): all 6 permutations of the
  three drivers map to a named archetype (Trailblazer, Architect, Pioneer,
  Catalyst, Conductor, Anchor) with summary/strengths/considerations/work/
  relationships copy. `getArchetype({primary, secondary, tertiary})` looks up by
  `Primary-Secondary-Tertiary` key.

## Conventions & gotchas

- **Functional components + hooks only.** No class components, no Redux —
  local `useState` and `localStorage` are the only state stores.
- **2-space indent, no semicolons** in the existing JS/JSX. Single quotes.
  Match the surrounding style.
- Styling is via CSS variables defined in `src/index.css` and component CSS.
  Inline `style={{}}` objects are used liberally in pages — that's the existing
  idiom, not a smell to refactor away.
- `.claude` is gitignored (along with `node_modules`, `dist`, `.netlify`,
  `.DS_Store`).
- Branding: the public product is **Sonari**; AlignIQ is a separate sub-brand
  and recent history deliberately removed Sonari branding from the assessment
  ("it's completely independent"). Don't reintroduce cross-branding without a
  reason.

## Git workflow for this environment

- Develop on the assigned feature branch; create it locally if missing.
- Commit with clear messages; push with `git push -u origin <branch>`.
- Do **not** open a pull request unless explicitly asked.
- Do not push to `main` without explicit permission.
