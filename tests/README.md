# Tests

These tests use mocked APIs and dummy credentials. They do not connect to Supabase or prove production RLS behavior. Follow the live security checklist in SETUP.md before publishing real data.

## Subtitle/URL unit tests

Node.js 20 or newer, no dependency installation:

```bash
npm test
```

## Browser client integration tests

Python 3 with Playwright and its Chromium headless browser:

```bash
python -m pip install playwright
python -m playwright install chromium --only-shell
python tests/browser_test.py
```

Playwright bypasses page CSP only inside the test context so its evaluation helpers can inspect the page; production files keep their CSP. The test starts a temporary local HTTP server, injects public mock settings, and intercepts backend requests. It checks administrator sign-in/membership, text updates, private-upload request flow, replacement cleanup, draft creation, unpublish, deletion, text escaping, subtitle synchronization, no static fallback after configured API failure, logout, and denial of a non-admin login. Fixture bytes used for upload requests are not valid audio and are never sent to a real storage service.

## Playback function tests

```bash
npx --yes tsx --test tests/edge.test.ts
```

This downloads the test runner if needed. It runs the Edge Function with mocked Deno environment and fetch: no production service key or Supabase instance is used. It covers missing/unpublished records, fixed signing paths/expiration, legacy URLs, ID validation, request-size limits, origin/method checks, and rejecting malformed stored paths.

## SQL

`supabase/schema.sql` has been syntax-parsed as PostgreSQL, not executed against your project. Real RLS behavior, storage policy enforcement, authentication settings, browser CORS, and your deployment still need live verification.
