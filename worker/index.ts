import {social} from "./campaigns.js";
import {deleteQueries,cardQuery,builderInput,readSheet,sheetStatements} from "./builder.js";
import { Hono, type MiddlewareHandler } from "hono";
import { createAuth, type AuthSession } from "./auth/index.js";
import { adminActions } from "./auth/actions.js";
import { z } from "zod";
import {
  catalog,
  characterInput,
  creationStatements,
  readCharacter,
} from "./characters.js";
import { resolveCharacter } from "../shared/compendium.js";

type AppEnv = { Bindings: Env; Variables: { user: AuthSession["user"] } };
const app = new Hono<AppEnv>();

app.use("/api/*", async (c, next) => {
  await next();
  c.header("Cache-Control", "private, no-store");
  c.header("X-Content-Type-Options", "nosniff");
});

const requireSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  });
  if (!session) return c.json({ error: "Authentication required" }, 401);
  if (session.user.mustChangePassword) {
    return c.json({ error: "Change your temporary password first" }, 403);
  }
  c.set("user", session.user);
  await next();
};

const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.get("user").role !== "admin") {
    return c.json({ error: "Administrator access required" }, 403);
  }
  await next();
};

app.use("/api/social/*",requireSession);
app.route("/api/social",social);

// Return only the fields displayed in the dashboard. Treat search text literally.
app.get("/api/admin/accounts", requireSession, requireAdmin, async (c) => {
  const parsed = z
    .object({
      field: z.enum(["name", "email"]),
      query: z.string().max(254),
      page: z.coerce.number().int().min(0).max(1000000),
    })
    .safeParse(c.req.query());
  if (!parsed.success) return c.json({ error: "Invalid search" }, 400);
  const { field, query, page } = parsed.data;
  const db = c.env.dnd_players;
  const where = " WHERE instr(lower(" + field + "), lower(?)) > 0";
  const [rows, count] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        "SELECT id, name, email, role, banned, EXISTS(SELECT 1 FROM dm_perk WHERE user_id=user.id) AS dm FROM user" +
          where +
          " ORDER BY email LIMIT 10 OFFSET ?",
      )
      .bind(query, page * 10),
    db.prepare("SELECT count(*) AS total FROM user" + where).bind(query),
  ]);
  return c.json({
    users: rows.results.map((row) => ({ ...row, banned: Boolean(row.banned) })),
    total: count.results[0].total,
  });
});

app.use("/api/auth/admin/*", requireSession, requireAdmin, async (c, next) => {
  const action = c.req.path.slice("/api/auth/admin/".length);
  if (c.req.method === "GET" && action === "list-users") return next();
  const schema = adminActions.get(action);
  if (!schema || c.req.method !== "POST")
    return c.json({ error: "Action unavailable" }, 403);
  if (c.req.header("content-type")?.split(";")[0] !== "application/json") {
    return c.json({ error: "Expected JSON" }, 415);
  }
  const parsed = schema.safeParse(
    await c.req.raw
      .clone()
      .json()
      .catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid account details" }, 400);
  if (parsed.data.userId === c.get("user").id) {
    return c.json({ error: "You cannot administer your own account" }, 403);
  }
  return next();
});

app.get("/api/compendium", requireSession, async (c) =>
  c.json(await catalog(c.env.dnd_content)),
);

app.get("/api/magic-guides",requireSession,async c=>{
  const {results}=await c.env.dnd_content.prepare("SELECT detail FROM magic_guide ORDER BY id").all<{detail:string}>();
  return c.json(results.map(row=>JSON.parse(row.detail)));
});
app.get("/api/magic-items",requireSession,async c=>{
  const edition=c.req.query("edition");
  const prefix=edition==="2014"||edition==="2024"?edition+":":"";
  const {results}=await c.env.dnd_content.prepare("SELECT detail FROM magic_item WHERE id LIKE ? ORDER BY id").bind(prefix+"%").all<{detail:string}>();
  return c.json(results.map(row=>JSON.parse(row.detail)));
});
app.get("/api/equipment",requireSession,async c=>{
  const edition=c.req.query("edition")==="2024"?2024:2014;
  const {results}=await c.env.dnd_content.prepare(`SELECT id,name,kind,data FROM entry
    WHERE id LIKE ? AND kind IN ('Equipment','Equipment guide','Gaming set')
    ORDER BY json_extract(data,'$.position')`).bind(edition+':%').all<{id:string;name:string;kind:string;data:string}>();
  return c.json(results.map(({id,name,kind,data})=>({id,name,guide:kind==="Equipment guide",...JSON.parse(data)})));
});

// Keep the reading index independent of the smaller character rules payload.
app.get("/api/reference", requireSession, async (c) => {
  const {results}=await c.env.dnd_content.prepare(`
    SELECT a.id, a.edition, a.section, a.name, a.source, a.topic, a.page, s.title,
      json_extract(a.detail,'$.facts.Parent') AS parent,
      json_extract(a.detail,'$.facts.School') AS school,
      json_extract(a.detail,'$.facts.Classes') AS classes,
      CASE WHEN a.section IN ('Species','Backgrounds') THEN coalesce(json_extract(a.detail,'$.facts.Abilities'),
        (SELECT json_extract(b.value,'$[1]') FROM json_each(a.detail,'$.blocks') b WHERE json_extract(b.value,'$[0]')='Ability Score Increase' LIMIT 1)) END AS increases,
      CASE WHEN a.section='Backgrounds' THEN json_extract(a.detail,'$.facts.Skills') END AS fixedSkills,
      CASE WHEN a.section IN ('Species','Backgrounds') THEN coalesce(json_extract(a.detail,'$.facts.Languages'),
        (SELECT json_extract(b.value,'$[1]') FROM json_each(a.detail,'$.blocks') b WHERE json_extract(b.value,'$[0]')='Languages' LIMIT 1)) END AS fixedLanguages,
      CASE WHEN a.section IN ('Species','Subclasses','Feats') AND a.detail LIKE '%proficien%' THEN (
        SELECT json_group_array(json(b.value)) FROM json_each(a.detail,'$.blocks') b
        WHERE json_extract(b.value,'$[1]') LIKE '%proficien%skill%'
      ) END AS grants,
      CASE WHEN a.section='Spells' THEN json_extract(a.detail,'$.facts.Duration') END AS duration,
      CASE WHEN a.section='Spells' THEN json_extract(a.detail,'$.facts.Concentration')='Yes' END AS concentration,
      CASE WHEN a.section='Spells' THEN json_extract(a.detail,'$.facts.Ritual')='Yes' END AS ritual,
      CASE WHEN a.section='Spells' AND a.topic='Cantrips' THEN a.detail LIKE '%spell attack%' END AS spellAttack,
      CASE WHEN a.section='Spells' THEN json_extract(a.detail,'$.facts.Casting') LIKE '1 action%' END AS actionCast,
      CASE WHEN a.section='Feats' THEN json_extract(a.detail,'$.facts') END AS featFacts,
      CASE WHEN a.section='Species' AND a.edition=2024 THEN (
        SELECT json_group_array(json_extract(line.value,'$[0]'))
        FROM json_each(a.detail,'$.tables') AS grid, json_each(grid.value) AS line
        WHERE json_extract(grid.value,'$[0][0]') IN ('Lineage','Legacy') AND line.key>0
      ) END AS lineages
    FROM article a JOIN reference_source s ON a.source=s.code
    ORDER BY a.name COLLATE NOCASE, a.source`).all();
  return c.json(results);
});

app.get("/api/reference/:id", requireSession, async (c) => {
  const row=await c.env.dnd_content.prepare(`
    SELECT a.summary, a.detail, s.url
    FROM article a JOIN reference_source s ON a.source=s.code WHERE a.id=?`)
    .bind(c.req.param("id")).first<{summary:string;detail:string;url:string}>();
  return row ? c.json({summary:row.summary, url:row.url, ...JSON.parse(row.detail)})
    : c.json({error:"Reference entry not found"},404);
});

app.get("/api/builds/:id",requireSession,async c=>{
  const data=await readSheet(c.env.dnd_players,c.get("user").id,c.req.param("id"));
  return data?c.json(data):c.json({error:"Character not found"},404);
});

app.put("/api/builds/:id",requireSession,async c=>{
  const id=c.req.param("id");
  if(c.req.header("origin")!==new URL(c.env.BETTER_AUTH_URL).origin||
     c.req.header("content-type")?.split(";")[0]!=="application/json")
    return c.json({error:"Invalid origin or content type"},403);
  if(!z.uuid().safeParse(id).success)return c.json({error:"Invalid character id"},400);
  const bytes=await c.req.arrayBuffer();
  if(bytes.byteLength>8000000)return c.json({error:"Remove some images to save this character."},413);
  let body:unknown;
  try{body=JSON.parse(new TextDecoder().decode(bytes))}catch{return c.json({error:"Invalid sheet"},400)}
  const input=builderInput.safeParse(body);
  if(!input.success)return c.json({error:"Check the character name and selections."},400);
  if(input.data.extra?.length){
    const ids=[input.data.classId,...input.data.extra.map(c=>c.id)];
    const {results}=await c.env.dnd_content.prepare(
      "SELECT edition,name,source FROM article WHERE section='Classes' AND id IN ("+ids.map(()=>"?").join(",")+")"
    ).bind(...ids).all<{edition:number;name:string;source:string}>();
    const {edition,noUA}=input.data.rules;
    if(results.length!==ids.length||new Set(results.map(r=>r.name.replace(", Revised",""))).size!==ids.length||
      results.some(r=>r.edition!==results[0].edition||edition!=="mixed"&&edition!==r.edition||noUA&&r.source==="UA"))
      return c.json({error:"Choose distinct classes from your starting edition."},400);
  }
  const db=c.env.dnd_players;
  await db.batch(sheetStatements(db,c.get("user").id,id,input.data));
  return c.json({id});
});

app.get("/api/characters", requireSession, async (c) => {
  const rows = await c.env.dnd_players
    .prepare(cardQuery)
    .bind(c.get("user").id)
    .all<{builder:number;species:string|null;classes:string}>();
  const cards=rows.results.map(row=>({...row,classes:JSON.parse(row.classes) as {id:string;level:number}[]}));
  const ids=new Set(cards.filter(r=>r.builder).flatMap(r=>[r.species,...r.classes.map(cl=>cl.id)]));
  const names=new Map<string,string>();
  if(ids.size){
    const articles=await c.env.dnd_content.prepare("SELECT id,name FROM article WHERE id IN (SELECT value FROM json_each(?))")
      .bind(JSON.stringify([...ids])).all<{id:string;name:string}>();
    for(const a of articles.results)names.set(a.id,a.name);
  }
  return c.json(cards.map(r=>r.builder?{...r,species:names.get(r.species??""),
    classes:r.classes.map(cl=>({...cl,name:names.get(cl.id)}))}:r));
});

for(const kind of ["builds","characters"] as const){
  app.delete(`/api/${kind}/:id`,requireSession,async c=>{
    if(c.req.header("origin")!==new URL(c.env.BETTER_AUTH_URL).origin)
      return c.json({error:"Invalid origin"},403);
    const result=await c.env.dnd_players.prepare(deleteQueries[kind])
      .bind(c.get("user").id,c.req.param("id")).run();
    return result.meta.changes?c.json({deleted:true}):c.json({error:"Character not found"},404);
  });
}

app.get("/api/characters/:id", requireSession, async (c) => {
  const content = await catalog(c.env.dnd_content);
  const data = await readCharacter(
    c.env.dnd_players,
    c.get("user").id,
    c.req.param("id"),
    content,
  );
  return data ? c.json(data) : c.json({ error: "Character not found" }, 404);
});

app.post("/api/characters", requireSession, async (c) => {
  if (
    c.req.header("origin") !== new URL(c.env.BETTER_AUTH_URL).origin ||
    c.req.header("content-type")?.split(";")[0] !== "application/json"
  )
    return c.json({ error: "Invalid origin or content type" }, 403);
  const input = characterInput.safeParse(await c.req.json().catch(() => null));
  if (!input.success)
    return c.json({ error: "Check the name and character selections." }, 400);
  const content = await catalog(c.env.dnd_content);
  let sheet;
  try {
    sheet = resolveCharacter(content, input.data);
  } catch {
    return c.json(
      { error: "These choices are incompatible with this build." },
      400,
    );
  }
  const id = crypto.randomUUID();
  const db = c.env.dnd_players;
  await db.batch(
    creationStatements(db, c.get("user").id, id, input.data, sheet),
  );
  return c.json({ id }, 201);
});

// Infrastructure health check
app.get("/api/health", requireSession, requireAdmin, async (c) => {
  const results = await Promise.allSettled([
    c.env.dnd_content.prepare("SELECT 1").first(),
    c.env.dnd_players.prepare("SELECT 1").first(),
  ]);

  const healthy = results.every((result) => result.status === "fulfilled");

  return c.json(
    {
      status: healthy ? "online" : "degraded",
      application: "D&D Character Creator",
      version: "0.2.0",
    },
    healthy ? 200 : 503,
  );
});

// Block public registration
app.all("/api/auth/sign-up/*", (c) => {
  return c.json({ error: "Public registration is disabled" }, 403);
});

// Only a successful current-password check may clear the temporary credential flag.
app.post("/api/auth/change-password", async (c) => {
  const body = await c.req.raw
    .clone()
    .json<Record<string, unknown>>()
    .catch(() => null);
  if (
    body?.revokeOtherSessions !== true ||
    body.currentPassword === body.newPassword
  ) {
    return c.json(
      {
        code: "NEW_PASSWORD_REQUIRED",
        message: "Choose a different password.",
      },
      400,
    );
  }
  const response = await createAuth(c.env).handler(c.req.raw);
  if (!response.ok) return response;
  const { token } = await response.clone().json<{ token: string }>();
  // A concurrent reset revokes this new session, so it cannot clear a later reset.
  await c.env.dnd_players
    .prepare(
      "UPDATE user SET must_change_password = 0 WHERE id = (SELECT user_id FROM session WHERE token = ?)",
    )
    .bind(token)
    .run();
  return response;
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
  return c.json({ error: "Not found" }, 404);
});

export default app;
