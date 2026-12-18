import {useEffect,useRef,type ReactNode} from "react";
import {X} from "lucide-react";

export function Overlay({title, close, children, action,busy=false,cancelLabel="Cancel"}:{
  busy?:boolean;cancelLabel?:string;title:string; close:()=>void; children:ReactNode; action?:ReactNode
}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} className="creator-dialog" aria-label={title} onCancel={e=>{if(busy)e.preventDefault();else close()}}>
    <header><h2>{title}</h2><button aria-label="Close" disabled={busy} onClick={close}><X/></button></header>
    <div className="creator-scroll">{children}</div>
    <footer><button disabled={busy} onClick={close}>{cancelLabel}</button>{action}</footer>
  </dialog>
}
