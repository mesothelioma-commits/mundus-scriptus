import { existsSync } from 'node:fs';
import {
  createWorld,
  isWorldFolder,
  openWorld,
  SettingsStore,
  type CreateWorldInput,
  type WorldHandle,
} from '@wb/core';
import { SessionStore } from './host/auth.js';
import { ChangeLog } from './host/changes.js';
import type { HostController } from './host/controller.js';

export class NoWorldOpenError extends Error {
  constructor() {
    super('No world is open');
    this.name = 'NoWorldOpenError';
  }
}

/**
 * Server-wide state: app settings and the currently open world. There is one user and one
 * open world; the app's own window and any browsers on other devices (network hosting) share
 * it, each through its own server.
 */
export class AppState {
  readonly settings: SettingsStore;
  readonly changes = new ChangeLog();
  readonly sessions: SessionStore;
  /** Network hosting, when this state belongs to an app that can host. */
  host: HostController | null = null;
  private current: WorldHandle | null = null;

  constructor(
    readonly dataDir: string,
    readonly worldsDir: string,
  ) {
    this.settings = new SettingsStore(dataDir);
    this.sessions = new SessionStore(this.settings);
  }

  get world(): WorldHandle {
    if (!this.current) throw new NoWorldOpenError();
    return this.current;
  }

  get worldOrNull(): WorldHandle | null {
    return this.current;
  }

  create(input: CreateWorldInput): WorldHandle {
    const handle = createWorld(input.parentDir ?? this.worldsDir, input);
    return this.setCurrent(handle);
  }

  /** Make an already-open handle (e.g. a fresh import) the current world. */
  adopt(handle: WorldHandle): WorldHandle {
    return this.setCurrent(handle);
  }

  open(dir: string): WorldHandle {
    if (this.current?.dir === dir) return this.current;
    try {
      return this.setCurrent(openWorld(dir));
    } catch (err) {
      if (!existsSync(dir) || !isWorldFolder(dir)) this.settings.forgetWorld(dir);
      throw err;
    }
  }

  /** Reopen the world from the last session, if it still exists. */
  reopenLast() {
    const last = this.settings.get().lastWorldPath;
    if (!last) return;
    try {
      this.open(last);
    } catch {
      // Moved or deleted since last time; the welcome screen takes over.
    }
  }

  close() {
    this.current?.close();
    this.current = null;
    this.settings.update((s) => {
      s.lastWorldPath = null;
    });
  }

  shutdown() {
    this.current?.close();
    this.current = null;
  }

  private setCurrent(handle: WorldHandle): WorldHandle {
    this.current?.close();
    this.current = handle;
    const { name, genre } = handle.world;
    this.settings.rememberWorld(handle.dir, name, genre);
    return handle;
  }
}
