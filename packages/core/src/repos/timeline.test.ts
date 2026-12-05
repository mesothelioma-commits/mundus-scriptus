import { describe, expect, it } from 'vitest';
import { tempDir, tempWorld } from '../test/helpers.js';
import { ConflictError } from '../errors.js';
import { DEFAULT_CALENDAR, TIMELINE_EVENT } from '../shared/timeline.js';
import { exportWorld, importWorld } from '../export/worldArchive.js';

describe('timeline', () => {
  it('sets up the Event type and a default calendar once', () => {
    const w = tempWorld('blank');
    w.timeline.ensureSetup();
    w.timeline.ensureSetup();
    expect(w.codex.templates().filter((t) => t.type === TIMELINE_EVENT)).toHaveLength(1);
    expect(w.timeline.calendars().map((c) => c.name)).toEqual(['Common reckoning']);
  });

  it('manages calendars and keeps at least one', () => {
    const w = tempWorld('blank');
    w.timeline.ensureSetup();
    const elven = w.timeline.createCalendar('Elven', {
      ...DEFAULT_CALENDAR,
      eraAbbr: 'ER',
      epoch: -3650,
    });
    expect(
      w.timeline.updateCalendar(elven.id, 'Elven reckoning', { ...elven.def, beforeAbbr: 'BER' })
        .def.beforeAbbr,
    ).toBe('BER');
    const first = w.timeline.calendars()[0]!;
    w.timeline.deleteCalendar(first.id);
    expect(() => w.timeline.deleteCalendar(elven.id)).toThrow(ConflictError);
  });

  it('lists events and carries calendars through world archives', async () => {
    const w = tempWorld('fantasy');
    w.timeline.ensureSetup();
    w.codex.createEntry({
      type: TIMELINE_EVENT,
      name: 'The Drowning',
      fields: { start: 120, kind: 'Disaster' },
    });
    expect(w.timeline.events().map((e) => e.name)).toEqual(['The Drowning']);
    const copy = await importWorld(tempDir(), await exportWorld(w));
    expect(copy.timeline.calendars()).toEqual(w.timeline.calendars());
    expect(copy.timeline.events()[0]!.fields).toEqual({ start: 120, kind: 'Disaster' });
    copy.close();
  });
});
