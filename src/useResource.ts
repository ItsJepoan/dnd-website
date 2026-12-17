import { useEffect, useState } from "react";
export function useResource<T>(path:string){
 const [result,set]=useState<{path?:string;data?:T;failed?:boolean}>({});
 useEffect(()=>{
   if(!path)return;
   const abort=new AbortController();
   fetch(path,{signal:abort.signal}).then(response=>{
     if(!response.ok)throw Error();
     return response.json();
   }).then(data=>{if(!abort.signal.aborted)set({path,data})}).catch(()=>{if(!abort.signal.aborted)set({path,failed:true})});
   return ()=>abort.abort();
 },[path]);
 return result.path===path?result:{} as typeof result;
}
