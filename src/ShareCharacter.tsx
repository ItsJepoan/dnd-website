import {useState} from "react";

import {Share2} from "lucide-react";
import {Overlay} from "./CreatorDialog";
import {useSocial,type Social} from "./social";
import type {Draft} from "./Creator";

type Source={draft:Draft}|{saved:{id:string;name:string;builder?:number;unfinished?:number}};

export function ShareCharacter(props:Source){
  const [open,show]=useState(false);
  return <>
    <button className="share-hero" onClick={()=>show(true)}><Share2 size={16}/> Share</button>
    {open&&<ShareDialog source={props} close={()=>show(false)}/>}
  </>;
}

function ShareDialog({source,close}:{source:Source;close:()=>void}){
  const {data,failed}=useSocial<Social>("/api/social/state");
  const friends=data?.people.filter(p=>p.accepted);
  const [friend,choose]=useState("");
  const [unfinished,setDraft]=useState("draft" in source||!!source.saved.unfinished);
  const [busy,wait]=useState(false);
  const [error,fail]=useState("");
  const [sent,success]=useState("");
  const target=friends?.find(f=>f.id===friend);
  const name="draft" in source?source.draft.name:source.saved.name;
  async function send(){
    if(!target||busy)return;
    wait(true);fail("");
    try{
      const payload="draft" in source?{kind:"draft",value:source.draft}:
        {kind:"saved",sheet:source.saved.id,legacy:!source.saved.builder,unfinished};
      const response=await fetch("/api/social/action",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({type:"share",friend,source:payload})});
      if(!response.ok){fail((await response.json()).error||"Couldn’t share this character.");return}
      success(target.name);
    }catch{fail("Couldn’t reach the server. Please try again.")}
    finally{wait(false)}
  }
  return <Overlay title="Share character" close={close} busy={busy} cancelLabel={sent?"Done":"Cancel"}
    action={!sent&&<button disabled={!target||busy} onClick={send}>{busy?"Sending…":"Send copy"}</button>}>
    <div className="share-form">
      <strong>{name}</strong>
      {sent?<p role="status">Sent to {sent}. They can accept in Notifications.</p>:
       failed?<p role="alert">Couldn’t load your friends.</p>:!friends?<p>Loading friends…</p>:
       !friends.length?<button onClick={()=>{close();requestAnimationFrame(()=>document.getElementById("friends")?.showPopover())}}>Add a friend to share characters →</button>:<>
        <label>Friend<select value={friend} disabled={busy} onChange={e=>choose(e.target.value)}>
          <option value="">Choose a friend</option>
          {friends.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
        </select></label>
        {"saved" in source&&!!source.saved.builder&&!source.saved.unfinished&&
          <label><input type="checkbox" checked={unfinished} disabled={busy} onChange={e=>setDraft(e.target.checked)}/> Send as unfinished</label>}
        <p>{unfinished?"Unfinished · Your friend starts at step 0 with your choices filled in.":"Finished · Your friend can open the sheet immediately."}</p>
        <small>They’ll get a separate copy including notes and images. Later changes stay private.</small>
        {error&&<p role="alert">{error}</p>}
      </>}
    </div>
  </Overlay>;
}
