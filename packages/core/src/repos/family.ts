import type { Db } from '../db/database.js';
import { ConflictError } from '../errors.js';
import {
  FamilyGraph,
  familyOf,
  type Family,
  type ParentKind,
  type PartnerKind,
} from '../shared/family.js';
import type { Entry } from '../shared/types.js';
import type { CodexRepo } from './codex.js';

export type Relative = 'parent' | 'child' | 'partner' | 'sibling';

/** The Family trees tool's operations: links kept in each person's `family` field. */
export class FamilyRepo {
  constructor(
    private db: Db,
    private codex: CodexRepo,
  ) {}

  private save(id: string, family: Family) {
    this.codex.updateEntry(id, { fieldsPatch: { family } });
  }

  private graph() {
    return new FamilyGraph(this.codex.entries());
  }

  /** Record `parentId` as a parent of `childId` (or change how). */
  setParent(childId: string, parentId: string, kind: ParentKind = 'Birth') {
    this.db.tx(() => {
      if (childId === parentId) throw new ConflictError('Nobody can be their own parent');
      const child = this.codex.getEntry(childId);
      this.codex.getEntry(parentId);
      // Nobody can be their own ancestor.
      const g = this.graph();
      const descendants = new Set<string>();
      const walk = (id: string) => {
        for (const c of g.childrenOf(id))
          if (!descendants.has(c.entryId)) {
            descendants.add(c.entryId);
            walk(c.entryId);
          }
      };
      walk(childId);
      if (descendants.has(parentId))
        throw new ConflictError('That would make someone their own ancestor');
      const f = familyOf(child);
      const rest = f.parents.filter((p) => p.entryId !== parentId);
      this.save(childId, { ...f, parents: [...rest, { entryId: parentId, kind }] });
    });
  }

  removeParent(childId: string, parentId: string) {
    this.db.tx(() => {
      const f = familyOf(this.codex.getEntry(childId));
      this.save(childId, { ...f, parents: f.parents.filter((p) => p.entryId !== parentId) });
    });
  }

  /** Record two people as partners, on both sides (or change how). */
  setPartners(aId: string, bId: string, kind: PartnerKind = 'Married', note = '') {
    this.db.tx(() => {
      if (aId === bId) throw new ConflictError('Nobody can partner themselves');
      for (const [x, y] of [
        [aId, bId],
        [bId, aId],
      ] as const) {
        const f = familyOf(this.codex.getEntry(x));
        const rest = f.partners.filter((p) => p.entryId !== y);
        this.save(x, { ...f, partners: [...rest, { entryId: y, kind, note }] });
      }
    });
  }

  removePartners(aId: string, bId: string) {
    this.db.tx(() => {
      for (const [x, y] of [
        [aId, bId],
        [bId, aId],
      ] as const) {
        const f = familyOf(this.codex.getEntry(x));
        this.save(x, { ...f, partners: f.partners.filter((p) => p.entryId !== y) });
      }
    });
  }

  /**
   * Add a relative to someone: an existing entry, or a new character made with `name`.
   * A child can be had with a partner; a sibling shares the person's parents.
   */
  addRelative(
    personId: string,
    relation: Relative,
    who: { entryId?: string; name?: string; type?: string },
    opts: { withPartnerId?: string | null; kind?: string } = {},
  ): Entry {
    return this.db.tx(() => {
      const person = this.codex.getEntry(personId);
      if (relation === 'sibling' && familyOf(person).parents.length === 0)
        throw new ConflictError(`Add a parent of ${person.name} first: siblings share parents.`);
      const relative = who.entryId
        ? this.codex.getEntry(who.entryId)
        : this.codex.createEntry({
            type: who.type ?? 'character',
            name: (who.name ?? '').trim() || 'Unnamed',
          });
      switch (relation) {
        case 'parent':
          this.setParent(personId, relative.id, (opts.kind as ParentKind) ?? 'Birth');
          break;
        case 'child':
          this.setParent(relative.id, personId, (opts.kind as ParentKind) ?? 'Birth');
          if (opts.withPartnerId) this.setParent(relative.id, opts.withPartnerId, 'Birth');
          break;
        case 'partner':
          this.setPartners(personId, relative.id, (opts.kind as PartnerKind) ?? 'Married');
          break;
        case 'sibling':
          for (const p of familyOf(person).parents) this.setParent(relative.id, p.entryId, p.kind);
          break;
      }
      return this.codex.getEntry(relative.id);
    });
  }
}
