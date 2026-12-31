import { readFile, mkdir, writeFile } from "node:fs/promises";
const icons=JSON.parse(await readFile("packages/icons/registry.json","utf8"));
await mkdir("packages/icons/svg",{recursive:true});await mkdir("public/brand/icons",{recursive:true});
for(const [name,d] of Object.entries(icons)){
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
 await writeFile(`packages/icons/svg/${name}.svg`,svg);await writeFile(`public/brand/icons/${name}.svg`,svg);
}
await writeFile("packages/icons/sprite.svg",`<svg xmlns="http://www.w3.org/2000/svg"><defs>${Object.entries(icons).map(([name,d])=>`<symbol id="knock-${name}" viewBox="0 0 24 24"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></symbol>`).join("")}</defs></svg>`);
console.log(`Generated ${Object.keys(icons).length} original KnockIcons and sprite.`);
