FROM alpine:3.23

# Install Node.js runtime + basic tools
RUN apk add --no-cache nodejs npm ca-certificates curl tar

# Install pinned D2 binary (not available via apk)
ARG D2_VERSION=0.7.1
RUN set -eux; \
  ARCH="$(uname -m)"; \
  case "$ARCH" in \
    x86_64) D2_ARCH="amd64" ;; \
    aarch64) D2_ARCH="arm64" ;; \
    *) echo "Unsupported arch: $ARCH"; exit 1 ;; \
  esac; \
  curl -fsSL -o /tmp/d2.tar.gz "https://github.com/terrastruct/d2/releases/download/v${D2_VERSION}/d2-v${D2_VERSION}-linux-${D2_ARCH}.tar.gz"; \
  tar -xzf /tmp/d2.tar.gz -C /tmp "d2-v${D2_VERSION}/bin/d2"; \
  mv "/tmp/d2-v${D2_VERSION}/bin/d2" /usr/local/bin/d2; \
  chmod +x /usr/local/bin/d2; \
  rm -rf "/tmp/d2-v${D2_VERSION}" /tmp/d2.tar.gz; \
  d2 --version

# Create non-root user
RUN addgroup -S app && adduser -S app -G app

RUN mkdir -p /app && chown -R app:app /app
WORKDIR /app
USER app

COPY --chown=app:app package*.json ./
RUN npm install --omit=dev

COPY --chown=app:app . ./

ENV PORT=8080 NODE_ENV=production
EXPOSE 8080

CMD ["node", "--stack-size=1200", "server.js"]
