import {useEffect,useState} from "react";

export type Campaign={id:string;name:string;description:string;dm:string;owner:number;joined:number|null;dead:number|null;size:number};
export type Person={bio?:string;pronouns?:string;image?:string|null;shared?:string|null;id:string;name:string;accepted:number;outgoing:number};
export type DMPC={dmpc:1;id:string;visible:number;hero:string;level:number;dead:number;ownSheet:string|null;builder:number|null};
export type PartyMember={id:string;name:string;hero:string|null;level:number|null;ownSheet:string|null;dmSheet:string|null;joined:number;visible:number;fullSheet:number;builder:number|null;dead:number|null};
export type Social={profile?:{bio:string;pronouns:string};shares?:{id:string;name:string;sender:string;unfinished:number}[];dm:boolean;people:Person[];campaigns:Campaign[]};
export const incoming=(p:Person)=>!p.accepted&&!p.outgoing;
export const invited=(c:Campaign)=>!c.joined&&!c.owner;
export const refreshParty=()=>window.dispatchEvent(new Event("party-update"));

export function useSocial<T>(path:string):{data?:T;failed?:boolean}{
  const [snapshot,set]=useState<{path:string;data?:T;failed?:boolean}>();
  useEffect(()=>{
    if(!path)return;
    let active=true,revision=0;
    async function read(){
      const n=++revision;
      try{
        const r=await fetch(path);
        if(!r.ok)throw Error();
        const data=await r.json();
        if(active&&n===revision)set({path,data});
      }catch{if(active&&n===revision)set({path,failed:true})}
    }
    const timer=setInterval(()=>{if(!document.hidden)void read()},30000);
    window.addEventListener("party-update",read);
    window.addEventListener("focus",read);
    void read();
    return ()=>{
      active=false;clearInterval(timer);
      window.removeEventListener("party-update",read);
      window.removeEventListener("focus",read);
    };
  },[path]);
  return snapshot?.path===path?snapshot:{};
}
