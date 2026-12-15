export type Entry = {
  id: string;
  kind: string;
  name: string;
  summary: string;
  data: {
    die?: number;
    fixed?: number;
    saves?: string[];
    speed?: number;
    size?: string;
    abilities?: string[];
    ability?: string;
    darkvision?: number;
    hpPerLevel?: number;
    initiativeProficiency?: boolean;
    initiativeAdvantage?: boolean;
    critical?: number;
    ac?: number;
    dex?: boolean;
    armoredAc?: number;
    athleticsAdvantage?: boolean;
    stealthDisadvantage?: boolean;
    parent?: string;
    level?: number;
    skills?: number;
  };
};
export type Catalog = {
  entries: Record<string, Entry>;
  grants: { source: string; target: string; level: number }[];
  options: { source: string; target: string; slot: string; level: number }[];
  levels: {
    class_id: string;
    level: number;
    xp: number;
    proficiency: number;
    data: {
      secondWind: number;
      masteries: number;
      attacks: number;
      actionSurge: number;
      indomitable: number;
    };
  }[];
  kits: { kit_id: string; item_id: string; quantity: number }[];
};

export const abilities = ["str", "dex", "con", "int", "wis", "cha"];
export const standard = [15, 14, 13, 12, 10, 8];
export const template = {
  species: "2024:dwarf",
  background: "2024:soldier",
  profession: "2024:fighter",
  subclass: "2024:champion",
  level: 4,
  name: "",
  scores: [15, 13, 14, 8, 12, 10],
  increases: [1, 0, 2, 0, 0, 0],
  skills: ["2024:perception", "2024:survival"],
  style: "2024:defense",
  feat: "2024:alert",
  tool: "2024:dice-set",
  classKit: "2024:fighter-a",
  backgroundKit: "2024:soldier-a",
  languages: ["2024:common", "2024:dwarvish", "2024:giant"],
  masteries: ["greatsword", "flail", "javelin", "spear"].map(
    (s) => "2024:mastery-" + s,
  ),
};
export type Build = typeof template;
export type Item = {
  item_id: string;
  quantity: number;
  equipped_slot: string | null;
};
export type State = {
  gear: Item[];
  gold: number;
  currentHp: number;
  temporaryHp: number;
  xp: number;
  remaining: number;
  inspiration: number;
  deathSuccesses: number;
  deathFailures: number;
};

export function options(
  c: Catalog,
  source: string,
  slot: string,
  level: number,
) {
  return c.options
    .filter((o) => o.source === source && o.slot === slot && o.level <= level)
    .map((o) => c.entries[o.target]);
}

export function resolveCharacter(c: Catalog, build: Build, state?: State) {
  const b = build;
  const entries = c.entries;
  const fighter = entries[b.profession]?.data;
  const species = entries[b.species]?.data;
  const subclass = entries[b.subclass]?.data;
  const origin = entries[b.background]?.data;
  const row = c.levels.find(
    (l) => l.class_id === b.profession && l.level === b.level,
  );
  if (
    !row ||
    !fighter?.die ||
    !fighter.fixed ||
    !species ||
    !origin?.abilities ||
    subclass?.parent !== b.profession ||
    b.level < (subclass.level ?? 1)
  ) {
    throw Error("Missing or incompatible character content.");
  }
  const roots = [b.species, b.background, b.profession, b.subclass];
  const grants = new Set<string>();
  const visit = (source: string) => {
    for (const g of c.grants) {
      if (g.source !== source || g.level > b.level || grants.has(g.target))
        continue;
      grants.add(g.target);
      visit(g.target);
    }
  };
  roots.forEach(visit);
  function check(source: string, slot: string, picks: string[], count = 1) {
    const allowed = options(c, source, slot, b.level).map((e) => e.id);
    if (
      new Set(picks).size !== count ||
      picks.length !== count ||
      picks.some((p) => !allowed.includes(p) || grants.has(p))
    )
      throw Error("Invalid choice for " + slot);
  }
  check(b.profession, "subclass", [b.subclass]);
  check(b.profession, "fighting-style", [b.style]);
  check(b.profession, "level-4-feat", [b.feat]);
  check(b.profession, "skill", b.skills, fighter.skills);
  check(b.profession, "mastery", b.masteries, row.data.masteries);
  check(b.background, "gaming-set", [b.tool]);
  if (!state) {
    check(b.profession, "equipment", [b.classKit]);
    check(b.background, "equipment", [b.backgroundKit]);
  }
  if (
    b.languages.length !== 3 ||
    new Set(b.languages).size !== 3 ||
    !b.languages.includes("2024:common") ||
    b.languages.some((id) => entries[id]?.kind !== "Language")
  ) {
    throw Error("Select Common and two different languages.");
  }
  if (
    [...b.scores].sort((a, b) => b - a).join() !== standard.join() ||
    b.increases.length !== 6 ||
    b.increases.reduce((a, n) => a + n, 0) !== 3 ||
    b.increases.some(
      (n, i) =>
        !Number.isInteger(n) ||
        n < 0 ||
        n > 2 ||
        (n && !origin.abilities!.includes(abilities[i])),
    )
  )
    throw Error("Invalid standard array or Soldier increases.");
  for (const pick of [b.style, b.feat, b.tool, ...b.skills, ...b.masteries]) {
    grants.add(pick);
    visit(pick);
  }
  const granted = [...grants].map((id) => entries[id]);
  const stats = abilities.map((key, i) => {
    const score = b.scores[i] + b.increases[i];
    const mod = Math.floor((score - 10) / 2);
    return {
      key,
      score,
      mod,
      base: b.scores[i],
      increase: b.increases[i],
      save: mod + (fighter.saves?.includes(key) ? row.proficiency : 0),
    };
  });
  const mod = (key: string) => stats.find((s) => s.key === key)!.mod;
  const items = new Map<string, Item>();
  let gold = 0;
  if (!state)
    for (const kit of c.kits.filter((k) =>
      [b.classKit, b.backgroundKit].includes(k.kit_id),
    )) {
      const item = entries[kit.item_id];
      if (item.kind === "Currency") {
        gold += kit.quantity;
        continue;
      }
      const item_id = item.kind === "Gaming set" ? b.tool : item.id;
      const quantity = (items.get(item_id)?.quantity ?? 0) + kit.quantity;
      items.set(item_id, {
        item_id,
        quantity,
        equipped_slot: item.data.ac ? "armor" : null,
      });
    }
  const gear = state?.gear ?? [...items.values()];
  if (gear.some((i) => !entries[i.item_id]))
    throw Error("Missing inventory content.");
  const armor = gear.find((i) => i.equipped_slot === "armor");
  const armorData = armor && entries[armor.item_id].data;
  const ac = armorData?.ac
    ? armorData.ac +
      (armorData.dex ? mod("dex") : 0) +
      granted.reduce((n, e) => n + (e.data.armoredAc ?? 0), 0)
    : 10 + mod("dex");
  const hpBonus = granted.reduce((n, e) => n + (e.data.hpPerLevel ?? 0), 0);
  const hp =
    fighter.die +
    (b.level - 1) * fighter.fixed +
    b.level * (mod("con") + hpBonus);
  const skills = Object.values(entries)
    .filter((e) => e.kind === "Skill")
    .map((e) => {
      const proficient = grants.has(e.id);
      const value = mod(e.data.ability!) + (proficient ? row.proficiency : 0);
      return {
        id: e.id,
        name: e.name,
        proficient,
        value,
        advantage:
          e.id === "2024:athletics" &&
          granted.some((x) => x.data.athleticsAdvantage),
        disadvantage:
          e.id === "2024:stealth" && !!armorData?.stealthDisadvantage,
      };
    });
  return {
    stats,
    skills,
    granted,
    gear,
    gold: state?.gold ?? gold,
    hp,
    ac,
    hpBonus,
    row,
    currentHp: state?.currentHp ?? hp,
    xp: state?.xp ?? row.xp,
    die: fighter.die,
    speed: species.speed,
    size: species.size,
    remaining: state?.remaining ?? b.level,
    darkvision: Math.max(...granted.map((e) => e.data.darkvision ?? 0)),
    critical: Math.min(...granted.map((e) => e.data.critical ?? 20)),
    initiative:
      mod("dex") +
      (granted.some((e) => e.data.initiativeProficiency) ? row.proficiency : 0),
    advantage: granted.some((e) => e.data.initiativeAdvantage),
  };
}
