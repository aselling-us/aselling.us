# aselling.us

[![Playwright Tests](https://github.com/aselling-us/aselling.us/actions/workflows/playwright.yml/badge.svg)](https://github.com/aselling-us/aselling.us/actions/workflows/playwright.yml)

[![Unit Tests](https://github.com/aselling-us/aselling.us/actions/workflows/unit-tests.yml/badge.svg)](https://github.com/aselling-us/aselling.us/actions/workflows/unit-tests.yml)

[![Deploy](https://github.com/aselling-us/aselling.us/actions/workflows/deploy.yml/badge.svg)](https://github.com/aselling-us/aselling.us/actions/workflows/deploy.yml)

Personal site built with [Astro](https://astro.build), deployed to GitHub Pages. Contains public data of projects, places, media, and my in progress blog.

## Commands

- `npm run dev` — dev server
- `npm run build` — static build to `dist/`
- `npm run preview` — serve the built site
- `npx playwright test` — end-to-end tests (builds the site and serves it before running)
- `npm run test:unit` — unit tests for `scripts/`; `cd worker && npm test` for the subscribe Worker's own suite
- `npm run spellcheck` — print out misspelled or unrecognized words
- `npm run spellecheck:add-words` — add all unrecognized words to internal dictionary

To email yourself a test announcement for a draft or published post:

```sh
node --env-file=.env scripts/notify-blog-subscribers.mjs \
  --test-to me@gmail.com src/content/blog/drafts/[SLUG].md
```

Test mode sends only to the address supplied, ignores the subscriber lists,
and marks the subject `[TEST]`. The email's post link points to the published
URL, so it will not work until the draft is published. Add `--dry-run` to check
which post and recipient would be used without sending an email.
