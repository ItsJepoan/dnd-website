import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Read metadata through Wrangler so the report follows the actual local bindings.
const query = `
SELECT s.name, s.sql,
  (SELECT json_group_array(json_object('name',p.name,'type',p.type,'pk',p.pk,
    'required',p."notnull",'value',p.dflt_value)) FROM pragma_table_info(s.name) p) AS fields,
  (SELECT json_group_array(json_object('from',f."from",'target',f."table",'to',f."to",
    'onDelete',f.on_delete)) FROM pragma_foreign_key_list(s.name) f) AS refs,
  (SELECT group_concat(x.sql, ';' || char(10)) FROM sqlite_schema x
    WHERE x.tbl_name=s.name AND x.type IN ('index','trigger')) AS extra
FROM sqlite_schema s WHERE s.type='table' AND s.name NOT GLOB 'sqlite_*'
  AND s.name NOT GLOB '_cf_*' AND s.name <> 'd1_migrations' ORDER BY s.name`;

const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const databases = ["dnd_players", "dnd_content"].map(db => {
  const output = execFileSync(process.execPath, [
    "node_modules/wrangler/bin/wrangler.js", "d1", "execute", db, "--local",
    "--command", query, "--json",
  ], { encoding: "utf8", env: { ...process.env, WRANGLER_SEND_METRICS: "false",
    WRANGLER_LOG_PATH: resolve(".wrangler/schema-report.log") } });
  const [{ results }] = JSON.parse(output);
  const tables = results.map(row => ({ ...row, fields: JSON.parse(row.fields), refs: JSON.parse(row.refs) }));
  console.log(db, tables.length, "application tables");
  return { db, tables };
});

function render({ db, tables }) {
  const link = (name, label = name) => `<a href="#${escape(db + "-" + name)}">${escape(label)}</a>`;
  const groups = [
    ["Characters", tables.filter(t => t.name.startsWith("character"))],
    [db === "dnd_players" ? "Authentication" : "Content", tables.filter(t => !t.name.startsWith("character"))],
  ];
  return `<section><h2>${db} · ${tables.length} tables</h2>
    ${!tables.length ? "<p>No application tables yet.</p>" : ""}
    ${groups.map(([group, rows]) => !rows.length ? "" : `<h3>${group}</h3>
      <nav>${rows.map(t => link(t.name)).join("")}</nav>`).join("")}
    ${groups.flatMap(([,rows]) => rows).map(t => {
      const children = tables.filter(child => child.refs.some(f => f.target === t.name));
      const ddl = t.sql + ";" + (t.extra ? "\n" + t.extra + ";" : "");
      return `<article id="${escape(db + "-" + t.name)}">
      <header><strong>${escape(t.name)}</strong><a href="#top">All tables ↑</a></header>
      ${children.length ? `<aside>Referenced by <nav>${children.map(child => link(child.name)).join("")}</nav></aside>` : ""}
      <div><table><thead><tr><th>Column</th><th>Type</th><th>Required</th><th>Default</th><th>References · On delete</th></tr></thead>
      <tbody>${t.fields.map(f => `<tr><td>${escape(f.name)} ${f.pk ? "<b>PK</b>" : ""}</td>
      <td>${escape(f.type)}</td><td>${f.required || f.pk ? "Yes" : "No"}</td><td>${escape(f.value ?? "—")}</td>
      <td>${t.refs.filter(r => r.from === f.name).map(r =>
        link(r.target, r.target + "." + r.to) + " · " + escape(r.onDelete)).join("<br>") || "—"}</td></tr>`).join("")}</tbody></table></div>
      <details><summary>SQL, constraints, indexes and triggers</summary><pre>${escape(ddl)}</pre></details></article>`;
    }).join("")}</section>`;
}

const path = resolve("tmp/database-structure.html");
mkdirSync("tmp", { recursive: true });
writeFileSync(path, `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Local D1 schema · D&D Character Creator</title>
<style>
body{background:#121114;color:#eee9e2;font:15px/1.5 system-ui;margin:0 auto;max-width:1080px;padding:24px}
h1,h2{font-family:Georgia,serif;font-weight:400}h1{font-size:36px;margin:6px 0}
small,b{color:#f4bb63;letter-spacing:.1em}b{font-size:11px}
a{color:#fac979;text-decoration:none}a:hover{text-decoration:underline}
nav,header{display:flex;flex-wrap:wrap;gap:7px}nav a{font:13px monospace;background:#2c2826;padding:6px;border-radius:4px;overflow-wrap:anywhere}
article{background:#1d1b20;border:1px solid #474047;border-radius:12px;margin:24px 0;scroll-margin:12px}
article:target{border-color:#fac979}header{justify-content:space-between;padding:15px;background:#28242a;border-radius:12px 12px 0 0}
strong{font:17px monospace;overflow-wrap:anywhere}div,pre{overflow:auto}table{width:100%;border-collapse:collapse;font:13px/1.6 monospace}
th,td{text-align:left;padding:9px 14px;border-bottom:1px solid #39343a}th{color:#c3bacc}
details,aside{padding:14px}summary{cursor:pointer}aside nav{margin-top:8px}pre{white-space:pre-wrap;overflow-wrap:anywhere}
</style><body id="top"><small>LOCAL D1 · ${new Date().toISOString().slice(0,10)}</small>
<h1>Character Creator schema</h1>
<p>Structure only · PK = primary key · Links follow local foreign keys. Shared content IDs have no cross-database foreign key.</p>
<nav>${databases.map(d => `<a href="#${d.db}">${d.db} (${d.tables.length})</a>`).join("")}</nav>
${databases.map(d => `<main id="${d.db}">${render(d)}</main>`).join("")}</body></html>`);
console.log(pathToFileURL(path).href);
