"""Parse cached AideDD pages from the supplied 2024 DOCX links. Requires lxml."""
import json,re,sys
from pathlib import Path
from lxml import html, etree
from zipfile import ZipFile
from monster_ids import update_ids

def clean(value):
    return " ".join(value.split()).replace("–","-").replace("−","-")

def text(e):
    return clean(e.text_content())

def parse(path,name):
    page=html.fromstring(path.read_bytes().decode('utf8'))
    assert text(page.xpath('//h1')[0]).lower()==name.lower(),text(page.xpath('//h1')[0])
    red=page.xpath('//div[@class="red"]')[0]
    kind=text(red.find('div[@class="type"]'))
    init=red.find('div[@class="init"]')
    stats=[text(x) for x in red.xpath('./div[starts-with(@class,"car") and @class!="car"]')]
    assert len(stats)==24,stats[:4]
    scores=[[a.upper(),s,'('+m+')',v] for a,s,m,v in zip(*[iter(stats)]*4)]
    facts=[]
    for node in red:
        if node.tag=='strong':
            label=text(node)
            facts.append([{'AC':'Armor Class','HP':'Hit Points','CR':'Challenge'}.get(label,label),node.tail or ''])
        elif facts and node.tag not in ('div','br'):
            facts[-1][1]+=node.text_content()+(node.tail or '')
    facts=[[k,clean(v)] for k,v in facts]
    assert [k for k,v in facts[:3]]==['Armor Class','Hit Points','Speed'],facts[:3]
    if name=='Flesh Golem' and not facts[2][1]:
        # https://www.dndbeyond.com/monsters/5194997-flesh-golem
        facts[2][1]='30 ft.'
    if init is not None:
        facts.insert(3,['Initiative',text(init).removeprefix('Initiative').strip()])
    for e in page.xpath('//div[@class="habitat"]'):
        k,_,v=text(e).partition(':')
        facts.append([k,v.strip()])
    groups={}
    group=[]
    abbreviated=not red.getparent().xpath('./p/strong')
    for e in red.itersiblings():
        if e.tag=='h2':
            group=groups.setdefault(text(e),[])
        elif abbreviated:
            if text(e):
                group.append(['',text(e)])
        elif e.tag=='p' and e.find('strong') is not None and text(e).startswith(text(e.find('strong'))):
            title=text(e.find('strong')).rstrip('.')
            group.append([title,text(e)[len(title):].lstrip('. ')+'\n'+(e.tail or '')])
        elif e.get('class')=='legend' or not group:
            group.append(['',text(e)])
        else:
            group[-1][1]+=('\n' if e.tag in ('br','p','ul') else '')+e.text_content()+(e.tail or '')
        if abbreviated and clean(e.tail or ''):
            group.append([clean(e.tail).rstrip('.'),'Only the name is listed in this source.'])
    for entries in groups.values():
        for entry in entries:
            entry[1]='\n'.join(clean(t) for t in entry[1].splitlines() if clean(t))
    desc=page.xpath('//div[@class="description"]')
    if desc and text(desc[0]):
        groups['Description']=[['',text(desc[0])]]
    img=page.xpath('//div[@class="picture"]/img/@src')
    fr=page.xpath('//div[contains(@class,"trad ")]')
    return dict(id='2024-'+path.name,name=name,kind=kind,scores=scores,facts=facts,
                groups=groups,image='2024/'+Path(img[0]).name if img else '',cr=dict(facts)['Challenge'].split()[0],
                source=text(page.xpath('//div[@class="source"]')[0]),french=text(fr[0]).split(' [')[0] if fr else '')

def read_document(folder,filename):
    with ZipFile(filename) as doc:
        rels={r.get('Id'):r.get('Target') for r in etree.fromstring(doc.read('word/_rels/document.xml.rels'))}
        root=etree.fromstring(doc.read('word/document.xml'))
    links={}
    for node in root.iter('{*}hyperlink'):
        url=rels[node.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id')]
        assert re.fullmatch(r'https://www\.aidedd\.org/monster/[a-z0-9-]+',url)
        links[''.join(node.itertext())]=url
    entries={name:parse(folder/Path(url).name,name) for name,url in links.items()}
    for row in root.iter('{*}tr'):
        cells=[''.join(t.itertext()) for t in row.iter('{*}tc')][-12:]
        if cells[0]=='Monster':continue
        m=entries[cells[0]]
        for i,k in [(6,'Armor Class'),(7,'Hit Points'),(3,'Challenge')]:
            assert dict(m['facts'])[k].split()[0]==cells[i], (m['name'],k)
    return entries.values()

folder=Path(sys.argv[1])
output=Path('src/monsters2024.json')
existing=json.loads(output.read_text(encoding='utf8')) if output.exists() else []
catalogue={m['id']:m for m in existing}
for filename in sys.argv[2:]:
    for monster in read_document(folder,filename):
        catalogue[monster['id']]=monster
records=sorted(catalogue.values(),key=lambda m:m['name'])
print(len(records),[m['name'] for m in records if 'Only the name' in str(m['groups'])])
output.write_text(json.dumps(records,ensure_ascii=False,indent=1)+'\n',encoding='utf8')
update_ids()
