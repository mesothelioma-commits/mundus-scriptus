import type { Db } from '../db/database.js';
import { NotFoundError } from '../errors.js';
import {
  DISTRICT,
  ESTABLISHMENT,
  SETTLEMENT_TEMPLATES,
  SETTLEMENT_TYPES,
  type SettlementDetail,
} from '../shared/settlement.js';
import type { Entry } from '../shared/types.js';
import type { CodexRepo } from './codex.js';

/** The Settlement builder's operations, on top of the codex's settlement entries. */
export class SettlementRepo {
  constructor(
    private db: Db,
    private codex: CodexRepo,
  ) {}

  ensureTypes() {
    const existing = new Set(this.codex.templates().map((t) => t.type));
    for (const t of SETTLEMENT_TEMPLATES) if (!existing.has(t.type)) this.codex.createTemplate(t);
  }

  /** Settlement entries, of whichever settlement-like types this world has. */
  settlements(): Entry[] {
    const types = new Set(this.codex.templates().map((t) => t.type));
    return SETTLEMENT_TYPES.filter((t) => types.has(t)).flatMap((type) =>
      this.codex.entries({ type }),
    );
  }

  /** The codex type new settlements get in this world. */
  settlementType(): string | null {
    const types = new Set(this.codex.templates().map((t) => t.type));
    return SETTLEMENT_TYPES.find((t) => types.has(t)) ?? null;
  }

  detail(settlementId: string): SettlementDetail {
    const settlement = this.codex.getEntry(settlementId);
    // Walk down through districts and establishments only (not, say, characters filed inside).
    const ids = this.db.all<{ id: string }>(
      `WITH RECURSIVE tree(id) AS (
         SELECT id FROM entry WHERE parent_id = :root AND type IN (:d, :e)
         UNION ALL SELECT x.id FROM entry x JOIN tree t ON x.parent_id = t.id WHERE x.type IN (:d, :e)
       ) SELECT id FROM tree`,
      { root: settlementId, d: DISTRICT, e: ESTABLISHMENT },
    );
    const inside = ids.map((r) => this.codex.getEntry(r.id));
    if (
      !SETTLEMENT_TYPES.includes(settlement.type) &&
      !inside.length &&
      settlement.type !== DISTRICT
    ) {
      throw new NotFoundError('Settlement');
    }
    return {
      settlement,
      districts: inside.filter((e) => e.type === DISTRICT),
      establishments: inside.filter((e) => e.type === ESTABLISHMENT),
    };
  }
}
