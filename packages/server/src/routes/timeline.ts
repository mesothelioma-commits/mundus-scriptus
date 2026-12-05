import { calendarInput } from '@wb/core';
import type { App } from '../app.js';
import { idParam } from '../app.js';

export function timelineRoutes(app: App) {
  const tl = () => app.state.world.timeline;

  /** Calendars and events together: everything the timeline view needs. */
  app.get('/api/timeline', async () => {
    tl().ensureSetup();
    return { calendars: tl().calendars(), events: tl().events() };
  });

  app.post('/api/calendars', async (req) => {
    const input = calendarInput.parse(req.body);
    return tl().createCalendar(input.name, input.def);
  });
  app.put('/api/calendars/:id', async (req) => {
    const input = calendarInput.parse(req.body);
    return tl().updateCalendar(idParam(req), input.name, input.def);
  });
  app.delete('/api/calendars/:id', async (req) => {
    tl().deleteCalendar(idParam(req));
    return { ok: true };
  });
}
