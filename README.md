# rionlyu.com

Blood 0.0.19 HTTP application for Beniamin Kmieć’s technical blog. The HTML, feeds, routing, proxy checks and contact workflow are generated or handled in Blood. The browser assets are self-hosted, including a Blood WebAssembly module for [Soft Tissue](https://rionlyu.com/blot). No Go toolchain is needed to build or run the site. Cloudflared and Caddy are separate deployment infrastructure.

## Run and test

With the matching SDK, Clang, libcurl and OpenSSL development files, run from the repository root:

```sh
blood pkg fetch
blood check
blood test --release
blood run
```

Open `http://localhost:8080`. Development listens on loopback. `PORT=9090 CANONICAL_ORIGIN=http://localhost:9090 blood run` selects another port. The development `devnull` provider discards synthetic submissions. Production rejects it. The application reads environment variables, not `.env` files. Compose uses a protected host file.

Alternatively, use Docker on native Linux amd64 or arm64, including Docker Desktop’s native Linux VM. The amd64 compiler can fail under Rosetta on Apple Silicon. The Dockerfile checks the SDK archive against a pinned SHA-256 and runs the release tests before compiling the server.

```sh
docker build -t rionlyu-blog:local .
python3 tools/test_http.py rionlyu-blog:local
```

The HTTP suite uses a read-only container without external networking and no real webhook. On a native Linux Docker host with OpenSSL, run `python3 tools/test_ingress.py rionlyu-blog:local` for the production-mode checks. They use two peers on an internal bridge and a temporary HTTPS receiver bound to its gateway. No public ports or production credentials are needed.

Use Node.js 24.8+ with `npm ci && make assets` to regenerate the fingerprinted browser bundles. `make check` also needs Python 3.10+ and Docker.

For browser tests, run `npm ci`, `make build`, then `npm run test:e2e`. On a fresh Linux runner install Chromium and its dependencies first with `./node_modules/.bin/e2e-web install chromium --with-deps`. The e2e.com runner starts a loopback-only process per viewport with a fresh port and `CONTACT_PROVIDER=devnull`. It checks article navigation, horizontal overflow, form error focus, cleared private fields, and recovery from an oversized POST with a valid 5,000-character Unicode message. This does not verify webhook delivery. Tests use exact assertions, no model credentials or hosted browser. CI sets `E2E_DOCKER=1` to exercise the built image on Linux instead of a local binary. Reports stay under `.e2e/`.

## Soft Tissue

`/blot` is a 72-second interactive sound piece. Press the body or hold Space to play a fourth, wordless voice. Drag vertically to change its pitch. The three speaking voices were synthesized offline. There is no microphone, hosted inference or account requirement.

`web/blot/tissue.blood` uses `ui.canvas` coordinates, paths and clocks to deform a 33 × 33 spring mesh and pull filaments toward a hand. Blood’s `audio` package supplies the formant filter for a loop at 48 kHz. Web Audio sends a window of the mixed signal back to Blood each frame. WebGL2 draws the three illustrated layers; browsers without WebGL2 can still play the score over the layered images.

The compiled module is checked in so normal site builds need no WebAssembly toolchain. To change it, use Blood 0.0.19, a Clang that targets `wasm32`, and `wasm-ld` (set `BLOOD_CC` and `BLOOD_WASM_LD` if needed). From `web/blot`:

```sh
blood pkg fetch
blood check
blood build tissue --emit cdylib --target wasm32 --release -o ../assets/src/tissue.wasm
chmod 644 ../assets/src/tissue.wasm
```

Run `make assets` from the root to fingerprint the module, verify the exported functions and test the mesh and vocal loop. Run `npm run test:e2e` after building the server to exercise both viewports, playback, the conditional spoken line, captions and replay.

## Pierogi 504

`/pierogi` serves a Polish Christmas tool-calling benchmark. To refresh the bundled, sanitized export, run this from the external `pierogi-504` project:

```sh
npm run export:blog -- /path/to/rionlyu-pierogi
```

This writes `web/assets/src/pierogi/` in the blog. From the blog root run `npm ci && make assets`. Review and check in both the export and `web/assets/dist/` together. The build fingerprints the three fonts, rewrites their relative CSS URLs and fingerprints the bundled assets. Docker uses the checked-in output.

Blood reads `dist/pierogi.html` once at startup and replaces `@@ORIGIN@@` with the configured origin and `@@CSS@@`, `@@JS@@`, `@@CARD@@`, `@@ICON@@` with rooted asset paths. The export is trusted site code: review it before publishing and keep scripts external and self-hosted for the site CSP.

## Request paths

- `main.blood`, `settings.blood` and `ingress.blood` configure a cleartext HTTP/1.1 listener, check the socket peer and drain on termination.
- `pages*.blood` builds the index, articles, projects, contact shell, not-found page, RSS, robots and sitemap. `snapshot.blood` loads assets by manifest and prepares the compressed and uncompressed responses.
- `routes.blood` and `responses.blood` implement canonical redirects, headers, conditional requests and a bounded contact worker lane. A slow webhook must not block the public request loop.
- `contact*.blood` handles CSRF, shape and field checks, honeypot, rate limits and normal or HTMX responses. `native*` binds the security libraries. A production success response requires provider acceptance, not merely a completed connection.

## Publish an article

Create a UTF-8 file under `content/posts/` with YAML front matter:

```md
---
title: A precise title
slug: a-precise-title
date: 2026-07-22
summary: One line for lists and metadata.
draft: false
---

The first paragraph goes here.
```

Use lowercase ASCII letters, numbers and single hyphens for the slug. Keep an existing slug stable. The server loads `content/` and `web/assets/dist/` once at startup. The image contains both directories. Rebuild and test it before publishing. Check the index, adjacent links, XML feeds and article fragments.

## Production

Use the [Mikrus guide](docs/mikrus-deployment.md) for the existing tunnel or the [Caddy guide](docs/deployment.md) for a dedicated VPS. Keep `ENVIRONMENT=production`. The app requires an HTTPS `CANONICAL_ORIGIN`, `CONTACT_PROVIDER=webhook`, an HTTPS `CONTACT_WEBHOOK_URL`, and a high-entropy `CSRF_SECRET` with at least 32 bytes. `CONTACT_WEBHOOK_TOKEN` is optional. Do not print the environment, send real messages in a smoke test, or publish the application port.

Set `TRUSTED_PROXY_CIDRS` to the one fixed IPv4 `/32` of the container forwarding traffic. Loopback is reserved for in-container probes. Do not share the network namespace with untrusted processes. The proxy must set `X-Forwarded-Proto` and append the client address to `X-Forwarded-For`. The `/healthz` probe doesn't depend on public TLS. See [traffic and abuse](docs/traffic-and-abuse.md) for limits. Set durations as integers with units: `CONTACT_DELIVERY_TIMEOUT=8s` (at most ten seconds), `CONTACT_RATE_WINDOW=1h` (whole seconds, at most one day). Changing instances resets process-local counters.

Blood is pre-alpha. Review the [pinned security policy](https://github.com/anomalyco/blood/blob/v0.0.19/.github/SECURITY.md) before upgrading. Terminate incoming TLS at the existing edge. Do not replace native security operations with the experimental Blood crypto or TLS packages. The app does not expose a WebSocket endpoint.

Keep the previous image tagged for rollback. Deploy only the tested blog image. Verify the public index, post URL, RSS, sitemap and health. Contact pages must be `no-store` and carry a secure cookie. Revert the image and source revision if any check fails.

MIT license. Bundled artwork retains its [separate license](THIRD_PARTY_NOTICES.md).
