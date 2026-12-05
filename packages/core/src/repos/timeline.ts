import { newId, now, type Db } from '../db/database.js';
import { ConflictError, NotFoundError } from '../errors.js';
import {
  calendarDefSchema,
  DEFAULT_CALENDAR,
  EVENT_TEMPLATE,
  TIMELINE_EVENT,
  type Calendar,
  type CalendarDef,
} from '../shared/timeline.js';
import type { Entry } from '../shared/types.js';
import type { CodexRepo } from './codex.js';

interface CalendarRow {
  id: string;
  name: string;
  def: string;
  position: number;
  created_at: string;
  updated_at: string;
}

const toCalendar = (r: CalendarRow): Calendar => ({
  id: r.id,
  name: r.name,
  // Stored definitions are re-validated so a hand-edited database can't break the app.
  def: calendarDefSchema.catch(DEFAULT_CALENDAR).parse(JSON.parse(r.def)),
  position: r.position,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export class TimelineRepo {
  constructor(
    private db: Db,
    private codex: CodexRepo,
  ) {}

  /** The Event entry type and at least one calendar, created on first use. */
  ensureSetup() {
    if (!this.codex.templates().some((t) => t.type === TIMELINE_EVENT))
      this.codex.createTemplate(EVENT_TEMPLATE);
    if (!this.db.get('SELECT 1 FROM calendar LIMIT 1'))
      this.createCalendar('Common reckoning', DEFAULT_CALENDAR);
  }

  calendars(): Calendar[] {
    return this.db.all<CalendarRow>('SELECT * FROM calendar ORDER BY position').map(toCalendar);
  }

  getCalendar(id: string): Calendar {
    const row = this.db.get<CalendarRow>('SELECT * FROM calendar WHERE id = ?', [id]);
    if (!row) throw new NotFoundError('Calendar');
    return toCalendar(row);
  }

  createCalendar(name: string, def: CalendarDef): Calendar {
    const id = newId();
    const t = now();
    const max = this.db.get<{ m: number | null }>('SELECT MAX(position) AS m FROM calendar');
    this.db.run(
      'INSERT INTO calendar (id, name, def, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      [id, name, JSON.stringify(calendarDefSchema.parse(def)), (max?.m ?? -1) + 1, t, t],
    );
    return this.getCalendar(id);
  }

  updateCalendar(id: string, name: string, def: CalendarDef): Calendar {
    this.getCalendar(id);
    this.db.run('UPDATE calendar SET name = ?, def = ?, updated_at = ? WHERE id = ?', [
      name,
      JSON.stringify(calendarDefSchema.parse(def)),
      now(),
      id,
    ]);
    return this.getCalendar(id);
  }

  deleteCalendar(id: string) {
    const count = this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM calendar')!.n;
    if (count <= 1) throw new ConflictError('A world needs at least one calendar');
    if (this.db.run('DELETE FROM calendar WHERE id = ?', [id]).changes === 0)
      throw new NotFoundError('Calendar');
  }

  events(): Entry[] {
    return this.codex.entries({ type: TIMELINE_EVENT });
  }
}
