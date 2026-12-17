# Kanso Notes (簡素)

A small, self-hosted markdown notebook. Notes are plain `.md` files on disk —
this app is just a nice editor in front of them.

- **Notes are files.** One folder per user, one note per file. The note title
  is the filename (without `.md`). Back it up with `rsync`, edit it in `vim`,
  version it with git — whatever you like.
- **Rich editor, instant formatting.** [Milkdown](https://milkdown.dev) (WYSIWYG)
  with a raw-Markdown toggle when you want to see the source. Autosaves as you
  type.
- **No sign-up.** Accounts are created on the server with a shellscript.
  Sessions are secure httpOnly cookies; passwords are scrypt-hashed.

## Development

```sh
pnpm install
./scripts/user.sh add dev      # create a local account
pnpm dev
```

Then open <http://localhost:5173> and log in.

## Accounts

All account management happens through `scripts/user.sh` (run from the repo
root; it wraps `src/lib/server/users-cli.ts`):

```sh
./scripts/user.sh add alice      # prompts for the password twice
./scripts/user.sh passwd alice   # reset a password
./scripts/user.sh remove alice   # delete the account (notes on disk are kept)
./scripts/user.sh list
```

Usernames are 2–32 characters: lowercase letters, digits and `. _ -`.

## Data

Everything lives in `DATA_DIR` (default `./data`, relative to where the server
starts):

```
data/
├── users.json      # accounts (scrypt salt + hash, never plaintext)
├── sessions.json   # hashed session tokens with expiry
└── users/
    └── alice/
        └── Meeting notes.md
```

`data/` is git-ignored. Protect it with filesystem permissions — it contains
your whole notebook.

## Environment variables

| Variable          | Default       | Meaning                                                                                                                                                 |
| ----------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`            | `3000`        | HTTP port the Node server listens on                                                                                                                    |
| `HOST`            | `0.0.0.0`     | Bind address                                                                                                                                            |
| `DATA_DIR`        | `./data`      | Where accounts, sessions and notes live                                                                                                                 |
| `SECURE_COOKIES`  | production on | Set `0` to send session cookies over plain HTTP (only for local testing)                                                                                |
| `PROTOCOL_HEADER` | —             | Set to `x-forwarded-proto` behind a reverse proxy                                                                                                       |
| `HOST_HEADER`     | —             | Set to `x-forwarded-host` behind a reverse proxy                                                                                                        |
| `ORIGIN`          | —             | Full public origin, e.g. `http://notes.lan:3000`. Set when serving **directly** over plain HTTP without a reverse proxy; leave unset behind a TLS proxy |

## Deployment

```sh
pnpm build
PORT=3000 node build/index.js
```

> **Note on plain HTTP:** the Node adapter assumes requests are `https` (the
> usual case behind a TLS-terminating proxy). If you serve `node build/index.js`
> directly over plain HTTP, CSRF protection rejects every form submission with
> _"Cross-site POST form submissions are forbidden"_. Fixes, depending on how
> you run it:
>
> - **Local iteration:** use `pnpm dev` (no such restriction in dev mode).
> - **Behind a TLS proxy (recommended):** set
>   `PROTOCOL_HEADER=x-forwarded-proto` + `HOST_HEADER=x-forwarded-host`.
> - **Direct, no proxy, plain HTTP:** set `ORIGIN` to the exact URL you browse
>   to, e.g. `ORIGIN=http://localhost:3000 node build/index.js`. (Passwords
>   travel unencrypted — fine on a trusted LAN, not on the open internet.)

### nginx + systemd

```nginx
server {
    listen 443 ssl http2;
    server_name notes.example.com;

    ssl_certificate     /etc/letsencrypt/live/notes.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/notes.example.com/privkey.pem;

    client_max_body_size 2m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
    }
}
```

```ini
# /etc/systemd/system/kanso-notes.service
[Unit]
Description=Kanso Notes
After=network.target

[Service]
User=kanso
WorkingDirectory=/srv/kanso-notes
Environment=PORT=3000
Environment=DATA_DIR=/srv/kanso-notes/data
Environment=PROTOCOL_HEADER=x-forwarded-proto
Environment=HOST_HEADER=x-forwarded-host
ExecStart=/usr/bin/node build/index.js
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

After `systemctl daemon-reload && systemctl enable --now kanso-notes`, create
accounts with `sudo -u kanso ./scripts/user.sh add <name>` in the deploy
directory.

## Security notes

- Passwords are hashed with scrypt (N=16384); only the salt + hash are stored.
- Session tokens are 256-bit random values; only their SHA-256 hash is written
  to disk, so stealing `sessions.json` does not hand over usable tokens.
- All mutating requests are checked against the `Origin` header (SvelteKit's
  built-in CSRF check plus a same-origin guard for the JSON API).
- Login attempts are rate-limited per IP (10 failures / 15 minutes, in-memory).
- Note names are validated so they can never escape the user's folder.
