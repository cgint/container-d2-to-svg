#!/bin/bash

set -euo pipefail

PORT=9111

# Mirror the mht2pdf repo workflow: docker compose builds + runs the service.
# The compose mapping is 9111:8080.

docker compose up -d --build --remove-orphans

cleanup() {
  docker compose down >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "Waiting for container to be ready..."
for i in $(seq 1 20); do
  if curl -fsS http://localhost:${PORT}/healthz >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
  if [ "$i" = "20" ]; then
    echo "Service did not become ready in time" >&2
    exit 1
  fi
done

echo "Health check"
curl -fsS http://localhost:${PORT}/healthz

echo "Render JSON"
HEADERS_FILE="$(mktemp /tmp/d2-to-svg-headers.XXXXXX)"
BODY_FILE="$(mktemp /tmp/d2-to-svg-body.XXXXXX)"

HTTP_CODE=$(curl -sS -D "$HEADERS_FILE" -o "$BODY_FILE" -w "%{http_code}" \
  -X POST -H "Content-Type: application/json" \
  -d '{"source":"direction: down\nA -> B: hello\n"}' \
  http://localhost:${PORT}/render/d2/svg)

if [ "$HTTP_CODE" != "200" ]; then
  echo "Expected HTTP 200, got $HTTP_CODE" >&2
  echo "--- response headers ---" >&2
  cat "$HEADERS_FILE" >&2
  echo "--- response body (first 500 bytes) ---" >&2
  head -c 500 "$BODY_FILE" >&2
  exit 1
fi

if ! tr -d '\r' < "$HEADERS_FILE" | grep -qi '^content-type: *image/svg+xml'; then
  echo "Expected Content-Type image/svg+xml, got:" >&2
  tr -d '\r' < "$HEADERS_FILE" | grep -i '^content-type:' >&2 || true
  exit 1
fi

if ! grep -q "<svg" "$BODY_FILE"; then
  echo "Response does not look like SVG (missing '<svg')" >&2
  head -c 500 "$BODY_FILE" >&2
  exit 1
fi

if ! grep -q "</svg>" "$BODY_FILE"; then
  echo "Response does not contain closing </svg> tag" >&2
  tail -c 500 "$BODY_FILE" >&2
  exit 1
fi

echo "Render OK. SVG saved to: $BODY_FILE"
head -c 200 "$BODY_FILE"

cp $BODY_FILE out.svg

rm -f "$HEADERS_FILE" || true

echo
echo "OK"
