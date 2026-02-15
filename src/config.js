"use strict";

function intFromEnv(name, fallback) {
  const raw = process.env[name];
  if (raw == null || raw === "") return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : fallback;
}

function strFromEnv(name, fallback) {
  const raw = process.env[name];
  if (raw == null || raw === "") return fallback;
  return raw;
}

function splitArgs(str) {
  // Minimal argv splitter supporting simple quotes.
  // Example: -t 105 -s
  if (!str) return [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  const out = [];
  let m;
  while ((m = re.exec(str)) !== null) {
    out.push(m[1] ?? m[2] ?? m[3]);
  }
  return out;
}

function parseD2DefaultArgs(raw) {
  const tokens = splitArgs(raw);
  let defaultTheme;
  let defaultSketch;

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];

    if (t === "-t" || t === "--theme") {
      const v = tokens[i + 1];
      if (v != null) {
        const n = Number.parseInt(v, 10);
        if (Number.isFinite(n)) defaultTheme = n;
      }
      i++;
      continue;
    }

    if (t.startsWith("--theme=")) {
      const v = t.slice("--theme=".length);
      const n = Number.parseInt(v, 10);
      if (Number.isFinite(n)) defaultTheme = n;
      continue;
    }

    if (t === "-s" || t === "--sketch") {
      defaultSketch = true;
      continue;
    }

    if (t.startsWith("--sketch=")) {
      const v = t.slice("--sketch=".length).toLowerCase();
      if (v === "true" || v === "1" || v === "yes") defaultSketch = true;
      if (v === "false" || v === "0" || v === "no") defaultSketch = false;
      continue;
    }
  }

  return { defaultTheme, defaultSketch };
}

function getConfig(overrides = {}) {
  const defaults = parseD2DefaultArgs(strFromEnv("D2_DEFAULT_ARGS", ""));

  return {
    port: overrides.port ?? intFromEnv("PORT", 8080),
    maxSourceBytes: overrides.maxSourceBytes ?? intFromEnv("MAX_SOURCE_BYTES", 200000),
    renderTimeoutMs: overrides.renderTimeoutMs ?? intFromEnv("RENDER_TIMEOUT_MS", 5000),
    maxSvgBytes: overrides.maxSvgBytes ?? intFromEnv("MAX_SVG_BYTES", 1000000),
    logLevel: overrides.logLevel ?? strFromEnv("LOG_LEVEL", "info"),

    // Defaults applied when request omits theme/sketch.
    // Compatible with the agent tool d2to.sh defaults: D2_DEFAULT_ARGS='-t 105 -s'
    defaultTheme: overrides.defaultTheme ?? defaults.defaultTheme,
    defaultSketch: overrides.defaultSketch ?? defaults.defaultSketch
  };
}

module.exports = {
  getConfig,
  splitArgs,
  parseD2DefaultArgs
};
