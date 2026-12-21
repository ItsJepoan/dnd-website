"""Merge linked 2014 DOCX supplements. Arguments: cached pages folder, DOCX path(s)."""
from pathlib import Path
import json
import re
import sys
from zipfile import ZipFile
from lxml import etree, html
from monster_ids import update_ids


def clean(value):
    return ' '.join(value.split())


def text(node):
    return clean(node.text_content())


def parse(path):
    page = html.fromstring(path.read_bytes().decode('utf8'))
    name = text(page.xpath('//h1')[0])
    red = page.xpath('//div[@class="red"]')[0]
    kind = text(page.xpath('//div[@class="type"]')[0])
    scores = []
    for node in red.xpath('./div[@class="carac"]'):
        ability = text(node.find('strong'))
        value = text(node)[len(ability):].strip()
        score, _, mod = value.partition('(')
        scores.append([ability, score.strip(), '('+mod if mod else ''])
    assert len(scores) == 6, name
    facts = []
    for node in red:
        if node.tag == 'strong':
            facts.append([text(node), node.tail or ''])
        elif facts and node.tag not in ('div', 'br'):
            facts[-1][1] += node.text_content() + (node.tail or '')
    facts = [[k,clean(v)] for k,v in facts]
    assert [k for k,v in facts[:3]] == ['Armor Class','Hit Points','Speed'], name
    groups = {'Traits': []}
    group = groups['Traits']
    abbreviated = not red.getparent().xpath('./p/strong')
    for node in red.itersiblings():
        tail = node.tail or ''
        if node.get('class') == 'rub':
            group = groups.setdefault(text(node), [])
        elif node.tag == 'p':
            bold = node.find('strong')
            title = text(bold).rstrip('.') if bold is not None and text(node).startswith(text(bold)) else ''
            group.append([title,text(node)[len(title):].lstrip('. ')])
        elif not abbreviated and group:
            group[-1][1] += '\n' if node.tag == 'br' else node.text_content()
        if abbreviated and clean(tail):
            group.append([clean(tail).rstrip('.'),'Only the name is listed in this source.'])
        elif group and tail:
            group[-1][1] += ('\n' if node.tag == 'p' else '') + tail
    for entries in groups.values():
        for entry in entries:
            entry[1] = '\n'.join(clean(t) for t in entry[1].splitlines() if clean(t))
    desc = page.xpath('//div[@class="description"]')
    if desc and text(desc[0]):
        groups['Description'] = [['',text(desc[0])]]
    imgs = page.xpath('//div[@class="col2"]//img/@src')
    image = 'supplements/'+Path(imgs[0]).name if imgs else ''
    if image:
        if not (Path('public/bestiary') / image).exists():
            image = str(Path(image).with_suffix('.webp').as_posix())
        assert (Path('public/bestiary') / image).exists(), image
    fr = page.xpath('//div[contains(@class,"trad ")]')
    cr = dict(facts)['Challenge'].split()[0]
    return dict(id='2014-'+path.name,name=name,kind=kind,image=image,scores=scores,
                facts=facts,cr='None' if cr=='-' else cr,groups=groups,
                source=text(page.xpath('//div[@class="source"]')[0]),
                french=text(fr[0]) if fr else '',supplement=True)


def supplement(folder, filename):
    with ZipFile(filename) as doc:
        rels = {r.get('Id'):r.get('Target') for r in etree.fromstring(doc.read('word/_rels/document.xml.rels'))}
        root = etree.fromstring(doc.read('word/document.xml'))
    for row in root.iter('{*}tr'):
        link = row.find('.//{*}hyperlink')
        if link is None:
            continue
        url = rels.get(link.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'),'')
        match = re.fullmatch(r'https://www\.aidedd\.org/dnd/monstres\.php\?vo=([a-z0-9-]+)',url)
        if not match:
            continue
        path = folder / match[1]
        if not path.exists():
            print('Unavailable',url)
            continue
        monster = parse(path)
        cells = [''.join(t.itertext()) for t in row.iter('{*}tc')][-11:]
        for i,k in [(5,'Armor Class'),(6,'Hit Points'),(2,'Challenge')]:
            value = dict(monster['facts'])[k].split()[0]
            if k == 'Hit Points' and cells[i] == '0' and value == 'half':
                continue  # Avatar of Death scales with its summoner.
            assert cells[i] == value, (monster['name'],k,cells[i],value)
        yield monster


output = Path('src/monsters2014.json')
catalogue = {m['id']:m for m in json.loads(output.read_text(encoding='utf8'))}
for filename in sys.argv[2:]:
    for monster in supplement(Path(sys.argv[1]),filename):
        key = monster['id']
        assert key not in catalogue or catalogue[key].get('supplement'), key
        catalogue[key] = monster
records = sorted(catalogue.values(),key=lambda m:m['name'])
print(len(records))
output.write_text(json.dumps(records,ensure_ascii=False,indent=1)+'\n',encoding='utf8')
update_ids()
