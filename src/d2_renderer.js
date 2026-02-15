"use strict";

const { spawn } = require("child_process");

function d2TimeoutSeconds(timeoutMs) {
  // d2 flag expects seconds
  return Math.max(1, Math.ceil(timeoutMs / 1000));
}

function buildD2Args({ options, timeoutMs }) {
  const args = [];

  if (options.layout) args.push("--layout", String(options.layout));
  if (options.theme != null) args.push("--theme", String(options.theme));
  if (options.pad != null) args.push("--pad", String(options.pad));

  if (options.sketch === true) args.push("--sketch");

  if (options.bundle === false) args.push("--bundle=false");
  // bundle=true is default

  if (options.salt) args.push("--salt", String(options.salt));

  args.push("--timeout", String(d2TimeoutSeconds(timeoutMs)));

  // stdin -> stdout as svg
  args.push("-", "--stdout-format", "svg", "-");

  return args;
}

function renderD2ToSvg({ source, options, timeoutMs, maxSvgBytes, signal }) {
  return new Promise((resolve, reject) => {
    const args = buildD2Args({ options, timeoutMs });

    const child = spawn("d2", args, {
      stdio: ["pipe", "pipe", "pipe"]
    });

    let stderr = "";
    let stdoutChunks = [];
    let stdoutBytes = 0;

    const killChild = () => {
      try {
        child.kill("SIGKILL");
      } catch {}
    };

    const onAbort = () => {
      killChild();
      const err = new Error("aborted");
      err.code = "ABORTED";
      reject(err);
    };

    if (signal) {
      if (signal.aborted) return onAbort();
      signal.addEventListener("abort", onAbort, { once: true });
    }

    child.stderr.on("data", (d) => (stderr += d.toString("utf8")));

    child.stdout.on("data", (d) => {
      stdoutBytes += d.length;
      if (stdoutBytes > maxSvgBytes) {
        const err = new Error(`SVG exceeds MAX_SVG_BYTES (${maxSvgBytes})`);
        err.code = "SVG_TOO_LARGE";
        killChild();
        reject(err);
        return;
      }
      stdoutChunks.push(d);
    });

    child.on("error", (err) => {
      reject(err);
    });

    child.on("close", (code) => {
      if (signal) signal.removeEventListener("abort", onAbort);

      if (code === 0) {
        const svg = Buffer.concat(stdoutChunks).toString("utf8");
        resolve(svg);
      } else {
        const err = new Error(stderr.trim() || `d2 exited with code ${code}`);
        err.code = "D2_ERROR";
        reject(err);
      }
    });

    child.stdin.end(source, "utf8");
  });
}

module.exports = {
  renderD2ToSvg,
  buildD2Args
};
