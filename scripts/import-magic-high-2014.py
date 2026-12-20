"""Import the second 2014 volume. Usage: python import-magic-high-2014.py FILE.docx"""
from docx import Document
from docx.text.paragraph import Paragraph
import json,re,sys
from pathlib import Path

def clean(s):
    return s.strip().replace("\xa0"," ").replace("’","'")

def slug(s):
    return re.sub("[^a-z0-9]+","-",clean(s).lower().replace("'","")).strip("-")

blocks=[]
links={}
for b in Document(sys.argv[1]).iter_inner_content():
    if isinstance(b,Paragraph):
        if not clean(b.text):continue
        links[len(blocks)]=[clean(l.text) for l in b.hyperlinks if "spell:" in l.url]
        blocks.append(clean(b.text))
    else:
        blocks.append([[clean(c.text) for c in r.cells] for r in b.rows])
assert len(blocks)==3759
blocks[3694:3694]=["Source: Divine Contention"]
fix={"rrow of Slaying":"Arrow of Slaying","word of the Paruns":"Sword of the Paruns","ook of Vile Darkness":"Book of Vile Darkness"}
supplements={
 "skull-helm":("Resist cold, necrotic and poison damage. Cast Spirit of Death once per dawn.","https://dnd5e.wikidot.com/wondrous-items:skull-helm"),
 "crown-of-whirling-comets":("The crown has 6 charges. Spend one for ten minutes of hovering flight at walking speed. It regains 1d6 expended charges daily at dawn. See the reference for comet attacks.","https://onyx5e.com/en/items/crown-of-whirling-comets/"),
 "nightbringer":("Verminaard's legendary mace. Additional powers depend on evil alignment. See the source for details.","https://dnd-wiki.org/wiki/Nightbringer_%285e%29"),
 "potion-of-healing":("Drink to recover 10d4 + 20 hit points.","")
}
# Explicit costs for prose grants. * indicates independent once-per-spell uses.
grants="""amethyst-lodestone 3Reverse Gravity
amulet-of-the-planes 0Plane Shift
antimagic-armor Antimagic Field
armor-of-safeguarding Beacon of Hope
blast-scepter 0Thunderwave
bracelet-of-rock-magic *Flesh to Stone|*Stone Shape
candle-of-invocation Gate
cauldron-of-rebirth *Scrying|*Raise Dead
chime-of-exile Banishment
cloak-of-arachnida Web
conch-of-teleportation Teleport
crystal-ball 0Scrying
deck-of-dimensions 3Arcane Gate
duskcrusher Sunbeam
helm-of-devil-command Dominate Monster
instrument-of-the-bards *Fly|*Invisibility|*Levitate|*Protection from Evil and Good
lucent-destroyer 0Dancing Lights|Sunbeam
mistral-mantle Sleet Storm
pennant-of-the-vind-rune *Levitate|*Feather Fall
potion-of-speed Haste
potion-of-invisibility Invisibility
ring-of-shooting-stars 0Dancing Lights|0Light|Faerie Fire
ring-of-telekinesis 0Telekinesis
robe-of-stars Magic Missile
rod-of-alertness 0Detect Evil and Good|0Detect Magic|0Detect Poison and Disease|0See Invisibility
rod-of-hellish-flames Hellish Rebuke
sanctum-amulet 0Spare the Dying
shard-of-the-ise-rune Sleet Storm
shield-of-the-uven-rune Bane
sages-signet Augury
constantoris-portrait Magic Missile
crystalline-chronicle 0Mage Hand|0Mind Sliver|0Message
far-gear *Conjure Celestial|*Bane
black-crystal-tablet Eyebite|Gate
danoths-visor Antimagic Field
drown Dominate Monster
hide-of-the-feral-guardian Polymorph
tinderstrike Dominate Monster
windvane Dominate Monster
wreath-of-the-prism Dominate Monster
verminshroud *Polymorph|*Insect Plague
book-of-vile-darkness-variant *Circle of Death|*Dominate Monster
dekella-bident-of-thassa *Dominate Monster|*True Polymorph
shard-solitaire 3Banishment|Mirror Image
demonomicon-of-iggwilv 3Plane Shift|0Tasha's Hideous Laughter
ring-of-winter 3Flesh to Ice
ring-of-elemental-command 2Dominate Monster
skull-helm Spirit of Death
speaking-stone Sending
steel Revivify
stonemaker-war-pick Meld into Stone
tidecaller-trident Control Water|3Tsunami
timepiece-of-travel 0Longstrider|Teleport
wand-of-polymorph Polymorph
watchful-helm See Invisibility
wheel-of-stars 0Dancing Lights|0Guidance|0Message|Fly|Levitate
azuredge Shield
blackrazor Haste
bookmark *Dimension Door|*Compulsion
cubic-gate Gate|Plane Shift
dawnbringer Lesser Restoration
dragonstaff-of-ahghairon Command
euryales-aegis *Lesser Restoration|*Locate Creature|*Transport via Plants
gurts-greataxe Heat Metal
harp-of-gilded-plenty *Heroes' Feast|*Calm Emotions
icon-of-ravenloft Augury
ironfang Shatter
jewel-of-three-prayers Invisibility
korolnor-scepter 2Sending|3Teleport
luck-blade Wish
plate-armor-of-etherealness Etherealness
ring-of-three-wishes Wish
rod-of-resurrection Heal|5Resurrection
ruinblade *Blight|*Disintegrate
shield-of-the-hidden-lord Fireball|2Wall of Fire
staff-of-the-magi 0Arcane Lock|0Detect Magic|0Enlarge/Reduce|0Light|0Mage Hand|0Protection from Evil and Good
stonebreakers-breastplate Wall of Stone
stormgirdle Control Weather
tablet-of-reawakening True Resurrection
topaz-annihilator Disintegrate
whelm *Detect Evil and Good|*Locate Object
witchlight-vane 0Dancing Lights|Polymorph|0Ray of Frost
witchlight-watch 0Fire Bolt|Invisibility|0Message
ythryn-mythallar Control Weather
adze-of-annam *Move Earth|*Fabricate
akmon-hammer-of-purphoros *Animate Objects|*Heat Metal|*Fabricate|*Magic Weapon|0Mending|*Shatter
axe-of-the-dwarvish-lords Conjure Elemental
bigbys-beneficent-bracelet 0Mage Hand|Bigby's Hand
blade-of-avernus Word of Recall
book-of-vile-darkness Dominate Monster
iggwilvs-cauldron Scrying
lubas-tarokka-of-souls *Comprehend Languages|*Detect Evil and Good|*Detect Magic|*Detect Poison and Disease|*Locate Object|*Scrying
orb-of-dragonkind 0Detect Magic
rod-of-seven-parts Detect Evil and Good
stone-of-golorr Legend Lore
sword-of-kas *Call Lightning|*Divine Word|*Finger of Death
wyrmskull-throne Lightning Bolt|2Globe of Invulnerability
crusaders-shortsword Crusader's Mantle
radiance Enhance Ability
stonkys-ring 0Telekinesis"""
grants=dict(line.split(" ",1) for line in grants.splitlines())
items=[]
for start,end,rarity in [(10,1401,"Very Rare"),(1411,2879,"Legendary"),(2889,len(blocks),"Artifact")]:
    rows=blocks[start][1:]
    if start==2889:rows=rows+blocks[2900][1:]
    heads=[n-1 for n in range(start+1,end) if isinstance(blocks[n],str) and re.match("Sources?[: -]",blocks[n])]
    texts={fix.get(blocks[n],blocks[n]):(n,j) for n,j in zip(heads,heads[1:]+[end])}
    for name,kind,attune,source in rows:
        if name=="Item Name":
            rarity="???"
            continue
        if name=="Draakhorn":rarity="Unique"
        key=slug(name)
        ident="2014:"+("unknown" if rarity=="???" else slug(rarity))+":"+key
        spells={}
        for token in filter(None,grants.get(key,"").split("|")):
            spells[token.lstrip("*0123456789")]=-1 if token.startswith("*") else int(token[0]) if token[0].isdigit() else 1
        link=""
        subtitle=""
        if name in texts:
            n,j=texts[name]
            source=blocks[n+1].split(":",1)[-1].strip()
            subtitle=blocks[n+2]
            body=blocks[n+3:j]
            if body and isinstance(body[-1],str) and re.fullmatch(r"[a-z0-9:?-]+",body[-1]):body.pop()
            for k in range(n+3,j):
                if not isinstance(blocks[k],str) or key in ["ring-of-elemental-command","powered-armor"]:continue
                for spell in links.get(k-int(k>3694),[]):
                    m=re.search(re.escape(spell)+r" \((?:[^)]*?, )?(\d+) charges?\b",blocks[k],re.I)
                    if m:spells[spell]=int(m[1])
        else:
            text,link=supplements[key]
            body=[text]
        text=" ".join(x for x in body if isinstance(x,str))
        pool=re.search(r"(?:has |holds |have |of its |with )(\d+) charges\b",text)
        charges=int(pool[1]) if pool and key!="figurine-of-wondrous-power" else int(kind in ["Potion","Scroll"] or any(v>0 for v in spells.values()) or bool(re.search(r"can't (?:use|be used|do so|invoke|do this)[^.]*?(?:dawn|rest)",text,re.I)))
        charges={"robe-of-stars":6,"spell-gem":1,"ring-of-three-wishes":3,"ring-of-elemental-command":5,"luck-blade":3}.get(key,charges)
        if ", +" in name:name=name.split(", +")[0]+" +"+str(2 if kind=="Armor" and key.startswith("armor-") and rarity=="Very Rare" else 3)
        if key=="potion-of-healing":name="Potion of Supreme Healing"
        if key in "all-purpose-tool amulet-of-the-devout arcane-grimoire bloodwell-vial dragonhide-belt moon-sickle rhythm-makers-drum wand-of-the-war-mage".split():name+=" +3"
        items.append(dict(id=ident,name=name,type=kind,rarity=rarity,attune="requires attunement" in subtitle.lower() if subtitle else attune=="Attuned",source=source,subtitle=subtitle,body=body,link=link,charges=charges,spells=[dict(name=s,cost=c) for s,c in spells.items()]))
assert set(grants)<={i["id"].split(":")[-1] for i in items}
for i in items:
    assert all(s["cost"]<=i["charges"] for s in i["spells"]),i["name"]
assert len(items)==len({i["id"] for i in items})==372
sql=[]
for i in items:
    data=json.dumps(i,ensure_ascii=False,separators=(",",":")).replace("'","''")
    sql.append(f"INSERT INTO magic_item VALUES ('{i['id']}','{data}');")
Path("database/content/migrations/0022_magic_items_high_2014.sql").write_text("\n".join(sql)+"\n",encoding="utf-8")
