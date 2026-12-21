import {monsterIds} from "../shared/monsterIds.ts";
import {Hono} from "hono";
import {z} from "zod";
import type {AuthSession} from "./auth/index.js";
import {resolveCharacter} from "../shared/compendium.ts";
import {creationStatements} from "./characters.ts";
import {builderInput,decodeParts,sheetStatements,readSheet} from "./builder.ts";
import {catalog,readCharacter} from "./characters.ts";

type Variables={user:AuthSession["user"]};
export const social=new Hono<{Bindings:Env;Variables:Variables}>();
const id=z.string().min(1).max(128);
const action=z.discriminatedUnion("type",[
  z.object({type:z.literal("share"),friend:id,source:z.discriminatedUnion("kind",[
    z.object({kind:z.literal("draft"),value:builderInput}),
    z.object({kind:z.literal("saved"),sheet:id,legacy:z.boolean(),unfinished:z.boolean()})
  ])}),
  z.object({type:z.literal("receive"),share:id,accept:z.boolean()}),
  z.object({type:z.literal("activity"),sheet:id,builder:z.boolean(),mode:z.enum(["open","favorite","clear"])}),
  z.object({type:z.literal("info"),about:z.string().trim().max(4000),contact:z.string().trim().max(500)}),
  z.object({type:z.literal("profile"),pronouns:z.string().trim().max(50).optional(),bio:z.string().trim().max(400).optional(),name:z.string().trim().min(1).max(100).refine(name=>![...name].some(ch=>ch.charCodeAt(0)<32)),
    image:z.string().max(80000).regex(/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/).nullable()}),
  z.object({type:z.literal("unfriend"),friend:id}),
  z.object({type:z.literal("perk"),user:id,enabled:z.boolean()}),
  z.object({type:z.literal("request"),name:z.string().trim().min(1).max(150)}),
  z.object({type:z.literal("respond"),sender:id,accept:z.boolean()}),
  z.object({type:z.literal("create"),name:z.string().trim().min(1).max(100),description:z.string().trim().max(4000)}),
  z.object({type:z.enum(["addMonster","removeMonster"]),campaign:id,monster:id}),
  z.object({type:z.literal("addDMPC"),campaign:id,sheet:id,builder:z.boolean()}),
  z.object({type:z.literal("showDMPC"),campaign:id,entry:id,visible:z.boolean()}),
  z.object({type:z.literal("removeDMPC"),campaign:id,entry:id}),
  z.object({type:z.literal("invite"),campaign:id,friend:id}),
  z.object({type:z.literal("decline"),campaign:id}),
  z.object({type:z.literal("showCharacter"),campaign:id,sheet:id,builder:z.boolean(),visible:z.boolean(),fullSheet:z.boolean().optional()}),
  z.object({type:z.literal("join"),campaign:id,sheet:id,builder:z.boolean()}),
]);

social.get("/info",async c=>c.json(await c.env.dnd_players.prepare("SELECT about,contact FROM site_info WHERE id=1").first()??{about:"",contact:""}));

social.get("/state",async c=>{
  const db=c.env.dnd_players,me=c.get("user").id;
  const [profile,shares,perk,people,campaigns]=await db.batch([
    db.prepare("SELECT bio,pronouns FROM user WHERE id=?").bind(me),
    db.prepare(`SELECT s.id,s.name,s.unfinished,u.name AS sender FROM character_share s
      JOIN user u ON u.id=s.sender WHERE recipient=? ORDER BY created DESC`).bind(me),
    db.prepare("SELECT 1 FROM dm_perk WHERE user_id=?").bind(me),
    db.prepare(`SELECT u.id,u.name,f.accepted,f.sender=?1 AS outgoing,
      CASE WHEN f.accepted THEN u.bio END AS bio, CASE WHEN f.accepted THEN u.pronouns END AS pronouns,
      CASE WHEN f.accepted THEN u.image END AS image,
      CASE WHEN f.accepted THEN (SELECT json_group_array(c.name) FROM campaign c
        WHERE (c.dm=?1 OR EXISTS(SELECT 1 FROM party_member WHERE campaign_id=c.id AND player=?1 AND joined=1))
          AND (c.dm=u.id OR EXISTS(SELECT 1 FROM party_member WHERE campaign_id=c.id AND player=u.id AND joined=1))) END AS shared
      FROM friendship f
      JOIN user u ON u.id=CASE WHEN f.sender=?1 THEN f.recipient ELSE f.sender END
      WHERE (f.sender=?1 OR f.recipient=?1) AND NOT coalesce(u.banned,0) ORDER BY u.name COLLATE NOCASE`).bind(me),
    db.prepare(`SELECT c.id,c.name,c.description,c.dm=?1 AS owner,u.name AS dm,m.joined,
      (SELECT dead FROM builder_sheet WHERE user_id=?1 AND id=m.sheet AND m.builder=1) AS dead,
      (SELECT count(*) FROM party_member WHERE campaign_id=c.id AND joined=1) AS size
      FROM campaign c JOIN user u ON u.id=c.dm LEFT JOIN party_member m ON m.campaign_id=c.id AND m.player=?1
      WHERE c.dm=?1 OR m.player=?1 ORDER BY c.created DESC`).bind(me)
  ]);
  return c.json({profile:profile.results[0],shares:shares.results,dm:!!perk.results.length,people:people.results,campaigns:campaigns.results});
});

social.post("/action",async c=>{
  if(c.req.header("origin")!==new URL(c.env.BETTER_AUTH_URL).origin||
    c.req.header("content-type")?.split(";")[0]!=="application/json")return c.json({error:"Invalid request origin."},403);
  const input=action.safeParse(await c.req.json().catch(()=>null));
  if(!input.success)return c.json({error:"Check the submitted details."},400);
  const a=input.data,db=c.env.dnd_players,user=c.get("user"),me=user.id;
  let statement:D1PreparedStatement;
  switch(a.type){
    case "info":
      if(user.role!=="admin")return c.json({error:"Administrator access required."},403);
      statement=db.prepare("INSERT OR REPLACE INTO site_info VALUES(1,?,?)").bind(a.about,a.contact);
      break;
    case "activity":{
      const owned=a.builder?"builder_sheet":"character";
      const save=db.prepare(`INSERT INTO character_activity(owner,hero,kind,opened,favorite)
        SELECT user_id,id,?3,?4,?5 FROM ${owned} WHERE user_id=?1 AND id=?2
        ON CONFLICT(owner,hero,kind) DO UPDATE SET ${a.mode==="open"?"opened=excluded.opened":"favorite=excluded.favorite"}`)
        .bind(me,a.sheet,Number(a.builder),a.mode==="open"?Date.now():0,Number(a.mode==="favorite"));
      if(a.mode!=="favorite"){statement=save;break}
      const [result]=await db.batch([save,db.prepare(`UPDATE character_activity SET favorite=0
        WHERE owner=?1 AND (hero<>?2 OR kind<>?3) AND EXISTS
        (SELECT 1 FROM character_activity WHERE owner=?1 AND hero=?2 AND kind=?3 AND favorite=1)`)
        .bind(me,a.sheet,Number(a.builder))]);
      return result.meta.changes?c.json({ok:true}):c.json({error:"Character unavailable."},404);
    }
    case "profile":{
      const result=await db.prepare(`UPDATE user SET name=?1,image=?2,updated_at=?3,pronouns=coalesce(?5,pronouns),bio=coalesce(?6,bio) WHERE id=?4 AND
        (name=?1 OR NOT EXISTS(SELECT 1 FROM user WHERE id<>?4 AND name=?1 COLLATE NOCASE))`)
        .bind(a.name,a.image,Date.now(),me,a.pronouns??null,a.bio??null).run();
      return result.meta.changes?c.json({ok:true}):c.json({error:"That player name is already in use."},409);
    }
    case "unfriend":
      statement=db.prepare(`DELETE FROM friendship WHERE accepted=1 AND
        ((sender=?1 AND recipient=?2) OR (sender=?2 AND recipient=?1))`).bind(me,a.friend);
      break;
    case "share":{
      const friend=await db.prepare(`SELECT 1 FROM friendship JOIN user ON user.id=?2
        WHERE accepted=1 AND NOT coalesce(user.banned,0) AND
        ((sender=?1 AND recipient=?2) OR (sender=?2 AND recipient=?1))`).bind(me,a.friend).first();
      if(!friend||a.friend===me)return c.json({error:"Choose an accepted friend."},403);
      const source=a.source,legacy=source.kind==="saved"&&source.legacy;
      const value=source.kind==="draft"?source.value:legacy?
        (await readCharacter(db,me,source.sheet,await catalog(c.env.dnd_content)))?.build:
        await readSheet(db,me,source.sheet);
      if(!value)return c.json({error:"Character unavailable."},404);
      const unfinished=!legacy&&(source.kind==="draft"||source.unfinished||!!value.unfinished);
      if(unfinished)delete value.play;
      const bytes=new TextEncoder().encode(JSON.stringify(value));
      if(bytes.length>8000000)return c.json({error:"Remove some images before sharing."},413);
      const key=crypto.randomUUID();
      const writes=[db.prepare("INSERT INTO character_share VALUES(?,?,?,?,?,?,?)")
        .bind(key,me,a.friend,value.name,Number(unfinished),Number(legacy),Date.now())];
      for(let i=0;i<bytes.length;i+=512000){
        writes.push(db.prepare("INSERT INTO character_share_part VALUES(?,?,?)").bind(key,i,bytes.slice(i,i+512000).buffer));
      }
      await db.batch(writes);
      return c.json({ok:true});
    }
    case "receive":{
      statement=db.prepare("DELETE FROM character_share WHERE id=? AND recipient=?").bind(a.share,me);
      if(!a.accept)break;
      const parts=await db.prepare(`SELECT payload,legacy,unfinished FROM character_share JOIN character_share_part
        ON id=share_id WHERE id=? AND recipient=? ORDER BY part`).bind(a.share,me)
        .all<{payload:number[];legacy:number;unfinished:number}>();
      const meta=parts.results[0];
      if(!meta)return c.json({error:"This offer is no longer available."},409);
      const value=decodeParts(parts.results),copy=crypto.randomUUID();
      const writes=meta.legacy?
        creationStatements(db,me,copy,value,resolveCharacter(await catalog(c.env.dnd_content),value)):
        sheetStatements(db,me,copy,value,!!meta.unfinished);
      try{
        await db.batch([db.prepare("INSERT INTO character_share_claim VALUES((SELECT id FROM character_share WHERE id=? AND recipient=?))")
          .bind(a.share,me),...writes,statement]);
      }catch(error){
        if(!await db.prepare("SELECT 1 FROM character_share WHERE id=? AND recipient=?").bind(a.share,me).first())
          return c.json({error:"This offer is no longer available."},409);
        throw error;
      }
      return c.json({copy});
    }
    case "perk":
      if(user.role!=="admin")return c.json({error:"Administrator access required."},403);
      statement=db.prepare(a.enabled?"INSERT OR IGNORE INTO dm_perk SELECT id FROM user WHERE id=?":
        "DELETE FROM dm_perk WHERE user_id=?").bind(a.user);
      break;
    case "request":{
      const matches=await db.prepare("SELECT id FROM user WHERE name=? COLLATE NOCASE AND NOT coalesce(banned,0) AND id<>? LIMIT 2")
        .bind(a.name,me).all<{id:string}>();
      if(matches.results.length!==1)return c.json({error:matches.results.length?
        "Multiple players have that name. Ask your friend to send the request instead.":"No other player found with that name."},400);
      statement=db.prepare("INSERT OR IGNORE INTO friendship(sender,recipient) VALUES(?,?)").bind(me,matches.results[0].id);
      break;
    }
    case "respond":
      statement=db.prepare((a.accept?"UPDATE friendship SET accepted=1":"DELETE FROM friendship")+
        " WHERE sender=? AND recipient=? AND accepted=0").bind(a.sender,me);
      break;
    case "create":{
      const campaign=crypto.randomUUID();
      const result=await db.prepare("INSERT INTO campaign SELECT ?,user_id,?,?,? FROM dm_perk WHERE user_id=?")
        .bind(campaign,a.name,a.description,Date.now(),me).run();
      return result.meta.changes?c.json({campaign}):c.json({error:"The DM perk is required."},403);
    }
    case "addMonster":
      if(!monsterIds.has(a.monster))return c.json({error:"Unknown monster."},400);
      statement=db.prepare("INSERT OR IGNORE INTO campaign_monster(campaign_id,monster_id) SELECT id,? FROM campaign WHERE id=? AND dm=?")
        .bind(a.monster,a.campaign,me);
      break;
    case "removeMonster":
      statement=db.prepare("DELETE FROM campaign_monster WHERE monster_id=? AND campaign_id IN (SELECT id FROM campaign WHERE id=? AND dm=?)")
        .bind(a.monster,a.campaign,me);
      break;
    case "addDMPC":
      statement=db.prepare(`INSERT OR IGNORE INTO campaign_dmpc(id,campaign_id,sheet,builder)
        SELECT ?1,c.id,?2,?3 FROM campaign c WHERE c.id=?4 AND c.dm=?5 AND
        ((?3=1 AND EXISTS(SELECT 1 FROM builder_sheet WHERE user_id=c.dm AND id=?2 AND unfinished=0 AND dead=0))
        OR (?3=0 AND EXISTS(SELECT 1 FROM character WHERE user_id=c.dm AND id=?2 AND creation_status='completed')))`)
        .bind(crypto.randomUUID(),a.sheet,Number(a.builder),a.campaign,me);
      break;
    case "showDMPC":
    case "removeDMPC":{
      const command=a.type==="removeDMPC"?"DELETE FROM campaign_dmpc":
        "UPDATE campaign_dmpc SET visible="+Number(a.visible);
      statement=db.prepare(command+` WHERE id=? AND campaign_id=? AND campaign_id IN
        (SELECT id FROM campaign WHERE dm=?)`).bind(a.entry,a.campaign,me);
      break;
    }
    case "invite":
      statement=db.prepare(`INSERT OR IGNORE INTO party_member(campaign_id,player)
        SELECT c.id,u.id FROM campaign c JOIN user u ON u.id=?1
        WHERE c.id=?2 AND c.dm=?3 AND NOT coalesce(u.banned,0)
        AND EXISTS(SELECT 1 FROM friendship WHERE accepted=1 AND
          ((sender=?3 AND recipient=?1) OR (sender=?1 AND recipient=?3)))`).bind(a.friend,a.campaign,me);
      break;
    case "decline":
      statement=db.prepare("DELETE FROM party_member WHERE campaign_id=? AND player=? AND joined=0").bind(a.campaign,me);
      break;
    case "showCharacter":
      statement=db.prepare(`UPDATE party_member SET visible=?,share_sheet=?
        WHERE campaign_id=? AND player=? AND joined=1 AND sheet=? AND builder=?`)
        .bind(Number(a.visible),Number(a.visible&&!!a.fullSheet),a.campaign,me,a.sheet,Number(a.builder));
      break;
    case "join":
      // Check ownership and death in the same write so a revival wins over a stale picker.
      statement=db.prepare(`UPDATE party_member SET sheet=?1,builder=?2,joined=1
        WHERE campaign_id=?3 AND player=?4 AND (joined=0 OR sheet IS NULL OR
          (builder=1 AND EXISTS(SELECT 1 FROM builder_sheet b WHERE b.user_id=?4 AND b.id=party_member.sheet AND b.dead=1)))
        AND ((?2=1 AND EXISTS(SELECT 1 FROM builder_sheet WHERE user_id=?4 AND id=?1 AND dead=0 AND unfinished=0))
          OR (?2=0 AND EXISTS(SELECT 1 FROM character WHERE user_id=?4 AND id=?1 AND creation_status='completed')))`)
        .bind(a.sheet,Number(a.builder),a.campaign,me);
      break;
  }
  const done=await statement.run();
  if(!done.meta.changes)return c.json({error:a.type==="request"?"Already friends or a request is pending.":
    "This action is unavailable. Refresh to see the latest changes."},409);
  return c.json({ok:true});
});

social.get("/party/:id/monsters",async c=>{
  const db=c.env.dnd_players,campaign=c.req.param("id"),me=c.get("user").id;
  if(!await db.prepare("SELECT id FROM campaign WHERE id=? AND dm=?").bind(campaign,me).first())
    return c.json({error:"Campaign owner only."},403);
  const rows=await db.prepare("SELECT monster_id FROM campaign_monster WHERE campaign_id=?").bind(campaign).all<{monster_id:string}>();
  c.header("Cache-Control","private, no-store");
  return c.json(rows.results.map(row=>row.monster_id));
});

social.get("/party/:id",async c=>{
  const db=c.env.dnd_players,me=c.get("user").id,campaign=c.req.param("id");
  const access=await db.prepare(`SELECT dm=?1 AS owner FROM campaign WHERE id=?2 AND
    (dm=?1 OR EXISTS(SELECT 1 FROM party_member WHERE campaign_id=?2 AND player=?1 AND joined=1))`)
    .bind(me,campaign).first<{owner:number}>();
  if(!access)return c.json({error:"Party unavailable."},404);
  const party=await db.prepare(`SELECT u.id,u.name,m.joined,coalesce(b.name,l.name) AS hero,
    CASE WHEN ?3=1 OR u.id=?1 OR m.share_sheet=1 THEN coalesce(b.level,l.level) END AS level,
    CASE WHEN ?3=1 OR u.id=?1 OR m.share_sheet=1 THEN b.dead END AS dead,
    m.share_sheet AS fullSheet,CASE WHEN ?3=1 THEN m.sheet END AS dmSheet,CASE WHEN u.id=?1 THEN m.sheet END AS ownSheet,
    m.visible,CASE WHEN ?3=1 OR u.id=?1 THEN m.builder END AS builder
    FROM party_member m JOIN user u ON u.id=m.player
    LEFT JOIN builder_sheet b ON m.builder=1 AND b.id=m.sheet AND b.user_id=u.id AND (?3=1 OR u.id=?1 OR m.visible=1)
    LEFT JOIN character l ON m.builder=0 AND l.id=m.sheet AND l.user_id=u.id AND (?3=1 OR u.id=?1 OR m.visible=1)
    WHERE m.campaign_id=?2 AND (m.joined=1 OR ?3=1) ORDER BY m.joined DESC,u.name COLLATE NOCASE`)
    .bind(me,campaign,access.owner).all();
  // Only the owner receives sheet identifiers. Players see revealed characters only.
  const companions=await db.prepare(`SELECT d.id,1 AS dmpc,d.visible,
      coalesce(b.name,l.name) AS hero,coalesce(b.level,l.level) AS level,coalesce(b.dead,0) AS dead,
      CASE WHEN c.dm=?1 THEN d.sheet END AS ownSheet,
      CASE WHEN c.dm=?1 THEN d.builder END AS builder
    FROM campaign_dmpc d JOIN campaign c ON c.id=d.campaign_id
    LEFT JOIN builder_sheet b ON d.builder=1 AND b.user_id=c.dm AND b.id=d.sheet
    LEFT JOIN character l ON d.builder=0 AND l.user_id=c.dm AND l.id=d.sheet
    WHERE c.id=?2 AND (c.dm=?1 OR (d.visible=1 AND EXISTS(
      SELECT 1 FROM party_member WHERE campaign_id=c.id AND player=?1 AND joined=1)))
    ORDER BY hero COLLATE NOCASE`).bind(me,campaign).all();
  return c.json([...party.results,...companions.results]);
});

social.get("/party/:id/sheet/:player",async c=>{
  const db=c.env.dnd_players;
  const member=await db.prepare(`SELECT m.player,m.sheet,m.builder FROM party_member m JOIN campaign c ON c.id=m.campaign_id
    WHERE c.id=?1 AND m.player=?3 AND m.joined=1 AND m.sheet IS NOT NULL
      AND (c.dm=?2 OR (m.visible=1 AND m.share_sheet=1 AND EXISTS(
        SELECT 1 FROM party_member viewer WHERE viewer.campaign_id=c.id AND viewer.player=?2 AND viewer.joined=1)))`)
    .bind(c.req.param("id"),c.get("user").id,c.req.param("player")).first<{sheet:string;builder:number;player:string}>();
  if(!member)return c.json({error:"Sheet unavailable."},404);
  const data=member.builder?await readSheet(db,member.player,member.sheet):
    await readCharacter(db,member.player,member.sheet,await catalog(c.env.dnd_content));
  return data?c.json(data):c.json({error:"Sheet unavailable."},404);
});
