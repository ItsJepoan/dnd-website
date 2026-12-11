import { Hono } from "hono";

const app = new Hono<{ Bindings: Env }>();

app.get("/api/health", async (c) => {
  const [content, players] = await Promise.allSettled([
    c.env.dnd_content
      .prepare("SELECT 1 AS connected")
      .first(),

    c.env.dnd_players
      .prepare("SELECT 1 AS connected")
      .first(),
  ]);

  const contentOnline = content.status === "fulfilled";
  const playersOnline = players.status === "fulfilled";
  const healthy = contentOnline && playersOnline;

  if (!contentOnline) {
    console.error("Content database health check failed");
  }

  if (!playersOnline) {
    console.error("Player database health check failed");
  }

  return c.json(
    {
      status: healthy ? "online" : "degraded",
      application: "D&D Character Creator",
      version: "0.1.0",
    },
    healthy ? 200 : 503
  );
});

app.notFound((c) => {
  return c.json(
    {
      error: "Not found",
    },
    404
  );
});

export default app;