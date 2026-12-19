import {useState,type FormEvent} from "react";
import {Link} from "react-router";
import {ArrowUpRight,Backpack,BookOpen,Clock3,Flame,Plus,Star,Users} from "lucide-react";
import {useResource} from "./useResource";
import {Portrait} from "./Portrait";
import type {Summary} from "./Library";

const links=[
  [Plus,"Create character","/dashboard?view=new"],
  [Users,"My campaigns","/campaigns"],
  [BookOpen,"Character options","/compendium"],
  [Flame,"Find a spell","/compendium?section=Spells"],
  [Backpack,"Browse equipment","/compendium?section=Equipment"]
] as const;
const intro="A personal D&D space for our table. Build a character using 2014 or 2024 rules, join friends in a campaign and keep your sheet handy during play.";

function Hero({hero,recent}:{hero:Summary;recent?:boolean}){
  return <Link className="home-hero" to={"/dashboard?"+(hero.builder?"sheet":"character")+"="+encodeURIComponent(hero.id)}>
    <div><small className="eyebrow">{recent&&<><Clock3 size={15}/>Recently used</>}{!!hero.favorite&&<><Star size={15} fill="currentColor"/>Favorite</>}</small>
    <h2>{hero.name}</h2>
    <p>Level {hero.level} · {hero.classes.map(c=>(c.name||"Fighter")+(hero.classes.length>1?" "+c.level:"")).join(" / ")}</p>
    <span>{hero.unfinished?"Unfinished · Continue building":"Open sheet"} →</span></div>
    <div className="home-portrait"><Portrait image={hero.image||""}/></div>
  </Link>;
}
function SessionCards(){
  const {data,failed}=useResource<Summary[]>("/api/characters");
  const recent=data?.filter(h=>h.opened).sort((a,b)=>b.opened!-a.opened!)[0];
  const favorite=data?.find(h=>h.favorite);
  return <section className="home-pair" aria-label="Your characters">
    {failed?<p role="alert">Couldn’t load your characters.</p>:!data?<p>Loading characters…</p>:<>
      {recent&&<Hero hero={recent} recent/>}
      {favorite&&favorite!==recent&&<Hero hero={favorite}/>}
      {!recent&&!favorite&&<Link className="home-hero" to={data.length?"/dashboard":"/dashboard?view=new"}>
        <div><h2>{data.length?"Choose a character":"Start your first character"}</h2>
        <p>Your most recently opened character will appear here. Star a favorite in My Characters to keep it close.</p>
        <span>{data.length?"My Characters":"Create character"} →</span></div></Link>}
    </>}
  </section>;
}
function Backend(){
  const {data,failed}=useResource<{status:string}>("/api/health");
  return <small className="block mt-8 text-zinc-400">Backend status · {failed?"Unavailable":data?.status??"Checking…"}</small>;
}
export function Home({user,admin}:{user?:{id:string;name:string};admin:boolean}){
  return <main className="landing">
    <section className="welcome">
      <small className="eyebrow">Dungeons &amp; Dragons · Fifth edition</small>
      <h1>{user?"Welcome back, "+user.name:"Welcome to the table"}</h1>
      <p>{intro}</p>
      {!user&&<Link className="action mt-5" to="/login">Sign in</Link>}
    </section>
    {user&&<>
      <SessionCards key={user.id}/>
      <h2>Quick links</h2>
      <div className="quick-links">{links.map(([Icon,label,to])=><Link key={to} to={to}><Icon size={20}/>{label}<ArrowUpRight size={15}/></Link>)}</div>
    </>}
    {admin&&<Backend/>}
  </main>;
}

type SiteInfo={about:string;contact:string};
export function Info({admin}:{admin:boolean}){
  const {data,failed}=useResource<SiteInfo>("/api/social/info");
  const [saved,set]=useState<SiteInfo>();
  const [editing,edit]=useState(false);
  const [busy,wait]=useState(false);
  const [error,fail]=useState(false);
  const info=saved??data;
  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    const value={about:String(form.get("about")).trim(),contact:String(form.get("contact")).trim()};
    wait(true);fail(false);
    try{
      const response=await fetch("/api/social/action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({type:"info",...value})});
      if(!response.ok)throw Error();
      set(value);edit(false);
    }catch{fail(true)}finally{wait(false)}
  }
  return <main className="landing">
    <div className="page-heading"><div><small className="eyebrow">About the site</small><h1>Info &amp; Contact</h1></div>
      {admin&&!editing&&info&&<button className="action" onClick={()=>edit(true)}>Edit page</button>}</div>
    {failed?<p role="alert">Couldn’t load site information.</p>:!info?<p>Loading…</p>:editing&&admin?
      <form className="settings-card grid gap-4" onSubmit={save}>
        <p>All signed-in players can read this page.</p>
        <label>About this website<textarea name="about" rows={8} maxLength={4000} defaultValue={info.about||intro}/></label>
        <label>Contact details<textarea name="contact" rows={3} maxLength={500} defaultValue={info.contact}/></label>
        {error&&<p role="alert">Couldn’t save your changes.</p>}
        <div className="flex items-center gap-5"><button disabled={busy} className="action">Save page</button><button type="button" disabled={busy} onClick={()=>edit(false)}>Cancel</button></div>
      </form>:<div className="home-pair">
        <section className="settings-card"><h2>About</h2><p>{info.about||intro}</p></section>
        <section className="settings-card"><h2>Contact</h2><p>{info.contact||"Contact details haven’t been added yet."}</p></section>
      </div>}
  </main>;
}
