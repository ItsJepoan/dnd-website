import type {Article,Row} from "./Compendium";
import {useResource} from "./useResource";
import {raceParent,raceFacts} from "./raceRules";

export function useRaceArticle(row:Row,rows:Row[]){
  const base=raceParent(row,rows);
  const own=useResource<Article>("/api/reference/"+encodeURIComponent(row.id));
  const inherited=useResource<Article>(base?"/api/reference/"+encodeURIComponent(base.id):"");
  const failed=own.failed||inherited.failed;
  if(!own.data||base&&!inherited.data)return {failed,base};
  const parent=inherited.data;
  if(!parent||!base)return {data:own.data,base,failed};
  const child=own.data;
  const blocks:Article["blocks"]=[];
  const tables:NonNullable<Article["tables"]>={};
  for(const [article,label] of [[parent,base.name],[child,row.name]] as const){
    article.blocks.forEach(([heading,body],i)=>{
      if(heading==="Ability Score Increase"&&child.facts.Parent&&row.edition===2014)return;
      if(!article.tables?.[i]&&article===parent&&child.blocks.some(([h,b])=>h===heading&&b===body))return;
      if(article.tables?.[i])tables[blocks.length]=article.tables[i];
      blocks.push([label+" · "+heading,body]);
    });
  }
  return {failed,base,data:{...child,facts:raceFacts(row,child,parent),blocks,tables}};
}
