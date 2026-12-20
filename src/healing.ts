export type Healing={dice:number;size:number;bonus:number;other:boolean;alternative?:string;points?:number;maxDice?:number};
export function healingRule(name:string,body:string,level:number,pb:number,mods:Record<string,number|undefined>,left:number,modern:boolean):Healing|undefined{
 const rule=(dice:number,size:number,bonus=0,other=true)=>({dice,size,bonus,other});
 if(name==="Second Wind")return rule(1,10,level,false);
 if(/Preserve Life$/i.test(name))return {...rule(0,0),points:level*5};
 if(name==="Divine Spark")return {...rule(level>=18?4:level>=13?3:level>=7?2:1,8,mods.WIS??0),alternative:"Use for damage"};
 if(name==="Land's Aid")return rule(level>=14?4:level>=10?3:2,6);
 if(name==="Uncanny Metabolism")return {...rule(1,level>=17?12:level>=11?10:level>=5?8:6,level,false),alternative:"Restore Focus only"};
 if(/^lay on hands$/i.test(name))return {...rule(0,0),points:left};
 if(name==="Healing Hands")return /d4/i.test(body)?rule(pb,4):rule(0,0,level);
 if(name==="Healing Light"||name==="Balm of the Summer Court")return {...rule(1,6),maxDice:Math.min(left,name==="Healing Light"?Math.max(1,mods.CHA??0):Math.max(1,Math.floor(level/2)))};
 if(name==="Wholeness of Body"&&!modern)return rule(0,0,3*level,false);
 if(/^(Hands? of Healing|Quickened Healing|Wholeness of Body)/.test(name)){
   const quick=name.startsWith("Quickened");
   return rule(1,(level>=17?10:level>=11?8:level>=5?6:4)+(modern?2:0),quick?pb:mods.WIS??0,!quick&&name!=="Wholeness of Body");
 }
 if(/^Potion of (Greater |Superior |Supreme )?Healing$/i.test(name)){
   const n=/Supreme/i.test(name)?10:/Superior/i.test(name)?8:/Greater/i.test(name)?4:2;
   return rule(n,4,n===10?20:n);
 }
 if(name==="Amulet of the Drunkard")return rule(4,4,4,false);
 if(/Keoghtom.s Ointment/.test(name))return rule(2,8,2);
 if(/^(?:Cure Wounds|Healing Word)$/i.test(name))return rule(level*(modern?2:1),name==="Healing Word"?4:8,mods.CAST??0);
 if(name==="Heal")return rule(0,0,70+10*Math.max(0,level-6));
 const match=body.match(/\b(you|the target|that creature|the creature|the drinker|it) regains? (?:a number of )?(?:hit points equal to )?(\d+)d(\d+)(?:\s*\+\s*(\d+))?(?: hit points| HP|[.,])/i);
 if(match&&!/temporary hit points/i.test(match[0]))return rule(+match[2],+match[3],Number(match[4]||0),!/^you$/i.test(match[1])||/potion|elixir/i.test(name));
}
