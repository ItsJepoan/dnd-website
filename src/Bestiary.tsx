import {lazy,useState} from "react";
import {Link,useSearchParams} from "react-router";
import {BookOpen,ChevronRight,Lock} from "lucide-react";
import {refreshParty,useSocial,type Campaign} from "./social";
import "./bestiary.css";

type Monster={
  id:string;name:string;kind:string;image:string;cr:string;source:string;french:string;
  scores:string[][];facts:string[][];groups:Record<string,string[][]|undefined>;
};
const typeOf=(m:Monster)=>m.kind.replace(/^\w+(?: or \w+)? /,"").split(/[ ,]/)[0].toLowerCase();
const rating=(cr:string)=>cr==="None"?100:cr.includes("/")?1/Number(cr.slice(2)):Number(cr);
type Props={campaigns?:Campaign[];panel?:Campaign};
function catalogue(monsters:Monster[],edition:string){
  const types=[...new Set(monsters.map(typeOf))].sort();
  const ratings=[...new Set(monsters.map(m=>m.cr))].sort((a,b)=>rating(a)-rating(b));
  return {default:function Edition(props:Props){
    return <Directory {...props} {...{monsters,edition,types,ratings}}/>;
  }};
}
const Classic=lazy(async()=>catalogue((await import("./monsters2014.json")).default,"2014"));
const Revised=lazy(async()=>catalogue((await import("./monsters2024.json")).default,"2024"));

export default function Bestiary(props:Props){
  const [params]=useSearchParams();
  const edition=params.get("monster")?.slice(0,4)??params.get("edition");
  return edition==="2024"?<Revised {...props}/>:<Classic {...props}/>;
}

function StatBlock({monster:m}:{monster:Monster}){
  const facts=(rows:string[][])=>rows.map(([label,value])=><div key={label}><b>{label}</b> {value}</div>);
  return <article className={"creature"+(m.image?" illustrated":"")}>
    <div className="monster-card">
      <header><small>{m.id.slice(0,4)} · CR {m.cr}</small><h2>{m.name}</h2><i>{m.kind}</i></header>
      <section className="monster-vitals">{facts(m.facts.slice(0,3))}</section>
      <section className="creature-stats">{m.scores.map(([stat,score,mod,save])=>
        <div key={stat}><b>{stat}</b>{score} <small>{mod}</small>{save&&<span>Save {save}</span>}</div>)}</section>
      <section className="monster-facts">{facts(m.facts.slice(3))}</section>
      {Object.entries(m.groups).map(([group,entries])=>entries&&entries.length>0&&<section key={group}>
        <h3>{group}</h3>
        {entries.map(([title,text],i)=>title?<details key={i}>
          <summary><ChevronRight size={16}/>{title}</summary><p>{text}</p>
        </details>:<p key={i}>{text}</p>)}
      </section>)}
      <footer>{m.source}{m.french&&" · FR "+m.french}</footer>
    </div>
    {m.image&&<img src={"/bestiary/"+m.image} alt={m.name}/>}
  </article>
}

function Directory({campaigns=[],panel,monsters,edition,types,ratings}:Props&{
  monsters:Monster[];edition:string;types:string[];ratings:string[]
}){
  const [params,setParams]=useSearchParams();
  const owned=campaigns.filter(c=>c.owner);
  const campaign=panel??owned.find(c=>c.id===params.get("campaign"))??owned[0];
  const saved=useSocial<string[]>(campaign?"/api/social/party/"+encodeURIComponent(campaign.id)+"/monsters":"");
  const [busy,wait]=useState(false);
  const [error,fail]=useState("");
  const m=monsters.find(x=>x.id===params.get("monster"));
  const listed=m&&saved.data?.includes(m.id);
  const query=params.get("q")??"",type=params.get("type"),cr=params.get("cr");
  const privateOnly=!!panel||!!(campaign&&params.has("saved"));
  const matches=monsters.filter(x=>(!privateOnly||saved.data?.includes(x.id))&&(panel||
    ((!type||typeOf(x)===type)&&(!cr||x.cr===cr)&&
    (x.name+" "+x.french).toLowerCase().includes(query.trim().toLowerCase()))));
  function url(key:string,value:string){
    const next=new URLSearchParams(panel?{campaign:panel.id}:params);
    next.set("edition",edition);
    if(value)next.set(key,value);else next.delete(key);
    return "/bestiary?"+next;
  }
  function change(key:string,value:string){
    fail("");
    setParams(url(key,value).split("?")[1],{replace:true});
  }
  async function toggle(){
    if(!campaign||!m||busy)return;
    wait(true);fail("");
    try{
      const response=await fetch("/api/social/action",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({type:listed?"removeMonster":"addMonster",campaign:campaign.id,monster:m.id})});
      if(!response.ok)throw Error();
    }catch{fail("Couldn’t update the monster list. Please try again.")}
    finally{refreshParty();wait(false)}
  }
  const status=saved.failed?<p role="alert">Couldn’t load your private list.</p>:campaign&&!saved.data?<p>Loading private list…</p>:null;
  const count=saved.data?.filter(id=>id.startsWith(edition+"-")).length??0;
  const tabs=<nav className="monster-editions" aria-label="Bestiary edition">
    {["2014","2024"].map(year=>{
      const next=new URLSearchParams(params);
      next.set("edition",year);
      next.delete("monster");
      if(year!==edition)next.delete("cr");
      return <Link key={year} aria-current={edition===year?"page":undefined} to={"?"+next}>
        {year}{panel&&saved.data&&" · "+saved.data.filter(id=>id.startsWith(year+"-")).length}
      </Link>
    })}
  </nav>;
  const rows=<div className="creature-list">
    {matches.map(x=><Link key={x.id} to={url("monster",x.id)} onClick={()=>window.scrollTo(0,0)}>
      <strong>{x.name}</strong><span>{typeOf(x)}</span><small>CR {x.cr}</small><ChevronRight size={16}/>
    </Link>)}
  </div>;
  if(panel)return <section className="party-panel">
    <div className="roster-heading"><h2><BookOpen/> Monsters</h2>
      <Link className="action" to={url("campaign",panel.id)}>Browse bestiary</Link></div>
    <small>Private · Only you can see this list</small>
    {tabs}
    {status??(matches.length?rows:<p>Save monsters from the bestiary to prepare for your next session.</p>)}
  </section>;
  return <main className="bestiary">
    {m&&<Link to={url("monster","")}>← Bestiary</Link>}
    {!m&&<><h1>Bestiary</h1>{tabs}</>}
    {campaign&&<div className="beast-tools">
      <Link to={"/campaigns?party="+encodeURIComponent(campaign.id)+"&edition="+edition}><Lock size={15}/> Private list</Link>
      <select aria-label="Campaign" disabled={busy} value={campaign.id} onChange={e=>change("campaign",e.target.value)}>
        {owned.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {status??(m?<button className="action" disabled={busy} onClick={toggle}>{listed?"Remove from campaign":"+ Save to campaign"}</button>:
        <button aria-pressed={privateOnly} onClick={()=>change("saved",privateOnly?"":"1")}>{privateOnly?"Show all monsters":"Saved only · "+count}</button>)}
      {error&&<p role="alert">{error}</p>}
    </div>}
    {m?<StatBlock key={m.id} monster={m}/>:<>
      <div className="beast-tools">
        <input type="search" aria-label="Search monsters" placeholder="Search monsters…" value={query} onChange={e=>change("q",e.target.value)}/>
        <select aria-label="Creature type" value={type??""} onChange={e=>change("type",e.target.value)}>
          <option value="">All types</option>{types.map(t=><option key={t} value={t}>{t[0].toUpperCase()+t.slice(1)}</option>)}
        </select>
        <select aria-label="Challenge rating" value={cr??""} onChange={e=>change("cr",e.target.value)}>
          <option value="">All challenge ratings</option>{ratings.map(r=><option key={r} value={r}>CR {r}</option>)}
        </select>
      </div>
      <p>{matches.length} {matches.length===1?"monster":"monsters"} · {edition}</p>
      {rows}
    </>}
  </main>
}
