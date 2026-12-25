# Metrology Start for Chromium

A Manifest V3 new tab page: plain ES modules and CSS, no framework, no runtime dependencies, no build step. The folder is the extension.

## Read first

- [docs/architecture.md](docs/architecture.md): what each file does and the rules between them
- [docs/design-spec.md](docs/design-spec.md): sizes, colors, and motion, taken from Metrology Start
- [docs/glossary.md](docs/glossary.md): the terms to use in code and interface text
- [docs/test-checklist.md](docs/test-checklist.md): what the tests can't cover

## Commands

- `npm test`: unit tests, about 1 second
- `npm run test:e2e`: browser tests, about a minute. Run `npx playwright install chromium` once first

## Rules

- **No name at the top level may start with `_`,** except `_locales`, or the browser refuses to load the folder.
- **Nothing remote without a reason:** the only hosts named in the code are Open-Meteo's two and Bing's, and a test checks it. Any other site is one the user added.
- **Ask late:** request a permission from the click that needs it, before any `await`, or the browser refuses. New permissions go in `optional_permissions`.
- **Type:** fonts, text sizes, and weights are only in `styles/type.css`, as `--font*`, `--size-*`, and `--weight-*`.
- **Dimensions:** the start page's sizes, paddings, and gaps are in `styles/dimensions.css`, as `--dim-*` and `--space-*`. Code reads them with `length()` in `src/view/dom.js`, never as numbers.
- **Never `innerHTML`:** build elements with `el()` in `src/view/dom.js`, as titles come from feeds and pages.
- **Interface text:** only in `_locales/en/messages.json`, through `t()`. Sentence case, US spelling, Oxford commas, "..." when it opens a dialog, "Select" rather than "click". A test finds missing and unused text.
- **Calendar links are secrets:** show only their host, and never log them.
- **Metrology Start is the reference:** match its wording, sizes, and layout keys. `tests/fixtures/ics-*`, `feed-*`, and `layout-*` are its own.
- **Layout changes** need `readLayout`, `writeLayout`, and a round-trip test, all in the same edit.
