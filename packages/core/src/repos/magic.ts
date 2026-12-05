import type { Db } from '../db/database.js';
import { newId } from '../db/database.js';
import { NotFoundError } from '../errors.js';
import {
  MAGIC_ABILITY,
  MAGIC_ARCHETYPES,
  MAGIC_SCHOOL,
  MAGIC_SYSTEM,
  MAGIC_TEMPLATES,
  type MagicRule,
  type MagicSource,
  type MagicSystemDetail,
} from '../shared/magic.js';
import type { Entry } from '../shared/types.js';
import type { CodexRepo } from './codex.js';

/** The Magic System tool's operations, built on top of the codex. */
export class MagicRepo {
  constructor(
    private db: Db,
    private codex: CodexRepo,
  ) {}

  /** Make sure the built-in magic entry types exist (worlds created before the tool, or edited). */
  ensureTypes() {
    const existing = new Set(this.codex.templates().map((t) => t.type));
    for (const t of MAGIC_TEMPLATES) {
      if (!existing.has(t.type)) this.codex.createTemplate(t);
    }
  }

  systems(): Entry[] {
    return this.codex.entries({ type: MAGIC_SYSTEM });
  }

  /** Create a system, optionally pre-filled from an archetype. */
  createSystem(name: string, archetypeId = 'blank'): Entry {
    const archetype = MAGIC_ARCHETYPES.find((a) => a.id === archetypeId);
    if (!archetype) throw new NotFoundError('Archetype');
    return this.db.tx(() => {
      this.ensureTypes();
      const sources: MagicSource[] = archetype.sources.map((s) => ({ id: newId(), ...s }));
      const rules: MagicRule[] = archetype.rules.map((r) => ({ id: newId(), ...r }));
      const system = this.codex.createEntry({
        type: MAGIC_SYSTEM,
        name,
        summary: archetype.id === 'blank' ? '' : archetype.description,
        fields: { ...archetype.fields, sources, rules },
      });
      const byName = new Map<string, string>();
      for (const s of archetype.schools) {
        const school = this.codex.createEntry({
          type: MAGIC_SCHOOL,
          name: s.name,
          summary: s.summary,
          fields: { domain: s.domain },
          parentId: system.id,
        });
        byName.set(s.name, school.id);
        for (const a of s.abilities) {
          this.codex.createEntry({
            type: MAGIC_ABILITY,
            name: a.name,
            summary: a.summary,
            fields: { tier: a.tier, cost: a.cost },
            parentId: school.id,
          });
        }
      }
      for (const [from, label, to] of archetype.links) {
        const fromId = byName.get(from);
        const toId = byName.get(to);
        if (fromId && toId) this.codex.createRelation({ fromId, toId, label });
      }
      return this.codex.getEntry(system.id);
    });
  }

  detail(systemId: string): MagicSystemDetail {
    const system = this.codex.getEntry(systemId);
    if (system.type !== MAGIC_SYSTEM) throw new NotFoundError('Magic system');
    const descendants = this.db.all<{ id: string }>(
      `WITH RECURSIVE tree(id) AS (
         SELECT id FROM entry WHERE parent_id = ?
         UNION ALL SELECT e.id FROM entry e JOIN tree t ON e.parent_id = t.id
       ) SELECT id FROM tree`,
      [systemId],
    );
    const entries = descendants.map((d) => this.codex.getEntry(d.id));
    const schools = entries.filter((e) => e.type === MAGIC_SCHOOL);
    const abilities = entries.filter((e) => e.type === MAGIC_ABILITY);
    const schoolIds = new Set(schools.map((s) => s.id));
    const links = schools
      .flatMap((s) => this.codex.relationsFor(s.id))
      .filter(
        (r, i, all) =>
          schoolIds.has(r.fromId) &&
          schoolIds.has(r.toId) &&
          all.findIndex((x) => x.id === r.id) === i,
      );
    return { system, schools, abilities, links };
  }

  /** Delete a system with all of its schools and abilities. */
  deleteSystem(systemId: string) {
    this.db.tx(() => {
      const { system, schools, abilities } = this.detail(systemId);
      for (const e of [...abilities, ...schools, system]) this.codex.deleteEntry(e.id);
    });
  }
}
