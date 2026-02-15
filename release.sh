#!/bin/bash

set -euo pipefail

# Release script: test, build, push
# Assumes: you are already authenticated to the registry (e.g., Docker Hub)
#
# Env vars:
#   IMAGE        Image name (default: cgint/d2-to-svg)
#   TAG          Tag to push (default: latest)
#   EXTRA_TAG    Optional extra tag to also push (default: git short SHA if available)
#   PLATFORMS    If set (e.g. "linux/amd64,linux/arm64"), uses buildx multi-arch build+push
#
# Examples:
#   ./release.sh
#   TAG=0.1.0 ./release.sh
#   TAG=0.1.0 EXTRA_TAG=latest ./release.sh
#   PLATFORMS=linux/amd64,linux/arm64 TAG=0.1.0 ./release.sh

IMAGE=${IMAGE:-cgint/d2-to-svg}
TAG=${TAG:-latest}

# default EXTRA_TAG to git sha (best-effort; never fail the release if git metadata is missing)
if [ -z "${EXTRA_TAG:-}" ]; then
  if command -v git >/dev/null 2>&1 && git rev-parse --git-dir >/dev/null 2>&1; then
    EXTRA_TAG=$(git rev-parse --short HEAD 2>/dev/null || true)
    if [ -z "${EXTRA_TAG}" ]; then
      EXTRA_TAG=""
    fi
  else
    EXTRA_TAG=""
  fi
fi

step() {
  echo
  echo "==> $*"
}

step "Install deps (npm ci)"
npm ci

step "Run tests"
npm test

if [ -n "${PLATFORMS:-}" ]; then
  step "Build + push multi-arch image via buildx (${PLATFORMS})"

  # buildx directly pushes, no local image produced.
  docker buildx build \
    --platform "${PLATFORMS}" \
    -t "${IMAGE}:${TAG}" \
    ${EXTRA_TAG:+-t "${IMAGE}:${EXTRA_TAG}"} \
    --push \
    .
else
  step "Build image"
  docker build -t "${IMAGE}:${TAG}" .

  if [ -n "${EXTRA_TAG}" ]; then
    docker tag "${IMAGE}:${TAG}" "${IMAGE}:${EXTRA_TAG}"
  fi

  step "Push image(s)"
  docker push "${IMAGE}:${TAG}"
  if [ -n "${EXTRA_TAG}" ]; then
    docker push "${IMAGE}:${EXTRA_TAG}"
  fi
fi

step "Done"
echo "Pushed: ${IMAGE}:${TAG}" 
if [ -n "${EXTRA_TAG}" ]; then
  echo "Pushed: ${IMAGE}:${EXTRA_TAG}"
fi
