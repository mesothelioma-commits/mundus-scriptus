import { newId, type Db } from '../db/database.js';
import { ConflictError, NotFoundError } from '../errors.js';
import {
  FACTION,
  FACTION_FIELDS,
  FACTION_TEMPLATE,
  MIRROR,
  membersOf,
  standingsOf,
  type Member,
  type Stance,
} from '../shared/factions.js';
import type { Entry } from '../shared/types.js';
import type { CodexRepo } from './codex.js';

/** The Factions tool's operations, built on codex entries. */
export class FactionsRepo {
  constructor(
    private db: Db,
    private codex: CodexRepo,
  ) {}

  /** Make sure the world has a Faction type with the tool's fields (keeping the world's own). */
  ensureTypes() {
    const existing = this.codex.templates().find((t) => t.type === FACTION);
    if (!existing) {
      this.codex.createTemplate(FACTION_TEMPLATE);
      return;
    }
    const have = new Set(existing.fields.map((f) => f.key));
    const missing = FACTION_FIELDS.filter((f) => !have.has(f.key));
    if (missing.length)
      this.codex.updateTemplate(FACTION, { ...existing, fields: [...existing.fields, ...missing] });
  }

  factions(): Entry[] {
    return this.codex.entries({ type: FACTION });
  }

  create(name: string, kind = '', parentId: string | null = null): Entry {
    return this.db.tx(() => {
      this.ensureTypes();
      return this.codex.createEntry({
        type: FACTION,
        name,
        parentId,
        fields: { ...(kind ? { kind } : {}), members: [], standings: [] },
      });
    });
  }

  private faction(id: string): Entry {
    const e = this.codex.getEntry(id);
    if (e.type !== FACTION) throw new NotFoundError('Faction');
    return e;
  }

  /**
   * Set how two factions stand with each other, on both sides at once (overlord on one side is
   * vassal on the other). `null` clears it.
   */
  setStanding(aId: string, bId: string, stance: Stance | null, note = '') {
    if (aId === bId) throw new ConflictError('A faction can’t have a standing with itself');
    this.db.tx(() => {
      const a = this.faction(aId);
      const b = this.faction(bId);
      const write = (from: Entry, toId: string, s: Stance | null) => {
        const rest = standingsOf(from).filter((x) => x.factionId !== toId);
        const next = s ? [...rest, { factionId: toId, stance: s, note }] : rest;
        // The older Allies and Rivals fields would otherwise contradict the standing.
        const drop = (key: string) =>
          Array.isArray(from.fields[key])
            ? (from.fields[key] as unknown[]).filter((x) => x !== toId)
            : undefined;
        const allies = drop('allies');
        const rivals = drop('rivals');
        this.codex.updateEntry(from.id, {
          fieldsPatch: {
            standings: next,
            ...(allies ? { allies } : {}),
            ...(rivals ? { rivals } : {}),
          },
        });
      };
      write(a, b.id, stance);
      write(b, a.id, stance ? MIRROR[stance] : null);
    });
  }

  addMember(factionId: string, input: Omit<Member, 'id'>): Member {
    return this.db.tx(() => {
      const faction = this.faction(factionId);
      this.codex.getEntry(input.entryId);
      const members = membersOf(faction);
      if (members.some((m) => m.entryId === input.entryId))
        throw new ConflictError('Already a member');
      const member: Member = { ...input, id: newId() };
      this.codex.updateEntry(factionId, { fieldsPatch: { members: [...members, member] } });
      return member;
    });
  }

  updateMember(
    factionId: string,
    memberId: string,
    input: Partial<Omit<Member, 'id' | 'entryId'>>,
  ) {
    return this.db.tx(() => {
      const members = membersOf(this.faction(factionId));
      const i = members.findIndex((m) => m.id === memberId);
      if (i < 0) throw new NotFoundError('Member');
      members[i] = { ...members[i]!, ...input };
      this.codex.updateEntry(factionId, { fieldsPatch: { members } });
      return members[i]!;
    });
  }

  removeMember(factionId: string, memberId: string) {
    this.db.tx(() => {
      const members = membersOf(this.faction(factionId)).filter((m) => m.id !== memberId);
      this.codex.updateEntry(factionId, { fieldsPatch: { members } });
    });
  }
}
