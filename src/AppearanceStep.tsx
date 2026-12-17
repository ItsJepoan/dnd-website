import {useState} from "react";
import {ImagePlus,Trash2} from "lucide-react";
import {Overlay} from "./CreatorDialog";
import {readImage} from "./readImage";
import {useResource} from "./useResource";
import type {Article} from "./Compendium";
import "./appearance.css";

const sections=[
  ["Appearance",[
    ["appearance","Appearance","Describe their build, clothing, posture and the first thing people notice."],
    ["age","Age"],["gender","Gender"],["height","Height"],["weight","Weight"],
    ["eyes","Eyes"],["hair","Hair"],["skin","Skin"],["distinguishingMarks","Distinguishing marks"]
  ]],
  ["Personality & values",[
    ["traits","Personality traits","How do they speak, act or respond under pressure?"],
    ["alignment","Alignment"],["faith","Faith or beliefs"],
    ["ideals","Ideals & morals","What principles guide them? Where do they draw the line?"],
    ["bonds","Bonds","Who or what would they risk everything for?"],
    ["flaws","Flaws","What gets them into trouble?"]
  ]],
  ["Story & motivations",[
    ["backstory","Backstory","What made them leave home and start adventuring?"],
    ["goals","Goals","What are they working toward?"],
    ["fears","Fears","What do they avoid facing?"],
    ["secrets","Secrets","What are they hiding?"]
  ]]
] as const;
type Picture={id:string;src:string;caption:string};
export type Profile={fields:Record<string,string>;pictures:Picture[]};

function Gallery({pictures,save}:{pictures:Picture[];save?:(items:Picture[])=>void}){
  const [view,setView]=useState<Picture>();
  const [busy,setBusy]=useState(false);
  const [error,warn]=useState("");
  async function upload(files:File[]){
    setBusy(true);warn("");
    const added:Picture[]=[];
    for(const file of files){
      try{added.push({id:crypto.randomUUID(),src:await readImage(file,1024,false),caption:""})}
      catch{warn("Some files could not be added. Choose PNG, JPEG or WebP images up to 10 MB each.")}
    }
    if(added.length)save?.([...pictures,...added]);
    setBusy(false);
  }
  return <>
    {save&&<label className="art-upload"><ImagePlus size={23}/>{busy?"Adding images…":"Add reference images"}
      <input type="file" multiple accept="image/png,image/jpeg,image/webp" disabled={busy}
        onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value="";if(files.length)upload(files)}}/>
    </label>}
    {error&&<p role="alert">{error}</p>}
    {!!pictures.length&&<div className="art-grid">{pictures.map((pic,i)=><figure key={pic.id}>
      <button onClick={()=>setView(pic)} aria-label={"View image "+(i+1)}><img alt={pic.caption} src={pic.src}/></button>
      {save?<div><input disabled={busy} placeholder="Caption" aria-label={"Caption "+(i+1)} value={pic.caption}
        onChange={e=>save(pictures.map(p=>p===pic?{...p,caption:e.target.value}:p))}/>
        <button disabled={busy} aria-label={"Remove image "+(i+1)} onClick={()=>save(pictures.filter(p=>p!==pic))}><Trash2 size={17}/></button></div>
        :<figcaption>{pic.caption}</figcaption>}
    </figure>)}</div>}
    {view&&<Overlay title={view.caption||"Reference image"} close={()=>setView(undefined)}><img className="w-full" src={view.src} alt={view.caption}/></Overlay>}
  </>
}

export function ProfileSummary({profile}:{profile?:Profile}){
  if(!profile||(!profile.pictures.length&&!Object.values(profile.fields).some(Boolean)))return <p>No optional details added.</p>;
  return <><Gallery pictures={profile.pictures}/>{sections.map(([title,fields])=>
    fields.some(([key])=>profile.fields[key])&&<div className="profile-summary" key={title}>
      {fields.map(([key,label])=>profile.fields[key]&&<p key={key}><strong>{label}</strong>{profile.fields[key]}</p>)}
    </div>)}</>
}

export default function AppearanceStep({profile={fields:{},pictures:[]},background,save,go}:{
  profile?:Profile;background?:string;save:(update:(old:Profile)=>Profile)=>void;go:(step:"spells"|"review")=>void
}){
  const {data}=useResource<Article>(background?"/api/reference/"+encodeURIComponent(background):"");
  const set=(key:string,value:string)=>save(old=>({...old,fields:{...old.fields,[key]:value}}));
  return <div className="class-step appearance">
    <div className="class-bar"><div><small>Step 9 · Optional</small><h1>Appearance & Personality</h1></div>
      <button onClick={()=>go("spells")}>← Spells</button></div>
    <p className="magic-muted">Fill in as much as you like. You can leave every field blank.</p>
    {sections.map(([title,fields],i)=><details key={title} open={i<2}>
      <summary><span>{title}</span><small>{fields.filter(([k])=>profile.fields[k]?.trim()).length} filled</small></summary>
      <div className="class-body">
        {i===0&&<Gallery pictures={profile.pictures} save={pictures=>save(old=>({...old,pictures}))}/>}
        <div className="profile-fields">{fields.map(([key,label,hint])=>{
          const suggestions=["traits","ideals","bonds","flaws"].includes(key)&&Object.values(data?.tables??{}).find(t=>t[0].some(h=>h.toLowerCase().includes(key.slice(0,-1))));
          const value=profile.fields[key]??"";
          return <div key={key} className={hint?"long-field":""}>
            <label>{label}{hint?<textarea rows={3} value={value} placeholder={hint} onChange={e=>set(key,e.target.value)}/>:
              <input value={value} onChange={e=>set(key,e.target.value)}/>}</label>
            {suggestions&&<details className="profile-prompts"><summary>Suggestions from your background</summary>
              {suggestions.slice(1).map((cells,j)=>{
                const text=cells.slice(1).join(" ");
                return <button key={j} disabled={value.includes(text)} onClick={()=>set(key,[value,text].filter(Boolean).join("\n"))}>{value.includes(text)?"✓ ":"+ "}{text}</button>
              })}
            </details>}
          </div>
        })}</div>
      </div>
    </details>)}
    <button className="action mt-5" onClick={()=>go("review")}>Continue to Review →</button>
  </div>
}
