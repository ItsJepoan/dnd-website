import {lazy,Suspense,useState,type FormEvent} from "react";
import {Link,useNavigate,useSearchParams} from "react-router";
import {Avatar} from "./Avatar";
import {Eye,EyeOff,ArrowLeft,Send,X,UserMinus,Bell,BookOpen,ChevronDown,ChevronRight,Crown,Plus,UserPlus,Users} from "lucide-react";
import {PartySheet} from "./Library";
import {Portrait} from "./Portrait";
import {useResource} from "./useResource";
import {incoming,invited,refreshParty,useSocial,type Social,type DMPC,type PartyMember} from "./social";


type Player={name:string;id:string};
type Hero={unfinished?:number;id:string;name:string;level:number;image?:string;builder:number;dead:number;classes:{name?:string}[]};
const MonsterPanel=lazy(()=>import("./Bestiary"));
const url=(id:string)=>"/campaigns?party="+encodeURIComponent(id);
const join=(id:string)=>"/campaigns?join="+encodeURIComponent(id);

function Picker({campaign,busy,choose,companions}:{companions?:DMPC[];campaign:string;busy:boolean;choose:(hero:Hero)=>void}){
  const [params]=useSearchParams();
  const {data,failed}=useResource<Hero[]>("/api/characters");
  const created=params.get("created");
  const available=data?.filter(h=>!companions?.some(d=>d.ownSheet===h.id&&d.builder===h.builder));
  return <section className="party-panel">
    <h2>{companions?"Choose a DMPC":"Choose your character"}</h2>
    {companions?<p>Choose a living, finished character. Only you can see it until you show it to players.</p>:
    <p>Your character starts hidden from other players. The DM can read your full character sheet, including notes and images.</p>}
    {failed?<p role="alert">Couldn’t load characters. Please refresh.</p>:!available?<p>Loading characters…</p>:
      !available.length?<p>{companions?"No more characters to add.":"Create your first character to join."}</p>:
      available.sort((a,b)=>Number(b.id===created)-Number(a.id===created)).map(h=>
      <button key={h.builder+":"+h.id} className="party-row pick-hero" disabled={busy||!!h.dead||!!h.unfinished} onClick={()=>choose(h)}>
        <span className="party-picture"><Portrait image={h.image??""}/></span>
        <span><strong>{h.name}</strong><small>Level {h.level} · {h.classes.map(c=>c.name??"Fighter").join(" / ")}{h.unfinished?" · Unfinished":h.dead?" · Dead":h.id===created?" · Just created":""}</small></span>
        {!h.unfinished&&!h.dead&&<ChevronRight size={18}/>}
      </button>)}
    {!companions&&<Link className="action" to={"/dashboard?view=new&campaign="+encodeURIComponent(campaign)}><Plus size={17}/> Create character</Link>}
  </section>
}

export default function Campaigns({user,social,failed,notifications,friendList}:{friendList:boolean;user:Player;social?:Social;failed?:boolean;notifications:boolean}){
  const [params]=useSearchParams(),go=useNavigate();
  const id=friendList||notifications?"":params.get("party")||params.get("join")||"";
  const campaign=social?.campaigns.find(c=>c.id===id);
  const api="/api/social/party/"+encodeURIComponent(id);
  const party=useSocial<(PartyMember|DMPC)[]>(campaign&&(campaign.owner||campaign.joined)?api:"");
  const players=party.data?.filter((m):m is PartyMember=>!("dmpc" in m))??[];
  const companions=party.data?.filter((m):m is DMPC=>"dmpc" in m)??[];
  const [pickerCampaign,pickDMPC]=useState("");
  const [busy,wait]=useState(false);
  const [message,tell]=useState("");
  const [error,fail]=useState("");
  const [creating,create]=useState(false);
  const [selected,selectFriend]=useState("");
  const [removing,remove]=useState(false);
  const [adding,add]=useState(false);
  const [waiting,stay]=useState(false);
  async function send(body:Record<string,unknown>,success:string,done?:(result:{campaign:string})=>void){
    if(busy)return;
    wait(true);fail("");tell("");
    try{
      const response=await fetch("/api/social/action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const result=await response.json();
      if(!response.ok){fail(result.error||"Couldn’t save changes.");refreshParty();return}
      refreshParty();tell(success);done?.(result);
    }catch{fail("Couldn’t reach the server. Please try again.")}
    finally{wait(false)}
  }
  function submit(e:FormEvent<HTMLFormElement>,type:"create"|"request"){
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    void send({type,...Object.fromEntries(form)},type==="request"?"Friend request sent.":"Campaign created.",result=>{
      if(type==="create")go(url(result.campaign));else add(false);
    });
  }
  const Container=friendList||notifications?"div":"main";
  if(!social)return <Container className="parties">{failed?<button onClick={refreshParty}>Couldn’t load data. Retry</button>:<p>Loading…</p>}</Container>;
  const friends=social.people.filter(f=>f.accepted);
  const profile=friends.find(f=>f.id===selected);
  const shared:string[]=JSON.parse(profile?.shared||"[]");
  const pending=social.people.filter(f=>!f.accepted&&f.outgoing);
  const requests=social.people.filter(incoming);
  const invites=social.campaigns.filter(invited);
  const member=players.find(m=>m.id===user.id);
  const view=players.find(m=>m.id===params.get("member"));
  const mine=social.campaigns.filter(c=>!invited(c));
  if(view?.hero&&(campaign?.owner||view.fullSheet&&view.id!==user.id))return <PartySheet key={JSON.stringify([view.id,view.dmSheet,view.dead,view.level])} user={user}
    path={api+"/sheet/"+encodeURIComponent(view.id)} back={url(id)}/>;
  const shares=social.shares??[];
  const inbox=<>
    {shares.map(s=><div className="party-row" key={s.id}>
      <BookOpen/><span><strong>{s.name}</strong><small>{s.sender} shared a character · {s.unfinished?"Unfinished · Continue in the builder":"Finished · Ready to play"}</small></span>
      <button onClick={()=>send({type:"receive",share:s.id,accept:true},"Character added to My Characters.",()=>window.dispatchEvent(new Event("character-received")))}>Accept</button>
      <button onClick={()=>send({type:"receive",share:s.id,accept:false},"Character declined.")}>Decline</button>
    </div>)}
    {requests.map(f=><div className="party-row" key={f.id}>
      <UserPlus/><span><strong>{f.name}</strong><small>Friend request</small></span>
      <button onClick={()=>send({type:"respond",sender:f.id,accept:true},"Friend added.")}>Accept</button>
      <button onClick={()=>send({type:"respond",sender:f.id,accept:false},"Request declined.")}>Decline</button>
    </div>)}
    {invites.map(c=><div className="party-row" key={c.id}>
      <BookOpen/><span><strong>{c.name}</strong><small>{c.dm} invited you to their party</small><p>{c.description}</p></span>
      <Link to={join(c.id)} onClick={()=>document.getElementById("notifications")?.hidePopover()}>Accept</Link>
      <button onClick={()=>send({type:"decline",campaign:c.id},"Invitation declined.")}>Decline</button>
    </div>)}
  </>;
  const picker=<Picker campaign={id} busy={busy} choose={h=>send({type:"join",campaign:id,sheet:h.id,builder:!!h.builder},
    "Character selected.",()=>go(url(id),{replace:true}))}/>;
  return <Container className="parties">
    {!friendList&&!notifications&&<><small>{id?<Link to="/campaigns">← Campaigns</Link>:"Adventuring parties"}</small>
    <h1>{campaign?.name??"Campaigns"}</h1></>}
    {message&&<p role="status">{message}</p>}
    {error&&<p role="alert">{error}</p>}
    <fieldset disabled={busy}>
      {friendList?profile?<section className="friend-profile">
        <button onClick={()=>{selectFriend("");remove(false);fail("")}}><ArrowLeft size={16}/> My friends</button>
        <Avatar person={profile} size={86}/>
        <h2>{profile.name}</h2>
        {profile.pronouns&&<small>{profile.pronouns}</small>}
        {profile.bio&&<p>{profile.bio}</p>}
        <small>Shared campaigns</small>
        {shared.length?shared.map((name,i)=><p key={i}>{name}</p>):<p>No shared campaigns yet.</p>}
        {removing?<div className="remove-friend">
          <p>Remove {profile.name} from your friends? Your campaigns won’t change.</p>
          <div className="friend-actions">
            <button onClick={()=>remove(false)}><X size={15}/>Cancel</button>
            <button className="danger" onClick={()=>send({type:"unfriend",friend:profile.id},"Friend removed.",()=>{selectFriend("");remove(false)})}><UserMinus size={16}/>Remove</button>
          </div>
        </div>:<button className="danger" onClick={()=>remove(true)}><UserMinus size={17}/>Remove friend</button>}
      </section>:<div className="party-grid">
        <section className="party-panel">
          <h2><Users/> My friends <small>{friends.length}</small></h2>
          {adding?<form onSubmit={e=>submit(e,"request")}><label>Player name<input name="name" required maxLength={100} placeholder="Exact account name"/></label>
            <div className="friend-actions">
              <button type="button" onClick={()=>{add(false);fail("")}}><X size={15}/>Cancel</button>
              <button className="action" aria-label="Send friend request"><Send size={15}/>Send request</button>
            </div></form>:
            <button className="action add-friend" onClick={()=>{add(true);tell("");fail("")}}><UserPlus size={18}/> Add friend</button>}
          {!friends.length&&!adding&&<p>Add a friend by their player name.</p>}
          {friends.map(f=><button key={f.id} className="friend-entry" onClick={()=>{selectFriend(f.id);tell("");fail("");add(false)}}>
            <Avatar person={f}/><span>{f.name}</span><ChevronRight size={16}/>
          </button>)}
        </section>
        {(requests.length+pending.length)>0&&<section className="party-panel">
          <h2><Bell/> Friend requests</h2>
          {!!requests.length&&<button onClick={()=>{document.getElementById("friends")?.hidePopover();document.getElementById("notifications")?.showPopover()}}>Review incoming requests · {requests.length} →</button>}
          {pending.map(f=><div className="party-row" key={f.id}><span>{f.name}</span><small>Request sent</small></div>)}
        </section>}
      </div>:notifications?<section className="party-panel"><h2><Bell/> Notifications</h2>
        {inbox}{!shares.length&&!requests.length&&!invites.length&&<p>No pending notifications.</p>}
      </section>:id?campaign?<>
        <div className="party-intro"><strong><Crown size={18}/> DM · {campaign.dm}</strong><p>{campaign.description}</p></div>
        {invited(campaign)?<>{picker}<p>Choose a character to finish joining. Your invitation stays open until then.</p></>:<>
          {party.failed?<button onClick={refreshParty}>Couldn’t load the party. Retry</button>:!party.data?<p>Loading party…</p>:<>
            {member&&(!member.hero||!!member.dead)&&<section className="party-panel">
              {member.dead?<><h2>{member.hero} has died</h2><p>You can wait for revival or bring another character. Your old character stays in My Characters.</p>
                <button onClick={()=>stay(!waiting)}>{waiting?"Choose a replacement":"Wait for revival"}</button>
                {waiting&&<p>Waiting for revival. Your current character stays in the party.</p>}</>:<h2>Your seat is reserved</h2>}
              {(!member.dead||!waiting)&&picker}
            </section>}
              <section className="party-panel">
                <div className="roster-heading">
                  <h2><Users/> Party · {players.filter(m=>m.joined).length} joined
                    {players.some(m=>!m.joined)&&<small>· {players.filter(m=>!m.joined).length} invited</small>}
                  </h2>
                  {!!campaign.owner&&<>
                    <button className="action invite-trigger" popoverTarget="party-invites">
                      <UserPlus size={18}/>Invite friends<ChevronDown size={16}/>
                    </button>
                    <div id="party-invites" popover="auto" role="region" aria-label="Invite friends">
                      {!friends.length&&<button popoverTarget="friends">Add a friend first →</button>}
                      {friends.map(f=>{
                        const player=players.find(m=>m.id===f.id);
                        return <div key={f.id} className="invite-row">
                          <Avatar person={f}/><span>{f.name}</span>
                          {player?<small>{player.joined?"In party":"Invited"}</small>:
                            <button onClick={()=>send({type:"invite",campaign:id,friend:f.id},"Invitation sent to "+f.name+".")}>Invite</button>}
                        </div>;
                      })}
                    </div>
                  </>}
                </div>
                {!players.length&&<p>No players yet. Invite a friend to begin.</p>}
                {players.map(m=><div key={m.id} className="party-row">
                  <span><strong>{m.name}{user.id===m.id?" · You":""}</strong>
                    <small>{!m.joined?"Invited":!campaign.owner&&user.id!==m.id&&!m.visible?"Character hidden":!m.hero?"Choosing a character":m.level==null?m.hero:m.hero+" · Level "+m.level+(m.dead?" · Dead":"")}</small>
                  </span>
                  {(!!campaign.owner||!!m.fullSheet&&m.id!==user.id)&&m.hero&&<Link to={url(id)+"&member="+encodeURIComponent(m.id)}>View sheet</Link>}
                  {m.ownSheet&&<label className="party-sharing">
                    <span>Other players</span>
                    <select value={m.fullSheet?"full":m.visible?"name":"hidden"} onChange={event=>{
                      const mode=event.target.value;
                      send({type:"showCharacter",campaign:id,sheet:m.ownSheet,builder:!!m.builder,visible:mode!=="hidden",fullSheet:mode==="full"},
                        mode==="full"?"Party members can read your full sheet.":mode==="name"?"Only your character’s name is visible to other players.":"Character hidden from other players.");
                    }}>
                      <option value="hidden">Hidden</option>
                      <option value="name">Name only</option>
                      <option value="full">Full sheet</option>
                    </select>
                    <small>Full sheet includes notes and images. Read only.</small>
                  </label>}
                  {m.ownSheet&&<Link to={"/dashboard?"+(m.builder?"sheet":"character")+"="+encodeURIComponent(m.ownSheet)}>My sheet</Link>}
                </div>)}
              </section>
              {!!campaign.owner&&<Suspense fallback={<p>Loading monsters…</p>}><MonsterPanel key={id} panel={campaign}/></Suspense>}
              {(!!campaign.owner||companions.length>0)&&<section className="party-panel">
                <div className="roster-heading">
                  <h2><Crown/> DMPCs · {companions.length}</h2>
                  {!!campaign.owner&&<button className="action" aria-expanded={pickerCampaign===id} onClick={()=>pickDMPC(pickerCampaign===id?"":id)}>
                    {pickerCampaign===id?<><X size={17}/> Cancel</>:<><Plus size={17}/> Add DMPC</>}
                  </button>}
                </div>
                {!!campaign.owner&&<p>New DMPCs are hidden. Players can see the name, level and death status of visible DMPCs. Only you can open their sheets.</p>}
                {!!campaign.owner&&pickerCampaign===id&&<Picker campaign={id} busy={busy} companions={companions}
                  choose={h=>send({type:"addDMPC",campaign:id,sheet:h.id,builder:!!h.builder},h.name+" added as a hidden DMPC.",()=>pickDMPC(""))}/>}
                {companions.map(d=><div key={d.id} className="party-row dmpc-row">
                  <span><strong>{d.hero}</strong><small>Level {d.level}{d.dead?" · Dead":""}</small></span>
                  {!!campaign.owner&&d.ownSheet&&<>
                    <button className="dmpc-visibility" aria-label={(d.visible?"Hide ":"Show ")+d.hero+(d.visible?" from players":" to players")}
                      onClick={()=>send({type:"showDMPC",campaign:id,entry:d.id,visible:!d.visible},d.hero+(d.visible?" is now hidden.":" is now visible to players."))}>
                      {d.visible?<><Eye size={16}/> Visible · Hide</>:<><EyeOff size={16}/> Hidden · Show</>}
                    </button>
                    <Link to={"/dashboard?"+(d.builder?"sheet":"character")+"="+encodeURIComponent(d.ownSheet)}>Open sheet</Link>
                    <button aria-label={"Remove "+d.hero+" from campaign"} onClick={()=>{
                      if(window.confirm("Remove "+d.hero+" from this campaign? The character will stay in My Characters."))
                        void send({type:"removeDMPC",campaign:id,entry:d.id},d.hero+" removed from this campaign.");
                    }}>Remove</button>
                  </>}
                </div>)}
              </section>}
          </>}
        </>}
      </>:<p>Campaign unavailable. <button onClick={refreshParty}>Refresh</button></p>:<div className={requests.length+invites.length?"party-grid":""}>
        <section className="party-panel"><h2><BookOpen/> My campaigns</h2>
          {social.dm&&<button className="action" onClick={()=>create(!creating)}>{creating?"Cancel":"Create campaign"}</button>}
          {creating&&<form onSubmit={e=>submit(e,"create")}>
            <label>Campaign name<input name="name" required maxLength={100}/></label>
            <label>Description<textarea name="description" rows={4} maxLength={4000}/></label>
            <button className="action">Save campaign</button>
          </form>}
          {!mine.length&&<p>{social.dm?"Create a campaign to start inviting friends.":"Accept a party invitation to join a campaign. An administrator can grant you the DM perk to create your own."}</p>}
          {mine.map(c=><Link className="party-row" key={c.id} to={url(c.id)}>
            <span><strong>{c.name}</strong><small>{c.owner?"You are the DM":"DM · "+c.dm} · {c.size} {c.size===1?"player":"players"}</small>
            {c.dead?<strong>Character deceased · Choose a replacement or wait</strong>:null}<p>{c.description}</p></span><ChevronRight/>
          </Link>)}
        </section>
        <div>
          {(shares.length+requests.length+invites.length)>0&&<section className="party-panel"><h2><Bell/> Pending</h2>{inbox}</section>}

        </div>
      </div>}
    </fieldset>
  </Container>
}
