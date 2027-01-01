import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { wikidataId, type SearchEntity } from "./schema";
import type { SearchIndexStore } from "./store";
import { hasUnresolvedProfessionalLabels, professionalReferenceIds, projectWikidata, type Entity } from "./wikidata";

// Immutable reviewed slices only. Offsets are bytes, including CRLF and UTF-8.
export async function importDump(store: SearchIndexStore, file: string, rows: number, bytes: number,
  signal: AbortSignal, enabled = () => true) {
  if (!file || !Number.isSafeInteger(rows) || rows < 1 || rows > 1_000_000 ||
      !Number.isSafeInteger(bytes) || bytes < 1) throw new Error("Expected file, max rows and max bytes.");
  const info = await stat(file);
  if (!info.isFile() || Math.floor(info.mtimeMs) > Date.now() + 1000 || Date.now() - info.mtimeMs >= 30 * 86400000)
    throw new Error("Expected a recent regular Wikidata snapshot.");
  const key = createHash("sha256").update(JSON.stringify([resolve(file), info.size, info.mtimeMs, info.ino])).digest("hex");
  const labelKey = `v1:${key}`;
  const labelState = store.labelProgress(labelKey);
  let labelOffset = labelState.offset, committedLabelOffset = labelOffset, labelRows: [string, string][] = [];
  if (!labelState.complete) {
    let pending = Buffer.alloc(0);
    const flushLabels = (complete: boolean) => {
      signal.throwIfAborted();
      if (!enabled()) throw new Error("Indexing paused.");
      store.commitLabels(labelKey, committedLabelOffset, labelOffset, complete, labelRows, info.mtimeMs + 30 * 86400000);
      committedLabelOffset = labelOffset;
      labelRows = [];
    };
    let scannedRows = 0;
    const addLine = (line: Buffer, length: number) => {
      if (line.length > 4194304) throw new Error("Dump row exceeds 4 MiB.");
      const text = new TextDecoder("utf-8", { fatal: true }).decode(line).trim();
      if (text && text !== "[" && text !== "]") {
        const item = JSON.parse(text.replace(/,$/, "")) as Entity;
        if (wikidataId.safeParse(item?.id).success && typeof item.labels?.en?.value === "string") labelRows.push([item.id!, item.labels.en.value.slice(0, 250)]);
      }
      labelOffset += length;
      if (++scannedRows === 2000) { flushLabels(false); scannedRows = 0; }
    };
    if (labelOffset < info.size) {
      for await (const chunk of createReadStream(file, { start: labelOffset, signal })) {
        if (!enabled()) throw new Error("Indexing paused.");
        const data = Buffer.concat([pending, chunk]);
        let pos = 0;
        for (let end = data.indexOf(10); end !== -1; end = data.indexOf(10, pos)) { addLine(data.subarray(pos, end), end - pos + 1); pos = end + 1; }
        pending = data.subarray(pos);
        if (pending.length > 4194304) throw new Error("Dump row exceeds 4 MiB.");
      }
      if (pending.length) addLine(pending, pending.length);
    }
    const finalInfo = await stat(file);
    if (finalInfo.size !== info.size || finalInfo.mtimeMs !== info.mtimeMs || finalInfo.ino !== info.ino) throw new Error("Snapshot changed during label indexing.");
    flushLabels(true);
  }
  const start = store.checkpoint(key);
  const progress = { offset: start, rows: 0, indexed: 0, duplicates: 0, suppressed: 0, skipped: 0 };
  let committed = start;
  const records = new Map<string, SearchEntity>();
  function flush() {
    signal.throwIfAborted();
    if (!enabled()) throw new Error("Indexing paused.");
    const counts = store.commitDump(key, committed, progress.offset, [...records.values()]);
    progress.indexed += counts.indexed;
    progress.duplicates += counts.duplicates;
    progress.suppressed += counts.suppressed;
    committed = progress.offset;
    records.clear();
  }
  function line(buffer: Buffer, length: number) {
    if (buffer.length > 4194304) throw new Error("Dump row exceeds 4 MiB.");
    const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer).trim();
    if (text && text !== "[" && text !== "]") {
      let item: Entity;
      try { item = JSON.parse(text.replace(/,$/, "")); }
      catch { throw new Error("Invalid dump JSON at byte " + progress.offset); }
      progress.rows++;
      const id = wikidataId.safeParse(item?.id);
      const references: Record<string, Entity> = Object.create(null);
      for (const ref of professionalReferenceIds(item)) {
        const found = store.label(labelKey, ref);
        if (found) references[ref] = { id: ref, labels: { en: { value: found } } };
      }
      if (id.success) references[id.data] = item;
      const record = id.success ? projectWikidata([id.data], references, signal, info.mtime.toISOString()).records[0] : undefined;
      if (!record || (hasUnresolvedProfessionalLabels(item, references) && store.hasEntity(record.id))) progress.skipped++;
      else if (records.has(record.id)) progress.duplicates++;
      else records.set(record.id, record);
    }
    progress.offset += length;
    if (progress.rows && progress.rows % 50 === 0) flush();
  }
  let pending = Buffer.alloc(0);
  if (start < info.size) {
    const stream = createReadStream(file, { start, end: start + Math.min(bytes, info.size - start) - 1, signal });
    outer: for await (const chunk of stream) {
      const data = Buffer.concat([pending, chunk]);
      let pos = 0;
      for (let end = data.indexOf(10); end !== -1; end = data.indexOf(10, pos)) {
        line(data.subarray(pos, end), end - pos + 1);
        pos = end + 1;
        if (progress.rows >= rows) break outer;
      }
      pending = data.subarray(pos);
      if (pending.length > 4194304) throw new Error("Dump row exceeds 4 MiB.");
    }
    if (progress.rows < rows && pending.length && progress.offset + pending.length === info.size)
      line(pending, pending.length);
    if (progress.offset === start) throw new Error("Increase byte budget to fit the next row.");
    if (progress.offset > committed) flush();
  }
  return { ...progress, complete: progress.offset === info.size,
    labelsReused: labelState.complete, labelBytesScanned: labelOffset - labelState.offset };
}
