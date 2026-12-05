import type { Db } from '../db/database.js';
import { NotFoundError } from '../errors.js';
import {
  GOVERNMENT,
  GOVERNMENT_ARCHETYPES,
  GOVERNMENT_TEMPLATES,
  OFFICE,
  type GovernmentDetail,
} from '../shared/government.js';
import type { Entry } from '../shared/types.js';
import type { CodexRepo } from './codex.js';

/** The Governments tool's operations, built on codex entries. */
export class GovernmentRepo {
  constructor(
    private db: Db,
    private codex: CodexRepo,
  ) {}

  ensureTypes() {
    const existing = new Set(this.codex.templates().map((t) => t.type));
    for (const t of GOVERNMENT_TEMPLATES) if (!existing.has(t.type)) this.codex.createTemplate(t);
  }

  governments(): Entry[] {
    return this.codex.entries({ type: GOVERNMENT });
  }

  createGovernment(name: string, archetypeId = 'blank'): Entry {
    const archetype = GOVERNMENT_ARCHETYPES.find((a) => a.id === archetypeId);
    if (!archetype) throw new NotFoundError('Form of government');
    return this.db.tx(() => {
      this.ensureTypes();
      const gov = this.codex.createEntry({
        type: GOVERNMENT,
        name,
        summary: archetype.id === 'blank' ? '' : archetype.description,
        fields: {
          ...(archetype.system ? { system: archetype.system } : {}),
          ...(archetype.succession ? { succession: archetype.succession } : {}),
          laws: [],
          successionLine: [],
        },
      });
      const byName = new Map<string, string>();
      for (const [office, parent, how] of archetype.offices) {
        const created = this.codex.createEntry({
          type: OFFICE,
          name: office,
          parentId: parent ? (byName.get(parent) ?? gov.id) : gov.id,
          fields: { chosenBy: how, holders: [] },
        });
        byName.set(office, created.id);
      }
      return this.codex.getEntry(gov.id);
    });
  }

  detail(governmentId: string): GovernmentDetail {
    const government = this.codex.getEntry(governmentId);
    if (government.type !== GOVERNMENT) throw new NotFoundError('Government');
    const ids = this.db.all<{ id: string }>(
      `WITH RECURSIVE tree(id) AS (
         SELECT id FROM entry WHERE parent_id = ? AND type = ?
         UNION ALL SELECT e.id FROM entry e JOIN tree t ON e.parent_id = t.id WHERE e.type = ?
       ) SELECT id FROM tree`,
      [governmentId, OFFICE, OFFICE],
    );
    return { government, offices: ids.map((r) => this.codex.getEntry(r.id)) };
  }

  /** Delete a government with all of its offices. */
  deleteGovernment(governmentId: string) {
    this.db.tx(() => {
      const { government, offices } = this.detail(governmentId);
      for (const o of [...offices].reverse()) this.codex.deleteEntry(o.id);
      this.codex.deleteEntry(government.id);
    });
  }
}
