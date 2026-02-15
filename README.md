# D2 to SVG Converter (Sidecar)

Small HTTP service that converts **D2 diagram text** into **SVG** by calling the `d2` CLI.

Designed to be deployed as a **sidecar** (similar to the existing `mht2pdf` sidecar pattern).

## Endpoints

- `GET /healthz` → `{ "status": "ok" }`
- `POST /render/d2/svg` → returns `image/svg+xml`

## Request formats

### JSON (recommended)

```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"source":"direction: down\nA -> B: hello\n", "layout":"dagre", "theme":0, "pad":100, "bundle":true, "salt":"demo"}' \
  http://localhost:8080/render/d2/svg
```

### text/plain

```bash
curl -X POST \
  -H "Content-Type: text/plain" \
  --data-binary $'direction: down\nA -> B: hello\n' \
  http://localhost:8080/render/d2/svg
```

## Error responses

Errors are JSON:

```json
{ "error": "render_failed", "message": "...", "details": {"kind":"d2_error"} }
```

## Configuration (env)

To mirror the agent tool `d2to.sh` defaults, set:

```bash
D2_DEFAULT_ARGS='-t 105 -s'
```

| Variable | Default | Description |
|---|---:|---|
| `PORT` | 8080 | Listen port |
| `MAX_SOURCE_BYTES` | 200000 | Max request D2 source size |
| `RENDER_TIMEOUT_MS` | 5000 | Render timeout |
| `MAX_SVG_BYTES` | 1000000 | Max SVG output size |
| `LOG_LEVEL` | info | pino log level |
| `D2_DEFAULT_ARGS` | (unset) | Default D2 CLI args applied when request omits `theme`/`sketch` (e.g. `-t 105 -s`) |

## Quick Start (Docker Compose)

```bash
docker compose up -d --build

# health
curl -fsS http://localhost:9111/healthz

# render
curl -fsS -X POST -H "Content-Type: application/json" \
  -d '{"source":"direction: down\nA -> B: hello\n"}' \
  http://localhost:9111/render/d2/svg \
  | head -c 200
```

## Docker

```bash
docker build -t cgint/d2-to-svg:latest .
docker run --rm -p 8080:8080 cgint/d2-to-svg:latest
```

## Sidecar deployment example (compose)

This mirrors the `know-ai.ai4you.app.yml` pattern (app + sidecar on same network):

```yaml
services:
  app:
    image: cgint/elix-live-chat:latest
    networks: [proxy-network]
    environment:
      - D2_RENDERER_URL=http://d2-renderer:8080/render/d2/svg

  d2-renderer:
    image: cgint/d2-to-svg:latest
    networks: [proxy-network]
    environment:
      - PORT=8080
      - MAX_SOURCE_BYTES=200000
      - RENDER_TIMEOUT_MS=5000
      - MAX_SVG_BYTES=1000000

networks:
  proxy-network:
    external: true
```

## Development

```bash
npm install
npm test
npm start
```

## Release (build + push)

Assumes you are already authenticated to Docker Hub.

Note: by default `release.sh` also pushes an extra tag with the git short SHA when available. To push **only** `latest`, set `EXTRA_TAG=""`.

```bash
EXTRA_TAG="" TAG=latest ./release.sh
```

Optional multi-arch push:

```bash
PLATFORMS=linux/amd64,linux/arm64 TAG=latest ./release.sh
```
