# Test Plan

Master test plan for [Filozofia Testowania](https://testofilos.pages.dev/).

## Core Scope

1. **Language Switching** (`@smoke`, `@e2e`):
   - Polish default view, English translation, and two-way toggling.
2. **Content & Component Parity** (`@regression`, `@data`):
   - 14 TOC chapters mirrored in PL and EN.
   - 7 Laws of Testing present in both languages.
   - Footnotes and backlink integrity.
3. **Links & Network Integrity** (`@links`, `@api`):
   - Fast HTTP verification of external citations (zero 404/500 errors).
   - Zero console errors during interactions.
4. **Accessibility** (`@a11y`):
   - WCAG 2.1 AA automated compliance via axe-core.
   - Keyboard tab navigation focus states.
5. **Visual Regression** (`@visual`):
   - CSS styling variables (`--bg: #fafafa`, `--text: #111`).
   - Overflow prevention and header visual snapshot.

## Where Tests Run

- **Locally (default)**: run `npm test` (or a tagged subset) before pushing. A failure in `@smoke` or `@a11y` means: do not push.
- **GitHub Actions (on demand only)**: `.github/workflows/tests.yml` runs type checking and the full suite only when started by hand, optionally also a smoke test of the live site. Test reports and failure traces are retained for 14 days.
- Deployment (`.github/workflows/deploy.yml`) only builds and deploys; it runs no tests.

## Developer Workflow

- **Test IDs**: supports `data-testid` attributes alongside DOM IDs.
- **Shift-Left Pre-commit**: Husky runs `tsc --noEmit` before commits.

## Test Tags

| Tag | Target | Trigger | Gate Role |
|---|---|---|---|
| `@smoke` | Language and core flow | Locally before push | Push Blocker |
| `@a11y` | WCAG 2.1 AA | Locally before push | Push Blocker |
| `@regression` | Parity and sections | Locally before push | Quality Gate |
| `@links` | External link checking | Locally / on demand | Quality Monitor |
| `@visual` | Layout and snapshots | Locally on UI changes | Visual Gate |
