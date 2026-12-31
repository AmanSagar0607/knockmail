"use client";
import { useState } from "react";
import Image from "next/image";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./ui/tabs";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { brandCharacters } from "@/lib/brand";
import { knockIcons, type KnockIconName } from "@/lib/knock-icons";
import { KnockIcon } from "./knock-icon";

const states = ["idle", "thinking", "working", "analyzing", "searching", "waiting", "loading", "processing", "rendering", "success", "warning", "error", "confused", "happy", "surprised", "sleeping", "celebrating"];
export function BrandExplorer() {
  const [character, setCharacter] = useState("find");
  const [state, setState] = useState("idle");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const icons = (Object.keys(knockIcons) as KnockIconName[]).filter(name => name.includes(query.trim().toLowerCase()));
  return <section className="brand-explorer" aria-label="Interactive design catalogue"><Tabs defaultValue="characters"><TabsList aria-label="Brand asset categories"><TabsTrigger value="characters">Characters</TabsTrigger><TabsTrigger value="icons">KnockIcons</TabsTrigger><TabsTrigger value="components">Components</TabsTrigger></TabsList>
    <TabsContent value="characters"><div className="brand-explorer-controls"><label htmlFor="brand-character-select">Character<select aria-label="Character" id="brand-character-select" value={character} onChange={event => setCharacter(event.target.value)}>{brandCharacters.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label htmlFor="brand-state-select">Expression<select aria-label="Expression" id="brand-state-select" value={state} onChange={event => setState(event.target.value)}>{states.map(item => <option key={item}>{item}</option>)}</select></label></div><div className="brand-expression-preview"><Image src={`/brand/characters/${character}${state === "idle" ? "" : `-${state}`}.svg`} alt={`${brandCharacters.find(item => item.id === character)?.name}, ${state} expression`} width={256} height={256} /><p>Expression study · decorative artwork. In the product, states must be paired with a real text status.</p></div></TabsContent>
    <TabsContent value="icons"><label htmlFor="brand-icon-search" className="block mb-2">Search the icon library</label><Input id="brand-icon-search" placeholder="Try search, mail or privacy" value={query} onChange={event => setQuery(event.target.value)} /><p role="status" className="brand-catalogue-note">{icons.length} icons · 24-unit grid · 1.8-unit rounded stroke</p><div className="brand-icon-grid">{icons.map(name => <a key={name} href={`/brand/icons/${name}.svg`} download aria-label={`Download ${name} SVG`}><span><KnockIcon name={name} width={16} height={16} /><KnockIcon name={name} width={20} height={20} /><KnockIcon name={name} width={24} height={24} /></span><code>{name}</code></a>)}</div>{!icons.length && <p>No icons match that name.</p>}</TabsContent>
    <TabsContent value="components"><p className="brand-catalogue-note">Live Base UI components, not a connected contact search. This example never sends email or queries providers.</p><div className="brand-component-samples"><Button onClick={() => setNotice("Example action completed. No data was searched or sent.")}>Example action <KnockIcon name="arrow-right" width={16} /></Button><Button variant="outline">Secondary action</Button><Button disabled>Disabled action</Button><label htmlFor="brand-example-input">Example field<Input id="brand-example-input" placeholder="Alex Morgan" /></label><label><input type="checkbox" /> Optional preference</label><p role="status">{notice || "Ready for an example interaction."}</p><p role="note">Published evidence, identity and mailbox status must always stay distinct.</p></div></TabsContent>
  </Tabs></section>;
}
