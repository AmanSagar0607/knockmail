import { mkdir, writeFile, copyFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
const require = createRequire(import.meta.url);
const sharp = require(require.resolve('sharp', { paths: [dirname(require.resolve('next/package.json'))] }));
const root = 'packages/brand';
const colors = { ink: '#24231F', canvas: '#F7F3EB', vermilion: '#D84630', mustard: '#E8B533', cobalt: '#2858B8', forest: '#286344', plum: '#784497', ivory: '#E9DFCB', action: '#AD3829' };
const states = ['idle','thinking','working','analyzing','searching','loading','processing','confused','happy','surprised','rendering','waiting','success','warning','error','sleeping','celebrating'];
const characters = [
  { id:'find', name:'Pip', role:'Published contacts', color:colors.vermilion, body:'M64 70H192Q224 70 224 102V174Q224 206 192 206H64Q32 206 32 174V102Q32 70 64 70Z', detail:'M43 85L128 149L213 85M43 190L91 145M213 190L165 145' },
  { id:'scout', name:'Dot', role:'Company discovery', color:colors.mustard, body:'M110 40Q128 25 146 40L215 103Q234 122 215 142L146 211Q128 229 110 211L41 142Q22 122 41 103Z', detail:'M73 96L111 69M181 161L146 195' },
  { id:'trace', name:'Loop', role:'Source evidence', color:colors.cobalt, body:'M68 37H190Q208 37 208 55V207L186 197L164 211L142 197L120 211L98 197L76 211L54 197V56Q54 37 68 37Z', detail:'M78 65H182M78 81H151M79 179H180' },
  { id:'check', name:'Rue', role:'Mail-routing checks', color:colors.forest, body:'M178 168L221 208Q231 219 220 231Q210 241 199 230L158 186A79 79 0 1 1 178 168Z', detail:'M79 66Q128 35 171 73' },
  { id:'queue', name:'Flo', role:'Saved background jobs', color:colors.plum, body:'M65 69H194Q217 69 217 92V191Q217 214 194 214H65Q42 214 42 191V92Q42 69 65 69Z', detail:'M78 89H181M78 190H181' },
  { id:'guide', name:'Milo', role:'A thoughtful introduction', color:colors.ivory, body:'M59 103Q59 37 125 37H133Q199 37 199 103V200Q199 218 181 218H77Q59 218 59 200Z', detail:'M89 77H168M89 86H168' },
];
async function save(path, text) { await mkdir(dirname(path),{recursive:true}); await writeFile(path,text); }
const svg = (body, viewBox='0 0 256 256', title='') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" fill="none">${title?`<title>${title}</title>`:''}${body}</svg>`;
function character(c, state='idle', mode='light') {
  const fill = mode==='mono'?colors.ink:c.color;
  const seam = mode==='mono'?'#F7F3EB':'#FFF8E7';
  const sleeping = state==='sleeping';
  const dx = ['thinking','analyzing'].includes(state)?4:state==='waiting'?-4:0;
  const dy = state==='thinking'?-4:['working','rendering'].includes(state)?4:0;
  const smile = ['success','celebrating','happy'].includes(state)?'M112 164Q128 186 145 163':state==='error'?'M115 177Q128 164 142 177':state==='warning'?'M118 173Q128 165 138 173':state==='surprised'?'M124 167Q116 176 128 180Q140 176 132 167Z':state==='confused'?'M117 176L139 170':state==='rendering'?'M122 173H136':'M118 170Q128 177 139 170';
  const back = c.id==='queue'?`<g id="back-layers" stroke="${colors.ink}" stroke-width="3"><rect x="57" y="38" width="150" height="148" rx="23" fill="${colors.ivory}" transform="rotate(7 132 112)"/><rect x="48" y="51" width="157" height="148" rx="23" fill="${fill}"/></g>`:'';
  const accessory = c.id==='scout'?'<g id="glasses" stroke="#24231F" stroke-width="4"><circle cx="105" cy="126" r="24"/><circle cx="151" cy="126" r="24"/><path d="M129 125H127"/></g>':c.id==='guide'?'<g id="bow-tie" fill="#24231F"><path d="M108 193L128 202L108 212ZM148 193L128 202L148 212Z"/><circle cx="128" cy="202" r="5"/></g>':c.id==='check'?'<path id="lens-rim" d="M65 91A64 64 0 0 1 183 91" stroke="#F7F3EB" stroke-opacity=".4" stroke-width="5" stroke-linecap="round"/>':'';
  const party = state==='celebrating'?'<g id="celebration" fill="#E8B533"><path d="M24 32L29 44L42 47L30 53L27 66L21 54L8 51L20 45Z"/><path d="M221 35L225 44L236 47L226 52L223 63L218 53L207 49L217 44Z"/></g>':'';
  return svg(`${state==='idle'?'<style>@keyframes soft-blink{0%,46%,49%,100%{transform:scaleY(1)}47.5%{transform:scaleY(.12)}}#eyes{transform-box:fill-box;transform-origin:center;animation:soft-blink 8s ease-in-out infinite}@media(prefers-reduced-motion:reduce){#eyes{animation:none}}</style>':''}<defs><pattern id="felt" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M1 2L3 3M6 6L8 5" stroke="#FFF8E7" stroke-width=".7" opacity=".17"/><circle cx="4" cy="8" r=".55" fill="#24231F" opacity=".13"/></pattern><clipPath id="body-clip"><path d="${c.body}"/></clipPath></defs><g id="character" data-state="${state}">${back}<g id="body"><path d="${c.body}" fill="${fill}" stroke="${colors.ink}" stroke-width="3.5" stroke-linejoin="round"/><g clip-path="url(#body-clip)"><path d="${c.body}" fill="url(#felt)"/><path d="${c.body}" stroke="${seam}" stroke-opacity=".2" stroke-width="17"/></g></g><g id="seams" stroke="${seam}" stroke-width="1.7" stroke-opacity=".65" stroke-dasharray="3 5" stroke-linecap="round"><path d="${c.body}" transform="translate(128 128) scale(.9) translate(-128 -128)"/></g><path id="folds" d="${c.detail}" stroke="${mode==='mono'?seam:colors.ink}" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/><g id="eyes">${sleeping?'<g id="eyelids" stroke="#24231F" stroke-width="4" stroke-linecap="round"><path d="M94 129Q105 137 116 129M140 129Q151 137 162 129"/></g>':`<g id="eye-whites" fill="#FFFDF7" stroke="#24231F" stroke-width="2.5"><ellipse cx="105" cy="126" rx="15" ry="20"/><ellipse cx="151" cy="126" rx="15" ry="20"/></g><g id="pupils" fill="#24231F" transform="translate(${dx} ${dy})"><ellipse cx="108" cy="129" rx="7" ry="10"/><ellipse cx="148" cy="129" rx="7" ry="10"/><g fill="#FFFDF7"><circle cx="110" cy="125" r="2"/><circle cx="150" cy="125" r="2"/></g></g><g id="eyelids"/>`}</g><path id="mouth" d="${smile}" stroke="#24231F" stroke-width="3.5" stroke-linecap="round"/>${accessory}${party}${state==='error'?'<g id="brows" stroke="#24231F" stroke-width="3" stroke-linecap="round"><path d="M93 98L115 103M140 103L162 98"/></g>':''}</g>`,undefined,`${c.name} — ${c.role}, ${state}`);
}
const markPath='M9 8H24V29L43 8H62L38 33L63 56H42L24 38V56H9Q3 56 3 50V14Q3 8 9 8Z';
const mark=(color=colors.ink,embroidered=false)=>`<g id="symbol" fill="${color}"><path id="symbol-body" d="${markPath}"/>${embroidered?'<path d="M14 13V51M47 13L29 33L47 51" fill="none" stroke="#F7F3EB" stroke-width="1.5" stroke-dasharray="2 3"/>':''}</g>`;
const glyphs={k:['M5 4V42M28 15L7 30M16 25L30 42',34],n:['M5 17V42M5 27Q5 15 17 15Q29 15 29 27V42',35],o:['M30 28Q30 14 17 14Q4 14 4 28Q4 42 17 42Q30 42 30 28Z',35],c:['M29 18Q24 14 17 14Q4 14 4 28Q4 42 17 42Q24 42 29 38',34],m:['M4 42V16M4 25Q5 14 14 14Q24 14 24 26V42M24 25Q25 14 34 14Q44 14 44 26V42',50],a:['M30 16V42M30 28Q30 14 17 14Q4 14 4 28Q4 42 17 42Q30 42 30 28Z',36],i:['M8 18V42M8 5V6',18],l:['M7 4V34Q7 42 16 42',23]};
function wordmark(color=colors.ink) { let x=0;let out='';for(const letter of 'knockmail'){const [d,w]=glyphs[letter];out+=`<path d="${d}" transform="translate(${x} 0)"/>`;x+=w;}return `<g id="wordmark" stroke="${color}" stroke-width="6.7" stroke-linecap="round" stroke-linejoin="round">${out}</g>`; }
await save(`${root}/tokens/colors.json`,JSON.stringify(colors,null,2)+'\n');
await save(`${root}/tokens/typography.json`,JSON.stringify({family:'Geist',display:{weight:550,tracking:'-.055em'},body:{size:16,lineHeight:1.65},wordmark:'Original outlined geometric paths'},null,2));
await save(`${root}/tokens/motion.json`,JSON.stringify({quickMs:150,standardMs:220,blinkSeconds:8,reducedMotion:'Disable nonessential animation'},null,2));
for(const c of characters) {
  for(const state of states) {
    const asset=character(c,state);await save(`${root}/characters/${c.id}/masters/${state}.svg`,asset);await save(`${root}/characters/${c.id}/svg/${state}.svg`,asset);
  }
  for(const mode of ['dark','mono'])await save(`${root}/characters/${c.id}/svg/idle-${mode}.svg`,character(c,'idle',mode));
  const idle=Buffer.from(character(c));
  await mkdir(`${root}/characters/${c.id}/raster`,{recursive:true});
  await sharp(idle).resize(4096,4096).png({palette:true}).toFile(`${root}/characters/${c.id}/raster/idle-4096.png`);
  await sharp(idle).resize(2048,2048).webp({quality:90}).toFile(`${root}/characters/${c.id}/raster/idle-2048.webp`);
  for(const size of [1024,512,256,128,64,32,16])await sharp(idle).resize(size,size).png({palette:true}).toFile(`${root}/characters/${c.id}/raster/idle-${size}.png`);
  await save(`public/brand/characters/${c.id}.svg`,character(c));
  for(const state of states.filter(item=>item!=='idle')) await save(`public/brand/characters/${c.id}-${state}.svg`,character(c,state));
}
for(const [variant,color] of [['primary',colors.ink],['mono','#000000'],['inverted',colors.canvas],['embroidered',colors.ink]]) {
  const symbol=svg(mark(color,variant==='embroidered'),'0 0 66 64','KnockMail folded K symbol');
  await save(`${root}/logos/svg/symbol-${variant}.svg`,symbol);await save(`${root}/logos/masters/symbol-${variant}.svg`,symbol);
  await save(`${root}/logos/svg/horizontal-${variant}.svg`,svg(`${mark(color,variant==='embroidered')}<g transform="translate(84 8) scale(.97)">${wordmark(color)}</g>`,'0 0 405 64','KnockMail'));
  await save(`${root}/logos/svg/stacked-${variant}.svg`,svg(`<g transform="translate(128 0) scale(1.7)">${mark(color)}</g><g transform="translate(7 132)">${wordmark(color)}</g>`,'0 0 340 188','KnockMail'));
}
for(const name of await readdir(`${root}/logos/svg`)) {
  await copyFile(`${root}/logos/svg/${name}`,`${root}/logos/masters/${name}`);
  await mkdir(`${root}/logos/raster`,{recursive:true});
  const source=await import('node:fs/promises').then(fs=>fs.readFile(`${root}/logos/svg/${name}`));
  await sharp(source).resize(4096,4096,{fit:'contain',background:'#00000000'}).png({palette:true}).toFile(`${root}/logos/raster/${name.replace('.svg','')}-4096.png`);
  await sharp(source).resize(2048,2048,{fit:'contain',background:'#00000000'}).webp({quality:90}).toFile(`${root}/logos/raster/${name.replace('.svg','')}-2048.webp`);
}
await copyFile(`${root}/logos/svg/symbol-primary.svg`,'public/brand/symbol.svg');
await copyFile(`${root}/logos/svg/horizontal-primary.svg`,'public/brand/wordmark.svg');
await mkdir(`${root}/icons/application`,{recursive:true});
const icon=Buffer.from(svg(`<rect width="80" height="80" rx="22" fill="${colors.vermilion}"/><g transform="translate(9 8)">${mark(colors.canvas)}</g>`,'0 0 80 80','KnockMail'));
const iconPngs=new Map();
for(const size of [16,32,64,128,256,512,1024,4096]) {const data=await sharp(icon).resize(size,size).png().toBuffer();iconPngs.set(size,data);await writeFile(`${root}/icons/application/icon-${size}.png`,data);}
const icoSizes=[16,32,64,128,256];const head=Buffer.alloc(6+16*icoSizes.length);head.writeUInt16LE(1,2);head.writeUInt16LE(icoSizes.length,4);let offset=head.length;
icoSizes.forEach((size,i)=>{const at=6+i*16,data=iconPngs.get(size);head[at]=size===256?0:size;head[at+1]=size===256?0:size;head.writeUInt16LE(1,at+4);head.writeUInt16LE(32,at+6);head.writeUInt32LE(data.length,at+8);head.writeUInt32LE(offset,at+12);offset+=data.length;});
await writeFile(`${root}/icons/application/icon.ico`,Buffer.concat([head,...icoSizes.map(s=>iconPngs.get(s))]));
const chunks=[[16,'icp4'],[32,'icp5'],[64,'icp6'],[128,'ic07'],[256,'ic08'],[512,'ic09'],[1024,'ic10']].map(([size,id])=>{const data=iconPngs.get(size),h=Buffer.alloc(8);h.write(id);h.writeUInt32BE(data.length+8,4);return Buffer.concat([h,data]);});const icns=Buffer.alloc(8);icns.write('icns');icns.writeUInt32BE(8+chunks.reduce((n,c)=>n+c.length,0),4);await writeFile(`${root}/icons/application/icon.icns`,Buffer.concat([icns,...chunks]));
await writeFile('src/app/favicon.ico',await sharp(icon).resize(32).png().toBuffer().then(data=>{const h=Buffer.alloc(22);h.writeUInt16LE(1,2);h.writeUInt16LE(1,4);h[6]=32;h[7]=32;h.writeUInt16LE(1,10);h.writeUInt16LE(32,12);h.writeUInt32LE(data.length,14);h.writeUInt32LE(22,18);return Buffer.concat([h,data]);}));
await save('public/brand/icon.svg',icon.toString());
const board=svg(`<rect width="1600" height="1120" fill="${colors.canvas}"/><g transform="translate(72 64) scale(1.15)">${mark()}<g transform="translate(84 8) scale(.97)">${wordmark()}</g></g><text x="74" y="200" fill="${colors.ink}" font-family="sans-serif" font-size="52" font-weight="600">A little research. A better hello.</text><text x="76" y="247" fill="#686155" font-family="sans-serif" font-size="21">Original stitched companions for thoughtful contact discovery.</text>${characters.map((c,i)=>`<g transform="translate(${68+i%3*510} ${i<3?290:665})"><rect width="462" height="330" rx="24" fill="#EEE7DA"/><svg x="22" y="5" width="256" height="256" viewBox="0 0 256 256">${character(c).replace(/^<svg[^>]*>|<\/svg>$/g,'').replaceAll('id="','id="'+c.id+'-').replaceAll('url(#','url(#'+c.id+'-')}</svg><text x="278" y="113" fill="${colors.ink}" font-family="sans-serif" font-size="30" font-weight="600">${c.name}</text><text x="278" y="147" fill="#686155" font-family="sans-serif" font-size="15">${c.id.toUpperCase()}</text><text x="24" y="298" fill="#686155" font-family="sans-serif" font-size="18">${c.role}</text></g>`).join('')}${Object.values(colors).slice(0,8).map((color,i)=>`<rect x="${76+i*68}" y="1048" width="54" height="20" rx="6" fill="${color}"/>`).join('')}<text x="740" y="1066" font-family="sans-serif" font-size="18" fill="#686155">Handcrafted vectors · warm editorial colour · evidence before outreach</text>`,'0 0 1600 1120','KnockMail brand direction and character lineup');
await save(`${root}/marketing/brand-board.svg`,board);await sharp(Buffer.from(board)).png().toFile(`${root}/marketing/brand-board.png`);await copyFile(`${root}/marketing/brand-board.png`,'public/brand/brand-board.png');
await save(`${root}/animations/characters.css`,`.brand-character{transform-origin:center;transition:transform 220ms ease}.brand-character:hover{transform:rotate(-3deg) translateY(-3px)}.brand-character[data-state=working]{animation:brand-breathe 2s ease-in-out infinite}@keyframes brand-breathe{50%{transform:translateY(-3px)}}@media(prefers-reduced-motion:reduce){.brand-character{animation:none!important;transition:none!important;transform:none!important}}`);
await save(`${root}/manifest.json`,JSON.stringify({schemaVersion:1,product:'KnockMail',symbol:'folded-k',viewBox:'0 0 256 256',characters,states,exports:{svg:'Editable original vector paths; no embedded rasters',png:4096,webp:2048,application:['ico','icns']},animation:'CSS transforms; reduced-motion required'},null,2));
console.log('Generated modular brand package, six characters in seventeen states, raster exports, application icons and brand board.');
