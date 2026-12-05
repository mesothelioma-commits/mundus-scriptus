import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach } from 'vitest';
import { createWorld, type WorldHandle } from '../world/world.js';
import type { Genre } from '../shared/types.js';

const cleanups: (() => void)[] = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

export function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'wb-test-'));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export function tempWorld(genre: Genre = 'fantasy', name = 'Test World'): WorldHandle {
  const world = createWorld(tempDir(), { name, genre });
  // Close before the folder is removed (cleanups run last-in, first-out).
  cleanups.push(() => world.close());
  return world;
}
