import { z } from "zod";
import {
  abilities,
  resolveCharacter,
  template,
  type Build,
  type Catalog,
  type Entry,
  type Item,
} from "../shared/compendium.ts";

export async function catalog(db: D1Database): Promise<Catalog> {
  const [entries, grants, options, levels, kits] = await db.batch([
    db.prepare("SELECT * FROM entry WHERE NOT (id LIKE '2014:%' AND kind IN ('Equipment','Equipment guide')) AND coalesce(json_extract(data,'$.directoryOnly'),0)=0 ORDER BY kind,name"),
    db.prepare("SELECT * FROM entry_grant ORDER BY level,target"),
    db.prepare("SELECT * FROM choice_option ORDER BY target"),
    db.prepare("SELECT * FROM class_level ORDER BY level"),
    db.prepare("SELECT * FROM kit_item ORDER BY kit_id,item_id"),
  ]);
  const decode = (r: Record<string, unknown>) => ({
    ...r,
    data: JSON.parse(String(r.data)),
  });
  return {
    entries: Object.fromEntries(
      (entries.results as Record<string, unknown>[]).map((e) => [
        e.id,
        decode(e) as Entry,
      ]),
    ),
    grants: grants.results as Catalog["grants"],
    options: options.results as Catalog["options"],
    levels: (levels.results as Record<string, unknown>[]).map(
      decode,
    ) as Catalog["levels"],
    kits: kits.results as Catalog["kits"],
  };
}

const key = z
  .string()
  .regex(/^2024:[a-z0-9-]+$/)
  .max(80);
export const characterInput = z.strictObject({
  name: z.string().trim().min(1).max(80),
  species: z.literal(template.species),
  background: z.literal(template.background),
  profession: z.literal(template.profession),
  subclass: z.literal(template.subclass),
  level: z.literal(4),
  feat: z.literal(template.feat),
  style: key,
  tool: key,
  classKit: key,
  backgroundKit: key,
  scores: z.array(z.int()).length(6),
  increases: z.array(z.int()).length(6),
  skills: z.array(key).length(2),
  masteries: z.array(key).length(4),
  languages: z.array(key).length(3),
});

export function creationStatements(
  db: D1Database,
  user: string,
  id: string,
  b: Build,
  sheet: ReturnType<typeof resolveCharacter>,
) {
  const sql = (query: string, ...args: unknown[]) =>
    db.prepare(query).bind(...args);
  const armor = sheet.gear.find((i) => i.equipped_slot === "armor");
  const statements = [
    sql(
      `INSERT INTO character(id,user_id,name,level,xp,species_id,background_id,class_id,
      subclass_id,score_method,selected_ac_rule_id) VALUES(?,?,?,?,?,?,?,?,?,'standard_array',?)`,
      id,
      user,
      b.name,
      b.level,
      sheet.xp,
      b.species,
      b.background,
      b.profession,
      b.subclass,
      armor?.item_id ?? null,
    ),
    sql(
      "INSERT INTO character_health(character_id,current_hp,maximum_hp) VALUES(?,?,?)",
      id,
      sheet.hp,
      sheet.hp,
    ),
    sql(
      "INSERT INTO character_hit_dice VALUES(?,?,?,?)",
      id,
      "d" + sheet.die,
      b.level,
      b.level,
    ),
    sql(
      "INSERT INTO character_wallet VALUES(?,?,?)",
      id,
      "2024:gp",
      sheet.gold,
    ),
  ];
  for (const s of sheet.stats) {
    statements.push(
      sql("INSERT INTO character_ability VALUES(?,?,?,20)", id, s.key, s.base),
    );
    if (s.increase)
      statements.push(
        sql(
          "INSERT INTO character_origin_choice VALUES(?,?,?,?)",
          id,
          b.background,
          "ability-increase",
          s.key + "+" + s.increase,
        ),
      );
  }
  for (const [choice, option] of [
    ["fighting-style", b.style],
    ["level-4-feat", b.feat],
  ]) {
    statements.push(
      sql(
        "INSERT INTO character_feature VALUES(?,?,?,?,?,?)",
        crypto.randomUUID(),
        id,
        option,
        b.profession,
        choice,
        option,
      ),
    );
  }
  for (const skill of b.skills) {
    const ability = sheet.skills.find((s) => s.id === skill);
    if (!ability) throw Error("Invalid skill");
    statements.push(
      sql(
        "INSERT INTO character_origin_choice VALUES(?,?,?,?)",
        id,
        b.profession,
        "skill",
        skill,
      ),
    );
  }
  for (const pick of [b.tool, ...b.masteries]) {
    statements.push(
      sql(
        "INSERT INTO character_training VALUES(?,?,'proficient',?)",
        id,
        pick,
        pick === b.tool ? b.background : b.profession,
      ),
    );
  }
  for (const language of b.languages) {
    statements.push(
      sql("INSERT INTO character_language VALUES(?,?,NULL,1,1)", id, language),
    );
  }
  for (const item of sheet.gear) {
    statements.push(
      sql(
        "INSERT INTO character_inventory(id,character_id,item_id,quantity,equipped_slot) VALUES(?,?,?,?,?)",
        crypto.randomUUID(),
        id,
        item.item_id,
        item.quantity,
        item.equipped_slot,
      ),
    );
  }
  statements.push(
    sql(
      "UPDATE character SET creation_status='completed' WHERE id=? AND user_id=?",
      id,
      user,
    ),
  );
  return statements;
}

export async function readCharacter(
  db: D1Database,
  user: string,
  id: string,
  c: Catalog,
) {
  const char = await db
    .prepare(
      `SELECT name,level,xp,species_id,background_id,class_id,subclass_id
    FROM character WHERE id=? AND user_id=? AND creation_status='completed'`,
    )
    .bind(id, user)
    .first<{
      name: string;
      level: number;
      xp: number;
      species_id: string;
      background_id: string;
      class_id: string;
      subclass_id: string;
    }>();
  if (!char) return null;
  const [
    stats,
    choices,
    features,
    training,
    languages,
    gear,
    health,
    legacySkills,
  ] = await db.batch<Record<string, string | number>>(
    [
      "SELECT ability,base_score FROM character_ability WHERE character_id=?",
      "SELECT group_id,option_id FROM character_origin_choice WHERE character_id=?",
      "SELECT choice_id,option_id FROM character_feature WHERE character_id=? AND choice_id IS NOT NULL",
      "SELECT proficiency_id FROM character_training WHERE character_id=?",
      "SELECT language_id FROM character_language WHERE character_id=?",
      "SELECT item_id,quantity,equipped_slot FROM character_inventory WHERE character_id=?",
      `SELECT h.*, d.remaining,w.amount FROM character_health h
       JOIN character_hit_dice d USING(character_id) LEFT JOIN character_wallet w ON
       w.character_id=h.character_id AND w.currency_id='2024:gp' WHERE h.character_id=?`,
      "SELECT skill_id FROM character_skill WHERE character_id=? AND proficiency_rank='proficient'",
    ].map((q) => db.prepare(q).bind(id)),
  );
  const h = health.results[0];
  if (!h) throw Error("Missing health data");
  const pick = (slot: string) =>
    String(features.results.find((f) => f.choice_id === slot)?.option_id);
  const ranks = training.results.map((t) => String(t.proficiency_id));
  const skills = choices.results
    .filter((r) => r.group_id === "skill")
    .map((r) => String(r.option_id));
  // The original test character also saved automatically granted proficiencies.
  if (!skills.length)
    for (const r of legacySkills.results) {
      if (
        !c.grants.some(
          (g) => g.source === char.background_id && g.target === r.skill_id,
        )
      )
        skills.push(String(r.skill_id));
    }
  const build: Build = {
    name: char.name,
    level: char.level,
    species: char.species_id,
    background: char.background_id,
    profession: char.class_id,
    subclass: char.subclass_id,
    style: pick("fighting-style"),
    feat: pick("level-4-feat"),
    scores: abilities.map((a) =>
      Number(stats.results.find((s) => s.ability === a)?.base_score),
    ),
    increases: abilities.map((a) => {
      const choice = choices.results.find(
        (r) =>
          r.group_id === "ability-increase" &&
          String(r.option_id).startsWith(a + "+"),
      );
      return choice ? Number(String(choice.option_id).split("+")[1]) : 0;
    }),
    masteries: ranks.filter((k) => c.entries[k]?.kind === "Mastery"),
    skills,
    tool: ranks.find((k) => c.entries[k]?.kind === "Gaming set") ?? "",
    languages: languages.results.map((l) => String(l.language_id)),
    classKit: "",
    backgroundKit: "",
  };
  const state = {
    gear: gear.results as unknown as Item[],
    gold: Number(h.amount ?? 0),
    currentHp: Number(h.current_hp),
    temporaryHp: Number(h.temporary_hp),
    xp: char.xp,
    remaining: Number(h.remaining),
    inspiration: Number(h.inspiration),
    deathSuccesses: Number(h.death_successes),
    deathFailures: Number(h.death_failures),
  };
  return { build, state, sheet: resolveCharacter(c, build, state) };
}
