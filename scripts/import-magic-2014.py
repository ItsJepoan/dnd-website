"""Import the supplied Common, Uncommon and Rare tables and matching descriptions."""
from docx import Document
from docx.text.paragraph import Paragraph
import json,re,sys
from pathlib import Path

def clean(s):
    return s.strip().replace("\xa0"," ").replace("’","'")

def slug(s):
    return re.sub("[^a-z0-9]+","-",clean(s).lower().replace("'","")).strip("-")

blocks=[]
for b in Document(sys.argv[1]).iter_inner_content():
    if isinstance(b,Paragraph):
        if clean(b.text): blocks.append(clean(b.text))
    else:
        blocks.append([[clean(c.text) for c in r.cells] for r in b.rows])
assert len(blocks)==3632
blocks[2915]="Pariah's Shield"
items=[]
for start,end,rarity in [(10,536,"Common"),(546,1870,"Uncommon"),(1880,3632,"Rare")]:
    rows=blocks[start][1:]
    names={slug(r[0]) for r in rows}
    heads=[i for i in range(start+1,end) if isinstance(blocks[i],str) and slug(blocks[i]) in names and
           isinstance(blocks[i+1],str) and re.match("Sources?[: -]",blocks[i+1],re.I)]
    texts={}
    for i,j in zip(heads,heads[1:]+[end]):
        body=blocks[i+3:j]
        if blocks[i]=="Amulet of the Drunkard":body=body[:1]
        if body and isinstance(body[-1],str) and re.fullmatch(r"[a-z0-9:?-]+",body[-1]):body.pop()
        texts[slug(blocks[i])]=(blocks[i+1][8:].strip(": -"),blocks[i+2],body)
    for name,kind,attune,source in rows:
        key=slug(name)
        src,subtitle,body=texts.get(key,(source,"",[]))
        items.append(dict(id="2014:"+rarity.lower()+":"+key,name=name,type=kind,attune=attune!="-" or "requires attunement" in subtitle.lower(),rarity=rarity,source=src,subtitle=subtitle,body=body))
assert len(items)==len(set(i["id"] for i in items))==540

supplement={
"hat-of-wizardry":"Wizard focus. Once per long rest, attempt an unfamiliar wizard cantrip with a DC 10 Arcana check.",
"keycharm":"A bearer of the Mark of Warding can link up to three Alarm, Arcane Lock or Glyph of Warding effects. The holder bypasses linked wards and can dismiss one.",
"bracers-of-archery":"Grants longbow and shortbow proficiency and adds 2 damage when you hit with either bow.",
"robe-of-useful-items":"Pull off a patch as an action to create the depicted object. Track remaining patches individually.",
"belt-of-giant-strength":"Hill giant variant. While worn, raises Strength to 21 if lower.",
"berserker-axe":"Cursed axe. Adds 1 to attacks and damage and one maximum hit point per character level. Check the linked berserk rules when damaged.",
"dodecahedron-of-doom":"Throw up to 60 feet. After at least 10 feet of rolling, consult the linked d12 table for the result."
}
# Cost 0 is at will. A negative cost uses its own once-per-spell counter.
grants="""deck-of-oracles Divination
cracked-driftglobe 0Light
driftglobe 0Light|Daylight
balloon-pack Levitate|Feather Fall
ghost-lantern 0Mage Hand
bottled-breath Gust of Wind
oil-of-slipperiness Freedom of Movement|Grease
oil-of-etherealness Etherealness
potion-of-clairvoyance Clairvoyance
potion-of-gaseous-form Gaseous Form
potion-of-mind-reading Detect Thoughts
potion-of-growth Enlarge/Reduce
potion-of-diminution Enlarge/Reduce
earring-of-message Message
masque-charm Disguise Self
masquerade-tattoo Disguise Self
armor-of-the-fallen Speak with Dead|Animate Dead
armor-of-weightlessness Jump|2Levitate
bag-of-bounty Create Food and Water
balance-of-harmony 0Detect Evil and Good
card-sharps-deck Spray of Cards
circlet-of-blasting Scorching Ray
earworm 2Detect Thoughts|Dissonant Whispers
elemental-gem Conjure Elemental
emerald-pen 0Illusory Script
eyes-of-charming Charm Person
finders-goggles Locate Creature
goggles-of-object-reading Identify
hat-of-disguise 0Disguise Self
helm-of-comprehending-languages 0Comprehend Languages
helm-of-telepathy 0Detect Thoughts|Suggestion
instrument-of-the-bards *Fly|*Invisibility|*Levitate|*Protection from Evil and Good
mask-of-the-beast Animal Friendship
medallion-of-thoughts Detect Thoughts
night-caller Animate Dead
potion-of-animal-friendship 0Animal Friendship
propeller-helm 0Levitate
ring-of-jumping 0Jump
ring-of-obscuring Fog Cloud
sending-stones Sending
trident-of-fish-command Dominate Beast
wand-of-entangle Entangle
wand-of-magic-detection Detect Magic
wand-of-magic-missiles Magic Missile
wand-of-web Web
wind-fan Gust of Wind
bell-branch Protection from Evil and Good
boots-of-levitation 0Levitate
bowl-of-commanding-water-elementals Conjure Elemental
brazier-of-commanding-fire-elementals Conjure Elemental
breastplate-of-balance 2Lesser Restoration
cape-of-the-mountebank Dimension Door
censer-of-controlling-air-elementals Conjure Elemental
charm-of-plant-command Speak with Plants
cloak-of-the-bat Polymorph
feywrought-armor Compulsion
galders-bubble-pipe Fog Cloud|2Misty Step
gloomwrought-armor Calm Emotions
helm-of-teleportation Teleport
iggwylvs-horn *Arms of Hadar|*Fog Cloud|*Gust of Wind|*Web
luminous-war-pick Daylight
lyre-of-building 0Mending|*Fabricate|*Move Earth|*Passwall|*Summon Construct
mimir Legend Lore
needle-of-mending 0Mending
orb-of-the-stein-rune Meld into Stone
revelers-concertina Otto's Irresistible Dance
ring-of-animal-influence Animal Friendship|Fear|Speak with Animals
rod-of-the-vonindod Locate Object
rogues-mantle Antagonize
sages-signet Augury
siren-song-lyre *Animal Friendship|*Charm Person|*Enthrall|*Suggestion
spider-staff Spider Climb|2Web
staff-of-charming Charm Person|Command|Comprehend Languages
staff-of-defense Mage Armor|2Shield
staff-of-healing Cure Wounds|2Lesser Restoration|5Mass Cure Wounds
staff-of-swarming-insects 4Giant Insect|5Insect Plague
staff-of-the-rooted-hills Hold Person|Speak with Plants
staff-of-the-woodlands Animal Friendship|5Awaken|2Barkskin|2Locate Animals or Plants|Speak with Animals|3Speak with Plants|6Wall of Thorns|0Pass without Trace
stone-of-controlling-earth-elementals Conjure Elemental
stonespeaker-crystal 2Speak with Animals|4Speak with Dead|3Speak with Plants
ventilating-lungs Gust of Wind
wand-of-binding 5Hold Monster|2Hold Person
wand-of-fireballs Fireball
wand-of-lightning-bolts Lightning Bolt
wand-of-winter 0Ray of Frost|3Sleet Storm|4Ice Storm
warriors-passkey 0Knock
wayfarers-boots Expeditious Retreat
zephyr-armor Wind Wall"""
spells=dict(line.split(" ",1) for line in grants.splitlines())
assert set(spells)<={i["id"].split(":")[-1] for i in items}
sql=["CREATE TABLE magic_item(id TEXT PRIMARY KEY, detail TEXT NOT NULL CHECK(json_valid(detail)));"]
for i in items:
    key=i["id"].split(":")[-1]
    if not i["body"]:
        i["body"]=[supplement[key]]
        i["link"]="https://dnd5e.wikidot.com/wondrous-items:"+key
    tier=["Common","Uncommon","Rare"].index(i["rarity"])
    if ", +" in i["name"]:
        i["name"]=i["name"].split(", +")[0]+" +"+str(1 if key.startswith("armor-") else tier)
    if key=="potion-of-healing":
        i["name"]=["Potion of Healing","Potion of Greater Healing","Potion of Superior Healing"][tier]
    if key in "all-purpose-tool amulet-of-the-devout arcane-grimoire bloodwell-vial dragonhide-belt moon-sickle rhythm-makers-drum wand-of-the-war-mage".split():
        i["name"]+=" +"+str(tier)
    body=" ".join(x for x in i["body"] if isinstance(x,str))
    pool=re.search(r"(\d+) charges\b",body)
    i["spells"]=[]
    for token in filter(None,spells.get(key,"").split("|")):
        cost=-1 if token.startswith("*") else int(token[0]) if token[0].isdigit() else 1
        i["spells"].append(dict(name=token.lstrip("*0123456789"),cost=cost))
    i["charges"]=int(pool[1]) if pool and key!="figurine-of-wondrous-power" else int(i["type"] in ["Potion","Scroll"] or key=="spellwrought-tattoo" or any(s["cost"]>0 for s in i["spells"]))
    if not i["charges"] and not i["spells"] and re.search(r"can't (?:use|be used|do so|invoke|do this)[^.]*?(?:dawn|rest)",body,re.I):
        i["charges"]=1
    if key in ["bead-of-nourishment","bead-of-refreshment","hat-of-wizardry","amulet-of-the-drunkard"]:i["charges"]=1
    if key=="bag-of-bounty": i["charges"]=3
    if key=="spell-gem": i["charges"]=1
    data=json.dumps(i,ensure_ascii=False,separators=(",",":")).replace("'","''")
    sql.append(f"INSERT INTO magic_item VALUES ('{i['id']}','{data}');")
Path("database/content/migrations/0021_magic_items_2014.sql").write_text("\n".join(sql)+"\n",encoding="utf8")
