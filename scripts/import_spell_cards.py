"""Build the spell-card migration from pre-migration article JSON, cached pages and the two DOCX files."""
import json,re,sys
from pathlib import Path
from zipfile import ZipFile
from lxml import etree,html
from collections import Counter

def key(n):
    return re.sub('[^a-z0-9]','',n.lower())

def clean(s):
    return ' '.join(s.split())

def sql(s):
    return "'"+s.replace("'","''")+"'"

def description(node):
    blocks,tables=[],{}
    line=node.text or ''
    def flush():
        nonlocal line
        value=clean(line)
        line=''
        if not value:return
        match=re.match(r'(At Higher Levels|Using a Higher-Level Spell Slot|Cantrip Upgrade)[.:]\s*(.+)',value,re.I)
        blocks.append(list(match.groups()) if match else ['Effect',value])
    for child in node:
        if child.tag in ('br','table','p','ul','ol'):flush()
        if child.tag=='table':
            tables[len(blocks)]=[[clean(c.text_content()) for c in tr.xpath('./th|./td')] for tr in child.xpath('.//tr')]
            blocks.append(['Table',''])
        elif child.tag in ('ol','ul'):
            for li in child.xpath('./li'):blocks.append(['Effect','• '+clean(li.text_content())])
        else:line+=child.text_content()
        line+=child.tail or ''
    flush()
    return blocks,tables

existing={(m['edition'],key(m['name'])):m for m in json.loads(Path(sys.argv[1]).read_text(encoding='utf8'))}
stat=Counter()
lines=["INSERT INTO reference_source(code,title,url) VALUES('UA24','Unearthed Arcana','https://www.dndbeyond.com/sources');"]
for year,doc in zip([2014,2024],sys.argv[3:],strict=True):
    with ZipFile(doc) as z:
        rels={r.get('Id'):r.get('Target') for r in etree.fromstring(z.read('word/_rels/document.xml.rels'))}
        root=etree.fromstring(z.read('word/document.xml'))
    for node in root.iter('{*}hyperlink'):
        url=rels.get(node.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'),'')
        prefix='https://www.aidedd.org/'+('dnd/sorts.php?vo=' if year==2014 else 'spell/')
        slug=url.removeprefix(prefix)
        if not re.fullmatch('[a-z0-9-]+',slug):continue
        page=html.fromstring((Path(sys.argv[2])/('spells'+str(year)[2:])/slug).read_bytes().decode('utf8'))
        def get(c):
            return clean(' '.join(t.text_content() for t in page.xpath('//div[@class="'+c+'"]')))
        name=clean(page.xpath('//h1')[0].text_content())
        assert key(name)==key(''.join(node.itertext())),(name,slug)
        old=existing.get((year,key(name)))
        d=json.loads(old['detail']) if old else {'facts':{},'srd':False,'blocks':[]}
        f=d['facts']
        school=get('ecole')
        match=re.search(r'level (\d)\s*-?\s*(\w+)',school,re.I)
        assert match,(name,school)
        level,schoolname=match.groups()
        classes=[clean(n.text_content()) for n in page.xpath('//div[@class="classe"]')]
        if year==2024 and '(' in school:classes=school.split('(',1)[1].split(')')[0].split(', ')
        known=f.get('Classes','').split(', ')
        labels={c.strip() for c in ','.join(classes+known).split(',') if c.strip()}
        if 'Warlo' in labels:
            labels.remove('Warlo')
            labels.add('Warlock')
        if labels:f['Classes']=', '.join(sorted(labels))
        casting,rng,components,duration=[get(c).partition(':')[2].strip() for c in 'trcd']
        assert all([casting,rng,components,duration]),(name,casting,rng,components,duration)
        parts,_,material=components.partition(' (')
        f.update(Level=level,School=schoolname.title(),Casting=re.sub(r'^(Action|Bonus Action|Reaction)\b',lambda m:'1 '+m[1].lower(),casting).replace(' or Ritual',''),
                 Range=rng,Components=parts,Duration=re.sub(r'^Concentration,?\s*','',duration,flags=re.I),
                 Ritual='Yes' if 'ritual' in (school+casting).lower() else 'No',
                 Concentration='Yes' if 'concentration' in duration.lower() else 'No')
        if old:assert old['topic']==('Level '+level if level!='0' else 'Cantrips'),(name,old['topic'],level)
        nodes=page.xpath('//div[@class="description"]')
        blocks,tables=description(nodes[0]) if nodes else ([],{})
        if not blocks or (len(get('description'))<len(' '.join(b for h,b in d['blocks'] if h=='Effect'))*.65 and not tables):
            print('kept',year,name)
            assert old
            summary=old['summary']
        else:
            d['blocks']=blocks
            d['tables']=tables
            summary=next((v for h,v in blocks if v),'')
            assert summary,name
            if material:blocks.append(['Material',material.removesuffix(')')])
        d['spellCard']=True
        detail=sql(json.dumps(d,ensure_ascii=False,separators=(',',':')))
        if old:
            lines.append(f"UPDATE article SET summary={sql(summary)},detail={detail} WHERE id={sql(old['id'])};")
            stat[year,'matched']+=1
        else:
            assert get('source')=='Unearthed Arcana',(name,get('source'))
            spell_id=f'{year}-Spells-{slug}-ua'
            topic='Level '+level if level!='0' else 'Cantrips'
            lines.append(f"INSERT INTO article(id,edition,section,name,source,topic,summary,detail) VALUES({sql(spell_id)},{year},'Spells',{sql(name)},'UA24',{sql(topic)},{sql(summary)},{detail});")
            stat[year,'added']+=1
print(stat)
Path('database/content/migrations/0028_spell_cards.sql').write_text('\n'.join(lines)+'\n',encoding='utf8')
