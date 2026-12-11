import { Hono } from "hono";

const app = new Hono();

app.get("/api/health", (c) => {
  return c.json({
    status: "online",
    application: "D&D Character Creator",
    version: "0.1.0",
  });
});

export default app;