"""Import the supplied 2014 Word catalogue. Run from repo root with the docx path."""
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile
from monster_ids import update_ids
from lxml import etree as ET

z = ZipFile(sys.argv[1])
rels = {r.get('Id'): r.get('Target') for r in ET.fromstring(z.read('word/_rels/document.xml.rels'))}
rows = []
for p in ET.fromstring(z.read('word/document.xml')).iter('{*}p'):
    text = ''.join('\n' if x.tag.endswith('}br') else x.text or '' for x in p.iter()
                   if x.tag.endswith(('}t', '}br'))).strip()
    images = [rels[b.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed')]
              for b in p.iter('{*}blip')]
    if text or images:
        rows.append((text, images, p.find('.//{*}b') is not None))

folder = Path('public/bestiary')
folder.mkdir(exist_ok=True)
starts = [i-2 for i, row in enumerate(rows) if row[0].startswith('Armor Class')]
records = {}
for start, end in zip(starts, starts[1:] + [len(rows)]):
    block = rows[start:end]
    texts = [t for t, _, _ in block if t]
    name, kind = texts[:2]
    key = '2014-' + re.sub('[^a-z0-9]+', '-', name.lower()).strip('-')
    images = [img for _, imgs, _ in block for img in imgs]
    assert len(images) <= 1, (name, images)
    image = ''
    if images:
        image = Path(images[0]).name
        (folder / image).write_bytes(z.read('word/' + images[0]))
    assert texts[-1].startswith('DnD') and texts[-3].startswith('Monster Manual'), (name, texts[-3:][0][:30])
    facts = (texts[2] + '\n' + texts[9]).splitlines()
    scores = [s.split() for s in texts[3:9]]
    assert all(len(s)==3 for s in scores), (name, scores)
    labels = r'Armor Class|Hit Points|Speed|Saving Throws|Skills|Damage Vulnerabilities|Damage Resistances|Damage Immunities|Condition Immunities|Senses|Languages|Challenge'
    info = []
    for line in facts:
        line = line.strip().replace('Ski lls', 'Skills')
        if line.startswith('Immunities '):
            line = 'Damage ' + line
        match = re.fullmatch('('+labels+r')\s+(.+)', line)
        assert match, (name, line[:70])
        info.append(match.groups())
    groups = {'Traits': []}
    group = groups['Traits']
    for t, _, bold in block[10:]:
        if t == texts[-3]:
            break
        if not t:
            continue
        if t.lower() in ('actions','legendary actions','reactions','bonus actions','lair actions','regional effects'):
            group = groups.setdefault(t, [])
        elif bold and '. ' in t:
            title, body = t.split('. ', 1)
            group.append([title, body])
        elif group and 'spellcasting' in group[-1][0].lower() and re.match(r'Cantrips|At will|\d|Red,|\*|It can innately', t):
            group[-1][1] += '\n' + t
        elif name in ('Monodrone','Duodrone','Tridrone','Quadrone','Pentadrone'):
            for line in t.splitlines():
                group.append([line.rstrip('.'), 'Only the name is provided in this source.'])
        else:
            group.append(['', t])
    record = dict(id=key, name=name, kind=kind, image=image, scores=scores, facts=info,
                  cr=dict(info)['Challenge'].split()[0], groups=groups, source=texts[-3], french=texts[-2])
    if key in records:
        assert records[key] == record, name
    records[key] = record

def write(path, data):
    Path(path).write_text(json.dumps(data, ensure_ascii=False, indent=1)+'\n', encoding='utf8')

output = Path('src/monsters2014.json')
if output.exists():
    for item in json.loads(output.read_text(encoding='utf8')):
        if item.get('supplement'):
            assert item['id'] not in records
            records[item['id']] = item
write(output, sorted(records.values(), key=lambda m: m['name']))
update_ids()
print(len(records), sum(bool(m['image']) for m in records.values()))
