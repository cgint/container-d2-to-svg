"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const supertest = require("supertest");
const pino = require("pino");

const { createApp } = require("../src/app");

function makeLogger() {
  return pino({ level: "silent" });
}

test("GET /healthz returns ok", async () => {
  const app = createApp({
    logger: makeLogger(),
    config: { maxSourceBytes: 1000, renderTimeoutMs: 50, maxSvgBytes: 1000 },
    renderD2ToSvg: async () => "<svg></svg>"
  });

  await supertest(app)
    .get("/healthz")
    .expect(200)
    .expect("Content-Type", /application\/json/)
    .then((res) => {
      assert.equal(res.body.status, "ok");
    });
});

test("POST /render/d2/svg (application/json) returns SVG", async () => {
  const app = createApp({
    logger: makeLogger(),
    config: { maxSourceBytes: 1000, renderTimeoutMs: 100, maxSvgBytes: 1000 },
    renderD2ToSvg: async (args) => {
      assert.equal(typeof args, "object");
      assert.equal(args && args.source, "A -> B");
      return "<svg>ok</svg>";
    }
  });

  await supertest(app)
    .post("/render/d2/svg")
    .set("Content-Type", "application/json")
    .send({ source: "A -> B" })
    .expect(200)
    .expect("Content-Type", /image\/svg\+xml/)
    .then((res) => {
      const svg = res.text ?? (res.body ? res.body.toString("utf8") : undefined);
      assert.match(svg, /<svg>/);
    });
});

test("POST /render/d2/svg (text/plain) returns SVG", async () => {
  const app = createApp({
    logger: makeLogger(),
    config: { maxSourceBytes: 1000, renderTimeoutMs: 100, maxSvgBytes: 1000 },
    renderD2ToSvg: async ({ source }) => {
      assert.match(source, /A -> B/);
      return "<svg>ok</svg>";
    }
  });

  await supertest(app)
    .post("/render/d2/svg")
    .set("Content-Type", "text/plain")
    .send("A -> B")
    .expect(200)
    .expect("Content-Type", /image\/svg\+xml/);
});

test("D2_DEFAULT_ARGS provides defaults for theme/sketch when omitted", async () => {
  const app = createApp({
    logger: makeLogger(),
    config: {
      maxSourceBytes: 1000,
      renderTimeoutMs: 100,
      maxSvgBytes: 1000,
      defaultTheme: 105,
      defaultSketch: true
    },
    renderD2ToSvg: async ({ options }) => {
      assert.equal(options.theme, 105);
      assert.equal(options.sketch, true);
      return "<svg>ok</svg>";
    }
  });

  await supertest(app)
    .post("/render/d2/svg")
    .set("Content-Type", "text/plain")
    .send("A -> B")
    .expect(200)
    .expect("Content-Type", /image\/svg\+xml/);
});

test("oversized source returns 413 with JSON error", async () => {
  const app = createApp({
    logger: makeLogger(),
    config: { maxSourceBytes: 10, renderTimeoutMs: 100, maxSvgBytes: 1000 },
    renderD2ToSvg: async () => "<svg></svg>"
  });

  await supertest(app)
    .post("/render/d2/svg")
    .set("Content-Type", "text/plain")
    .send("A -> B and this is too long")
    .expect(413)
    .expect("Content-Type", /application\/json/)
    .then((res) => {
      assert.equal(res.body.error, "payload_too_large");
    });
});

test("invalid D2 returns 400 with JSON error body", async () => {
  const app = createApp({
    logger: makeLogger(),
    config: { maxSourceBytes: 1000, renderTimeoutMs: 100, maxSvgBytes: 1000 },
    renderD2ToSvg: async () => {
      const err = new Error("parse error");
      err.code = "D2_ERROR";
      throw err;
    }
  });

  await supertest(app)
    .post("/render/d2/svg")
    .set("Content-Type", "application/json")
    .send({ source: "broken" })
    .expect(400)
    .expect("Content-Type", /application\/json/)
    .then((res) => {
      assert.equal(res.body.error, "render_failed");
      assert.equal(res.body.details.kind, "d2_error");
    });
});

test("timeout returns 504 with JSON error body", async () => {
  const app = createApp({
    logger: makeLogger(),
    config: { maxSourceBytes: 1000, renderTimeoutMs: 20, maxSvgBytes: 1000 },
    renderD2ToSvg: ({ signal }) =>
      new Promise((resolve, reject) => {
        signal.addEventListener(
          "abort",
          () => {
            const err = new Error("aborted");
            err.code = "ABORTED";
            reject(err);
          },
          { once: true }
        );
      })
  });

  await supertest(app)
    .post("/render/d2/svg")
    .set("Content-Type", "text/plain")
    .send("A -> B")
    .expect(504)
    .expect("Content-Type", /application\/json/)
    .then((res) => {
      assert.equal(res.body.error, "timeout");
    });
});
