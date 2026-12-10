import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { ConflictError, NotFoundError } from '@wb/core';
import { ZodError, z } from 'zod';
import { NoWorldOpenError, type AppState } from './state.js';

/**
 * `local`: the app's own window on this computer (bearer token). `remote`: browsers on other
 * devices (password and session cookie), which never see or choose paths on this computer.
 */
export type Access = 'local' | 'remote';

export type App = FastifyInstance & { state: AppState; access: Access; secure: boolean };

const idSchema = z.object({ id: z.string().min(1) });
export const idParam = (req: FastifyRequest) => idSchema.parse(req.params).id;

/** Domain errors become clear HTTP answers the UI can show as-is. */
export function errorHandler(err: Error, _req: FastifyRequest, reply: FastifyReply) {
  if (err instanceof ZodError) {
    return reply.code(400).send({
      error: 'invalid',
      message: err.issues[0]?.message ?? 'Invalid request',
      issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  if (err instanceof NotFoundError)
    return reply.code(404).send({ error: 'not_found', message: err.message });
  if (err instanceof ConflictError)
    return reply.code(409).send({ error: 'conflict', message: err.message });
  if (err instanceof NoWorldOpenError)
    return reply.code(409).send({ error: 'no_world', message: err.message });
  const status = (err as { statusCode?: number }).statusCode;
  if (status && status < 500)
    return reply.code(status).send({ error: 'bad_request', message: err.message });
  reply.log.error(err);
  return reply
    .code(500)
    .send({ error: 'internal', message: 'Something went wrong on the local server' });
}
