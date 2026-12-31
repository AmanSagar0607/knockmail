from pathlib import Path
import json,xml.etree.ElementTree as ET,zipfile,struct
from PIL import Image
SVG='{http://www.w3.org/2000/svg}'
files=list(Path('packages/brand').rglob('*.svg'))+list(Path('packages/icons').rglob('*.svg'))
for p in files:
 text=p.read_text(encoding='utf-8');tree=ET.fromstring(text)
 assert tree.tag==SVG+'svg',p
 assert '<image' not in text and '<script' not in text and 'foreignObject' not in text,p
 ids=[e.attrib['id'] for e in tree.iter() if 'id' in e.attrib];assert len(ids)==len(set(ids)),str(p)+' duplicate IDs'
 for e in tree.iter():
  for k,v in e.attrib.items():
   if k.endswith('href'):assert v.startswith('#'),p
manifest=json.loads(Path('packages/brand/manifest.json').read_text())
assert len(manifest['characters'])==6 and len(manifest['states'])==17
for c in manifest['characters']:
 for state in manifest['states']:assert Path('packages/brand/characters',c['id'],'svg',state+'.svg').is_file()
 for name,size in [('idle-4096.png',4096),('idle-2048.webp',2048)]:
  with Image.open(Path('packages/brand/characters',c['id'],'raster',name)) as im:
   assert im.size==(size,size);assert im.convert('RGBA').getchannel('A').getextrema()==(0,255)
with Image.open('packages/brand/icons/application/icon.ico') as im:assert (16,16) in im.ico.sizes()
with Image.open('packages/brand/icons/application/icon.icns') as im:assert im.format=='ICNS'
for p in Path('packages').rglob('*.json'):json.loads(p.read_text(encoding='utf-8'))
def luminance(color):
 channels=[int(color[i:i+2],16)/255 for i in (1,3,5)]
 values=[c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in channels]
 return sum(a*b for a,b in zip(values,[.2126,.7152,.0722]))
def ratio(a,b):
 x,y=sorted([luminance(a),luminance(b)]);return(y+.05)/(x+.05)
ui=json.loads(Path('packages/brand/tokens/interface.json').read_text(encoding='utf-8'))
pairs=[]
for theme in ['light','dark']:
 t=ui[theme]
 for label,fg,bg,minimum in [('text','foreground','background',4.5),('muted','mutedForeground','card',4.5),('action','primaryForeground','primary',4.5),('input on canvas','input','background',3),('input on card','input','card',3),('focus on canvas','ring','background',3),('focus on card','ring','card',3)]:
  pairs.append((theme+' '+label,t[fg],t[bg],minimum))

report=[]
for label,fg,bg,minimum in pairs:
 value=ratio(fg,bg);assert value>=minimum,(label,value);report.append({'pair':label,'ratio':round(value,2),'minimum':minimum})
archive=Path('public/brand/knockmail-brand-kit.zip')
if archive.exists():
 with zipfile.ZipFile(archive) as z:
  assert z.testzip() is None
  assert not any(n.endswith(('.sqlite','.db','.pem')) or '/.env' in n or n.startswith('data/') for n in z.namelist())
result={'svgFilesChecked':len(files),'characters':6,'statesPerCharacter':17,'contrast':report,'limitations':['Physical devices,formal screen-reader audit andhuman final art approval pending','Pose sheets are draft vector silhouette studies,not plush manufacturing turnarounds']}
Path('packages/brand/validation.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8');print(json.dumps(result))
