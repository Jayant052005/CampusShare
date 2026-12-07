import { loadConfig } from "./config/env.js";
import { createApp } from "./app.js";

const cfg = loadConfig();
const app = createApp();

app.listen(cfg.port, () => {
  console.log(`CampusShare API listening on port ${cfg.port} (${cfg.nodeEnv})`);
});
