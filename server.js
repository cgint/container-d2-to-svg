"use strict";

const pino = require("pino");
const { getConfig } = require("./src/config");
const { createApp } = require("./src/app");
const { renderD2ToSvg } = require("./src/d2_renderer");

const config = getConfig();
const logger = pino({ level: config.logLevel });

const app = createApp({
  logger,
  config,
  renderD2ToSvg
});

app.listen(config.port, () => {
  logger.info({ port: config.port }, "D2-to-SVG server started");
});
