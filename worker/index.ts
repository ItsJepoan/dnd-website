import { Hono } from "hono";
import { createAuth } from "./auth/index.js";

const app = new Hono<{ Bindings: Env }>();

// Infrastructure health check
app.get("/api/health", async (c) => {
  const results = await Promise.allSettled([
    c.env.dnd_content.prepare("SELECT 1").first(),
    c.env.dnd_players.prepare("SELECT 1").first(),
  ]);

  const healthy = results.every(
    (result) => result.status === "fulfilled"
  );

  return c.json(
    {
      status: healthy ? "online" : "degraded",
      application: "D&D Character Creator",
      version: "0.2.0",
    },
    healthy ? 200 : 503
  );
});

// Block public registration
app.all("/api/auth/sign-up/*", (c) => {
  return c.json(
    { error: "Public registration is disabled" },
    403
  );
});

// Better Auth endpoints
app.on(["GET", "POST"], "/api/auth/*", (c) => {
  const auth = createAuth(c.env);

  return auth.handler(c.req.raw);
});

// Authenticated user endpoint
app.get("/api/me", async (c) => {
  const auth = createAuth(c.env);

  const session = await auth.api.getSession({
    headers: c.req.raw.headers,
  });

  if (!session) {
    return c.json(
      { error: "Authentication required" },
      401
    );
  }

  return c.json({
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role: session.user.role,
  });
});

// API fallback
app.notFound((c) => {
  return c.json(
    { error: "Not found" },
    404
  );
});

export default app;