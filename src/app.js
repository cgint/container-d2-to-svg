"use strict";

const express = require("express");
const { randomUUID } = require("crypto");
const pinoHttp = require("pino-http");

function jsonError(res, status, payload) {
  res.status(status);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.send(JSON.stringify(payload));
}

function contentType(req) {
  return (req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
}

function createApp({ logger, config, renderD2ToSvg }) {
  if (!logger) throw new Error("logger required");
  if (!config) throw new Error("config required");
  if (!renderD2ToSvg) throw new Error("renderD2ToSvg required");

  const app = express();

  app.use(
    pinoHttp({
      logger,
      genReqId: () => randomUUID()
    })
  );

  app.use((req, res, next) => {
    if (req.id) res.setHeader("X-Request-Id", req.id);
    next();
  });

  app.get("/healthz", (req, res) => {
    res.status(200).json({ status: "ok" });
  });

  // Route-specific parsers so we can support both JSON and text/plain
  const jsonParser = express.json({
    type: ["application/json", "application/*+json"],
    limit: config.maxSourceBytes
  });
  const textParser = express.text({
    type: ["text/plain", "text/*"],
    limit: config.maxSourceBytes
  });

  app.post("/render/d2/svg", jsonParser, textParser, async (req, res) => {
    const ct = contentType(req);

    let source;
    let options = {};

    if (ct === "application/json" || ct.endsWith("+json")) {
      if (!req.body || typeof req.body !== "object") {
        return jsonError(res, 400, { error: "bad_request", message: "invalid JSON body" });
      }
      source = req.body.source;
      options = {
        layout: req.body.layout,
        theme: req.body.theme ?? config.defaultTheme,
        sketch: req.body.sketch ?? config.defaultSketch,
        pad: req.body.pad,
        bundle: req.body.bundle,
        salt: req.body.salt
      };
    } else if (ct === "text/plain" || ct.startsWith("text/")) {
      source = typeof req.body === "string" ? req.body : "";
      options = {
        theme: config.defaultTheme,
        sketch: config.defaultSketch
      };
    } else {
      return jsonError(res, 415, {
        error: "unsupported_media_type",
        message: "use Content-Type application/json or text/plain"
      });
    }

    if (typeof source !== "string" || source.trim() === "") {
      return jsonError(res, 400, { error: "bad_request", message: "missing source" });
    }

    // Enforce max bytes (defense-in-depth beyond body-parser limit)
    const sourceBytes = Buffer.byteLength(source, "utf8");
    if (sourceBytes > config.maxSourceBytes) {
      return jsonError(res, 413, {
        error: "payload_too_large",
        message: `source exceeds MAX_SOURCE_BYTES (${config.maxSourceBytes})`
      });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), config.renderTimeoutMs);

    try {
      const svg = await renderD2ToSvg({
        source,
        options,
        timeoutMs: config.renderTimeoutMs,
        maxSvgBytes: config.maxSvgBytes,
        signal: controller.signal,
        requestId: req.id
      });

      res.status(200);
      res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
      res.send(svg);
    } catch (err) {
      const isAbort = controller.signal.aborted;
      req.log.error({ err, aborted: isAbort }, "render failed");

      if (isAbort) {
        return jsonError(res, 504, { error: "timeout", message: "render timed out" });
      }

      if (err && err.code === "D2_ERROR") {
        return jsonError(res, 400, {
          error: "render_failed",
          message: err.message || "D2 render failed",
          details: { kind: "d2_error" }
        });
      }

      if (err && err.code === "SVG_TOO_LARGE") {
        return jsonError(res, 500, {
          error: "svg_too_large",
          message: err.message || "SVG output too large"
        });
      }

      return jsonError(res, 500, { error: "internal_error", message: "internal error" });
    } finally {
      clearTimeout(timeout);
    }
  });

  // Body parser oversize (413) and JSON parse errors
  app.use((err, req, res, next) => {
    if (!err) return next();

    // body-parser uses this type for size issues
    if (err.type === "entity.too.large" || err.status === 413) {
      req.log?.warn({ err }, "payload too large");
      return jsonError(res, 413, {
        error: "payload_too_large",
        message: `payload exceeds MAX_SOURCE_BYTES (${config.maxSourceBytes})`
      });
    }

    if (err.type === "entity.parse.failed" || err.status === 400) {
      req.log?.warn({ err }, "bad request");
      return jsonError(res, 400, { error: "bad_request", message: "invalid request body" });
    }

    req.log?.error({ err }, "unhandled error");
    return jsonError(res, 500, { error: "internal_error", message: "internal error" });
  });

  return app;
}

module.exports = {
  createApp
};
