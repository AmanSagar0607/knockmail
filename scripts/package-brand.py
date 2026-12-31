from pathlib import Path
import hashlib,json,zipfile
root=Path('.')
files=[]
for directory in ['packages/brand','packages/icons']:
 files.extend(p for p in Path(directory).rglob('*') if p.is_file() and p.name!='inventory.json' and p.suffix!='.zip')
inventory=[{'path':p.as_posix(),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in sorted(files)]
Path('packages/brand/inventory.json').write_text(json.dumps(inventory,indent=2)+'\n',encoding='utf-8')
files.append(Path('packages/brand/inventory.json'))
files.extend(Path(p) for p in ['LICENSE','DESIGN.md','docs/design/BRAND.md','docs/design/PEOPLE_SEARCH_UI.md','docs/design/BRAND_VALIDATION.md','scripts/build-brand.mjs','scripts/build-knock-icons.mjs','scripts/brand-delivery.mjs','scripts/package-brand.py','scripts/validate-brand.py'])
files.extend(p for p in Path('design').rglob('*') if p.is_file() and p.suffix in ['.svg','.png','.md'])
archive=Path('public/brand/knockmail-brand-kit.zip');archive.parent.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED) as bundle:
 for p in files:
  if not p.is_file():continue
  assert p.suffix not in ['.sqlite','.db','.pem'] and not p.name.startswith('.env')
  bundle.write(p,p.as_posix())
 bundle.writestr('BRAND-KIT-README.txt','KnockMail brand delivery. Open packages/brand/review.html for the self-contained catalogue. This is an asset kit,not the complete runnable application. See docs/design/BRAND.md for scope,status andlimits. Source generators require the full KnockMail repository. No secrets,session storage or contact-search records are included.')
print('Created',archive,'with',len(files),'reviewed files;',archive.stat().st_size,'bytes')
