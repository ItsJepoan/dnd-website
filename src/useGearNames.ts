import {useMemo} from "react";
import {useResource} from "./useResource";
import {catalogueIndex,equipmentLabel,type CatalogueItem} from "./bagRules";

export function useGearNames(year?:number){
  const {data}=useResource<CatalogueItem[]>(year?"/api/equipment?edition="+year:"");
  const index=useMemo(()=>catalogueIndex(data??[]),[data]);
  return (name:string)=>equipmentLabel(name,index);
}
