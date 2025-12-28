import { createApp } from "./app.js";
import { config } from "./config.js";

const port = process.env.PORT ? Number(process.env.PORT) : 4000;

const app = createApp();
app.listen(port, () => {
  console.log(`API listening on ${config.API_ORIGIN} (port ${port})`);
});

