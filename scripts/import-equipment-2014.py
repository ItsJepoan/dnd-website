"""Generate the content migration from the supplied 2014 gear document.
Usage: python scripts/import-equipment-2014.py path/to/Items2014.docx (python-docx)
Indices identify blocks in this specific document, including its repeated headings.
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path
from docx import Document
from docx.text.paragraph import Paragraph


def clean(text):
    return text.replace("\xa0", " ").strip()


blocks = []
for block in Document(sys.argv[1]).iter_inner_content():
    if isinstance(block, Paragraph):
        if block.text.strip():
            blocks.append(clean(block.text))
    else:
        blocks.append([[clean(cell.text) for cell in row.cells] for row in block.rows])
assert len(blocks) == 574 and blocks[0] == "Adventuring Gear" and blocks[506] == "Trebuchet"
records = {}
tables = set()
phb = blocks[53]
dmg = blocks[212].removeprefix("Source: ")
xge = blocks[261].removeprefix("Source: ")
eberron = blocks[132].removeprefix("Source: ")


def table(i):
    tables.add(i)
    return blocks[i]


def slug(name):
    return re.sub("[^a-z0-9]+", "-", name.lower().replace("'", "")).strip("-")


def add(name, group, stats=None, notes=(), source=phb, key=None, grid=None, guide=False):
    key = "2014:" + ("guide-" if guide else "") + slug(key or name)
    assert key not in records, (key, name)
    data = dict(edition=2014, category=category, group=group, source=source,
                stats=stats or {}, notes=list(notes), position=len(records))
    if grid:
        data["table"] = grid
    records[key] = (name, data, guide)


def guide(title, indices, source=phb, grid=None):
    add(title, "Reference", notes=[blocks[i] for i in indices], source=source,
        key=category+"-"+title, grid=grid, guide=True)


def named(cell):
    name, *notes = cell.splitlines()
    return name.rstrip("*"), [s.lstrip("* ") for s in notes if s.strip()]


def fields(headers, row):
    return dict(zip(headers[1:], row[1:], strict=True))


category = blocks[0]
for i, heading in [(15,13),(17,16),(19,18),(21,20),(24,22),(27,25),(30,28),(32,31),(36,34)]:
    group = blocks[heading] if i != 36 else "Setting Specific Adventuring Gear · Dragonlance"
    header, *rows = table(i)
    for row in rows:
        name, notes = named(row[0])
        if name == "Rope":
            for variant, price, weight in zip(notes[1:], row[1].splitlines(), row[2].splitlines(), strict=True):
                add("Rope, "+variant.lstrip("- "), group, {"Cost":price,"Weight":weight}, notes[:1])
            continue
        if i in (15,24,27,30):
            notes.append(blocks[i-1])
        add(name, group, fields(header,row), notes, blocks[35][8:] if i == 36 else phb)

category = blocks[37]
times = {r[0]:r[1:] for r in table(47)[1:]}
for i in [39,41,43,45]:
    header, *rows = table(i)
    group = blocks[i-1]
    for row in rows:
        stats = fields(header,row)
        stats["Don"], stats["Doff"] = times[group]
        add(row[0], group, stats)
guide("Armor proficiency and strength", [49,50], grid=table(47))

category = blocks[51]
guide("Choosing a trinket", [52])
for i in [54,58,62,66,70,72,74,76,78,80,85,89,93,97,101]:
    group = blocks[i-1].splitlines()[-1]
    source = group
    if 70 <= i <= 80:
        source = eberron
        group = "Eberron · "+group
    if i == 85:
        source = blocks[83]
    header, *rows = table(i)
    # Khyber has ten numbered outcomes despite the d8 label.
    die = "d10" if i == 76 else header[0]
    for roll, text in rows:
        add(text, group, {"Roll":die+" · "+roll}, source=source, key="trinket-"+group+"-"+roll)

category = blocks[102]
special = {s.split(". ")[0]:s for s in blocks[145:149]}
for i in [119,121,127,130,133]:
    source = blocks[i-1][8:] if i > 121 else phb
    for row in table(i):
        if len(set(row)) == 1:
            group = row[0] if i <= 121 else "Setting Specific Weapons · "+blocks[i-2]
            kind = row[0]
        elif row[0] == "Name":
            header = row
        else:
            name, notes = named(row[0])
            if name in special:
                notes.append(special[name])
            add(name, group, {"Type":kind, **fields(header,row)}, notes, source)
header, *rows = table(123)
for row in rows:
    add(row[0], header[0], fields(header,row))
guide("Weapon properties", [116,117,135], grid=table(136))
guide(blocks[137], range(138,141))
guide(blocks[141], [142])

category = blocks[149]
for i in [160,162,164]:
    header, *rows = table(i)
    kind = header[0]
    group = blocks[i-1]
    for row in rows:
        if row[0] == "Ammunition":
            kind = row[0]
            continue
        add(row[0], group, {"Type":kind, **fields(header,row)}, source=dmg, key=group+"-"+row[0])
guide("Firearm proficiency and properties", [158,166,168], dmg, table(169))

category = blocks[170]
for i in [175,176]:
    header, *rows = table(i)
    for row, indices in zip(rows, [[178],[180,181],[180,181]] if i == 175 else
                            [[183,184,185],[187,188],[187,189],[187]], strict=True):
        add(row[0],header[0]+"s",fields(header,row),[blocks[j] for j in indices],dmg)

category = blocks[190]
header, *rows = table(198)
for row in rows:
    add(row[0], "Coins", fields(header,row), [blocks[197]], key="coin-"+row[0])
for cost,goods in table(202)[1:]:
    for good in goods.replace("cinnamon or pepper,", "cinnamon or 1 lb. of pepper").split(" or "):
        add(good, "Trade Goods", {"Cost":cost})
guide("Trade goods", [200,201])
guide("Gemstones", [204], dmg)
for i in range(205,211):
    header, *rows = table(i)
    for name, description in rows:
        add(name, "Gemstones · "+header[0].split()[0]+" gp", {"Value":header[0].split()[0]+" gp"}, [description],dmg)

category = blocks[211]
poisons = {slug(blocks[i]):blocks[i+3] for i in range(518,574,4)}
header, *rows = table(224)
for row in rows:
    add(row[0], row[1], fields(header,row), [poisons.pop(slug(row[0]))],dmg)
assert not poisons
guide("Poison types", range(213,223), dmg)
guide(blocks[225], [226,227], dmg)
guide(blocks[228], [229,230], dmg)

category = blocks[231]
guide("Tool proficiency", [240,262,*range(263,268),*range(269,276)],phb+" · "+xge)
tool_info = {slug(blocks[i]):blocks[i+1] for i in range(242,260,2)}
details = {}
start = 276
for i in range(276,476):
    if isinstance(blocks[i],list):
        details[slug(blocks[start])] = (blocks[start+1:i],table(i))
        start = i+1
header, *rows = table(241)
for row in rows:
    if not row[1]:
        group = row[0]
        continue
    name = row[0]
    key = slug(name if group == "Miscellaneous" else group)
    extra = {"Gaming set":"gaming-kit","Musical instrument":"musical-instruments"}.get(group,slug(name))
    notes, grid = details[extra]
    add(name,group,fields(header,row),[tool_info[key],*notes],phb+" · "+xge,grid=grid)
notes, grid = details["land-and-water-vehicles"]
add("Land and Water Vehicles","Vehicles",notes=notes,source=xge,grid=grid)

category = blocks[476]
guide("Siege equipment", [478], dmg)
# The two index tables point to the full stat blocks. The Trebuchet repeats
# the preceding Siege Tower table caption, so use the section heading.
index = [slug(r[0]) for i in (479,483) for r in table(i)[1:]]
starts = [484,487,491,495,499,503,506,510,513,518]
for start, stop in zip(starts, starts[1:]):
    name = blocks[start]
    assert slug(name) == index.pop(0)
    stats = {}
    notes = []
    for (line,) in table(start+1)[1:]:
        if ":" in line and len(line.split(":")[0])<24 and "." not in line.split(":")[0]:
            key,value = line.split(":",1)
            stats[key] = value.strip()
        else:
            notes.append(line)
    add(name, "Dragonlance" if start>=510 else "Siege Equipment", stats,
        notes+blocks[start+2:stop], blocks[482][8:] if start>=510 else dmg)
assert not index and tables == {i for i,b in enumerate(blocks) if isinstance(b,list)}


def quote(value):
    return "'"+value.replace("'","''")+"'"


output = Path("database/content/migrations/0020_equipment_2014.sql")
with output.open("w",encoding="utf-8",newline="\n") as out:
    out.write("-- Generated by scripts/import-equipment-2014.py. Stable edition-qualified IDs preserve references.\n")
    for key,(name,data,guide_row) in records.items():
        kind = "Equipment guide" if guide_row else "Equipment"
        values = [key,kind,name,data["group"],json.dumps(data,ensure_ascii=False,separators=(",",":"))]
        out.write("INSERT INTO entry(id,kind,name,summary,data) VALUES("+",".join(map(quote,values))+") "
                  "ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,name=excluded.name,summary=excluded.summary,data=excluded.data;\n")
print(Counter(d["category"] for n,d,g in records.values() if not g))
print(len(records),"records,",len(tables),"tables")
