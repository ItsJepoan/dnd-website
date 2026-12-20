"""Import MagicItems2024.docx. Requires python-docx."""
from docx import Document
from docx.text.paragraph import Paragraph
from pathlib import Path
import json,re,sys

def clean(s):
    return s.strip().replace("\xa0"," ").replace("’","'")

def slug(s):
    return re.sub("[^a-z0-9]+","-",clean(s).lower().replace("'","")).strip("-")

b=[]
for obj in Document(sys.argv[1]).iter_inner_content():
    if isinstance(obj,Paragraph):
        if clean(obj.text):b.append(clean(obj.text))
    else:b.append([[clean(c.text) for c in r.cells] for r in obj.rows])
assert len(b)==5274 and b[5256]=="Artifact Traits"
levels=["Common","Uncommon","Rare","Very Rare","Legendary","Artifact"]
sections=[i for i,x in enumerate(b) if isinstance(x,list) and x[0][0]=="Item Name"]
tiers=[*range(5)]*3+[1,2,3,4]+list(range(5))*2+[0,1,2,3,5]+[0,1,2,4,5]+list(range(6))
assert len(sections)==len(tiers)
records=[]
descriptions={}
for start,end,tier in zip(sections,sections[1:]+[5264],tiers):
    end-=8
    assert b[start-8].lstrip("M").startswith("agic Items - ")
    names={r[0] for r in b[start][1:]}
    heads=[]
    for i in range(start+1,end):
        if not isinstance(b[i],str) or not b[i].startswith("Source:"):continue
        nav=b[i-1].startswith("Home »")
        name=b[i-1].split(" » ")[-1] if nav else b[i-1]
        if name not in names:
            if i in (376,456,586,692,3366,4007,4469):continue
            if b[i-2] in names:name=b[i-2]
            else:raise ValueError((i,name))
        heads.append((i-1-nav,i,name))
    for (n,i,name),j in zip(heads,[x[0] for x in heads[1:]]+[end]):
        body=b[i+2:j]
        if body and isinstance(body[-1],str) and re.fullmatch(r"[a-z0-9:-]+",body[-1]):body.pop()
        assert body,(i,name)
        source=b[i][7:].strip()
        if "\n" in source:
            source,subtitle=source.split("\n",1)
            body.insert(0,b[i+1])
        if name=="Potion of Healing":
            subtitle="Potion, Rarity Varies"
            source+=" / Dungeon Master's Guide"
            body=body[:1]+body[3:]
        descriptions[tier,name]=(source,b[i+1],body)
    for name,kind,attune,price in b[start][1:]:
        assert len([r for r in b[start] if r[0]==name])==1
        records.append((tier,name,kind,attune,price))

items=[]
for tier,name,kind,attune,price in records:
    ref=(tier,name)
    if ref not in descriptions:
        assert name in ["Spell Scroll","Ashen Band of Destruction"],ref
        ref=(2,name)
    source,subtitle,body=descriptions[ref]
    key=slug(name)
    rarity=levels[tier]
    if ", +" in name:name=name.split(", +")[0]+" +"+str(tier-1 if name.startswith("Armor,") else tier)
    if key in ["rod-of-the-pact-keeper","wraps-of-unarmed-power"]:name+=" +"+str(tier)
    if key=="potion-of-healing":name=["Potion of Healing","Potion of Greater Healing","Potion of Superior Healing","Potion of Supreme Healing"][tier]
    items.append(dict(id="2024:"+slug(rarity)+":"+key,name=name,type=kind,edition=2024,rarity=rarity,source=source,subtitle=subtitle,body=body,price=price,attune=attune=="Attunement" or "requires attunement" in subtitle.lower()))
assert len(items)==len(set(i["id"] for i in items))==570

# Individual uses (*), unlimited (0), or shared charge cost (default 1).
grants="""defias-leather Meld into Stone
potion-of-animal-friendship 0Animal Friendship
potion-of-speed Haste
potion-of-invisibility Invisibility
potion-of-growth Enlarge/Reduce
potion-of-diminution Enlarge/Reduce
potion-of-mind-reading Detect Thoughts
potion-of-gaseous-form Gaseous Form
potion-of-clairvoyance Clairvoyance
oil-of-etherealness Etherealness
oil-of-slipperiness Freedom of Movement|Grease
ring-of-candor Zone of Truth
ring-of-jumping 0Jump
ring-of-water-walking 0Water Walk
ring-of-animal-influence Animal Friendship|Fear|Speak with Animals
ring-of-shooting-stars 0Dancing Lights|0Light|Faerie Fire
ring-of-telekinesis 0Telekinesis
ring-of-maddening-whispers Dominate Monster
ring-of-three-wishes Wish
blossom-rod 0Druidcraft|Plant Growth
rod-of-alertness 0Detect Evil and Good|0Detect Magic|0Detect Poison and Disease|0See Invisibility
rod-of-the-sleepwalker Dominate Monster
rod-of-resurrection Heal|5Resurrection
staff-of-skulls 0Chill Touch
dissuader Calm Emotions
staff-of-charming Charm Person|Command|Comprehend Languages
staff-of-the-lost Maze|Teleport
life-staff-of-the-web-lair Web
wand-of-enthralling Enthrall
wand-of-freshness Purify Food and Drink
wand-of-magic-detection Detect Magic
wand-of-magic-missiles Magic Missile
wand-of-web Web
wand-of-fireballs Fireball
wand-of-lightning-bolts Lightning Bolt
wand-of-misdirection Mislead
wand-of-polymorph Polymorph
sylvan-talon Message
martialists-quarterstaff Searing Smite
trident-of-fish-command Dominate Beast
thayan-sword Searing Smite|Thunderous Smite|Wrathful Smite
grave-reaper Spirit Lantern
luck-blade Wish
axe-of-the-dwarvish-lords Teleport
blackrazor Haste
doomhammer Wind Walk
shadows-edge Blight
sulfuras-hand-of-ragnaros Incendiary Cloud
sword-of-kas *Call Lightning|*Divine Word|*Finger of Death
twin-blades-of-azzinoth Summon Fiend
wave Dominate Beast|*Globe of Invulnerability
whelm *Detect Evil and Good|*Locate Object
circlet-of-blasting Scorching Ray
eyes-of-charming Charm Person
harper-pin Nondetection
hat-of-disguise 0Disguise Self
helm-of-comprehending-languages 0Comprehend Languages
helm-of-telepathy *Detect Thoughts|*Suggestion
idol-of-good-fortunes Augury
instrument-of-the-bards *Fly|*Invisibility|*Levitate|*Protection from Evil and Good
medallion-of-thoughts Detect Thoughts
necklace-of-the-beastly-familiar Find Familiar
sending-stones Sending
wind-fan Gust of Wind
arcanists-bestiary Charm Monster
bellows-of-strangulation Cloudkill
boots-of-levitation 0Levitate
cape-of-the-mountebank Dimension Door
chime-of-opening Knock
cloak-of-the-bat Polymorph
helm-of-teleportation Teleport
masqueraders-brooch Alter Self
spell-duelists-trophy Dispel Magic
stormwalkers-cloak Hellish Rebuke
amulet-of-the-planes 0Plane Shift
bauble-of-true-blood Cure Wounds
candle-of-invocation Gate
cloak-of-arachnida Web
crystal-ball 0Scrying
robe-of-stars Magic Missile
crystal-ball-of-mind-reading 0Scrying|0Detect Thoughts
crystal-ball-of-ominous-portent 0Hex|0Scrying
crystal-ball-of-telepathy 0Scrying|Suggestion
crystal-ball-of-true-seeing 0Scrying
cubic-gate Gate|Plane Shift
invincibles-reins Find Steed
travelers-pearl Teleport
book-of-vile-darkness *Animate Dead|*Circle of Death|*Dominate Monster|*Finger of Death
calimemnon-crystal 0Create or Destroy Water|0Enlarge/Reduce|0Invisibility|0Major Image
crown-of-horns Power Word Kill
universal-pantograph Clone"""
grants=dict(row.split(" ",1) for row in grants.splitlines())
assert set(grants)<={d["id"].split(":")[-1] for d in items},set(grants)-{d["id"].split(":")[-1] for d in items}
for d in items:
    key=d["id"].split(":")[-1]
    text=" ".join(x for x in d["body"] if isinstance(x,str))
    spells=[]
    for token in filter(None,grants.get(key,"").split("|")):
        cost=-1 if token.startswith("*") else int(token[0]) if token[0].isdigit() else 1
        spells.append(dict(name=token.lstrip("*0123456789"),cost=cost))
    for table in (v for v in d["body"] if isinstance(v,list)):
        if table[0][1] in ["Charge Cost","Charges"]:
            for name,cost in table[1:]:
                level=re.search(r"level (\d+)",name,re.I)
                spells.append(dict(name=name.split(" (")[0],cost=int(cost.split()[0]),**({"level":int(level[1])} if level else {})))
        if table[0][0]=="Plane" and key=="ring-of-elemental-command":
            d["variants"]={name:[dict(name=s,cost=int(c)) for s,c in re.findall(r"([^,()]+?) \((\d+) charges?\)",line)] for name,line in table[1:]}
            for group in d["variants"].values():
                for spell in group:spell["name"]=spell["name"].strip()
    pool=re.search(r"(?:has |holds |have |with |of its )(\d+) charges\b",text,re.I)
    charges=int(pool[1]) if pool else int(d["type"] in ["Potion","Scroll"] or any(s["cost"]>0 for s in spells) or not spells and bool(re.search(r"can't (?:use|be used|do so|invoke|do this)[^.]*?(?:dawn|rest)",text,re.I)))
    charges={"robe-of-stars":6,"luck-blade":3,"chime-of-opening":10,"hat-of-wizardry":1,"bead-of-nourishment":1,"bead-of-refreshment":1}.get(key,charges)
    assert all(s["cost"]<=charges for s in spells),d["name"]
    d.update(spells=spells,charges=charges)
sql=[]
def insert(table,id,data):
    value=json.dumps(data,ensure_ascii=False,separators=(",",":")).replace("'","''")
    sql.append(f"INSERT INTO {table}(id,detail) VALUES ('{id}','{value}') ON CONFLICT(id) DO UPDATE SET detail=excluded.detail;")
for d in items:insert("magic_item",d["id"],d)
sql.append("CREATE TABLE IF NOT EXISTS magic_guide(id TEXT PRIMARY KEY, detail TEXT NOT NULL CHECK(json_valid(detail)));")
for n,start,end in [(1,0,20),(2,20,32),(3,5256,5273)]:
    insert("magic_guide",f"2024:{n}",dict(name=b[start],body=[x for x in b[start+1:end] if not isinstance(x,str) or not x.startswith("Home »")]))
Path("database/content/migrations/0025_magic_items_2024.sql").write_text("\n".join(sql)+"\n",encoding="utf-8")
print(len(items),"items,",sum(bool(d["spells"]) for d in items),"with fixed spells")
