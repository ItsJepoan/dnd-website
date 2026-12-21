import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readdirSync,readFileSync} from "node:fs";
import {Hono} from "hono";
import {social} from "../worker/campaigns.ts";
import {readSheet,cardQuery,sheetStatements} from "../worker/builder.ts";

test("campaign invites, character ownership, DM visibility and replacement after death",async t=>{
  const db=new DatabaseSync(":memory:");
  t.after(()=>db.close());
  const dir=new URL("../database/players/migrations/",import.meta.url);
  for(const name of readdirSync(dir).filter(n=>n.endsWith(".sql")).sort())db.exec(readFileSync(new URL(name,dir),"utf8"));
  for(const user of ["admin","dm","a","b","stranger"]){
    db.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)").run(user,user,user+"@example.test");
  }
  const store={
    prepare(sql){
      const statement=db.prepare(sql);
      return {first:()=>statement.get(),bind(...values){
        const args=values.map(v=>v instanceof ArrayBuffer?new Uint8Array(v):v);
        return {run:()=>({meta:statement.run(...args)}),first:()=>statement.get(...args),
          all:()=>({results:statement.all(...args)})};
      }};
    },
    batch:items=>items.map(q=>({ ...q.all(),meta:{changes:db.prepare("SELECT changes() n").get().n} }))
  };
  const app=new Hono();
  app.use("*",async(c,next)=>{
    const id=c.req.header("player");
    c.set("user",{id,role:id==="admin"?"admin":"user"});
    await next();
  });
  app.route("/social",social);
  const origin="http://localhost";
  const request=(player,path,data)=>app.request("/social/"+path,{method:data?"POST":"GET",
    headers:{player,origin,"content-type":"application/json"},body:JSON.stringify(data)},
    {dnd_players:store,BETTER_AUTH_URL:origin});
  const send=async(player,data,status=200)=>{
    const r=await request(player,"action",data);
    assert.equal(r.status,status,player+" "+data.type);
    return r.json();
  };
  const grant={type:"perk",enabled:true,user:"dm"};
  const create={type:"create",name:"Fen",description:"A quest"};
  await send("dm",grant,403);
  await send("dm",create,403);
  await send("admin",grant);
  const {campaign}=await send("dm",create);
  await t.test("only the campaign owner can manage and read saved monsters",async()=>{
    const path="party/"+campaign+"/monsters";
    const add={type:"addMonster",campaign,monster:"2014-rat"};
    const remove={...add,type:"removeMonster"};
    await send("dm",{...add,monster:"unknown"},400);
    await send("a",add,409);
    await send("dm",add);
    await send("dm",add,409);
    await send("admin",remove,409);
    assert.equal((await request("a",path)).status,403);
    assert.deepEqual(await (await request("dm",path)).json(),[add.monster]);
    await send("dm",{...add,monster:"2024-rat"});
    await send("dm",remove);
    assert.deepEqual(await (await request("dm",path)).json(),["2024-rat"]);
    await send("dm",{...remove,monster:"2024-rat"});
    assert.deepEqual(await (await request("dm",path)).json(),[]);
  });
  const save=(owner,id,dead=false)=>{
    for(const stmt of sheetStatements(store,owner,id,{name:id,training:{level:1},play:{fails:dead?3:0}}))stmt.run();
  };
  save("a","hero");save("a","reserve");save("b","other");
  await t.test("Home activity is owner-only and pins one favorite",async()=>{
    const action={type:"activity",sheet:"hero",builder:true,mode:"favorite"};
    const cards=()=>db.prepare(cardQuery).all({"?1":"a"});
    await send("a",action);
    await send("a",{...action,sheet:"other"},404);
    assert.equal(cards().find(h=>h.favorite).id,"hero");
    await send("a",{...action,mode:"open"});
    await send("a",{...action,sheet:"reserve"});
    assert.equal(cards().find(h=>h.opened).id,"hero");
    assert.deepEqual(cards().filter(h=>h.favorite).map(h=>h.id),["reserve"]);
    await send("a",{...action,sheet:"reserve",mode:"clear"});
    assert(!cards().some(h=>h.favorite));
    const info={type:"info",about:"Our game",contact:"At the table"};
    await send("a",info,403);
    await send("admin",info);
    assert.equal((await (await request("a","info")).json()).about,info.about);
  });
  const join={type:"join",builder:true,campaign,sheet:"hero"};
  const party="party/"+campaign;
  const sheet=party+"/sheet/a";
  await send("a",join,409);
  for(const friend of ["a","b"]){
    const invite={type:"invite",campaign,friend};
    await send("dm",{type:"request",name:friend});
    await send("dm",invite,409);
    await send("stranger",{type:"respond",sender:"dm",accept:true},409);
    await send(friend,{type:"respond",sender:"dm",accept:true});
    await send("dm",invite);
    assert.equal((await request(friend,party)).status,404);
    assert.equal((await (await request(friend,"state")).json()).campaigns[0].joined,0);
    await send(friend,{...join,sheet:friend==="a"?"other":"hero"},409);
    if(friend==="a")await t.test("Friend-only snapshots, draft completion and single acceptance",async()=>{
      const value={name:"Lark",classId:"bard",image:"data:image/png;base64,"+"a".repeat(513000),
        rules:{edition:"mixed",noUA:true},training:{level:3,picks:{"3:Subclass":"lore"}},
        origin:{id:"elf",picks:{}},background:{id:"spy",picks:{}}};
      const share={type:"share",friend:"a",source:{kind:"draft",value}};
      const inbox=async player=>(await (await request(player,"state")).json()).shares;
      await send("stranger",share,403);
      await send("dm",{...share,source:{kind:"saved",sheet:"hero",legacy:false,unfinished:false}},404);
      await send("dm",share);
      assert.deepEqual(await inbox("stranger"),[]);
      const [offer]=await inbox("a");
      assert.equal(offer.unfinished,1);
      const accept={type:"receive",share:offer.id,accept:true};
      await send("b",accept,409);
      const {copy}=await send("a",accept);
      await send("a",accept,409);
      assert.deepEqual(await readSheet(store,"a",copy),{...value,unfinished:true});
      await send("a",{...join,sheet:copy},409);
      const card=()=>db.prepare(cardQuery).all({"?1":"a"}).find(c=>c.id===copy);
      assert.equal(card().unfinished,1);
      store.batch(sheetStatements(store,"a",copy,value));
      assert.equal(card().unfinished,0);
      await send("a",{type:"share",friend:"dm",source:{kind:"saved",legacy:false,sheet:copy,unfinished:false}});
      store.batch(sheetStatements(store,"a",copy,{...value,name:"Edited"}));
      const [finished]=await inbox("dm");
      const received=await send("dm",{...accept,share:finished.id});
      assert.deepEqual(await readSheet(store,"dm",received.copy),value);
      await send("dm",share);
      const decline={...accept,share:(await inbox("a"))[0].id,accept:false};
      await send("a",decline);
      await send("a",{...decline,accept:true},409);
      assert.equal(db.prepare("SELECT count(*) n FROM character_share_part").get().n,0);
    });
    await send(friend,{...join,sheet:friend==="a"?"hero":"other"});
  }
  assert.equal((await (await request("b",party)).json()).length,2);
  const memberA=async viewer=>(await (await request(viewer,party)).json()).find(r=>r.id==="a");
  const reveal={...join,type:"showCharacter",visible:true};
  await t.test("only the player grants or revokes party sheet access",async()=>{
    const hidden=await memberA("b");
    assert.equal(hidden.visible,0);
    for(const field of ["hero","level","dead","builder","ownSheet","dmSheet"])assert.equal(hidden[field],null);
    for(const viewer of ["dm","a"])assert.equal((await memberA(viewer)).hero,"hero");
    for(const viewer of ["b","dm","stranger"])await send(viewer,reveal,409);
    await send("a",reveal);
    assert.equal((await memberA("b")).hero,"hero");
    assert.equal((await request("b",sheet)).status,404);
    assert.equal((await memberA("b")).level,null);
    assert.equal((await memberA("b")).dead,null);
    await send("a",{...reveal,fullSheet:true});
    assert.equal((await (await request("b",sheet)).json()).name,"hero");
    for(const viewer of ["admin","stranger"])assert.equal((await request(viewer,sheet)).status,404);
    await send("a",reveal);
    assert.equal((await request("b",sheet)).status,404);
    await send("a",{...reveal,visible:false});
    assert.equal((await memberA("b")).hero,null);
    await send("a",reveal);
  });
  for(const viewer of ["admin","b","stranger"])assert.equal((await request(viewer,sheet)).status,404);
  assert.equal((await (await request("dm",sheet)).json()).name,"hero");
  assert.equal((await request("a",party+"/monsters")).status,403);
  await send("a",{type:"addMonster",campaign,monster:"2014-rat"},409);
  const replace={...join,sheet:"reserve"};
  await send("a",replace,409);
  save("a","hero",true);
  assert.equal((await (await request("a",party)).json()).find(r=>r.id==="a").dead,1);
  save("a","hero");
  await send("a",replace,409);
  save("a","hero",true);
  await send("a",{...reveal,fullSheet:true});
  await send("a",replace);
  assert.equal((await request("b",sheet)).status,404);
  assert.equal((await memberA("b")).hero,null);
  await send("a",reveal,409);
  assert.equal((await (await request("dm",sheet)).json()).name,"reserve");
  db.exec("DELETE FROM builder_sheet WHERE id='reserve'");
  assert.equal((await request("dm",sheet)).status,404);
  await send("a",join,409);
  save("a","hero");
  await send("a",join);
  await t.test("Player profiles and removing accepted friends",async()=>{
    const image="data:image/jpeg;base64,/9j/AAAA";
    const profile={type:"profile",name:"Robin",image,bio:"Bard player",pronouns:"they/them"};
    await send("a",{...profile,name:"DM"},409);
    await send("a",{...profile,image:"https://example.test/track"},400);
    await send("a",profile);
    const people=async id=>(await (await request(id,"state")).json()).people;
    const robin=(await people("dm")).find(p=>p.id==="a");
    assert.equal(robin.name,"Robin");
    assert.equal(robin.image,image);
    assert.equal(robin.bio,profile.bio);
    assert.equal(robin.pronouns,profile.pronouns);
    assert.deepEqual(JSON.parse(robin.shared),["Fen"]);
    assert.equal(robin.email,undefined);
    await send("stranger",{type:"request",name:"Robin"});
    assert.equal((await people("stranger"))[0].image,null);
    await send("stranger",{type:"unfriend",friend:"a"},409);
    await send("a",{...profile,image:null});
    await send("a",{type:"unfriend",friend:"dm"});
    assert.equal((await people("dm")).some(f=>f.id==="a"),false);
    assert.equal((await people("a")).some(f=>f.id==="dm"),false);
    assert.equal((await request("a",party)).status,200);
  });
  await t.test("DMPCs are campaign-specific, private by default and never expose sheets",async()=>{
    save("dm","scout"); save("dm","guard");
    const add={type:"addDMPC",campaign,sheet:"scout",builder:true};
    const roster=async player=>(await (await request(player,party)).json()).filter(m=>m.dmpc);
    await send("a",{...add,sheet:"hero"},409);
    await send("dm",{...add,sheet:"hero"},409);
    await send("dm",add);
    await send("dm",add,409);
    await send("dm",{...add,sheet:"guard"});
    assert.equal((await roster("dm")).length,2);
    assert.deepEqual(await roster("a"),[]);
    const entry=(await roster("dm")).find(x=>x.hero==="scout").id;
    const reveal={type:"showDMPC",campaign,entry,visible:true};
    const remove={type:"removeDMPC",campaign,entry};
    await send("a",reveal,409);
    await send("a",remove,409);
    await send("dm",reveal);
    const visible=await roster("a");
    assert.equal(visible.length,1);
    assert.equal(visible[0].hero,"scout");
    assert.equal(visible[0].ownSheet,null);
    assert.equal((await request("a",party+"/sheet/"+entry)).status,404);
    await send("dm",{...reveal,visible:false});
    assert.deepEqual(await roster("b"),[]);
    await send("dm",remove);
    assert.equal((await readSheet(store,"dm","scout")).name,"scout");
    db.exec("DELETE FROM builder_sheet WHERE user_id='dm' AND id='guard'");
    assert.deepEqual(await roster("dm"),[]);
  });
  await send("admin",{...grant,enabled:false});
  await send("dm",create,403);
});
