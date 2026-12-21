"""Import feats from the two Word indexes and locally cached linked pages.

Arguments: prior article JSON, cache directory (f14 and f24), 2014 DOCX, 2024 DOCX.
"""
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile
from lxml import etree, html


def key(name):
    value = re.sub('[^a-z0-9]', '', name.lower())
    return {'dwarffortitude':'dwarvenfortitude', 'spellresistent':'spellresistant'}.get(value, value)


def quote(value):
    return "'" + value.replace("'", "''") + "'"


def paragraphs(element):
    lines = []
    def visit(node):
        if node.tag in ('br', 'li', 'p', 'ul', 'ol'):
            lines.append('\n')
        if node.tag == 'li':
            lines.append('• ')
        if node.tag == 'table':
            lines.append('\n#TABLE#\n')
        else:
            lines.append(node.text or '')
            for child in node:
                visit(child)
        if node.tag in ('li', 'p', 'ul', 'ol'):
            lines.append('\n')
        lines.append(node.tail or '')
    visit(element)
    return [' '.join(line.split()) for line in ''.join(lines).splitlines() if line.strip()]


def read_index(filename, year):
    with ZipFile(filename) as doc:
        rels = {r.get('Id'):r.get('Target') for r in etree.fromstring(doc.read('word/_rels/document.xml.rels'))}
        root = etree.fromstring(doc.read('word/document.xml'))
    for row in root.iter('{*}tr'):
        node = row.find('.//{*}hyperlink')
        if node is None:
            continue
        url = rels[node.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id')]
        slug = re.split('[=/]',url)[-1]
        assert re.fullmatch('[a-z0-9-]+', slug)
        path = Path(sys.argv[2]) / ('f'+str(year)[2:]) / slug
        page = html.fromstring(path.read_bytes().decode('utf8'))
        cells = [''.join(c.itertext()).strip() for c in row.iter('{*}tc')]
        assert key(page.xpath('//h1')[0].text_content()) == key(cells[1])
        yield cells, slug, page


articles = json.loads(Path(sys.argv[1]).read_text(encoding='utf8'))
existing = {(m['edition'],key(m['name'])):m for m in articles}
statements = [
    "UPDATE article SET detail=json_remove(json_set(detail,'$.spellCard',json('true')),'$.spellUrl') WHERE section='Spells' AND json_type(detail,'$.spellUrl') IS NOT NULL;",
    "UPDATE reference_source SET url='https://www.dndbeyond.com/sources' WHERE code='UA24';"
]
for year, filename in zip([2014,2024],sys.argv[3:],strict=True):
    for cells, slug, page in read_index(filename, year):
        name = cells[1]
        old = existing.get((year,key(name)))
        topic = cells[4].removesuffix(' Feat').capitalize() if year==2024 else 'Feats'
        if old:
            assert topic == old['topic'],name
            detail = json.loads(old['detail'])
            summary = old['summary']
        else:
            assert year==2024 and page.xpath('//div[@class="source"]')[0].text_content().strip()=='Unearthed Arcana'
            detail = {'facts':{'Category':topic},'blocks':[],'srd':False}
            summary = ''
            if topic=='Epic boon':
                detail['facts'].update({'Ability options':'STR, DEX, CON, INT, WIS, CHA','Prerequisite tags':'Level 19+'})
        facts = detail['facts']
        prerequisite = cells[3 if year==2014 else 5]
        if prerequisite not in ('','-'):
            facts['Prerequisite'] = prerequisite
            if prerequisite == 'Level 4+, Spellcasting or Pact Magic Feature':
                facts['Prerequisite tags'] = 'Level 4+ · Spellcasting'
        if year==2024 and cells[-1]=='Repeatable':
            facts['Repeatable']='Yes'
        if year==2014 and name=='Elemental Adept':
            facts['Repeatable']='Yes'
        nodes = page.xpath('//div[@class="description"]')
        brief = bool(page.xpath('//p[@class="resume"]'))
        detail['featCard'] = True
        if nodes and (not brief or not any(h=='Benefits' for h,b in detail['blocks'])):
            lines = paragraphs(nodes[0])
            tables = iter(nodes[0].xpath('.//table'))
            detail['blocks'] = []
            detail.pop('tables',None)
            body = []
            def flush():
                if body:
                    detail['blocks'].append(['Benefit overview' if brief else 'Benefits','\n'.join(body)])
                    body.clear()
            for line in lines:
                if line=='#TABLE#':
                    flush()
                    grid = [[' '.join(c.text_content().split()) for c in tr.xpath('./th|./td')] for tr in next(tables).xpath('.//tr')]
                    detail.setdefault('tables',{})[len(detail['blocks'])] = grid
                    detail['blocks'].append(['Options','\n'.join(' · '.join(r) for r in grid)])
                else:
                    body.append(line)
            flush()
            if not summary or summary.startswith('Includes '):
                summary = next(line for line in lines if line!='#TABLE#' and not line.endswith(':') and 'following benefits' not in line and not line.startswith('Ability Score Increase.'))
        assert summary and detail['blocks'],name
        encoded = quote(json.dumps(detail,ensure_ascii=False,separators=(',',':')))
        if old:
            statements.append(f"UPDATE article SET summary={quote(summary)}, detail={encoded} WHERE id={quote(old['id'])} AND edition={year};")
        else:
            statements.append(f"INSERT INTO article(id,edition,section,name,source,topic,summary,detail) VALUES('2024-Feats-{slug}-ua',2024,'Feats',{quote(name)},'UA24',{quote(topic)},{quote(summary)},{encoded});")
Path('database/content/migrations/0029_feat_cards.sql').write_text('\n'.join(statements)+'\n',encoding='utf8')
