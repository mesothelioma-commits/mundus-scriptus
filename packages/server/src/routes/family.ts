import { PARENT_KINDS, PARTNER_KINDS } from '@wb/core';
import { z } from 'zod';
import type { App } from '../app.js';
import { idParam } from '../app.js';

/** The Family trees tool: parents and partners, kept on the people themselves. */
export function familyRoutes(app: App) {
  const fam = () => app.state.world.family;

  app.put('/api/family/:id/parents/:parentId', async (req) => {
    const { parentId } = z.object({ parentId: z.string() }).parse(req.params);
    const { kind } = z
      .object({ kind: z.enum(PARENT_KINDS).default('Birth') })
      .parse(req.body ?? {});
    fam().setParent(idParam(req), parentId, kind);
    return { ok: true };
  });
  app.delete('/api/family/:id/parents/:parentId', async (req) => {
    const { parentId } = z.object({ parentId: z.string() }).parse(req.params);
    fam().removeParent(idParam(req), parentId);
    return { ok: true };
  });
  app.put('/api/family/:id/partners/:partnerId', async (req) => {
    const { partnerId } = z.object({ partnerId: z.string() }).parse(req.params);
    const input = z
      .object({
        kind: z.enum(PARTNER_KINDS).default('Married'),
        note: z.string().max(2000).default(''),
      })
      .parse(req.body ?? {});
    fam().setPartners(idParam(req), partnerId, input.kind, input.note);
    return { ok: true };
  });
  app.delete('/api/family/:id/partners/:partnerId', async (req) => {
    const { partnerId } = z.object({ partnerId: z.string() }).parse(req.params);
    fam().removePartners(idParam(req), partnerId);
    return { ok: true };
  });
  app.post('/api/family/:id/relatives', async (req) => {
    const input = z
      .object({
        relation: z.enum(['parent', 'child', 'partner', 'sibling']),
        entryId: z.string().optional(),
        name: z.string().trim().max(200).optional(),
        type: z.string().max(100).optional(),
        withPartnerId: z.string().nullable().optional(),
        kind: z.string().max(50).optional(),
      })
      .refine((v) => v.entryId || v.name, 'Choose someone or give a name')
      .parse(req.body);
    const { relation, withPartnerId, kind, ...who } = input;
    const made = fam().addRelative(idParam(req), relation, who, { withPartnerId, kind });
    if (!input.entryId) app.state.world.indexMentions();
    return made;
  });
}
