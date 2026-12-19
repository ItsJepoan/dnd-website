import {ShareCharacter} from "./ShareCharacter";
import {useResource} from "./useResource";
import Creator,{type Draft} from "./Creator";
import {Navigate} from "react-router";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Star, Plus, Axe, Music, Sun, Leaf, Swords, Hand, ShieldCheck, BowArrow, VenetianMask, Flame, Eye, BookOpenText, Hammer, Droplet, Compass, type LucideIcon } from "lucide-react";
import {
  abilities,
  options,
  resolveCharacter,
  standard,
  template,
  type Build,
  type Catalog,
  type State,
} from "../shared/compendium";

type Saved = {
  build: Build;
  sheet: ReturnType<typeof resolveCharacter>;
  state: State;
};
import { Overlay } from "./CreatorDialog";
import { Trash2 } from "lucide-react";
import { Portrait } from "./Portrait";

const emblems:Record<string,LucideIcon>={
  Barbarian:Axe,Bard:Music,Cleric:Sun,Druid:Leaf,Fighter:Swords,Monk:Hand,
  Paladin:ShieldCheck,Ranger:BowArrow,Rogue:VenetianMask,Sorcerer:Flame,
  Warlock:Eye,Wizard:BookOpenText,Artificer:Hammer,"Blood Hunter":Droplet,
};
export type Summary = {favorite?:number;opened?:number;
  classes:{id:string;name?:string;level:number}[];
  image?:string;species?:string;lineage?:string;
  unfinished?:number; builder?:number; id: string; name: string; level: number };
const signed = (n: number) => (n >= 0 ? "+" + n : String(n));

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok)
    throw Error(
      response.status === 404
        ? "Character not found."
        : "Couldn’t load this data. Check your connection and sign-in.",
    );
  return response.json();
}

function BuilderRules({ c }: { c: Catalog }) {
  const [query, search] = useState("");
  const [kind, filter] = useState("");
  const entries = Object.values(c.entries);
  const hits = entries.filter(
    (e) =>
      (!kind || e.kind === kind) &&
      (e.name + " " + e.summary)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <Link to="/compendium">← Compendium</Link><h1>Champion builder rules</h1>
      <details className="folio">
        <summary>Fighter & Champion · Levels 1–20</summary>
        <div className="overflow-auto">
          <table>
            <thead>
              <tr>
                {[
                  "Level",
                  "XP",
                  "Prof.",
                  "Wind",
                  "Masteries",
                  "Attacks",
                  "Surge",
                  "Indomitable",
                  "Features & choices",
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {c.levels.map((l) => (
                <tr key={l.level}>
                  {[
                    l.level,
                    l.xp,
                    signed(l.proficiency),
                    l.data.secondWind,
                    l.data.masteries,
                    l.data.attacks,
                    l.data.actionSurge,
                    l.data.indomitable,
                  ].map((v, i) => (
                    <td key={i}>{v}</td>
                  ))}
                  <td>
                    {[
                      ...c.grants
                        .filter(
                          (g) =>
                            g.level === l.level &&
                            [template.profession, template.subclass].includes(
                              g.source,
                            ) &&
                            c.entries[g.target].kind !== "Training",
                        )
                        .map((g) => c.entries[g.target].name),
                      ...(l.level === 3 ? ["Champion"] : []),
                      ...(l.level === 11 || l.level === 20
                        ? ["Extra Attack increases"]
                        : []),
                    ].join(" · ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <div className="my-5 flex flex-wrap gap-3">
        <input
          type="search"
          aria-label="Search compendium"
          className="flex-1"
          placeholder="Search rules, gear and features"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Content type"
          value={kind}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All types</option>
          {[...new Set(entries.map((e) => e.kind))].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <p role="status">{hits.length} entries</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {hits.map((e) => {
          const grants = c.grants.filter((g) => g.source === e.id);
          const choices = c.options.filter((o) => o.source === e.id);
          return (
            <article className="folio" key={e.id}>
              <small>{e.kind}</small>
              <h2>{e.name}</h2>
              <p>{e.summary}</p>
              {!!grants.length && (
                <details>
                  <summary>Grants</summary>
                  {grants.map((g) => (
                    <p key={g.target + g.level}>
                      Level {g.level} · {c.entries[g.target].name}
                    </p>
                  ))}
                </details>
              )}
              {!!choices.length && (
                <details>
                  <summary>Choices in this collection</summary>
                  {choices.map((o) => (
                    <p key={o.slot + o.target}>
                      {o.slot} · {c.entries[o.target].name}
                    </p>
                  ))}
                </details>
              )}
            </article>
          );
        })}
      </div>
    </>
  );
}

function Sheet({ c, data }: { c: Catalog; data: Saved }) {
  const { build: b, sheet: s, state } = data;
  const label = (id: string) => c.entries[id].name;
  return (
    <>
      <small>
        Level {b.level} · {s.xp.toLocaleString()} XP · {label(b.background)}
      </small>
      <h1>{b.name}</h1>
      <p>
        {[b.species, b.profession, b.subclass].map(label).join(" · ")} ·{" "}
        {s.size} · {s.speed} ft. · Darkvision {s.darkvision} ft.
      </p>
      <div className="my-6 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {s.stats.map((a) => (
          <div className="stat" key={a.key}>
            <small>{a.key}</small>
            <strong>{a.score}</strong>
            {signed(a.mod)}
            <p>Save {signed(a.save)}</p>
            <p>
              Base {a.base}
              {a.increase ? " + " + a.increase : ""}
            </p>
          </div>
        ))}
      </div>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <div className="grid min-w-0 gap-4">
          <section className="folio">
            <h2>Combat</h2>
            <p>
              HP {s.currentHp} / {s.hp} · Temp {state.temporaryHp} · AC {s.ac}
            </p>
            <p>
              Initiative {signed(s.initiative)}
              {s.advantage ? " with advantage" : ""} · Proficiency{" "}
              {signed(s.row.proficiency)}
            </p>
            <p>
              Critical {s.critical}–20 · Hit dice {s.remaining} / {b.level}d
              {s.die}
            </p>
            <p>
              Second Wind ×{s.row.data.secondWind} · Action Surge ×
              {s.row.data.actionSurge}
            </p>
            <p>
              Inspiration {state.inspiration} · Death saves{" "}
              {state.deathSuccesses} successes / {state.deathFailures} failures
            </p>
            <details>
              <summary>HP breakdown</summary>
              <p>
                {s.die} starting +{" "}
                {(b.level - 1) * c.entries[b.profession].data.fixed!} fixed
                gains + {s.stats[2].mod * b.level} Constitution +{" "}
                {s.hpBonus * b.level} Dwarven Toughness
              </p>
            </details>
          </section>
          <section className="folio">
            <h2>Skills</h2>
            {s.skills.map((skill) => (
              <div className="flex justify-between gap-2 py-1" key={skill.id}>
                <span>
                  {skill.name}
                  {skill.proficient ? " ◆" : ""}
                  {skill.advantage
                    ? " · Adv."
                    : skill.disadvantage
                      ? " · Disadv."
                      : ""}
                </span>
                <b>{signed(skill.value)}</b>
              </div>
            ))}
            <p>◆ Proficient</p>
            <p>
              {s.skills
                .filter((x) =>
                  [
                    "2024:insight",
                    "2024:perception",
                    "2024:investigation",
                  ].includes(x.id),
                )
                .map((x) => "Passive " + x.name + " " + (10 + x.value))
                .join(" · ")}
            </p>
          </section>
        </div>
        <div className="grid min-w-0 gap-4">
          <section className="folio">
            <h2>Traits & features</h2>
            {s.granted
              .filter(
                (e) =>
                  !["Training", "Skill", "Gaming set", "Mastery"].includes(
                    e.kind,
                  ),
              )
              .map((e) => (
                <details key={e.id}>
                  <summary>{e.name}</summary>
                  <p>{e.summary}</p>
                </details>
              ))}
          </section>
          <section className="folio">
            <h2>Training</h2>
            <p>
              {s.granted
                .filter((e) => ["Training", "Gaming set"].includes(e.kind))
                .map((e) => e.name)
                .join(" · ")}
            </p>
            <p>{b.masteries.map(label).join(" · ")}</p>
            <p>{b.languages.map(label).join(" · ")}</p>
          </section>
          <section className="folio">
            <h2>Inventory · {s.gold} GP</h2>
            {s.gear.map((item, i) => (
              <p key={i}>
                {item.quantity} × {label(item.item_id)}
                {item.equipped_slot ? " · Equipped" : ""}
              </p>
            ))}
          </section>
        </div>
      </div>
    </>
  );
}

function Create({ c, done }: { c: Catalog; done: (id: string) => void }) {
  const [b, set] = useState<Build>(template);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const change = (patch: Partial<Build>) => {
    set({ ...b, ...patch });
    fail("");
  };
  const picks = (slot: string, source = b.profession) =>
    options(c, source, slot, b.level);
  const labels = (ids: string[]) =>
    ids.map((id) => c.entries[id].name).join(" · ");
  const field = (
    title: string,
    value: string,
    values: { id: string; name: string }[],
    update: (v: string) => void,
  ) => (
    <label key={title}>
      {title}
      <select value={value} onChange={(e) => update(e.target.value)}>
        {values.map((o) => (
          <option value={o.id} key={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
  const list = (
    key: "skills" | "masteries" | "languages",
    title: string,
    values: { id: string; name: string }[],
  ) =>
    b[key].map((v, i) =>
      key === "languages" && !i
        ? null
        : field(title + " " + (i + 1), v, values, (n) =>
            change({ [key]: b[key].map((x, j) => (i === j ? n : x)) }),
          ),
    );
  let preview: Saved["sheet"] | undefined,
    problem = "";
  try {
    preview = resolveCharacter(c, b);
  } catch (e) {
    problem = (e as Error).message;
  }
  return (
    <>
      <h1>New champion</h1>
      <p>
        Level 4 ·{" "}
        {labels([b.species, b.background, b.profession, b.subclass, b.feat])}
      </p>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!preview || busy) return;
          wait(true);
          try {
            const result = await request<{ id: string }>("/api/characters", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(b),
            });
            done(result.id);
          } catch {
            fail(
              "Couldn’t save. Check the character list and your session before retrying.",
            );
            wait(false);
          }
        }}
      >
        <div className="folio">
          <label>
            Character name
            <input
              required
              maxLength={80}
              pattern=".*\S.*"
              value={b.name}
              onChange={(e) => change({ name: e.target.value })}
            />
          </label>
          <h2 className="mt-5">Standard array</h2>
          <p>Choose a score to swap it with its current ability.</p>
          <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-6">
            {abilities.map((a, i) => (
              <label key={a}>
                {a.toUpperCase()}
                <select
                  value={b.scores[i]}
                  onChange={(e) => {
                    const scores = b.scores.slice(),
                      j = scores.indexOf(Number(e.target.value));
                    [scores[i], scores[j]] = [scores[j], scores[i]];
                    change({ scores });
                  }}
                >
                  {standard.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <label className="mt-4">
            Soldier increases
            <select
              value={b.increases.slice(0, 3).join(",")}
              onChange={(e) =>
                change({
                  increases: [
                    ...e.target.value.split(",").map(Number),
                    0,
                    0,
                    0,
                  ],
                })
              }
            >
              {[
                "1,0,2",
                "2,0,1",
                "0,1,2",
                "0,2,1",
                "1,2,0",
                "2,1,0",
                "1,1,1",
              ].map((v) => (
                <option key={v} value={v}>
                  {v
                    .split(",")
                    .map((n, i) => abilities[i].toUpperCase() + " +" + n)
                    .join(" · ")}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="folio grid gap-4 sm:grid-cols-2">
          {field("Fighting style", b.style, picks("fighting-style"), (style) =>
            change({ style }),
          )}
          {field(
            "Gaming set",
            b.tool,
            picks("gaming-set", b.background),
            (tool) => change({ tool }),
          )}
          {list(
            "skills",
            "Fighter skill",
            picks("skill").filter(
              (e) =>
                !c.grants.some(
                  (g) => g.source === b.background && g.target === e.id,
                ),
            ),
          )}
          {list("masteries", "Mastery", picks("mastery"))}
          {list(
            "languages",
            "Language",
            Object.values(c.entries).filter(
              (e) => e.kind === "Language" && e.id !== "2024:common",
            ),
          )}
          {field(
            "Fighter equipment",
            b.classKit,
            picks("equipment"),
            (classKit) => change({ classKit }),
          )}
          {field(
            "Soldier equipment",
            b.backgroundKit,
            picks("equipment", b.background),
            (backgroundKit) => change({ backgroundKit }),
          )}
        </div>
        {preview ? (
          <div className="folio" role="status">
            <h2>
              {preview.hp} HP · AC {preview.ac} · Initiative{" "}
              {signed(preview.initiative)} · {preview.gold} GP
            </h2>
            <p>
              {preview.stats
                .map((a) => a.key.toUpperCase() + " " + a.score)
                .join(" · ")}
            </p>
            <p>
              {preview.gear
                .map((i) => i.quantity + " × " + c.entries[i.item_id].name)
                .join(" · ")}
            </p>
            <p>
              {preview.granted
                .filter((e) =>
                  [
                    "Origin feat",
                    "Fighting style",
                    "Champion feature",
                  ].includes(e.kind),
                )
                .map((e) => e.name)
                .join(" · ")}
            </p>
          </div>
        ) : (
          <p role="alert">{problem}</p>
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy || !preview} className="action justify-center">
          {busy ? "Saving…" : "Create character"}
        </button>
      </form>
    </>
  );
}

export default function Library({user}: {user: {id:string; name:string}}) {
  const [params] = useSearchParams();
  const sheet=params.get("sheet");
  const legacy=params.get("character");
  useEffect(()=>{
    if(sheet||legacy)void request("/api/social/action",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({type:"activity",mode:"open",sheet:sheet||legacy,builder:!!sheet}),keepalive:true}).catch(()=>{});
  },[sheet,legacy]);
  if(sheet)return <SavedBuilder key={sheet+":"+params.get("view")} sheet={sheet} user={user}/>;
  if (params.get("view") === "compendium") return <Navigate replace to={"/compendium?"+params.toString()}/>;
  if (params.get("view") === "new") return <Creator user={user} joining={params.get("campaign")||undefined} />;
  return <CharacterLibrary />;
}

export function PartySheet({user,path,back}:{user:{id:string;name:string};path:string;back:string}){
  const record=useResource<Draft|Saved>(path);
  const legacy=record.data&&"build" in record.data;
  const catalog=useResource<Catalog>(legacy?"/api/compendium":"");
  if(record.failed||catalog.failed)return <main className="library"><Link to={back}>← Party</Link><p role="alert">Sheet unavailable.</p></main>;
  if(!record.data||legacy&&!catalog.data)return <p role="status">Loading sheet…</p>;
  if("build" in record.data)return <main className="library"><Link to={back}>← Party</Link><Sheet c={catalog.data!} data={record.data}/></main>;
  return <Creator user={user} initial={record.data} readOnly sheet={path} partyView={back}/>;
}

function SavedBuilder({sheet,user}:{sheet:string;user:{id:string;name:string}}){
  const [params]=useSearchParams();
  const editing=params.get("view")==="edit";
  const saved=useResource<Draft>("/api/builds/"+encodeURIComponent(sheet));
  return saved.data?<Creator key={editing?"edit":"sheet"} readOnly={!saved.data.unfinished&&!editing||saved.data.play?.fails===3||saved.data.play?.previous!==undefined||saved.data.play?.stable} user={user} initial={saved.data} sheet={sheet}/>:<main className="creator"><Link to="/dashboard">← My characters</Link><p>{saved.failed?"Could not open this character.":"Loading character…"}</p></main>;
}

function DeleteCharacter({character,onDeleted}:{character:Summary;onDeleted:()=>void}){
  const [confirm,show]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function remove(){
    if(busy)return;
    setBusy(true);
    setError("");
    try{
      const collection=character.builder?"builds":"characters";
      await request("/api/"+collection+"/"+encodeURIComponent(character.id),{method:"DELETE"});
      onDeleted();
    }catch{
      setError("Couldn’t confirm deletion. Refresh My Characters before trying again.");
      setBusy(false);
    }
  }
  return <>
    <button className="hero-delete" aria-label={"Delete "+character.name} onClick={()=>{setError("");show(true)}}>
      <Trash2 size={16}/> Delete
    </button>
    {confirm&&<Overlay title="Delete character?" busy={busy} close={()=>show(false)}
      action={<button className="confirm-delete" disabled={busy} onClick={remove}>{busy?"Deleting…":"Delete character"}</button>}>
      <p>Are you sure you want to permanently delete <strong>{character.name}</strong> (level {character.level})? This can’t be undone.</p>
      {error&&<p role="alert">{error}</p>}
    </Overlay>}
  </>;
}

function CharacterLibrary() {
  const [params, go] = useSearchParams();
  const view = params.get("view"),
    id = params.get("character");
  const [c, set] = useState<Catalog>();
  const [list, update] = useState<Summary[]>([]);
  const [saving,setSaving]=useState(false);
  const [notice,setNotice]=useState("");
  async function favorite(ch:Summary){
    setSaving(true);setNotice("");
    try{
      await request("/api/social/action",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({type:"activity",mode:ch.favorite?"clear":"favorite",sheet:ch.id,builder:!!ch.builder})});
      update(rows=>rows.map(r=>({...r,favorite:Number(!ch.favorite&&ch.id===r.id&&ch.builder===r.builder)})));
    }catch{setNotice("Couldn’t update your favorite. Try again.")}
    finally{setSaving(false)}
  }
  const [revision,refresh] = useState(0);
  useEffect(()=>{
    const received=()=>refresh(n=>n+1);
    window.addEventListener("character-received",received);
    return ()=>window.removeEventListener("character-received",received);
  },[]);
  const [data, open] = useState<Saved & { id: string }>();
  const [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([
      request<Catalog>("/api/compendium"),
      request<Summary[]>("/api/characters"),
      id ? request<Saved>("/api/characters/" + encodeURIComponent(id)) : null,
    ])
      .then(([catalog, rows, record]) => {
        if (!active) return;
        if (!catalog.entries[template.profession])
          throw Error("Apply the local Compendium migrations first.");
        set(catalog);
        update(rows);
        open(record && id ? { ...record, id } : undefined);
        fail("");
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [id, view, revision]);
  return (
    <main className="library mx-auto max-w-6xl px-4 py-9">
      {(id||view)&&<Link to="/dashboard">← My Characters</Link>}
      {error ? (
        <p role="alert">{error}</p>
      ) : !c ? (
        <p role="status">Loading…</p>
      ) : id ? (
        data?.id === id ? (
          <Sheet c={c} data={data} />
        ) : (
          <p role="status">Loading character…</p>
        )
      ) : view === "builder-rules" ? (
        <BuilderRules c={c} />
      ) : view === "champion" ? (
        <Create c={c} done={(character) => go({ character })} />
      ) : (
        <>
          <div className="page-heading">
            <div><small className="eyebrow">Character collection</small><h1>My Characters</h1></div>
            <Link className="action" to="?view=new"><Plus size={17}/>Create Character</Link>
          </div>
          {notice&&<p role="alert">{notice}</p>}
          <p className="mb-5 text-zinc-400">{list.length?"Star a character to pin it to Home.":"Create your first character to start your collection."} <Link to="?view=champion">Level 4 Champion builder →</Link></p>
          <div className="grid gap-4 sm:grid-cols-2">
            {list.map((ch) => (
              <article className="folio hero-card" key={(ch.builder?"build:":"legacy:")+ch.id}>
                <div>
                  {!!ch.unfinished&&<strong className="unfinished-tag">Unfinished</strong>}<small>Level {ch.level}{ch.classes.length>1?" · Multiclass":""}</small>
                  <h2>{ch.name}</h2>
                  <div className="hero-classes">
                    {ch.classes.map(cl=>{
                      const name=cl.name??c.entries[cl.id]?.name??"Adventurer";
                      const Icon=emblems[name.split(" (")[0]]??Compass;
                      return <span key={cl.id}><Icon size={18} aria-hidden/>{name}{ch.classes.length>1?" "+cl.level:""}</span>;
                    })}
                  </div>
                  {ch.species&&<p>{ch.builder?ch.species:c.entries[ch.species]?.name}{ch.lineage?" · "+ch.lineage:""}</p>}
                  <div className="hero-actions">
                    <Link className="hero-link" aria-label={(ch.unfinished?"Continue building ":"View ")+ch.name} to={(ch.builder?"?sheet=":"?character=")+encodeURIComponent(ch.id)}>{ch.unfinished?"Continue building":"View character"} →</Link>
                    <button className="favorite-hero" disabled={saving} aria-pressed={!!ch.favorite} aria-label={"Favorite "+ch.name} onClick={()=>favorite(ch)}>
                      <Star size={17} fill={ch.favorite?"currentColor":"none"}/>{ch.favorite?"Favorited":"Favorite"}
                    </button>
                    <ShareCharacter saved={ch}/>
                    <DeleteCharacter character={ch} onDeleted={()=>update(rows=>rows.filter(r=>r!==ch))}/>
                  </div>
                </div>
                <div className="hero-image"><Portrait image={ch.image??""}/></div>
              </article>
            ))}
          </div>
        </>
      )}
      <footer className="mt-12 border-t border-zinc-800 pt-4 text-sm text-zinc-400">
        Adapted rules and summaries ·{" "}
        <a href="https://www.dndbeyond.com/srd">
          System Reference Document 5.2.1
        </a>{" "}
        by Wizards of the Coast LLC ·{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
      </footer>
    </main>
  );
}
