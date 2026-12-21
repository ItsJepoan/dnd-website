export const deleteQueries={
  builds:"DELETE FROM builder_sheet WHERE user_id=? AND id=?",
  characters:"DELETE FROM character WHERE user_id=? AND id=? AND creation_status='completed'"
};

import {z} from "zod";

const picks=z.record(z.string(),z.string());
const origin=z.object({id:z.string(),lineage:z.string().optional(),picks});
const edition=z.union([z.literal(2014),z.literal(2024)]);
const assignment=z.object({base:z.record(z.string(),z.number()),rolls:z.array(z.array(z.number())).optional(),assigned:picks.optional()});
const image=z.string().refine(s=>!s||s.startsWith("data:image/"));
const counter=z.int().min(0).max(1000000);
const counters=z.record(z.string(),counter);
const training=z.object({level:z.int().min(1).max(20),picks,specialization:origin.optional()});
export const builderInput=z.object({
 play:z.object({
   discarded:counters.optional(),unpacked:counters.optional(),
   coinChanges:z.record(z.string().regex(/^(CP|SP|EP|GP|PP)$/),z.number().int()).optional(),
   startingGold:z.number().int().min(50).max(200).optional(),
   effects:z.array(z.object({name:z.string().max(150),level:z.int().min(0).max(9),edition,
     duration:z.string().max(150),concentration:z.boolean(),other:z.boolean().optional()})).max(100).optional(),
   tempSource:z.string().max(150).optional(),damage:counter,temp:counter,wins:counter.max(2),fails:counter.max(3),stable:z.boolean(),
   spent:counters,limits:counters,removed:z.array(z.string()),log:z.array(z.string()).max(12),
   previous:counter.optional(),lastRoll:counter.optional()}).optional(),
 name:z.string().trim().min(1).max(80),image:z.string(),classId:z.string().min(1),
 training,extra:z.array(z.object({id:z.string().min(1),training,at:z.array(z.int().min(2).max(20)).max(19)})).max(19).optional(),
 rules:z.object({edition:z.union([edition,z.literal("mixed")]),noUA:z.boolean()}),
 origin:origin.optional(),background:origin.optional(),
 scores:assignment.extend({method:z.enum(["Standard array","Point buy","Flexible point buy","Manual","Rolled (4d6)","Rolled (d20)"]),saved:z.record(z.string(),assignment).optional()}).optional(),
 health:z.object({classId:z.string(),method:z.enum(["Rolled","Fixed","Manual"]),manual:z.record(z.string(),z.int().min(1).max(12)).optional(),rolls:z.record(z.string(),z.int().min(1).max(12))}).optional(),
 inventory:z.object({notes:z.record(z.string(),z.string().max(4000)).optional(),kitMagic:z.record(z.string(),z.object({type:z.string().optional(),active:z.boolean().optional(),variant:z.string().optional(),grants:z.array(z.string().max(100)).optional()})).optional(),classId:z.string().optional(),armor:z.string().optional(),shield:z.string().optional(),picks,items:z.array(z.object({quantity:counter.min(1).optional(),id:z.string(),name:z.string(),type:z.string(),description:z.string(),magicId:z.string().optional(),edition:edition.optional(),active:z.boolean().optional(),variant:z.string().optional(),grants:z.array(z.string().max(100)).optional(),image}))}).optional(),
 profile:z.object({fields:picks,pictures:z.array(z.object({id:z.string(),src:image,caption:z.string()}))}).optional(),
 magic:z.object({edition:edition.optional(),books:z.record(z.string(),z.object({settings:picks,spells:z.record(z.string(),z.array(z.string()))})).optional()}).optional()
}).refine(v=>{
 const extra=v.extra??[],levels=extra.flatMap(c=>c.at),total=v.training.level+levels.length;
 return total<=20&&new Set([v.classId,...extra.map(c=>c.id)]).size===extra.length+1&&
   new Set(levels).size===levels.length&&extra.every(c=>c.training.level===c.at.length&&c.at.every((n,i)=>n<=total&&(!i||n>c.at[i-1])));
},"Invalid multiclass progression");

// Reassemble one owner's sheets in part order, returning only card fields from D1.
export const cardQuery=`WITH sheets AS (
 SELECT id,group_concat(CAST(payload AS TEXT),'') AS doc FROM
 (SELECT id,payload FROM builder_part WHERE user_id=?1 ORDER BY id,part)
 GROUP BY id
)
SELECT id,name,level,builder,species,lineage,image,classes,dead,unfinished,coalesce(opened,0) opened,coalesce(favorite,0) favorite FROM (
 SELECT id,name,level,0 AS builder,species_id AS species,NULL AS lineage,'' AS image,
 json_array(json_object('id',class_id,'level',level)) AS classes,created_at,0 AS dead,0 AS unfinished
 FROM character WHERE user_id=?1 AND creation_status='completed'
 UNION ALL
 SELECT b.id,b.name,b.level,1,json_extract(doc,'$.origin.id'),json_extract(doc,'$.origin.lineage'),
 json_extract(doc,'$.image'),(SELECT json_group_array(json_object('id',cid,'level',lvl)) FROM (
 SELECT json_extract(doc,'$.classId') cid,json_extract(doc,'$.training.level') lvl
 UNION ALL SELECT json_extract(value,'$.id'),json_extract(value,'$.training.level') FROM json_each(doc,'$.extra')
 )),b.created_at,b.dead,b.unfinished
 FROM builder_sheet b JOIN sheets s ON b.id=s.id WHERE b.user_id=?1
 ) LEFT JOIN character_activity ON owner=?1 AND hero=id AND kind=builder ORDER BY created_at DESC`;

// Keep individual rows below D1's row limit even with multiple reference images.
export function sheetStatements(db:D1Database,user:string,id:string,value:z.infer<typeof builderInput>,unfinished=false){
 const bytes=new TextEncoder().encode(JSON.stringify(value));
 const statements=[
   db.prepare(`INSERT INTO builder_sheet(user_id,id,name,level,created_at,dead,unfinished) VALUES(?,?,?,?,?,?,?)
     ON CONFLICT(user_id,id) DO UPDATE SET name=excluded.name,level=excluded.level,dead=excluded.dead,unfinished=excluded.unfinished`).bind(user,id,value.name,value.training.level+(value.extra??[]).reduce((n,c)=>n+c.training.level,0),Date.now(),Number(value.play?.fails===3),Number(unfinished)),
   db.prepare("DELETE FROM builder_part WHERE user_id=? AND id=?").bind(user,id)
 ];
 for(let i=0;i<bytes.length;i+=512000){
   statements.push(db.prepare("INSERT INTO builder_part VALUES(?,?,?,?)").bind(user,id,i,bytes.slice(i,i+512000).buffer));
 }
 return statements;
}
export async function readSheet(db:D1Database,user:string,id:string){
 const parts=await db.prepare("SELECT payload,unfinished FROM builder_part JOIN builder_sheet USING(user_id,id) WHERE user_id=? AND id=? ORDER BY part").bind(user,id).all<{payload:number[];unfinished:number}>();
 if(!parts.results.length)return null;
 const value=decodeParts(parts.results);
 return parts.results[0].unfinished?{...value,unfinished:true}:value;
}
export function decodeParts(rows:{payload:number[]}[]){
 const decoder=new TextDecoder();
 return JSON.parse(rows.map(({payload})=>decoder.decode(new Uint8Array(payload),{stream:true})).join("")+decoder.decode());
}
