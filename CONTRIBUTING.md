# Contributing

## Architecture is spec'd, not folklore

[`AGENTS.md`](AGENTS.md) is the architectural authority for this repo — for
human contributors and AI agents alike. Read **Core Philosophy** and
**Decision Procedures** before proposing structural changes (new components,
Context, `useEffect`, Route Handlers). It exists so two people arrive at the
same decision from the same facts without re-litigating past PRs.

Anything it prohibits has an **Exception Process** — agreed with a maintainer
*before* the crossing code is written, not justified in a comment afterward.

## Setup

```bash
npm install
cp .env.example .env.local   # optional: set TEBEX_PUBLIC_TOKEN, or work with the demo store
npm run dev
```

## Before opening a PR

| Command | Must be |
|---|---|
| `npm run lint` | clean (Biome — lint + format) |
| `npm run typecheck` | clean (`next typegen` + `tsc --noEmit`; no token needed) |
| `npm run test` | green (Vitest unit suite) |
| `npm run test:e2e` | green (Playwright, against a production build) |

CI runs the same four on every pull request and every push to `main`. `npm run format` applies Biome's
fixes.

`npm run test:e2e` builds the app and runs it against a fixture Tebex server, so
it needs no token; run `npx playwright install chromium` once first. It covers
the route layer, the basket and checkout flows, and real-browser accessibility.

## Conventions

- **Tests live beside the code** they cover (`foo.test.ts` next to `foo.ts`).
  `test/` is cross-cutting setup only. No coverage threshold — add tests with
  the behavior they pin, not to chase a number.
- **A change that sets or relies on an ARIA role, a live region, or focus
  behavior** is not done on a green jsdom run alone — verify it once against a
  real browser's accessibility tree (see `AGENTS.md` → Testing Requirements).
- **Markdown is git-ignored by default** (`.gitignore`'s `*.md`) to keep
  agent-generated scratch files out. Intentional docs are allow-listed by
  exact name — add a `!/your-doc.md` line if you're adding one.
- **`next dev` rewrites the agent block at the top of `AGENTS.md`.** Commit
  that change together with your work so the tree stays clean; don't fight it
  in review.
- Commit messages: short imperative subject ("Add X", "Fix Y"), like the
  existing history.

## What's intentionally out of scope

Purchase history, multi-currency/locale switching, Route Handlers, middleware,
a database, and an admin/CMS layer are all deliberate non-goals — see
`AGENTS.md` and the README. Propose them through the Exception Process, not as
a surprise in a PR.

## Maintaining

Everything needed to run this project is in this repository and its issues.
`main` is protected: a change goes in through a pull request with green CI that
is up to date with `main`. Merging deploys the demo through Vercel.

| When | What happens by itself | What is left for you |
|---|---|---|
| Weekly | Dependabot opens update PRs | Merge the green ones. For a red one, fix it on a branch or close it. Read the changelog before a major version |
| Mondays | [Tebex schema sync](.github/workflows/tebex-schema-sync.yml) opens an issue if Tebex changed its API, with the new types on a branch | Open the PR, go through the checklist in the issue, then merge |
| After a merge | Vercel deploys, then [Live site](.github/workflows/smoke.yml) opens a few pages | If a page fails, it opens an issue. Use Instant Rollback in Vercel, then revert the merge |

To release, write the notes and tag `main`:
`gh release create v0.3.0 --target main --generate-notes`. Nothing is published
to a registry. Forks follow `main` or a tag.
