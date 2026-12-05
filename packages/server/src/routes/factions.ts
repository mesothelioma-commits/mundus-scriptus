import { MEMBER_STATUSES, STANCES } from '@wb/core';
import { z } from 'zod';
import type { App } from '../app.js';
import { idParam } from '../app.js';

const memberFields = {
  role: z.string().max(200).default(''),
  status: z.enum(MEMBER_STATUSES).default('Active'),
  note: z.string().max(5000).default(''),
};

/** The Factions tool: groups and peoples, who belongs, and how they stand with each other. */
export function factionRoutes(app: App) {
  const f = () => app.state.world.factions;

  app.get('/api/factions', async () => {
    f().ensureTypes();
    return { factions: f().factions() };
  });
  app.post('/api/factions', async (req) => {
    const input = z
      .object({
        name: z.string().trim().min(1, 'Give it a name').max(200),
        kind: z.string().max(100).default(''),
        parentId: z.string().nullable().default(null),
      })
      .parse(req.body);
    const created = f().create(input.name, input.kind, input.parentId);
    app.state.world.indexMentions();
    return created;
  });
  app.put('/api/factions/:id/standings/:otherId', async (req) => {
    const { otherId } = z.object({ otherId: z.string() }).parse(req.params);
    const input = z
      .object({ stance: z.enum(STANCES).nullable(), note: z.string().max(5000).default('') })
      .parse(req.body);
    f().setStanding(idParam(req), otherId, input.stance, input.note);
    return { ok: true };
  });
  app.post('/api/factions/:id/members', async (req) =>
    f().addMember(
      idParam(req),
      z.object({ entryId: z.string().min(1), ...memberFields }).parse(req.body),
    ),
  );
  app.patch('/api/factions/:id/members/:memberId', async (req) => {
    const { memberId } = z.object({ memberId: z.string() }).parse(req.params);
    return f().updateMember(
      idParam(req),
      memberId,
      z
        .object({
          role: z.string().max(200),
          status: z.enum(MEMBER_STATUSES),
          note: z.string().max(5000),
        })
        .partial()
        .parse(req.body),
    );
  });
  app.delete('/api/factions/:id/members/:memberId', async (req) => {
    const { memberId } = z.object({ memberId: z.string() }).parse(req.params);
    f().removeMember(idParam(req), memberId);
    return { ok: true };
  });
}
