import { Hono, type MiddlewareHandler } from "hono";
import { createAuth, type AuthSession } from "./auth/index.js";

type AppEnv = { Bindings: Env; Variables: { user: AuthSession["user"] } };
const app = new Hono<AppEnv>();

const requireSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  });
  if (!session) return c.json({ error: "Authentication required" }, 401);
  c.set("user", session.user);
  await next();
};

const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.get("user").role !== "admin") {
    return c.json({ error: "Administrator access required" }, 403);
  }
  await next();
};

app.use("/api/auth/admin/*", requireSession, requireAdmin);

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
app.get("/api/me", requireSession, (c) => {
  const user = c.get("user");
  return c.json({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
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
