# kanso-notes

Self-hosted markdown notebook: SvelteKit 3 + Svelte 5 (runes) on Node, notes stored
as plain `.md` files, Milkdown Crepe WYSIWYG editor. Single-package pnpm repo, no CI,
no test suite.

## Commands

- `pnpm dev` — dev server (port 5173). Create a login first: `./scripts/user.sh add dev`.
- `pnpm check && pnpm lint && pnpm build` — the full verification pipeline (there are
  no tests; this is what "green" means).
- `pnpm format` — Prettier (`--write`). Config: tabs, single quotes, no trailing
  commas, width 100. `pnpm lint` runs `prettier --check` first and fails on drift.
- `pnpm start` — run the production build (`node build/index.js`, after `pnpm build`).
- pnpm 11 with `engineStrict: true` (see `pnpm-workspace.yaml`); `allowBuilds: esbuild` is required there.

## Kit 3 quirks (cost real debugging time)

- All kit config lives in `vite.config.ts` as `sveltekit({ ... })` plugin options —
  Kit 3 deprecated `svelte.config.js` (do not add one). Svelte 5 runes are force-enabled
  there via `compilerOptions.runes`.
- Form `actions` are **only valid in `+page.server.ts`**; exporting them from a
  `+layout.server.ts` fails the build. The "new note" action therefore lives in
  `src/routes/notes/+page.server.ts` and the sidebar form posts to `/notes?/create`.
- `resolve()` no longer exists in `$app/navigation` in Kit 3. The stale
  `svelte/no-navigation-without-resolve` rule is disabled in `eslint.config.js` —
  keep plain `href="/..."` links.
- `#lib/...` imports work for `.svelte` components/assets, but `#lib/server/*.ts`
  fails svelte-check. **Always import server modules with relative paths**
  (`../../lib/server/notes`).
- `pnpm check` runs `svelte-kit sync` first; invoking `svelte-check` directly without
  it fails on `./$types` imports.

## Server-side rules

- `src/lib/server/*` must use `process.env` only — **never** `$env/*` imports.
  `scripts/user.sh` runs `src/lib/server/users-cli.ts` directly under Node's native
  TS type-stripping (no vite), and it imports those modules. Keep `.ts` extensions
  in their relative imports (`./users.ts`) so Node can resolve them.
- Passwords go through stdin, never argv (see `users-cli.ts`).
- Auth lives in `src/hooks.server.ts`: sets `locals.user`, guards `/notes*` and
  `/api/*` (401 JSON for API, redirect for pages), and does a custom same-origin
  check on non-GET requests — Kit's built-in CSRF only covers form content types,
  while the autosave API takes `text/plain` PUT/POST bodies.
- All disk writes are atomic (tmp file + rename). Keep it that way.

## Editor (Milkdown Crepe 7.25)

- Crepe 7.25 has **no built-in source-mode toggle**; `NoteEditor.svelte` hand-rolls
  the Rich text/Markdown switch using `setMarkdown()` with an `applying` flag to
  suppress the `markdownUpdated` echo loop.
- `frame.css` and `frame-dark.css` clash if both load — exactly one is
  dynamically imported in `onMount` based on `prefers-color-scheme`. Don't
  statically import either in `app.css`.
- **Svelte 5 `onDestroy` runs on the server** (it registers into the SSR renderer's
  teardown), so `window`/`document` access inside it crashes every SSR page render
  with "window is not defined". Client-only teardown belongs in the function
  returned from `onMount` — that is the only client-guaranteed hook.
- SSR of a note page must produce markup containing `editor-area`; if a smoke test
  returns 500 or empty markup there, an editor/teardown bug like the above is the
  first suspect. curl-only testing misses hydration bugs — always check that SSR HTML.

## Data & runtime

- `DATA_DIR` (default `./data`) holds `users.json`, `sessions.json` (hashed tokens)
  and `users/<name>/*.md`. Git-ignored — never commit it.
- adapter-node computes self-origin as `https://<host>`, so **a production build
  served over plain HTTP rejects all form POSTs with 403** ("Cross-site POST form
  submissions are forbidden"). Fixes: `pnpm dev` for local work;
  `PROTOCOL_HEADER=x-forwarded-proto` + `HOST_HEADER=x-forwarded-host` behind a
  TLS proxy; runtime `ORIGIN=http://<host>:<port>` when serving plain HTTP with
  no proxy. Dev mode skips Kit's origin check entirely, so this only bites prod.
- Manual smoke test against a prod build (`SECURE_COOKIES=0 node build/index.js`):
  curl needs `Origin: https://<host>` (matching the adapter's assumed origin), a
  form content-type for actions, and `Accept: text/html` to see 303 redirects.
- Full deployment docs (nginx + systemd, env table): see `README.md`.
