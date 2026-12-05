import JSZip from 'jszip';
import { worldFolderName, type WorldHandle } from '../world/world.js';

/** The codex as Markdown files, one folder per entry type: readable anywhere. */
export async function buildCodexMarkdown(world: WorldHandle): Promise<Buffer> {
  const zip = new JSZip();
  const entries = world.codex.entries();
  const templates = world.codex.templates();
  const name = (id: unknown) => entries.find((e) => e.id === id)?.name ?? String(id);
  const used = new Set<string>();

  for (const e of entries) {
    const t = templates.find((x) => x.type === e.type);
    const lines: string[] = [`# ${e.name}`, '', `*${t?.label ?? e.type}*`];
    if (e.parentId) lines.push('', `Part of: ${name(e.parentId)}`);
    if (e.aliases.length) lines.push('', `Also known as: ${e.aliases.join(', ')}`);
    if (e.tags.length) lines.push('', `Tags: ${e.tags.join(', ')}`);
    if (e.summary) lines.push('', e.summary);
    for (const f of t?.fields ?? []) {
      const v = e.fields[f.key];
      if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
      const shown =
        f.kind === 'entry'
          ? name(v)
          : f.kind === 'entries'
            ? (v as unknown[]).map(name).join(', ')
            : Array.isArray(v)
              ? v.join(', ')
              : String(v);
      lines.push('', `## ${f.label}`, '', shown);
    }
    const rels = world.codex.relationsFor(e.id);
    if (rels.length) {
      lines.push('', '## Relationships', '');
      for (const r of rels)
        lines.push(
          r.fromId === e.id
            ? `- ${r.label} ${name(r.toId)}`
            : `- ${name(r.fromId)} is ${r.label} this`,
        );
    }
    const folder = worldFolderName(t?.plural ?? e.type);
    let file = `${folder}/${worldFolderName(e.name)}.md`;
    for (let n = 2; used.has(file); n++) file = `${folder}/${worldFolderName(e.name)} ${n}.md`;
    used.add(file);
    zip.file(file, lines.join('\n') + '\n');
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
