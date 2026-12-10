import type { HostStatus } from '@wb/core';
import type { App } from '../app.js';
import { buildApp } from '../build.js';
import type { AppState } from '../state.js';
import { lanAddresses } from './network.js';
import { tlsFor } from './tls.js';

export interface HostOptions {
  /** Built UI to serve to browsers on other devices. */
  uiDir?: string;
  logger?: boolean;
}

/**
 * Network hosting: a second server, sharing the app's state, that listens on the network so
 * browsers on other devices can sign in and use the app. Only one runs at a time; applying
 * new settings closes the old one first. Offline means no such server at all.
 */
export class HostController {
  private app: App | null = null;
  private error: string | null = null;
  private listening: { port: number; https: boolean } | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly state: AppState,
    private readonly opts: HostOptions = {},
  ) {}

  /** Start, restart or stop the network server to match the saved settings. */
  apply(): Promise<void> {
    // One change at a time, in order: a quick double click must not leave two servers.
    const run = this.queue.then(() => this.applyNow());
    this.queue = run.catch(() => {});
    return run;
  }

  stop(): Promise<void> {
    const run = this.queue.then(() => this.close());
    this.queue = run.catch(() => {});
    return run;
  }

  /** Is a browser on another device able to reach the app right now? */
  get running() {
    return !!this.listening;
  }

  status(): HostStatus {
    const h = this.state.settings.get().host;
    const scheme = this.listening?.https ? 'https' : 'http';
    const port = this.listening?.port ?? h.port;
    const hosts = h.mode === 'internet' && h.behindProxy ? ['127.0.0.1'] : lanAddresses();
    return {
      mode: h.mode,
      port: h.port,
      https: h.https,
      certFile: h.certFile,
      keyFile: h.keyFile,
      behindProxy: h.behindProxy,
      hasPassword: !!h.passwordHash,
      running: !!this.listening,
      error: this.error,
      urls: this.listening ? hosts.map((a) => `${scheme}://${a}:${port}`) : [],
      sessions: this.state.sessions.list(),
    };
  }

  private async applyNow() {
    await this.close();
    const h = this.state.settings.get().host;
    if (h.mode === 'offline') return;
    if (!h.passwordHash) {
      this.error = 'Set a password before sharing the app.';
      return;
    }
    if (h.mode === 'internet' && h.https === 'off' && !h.behindProxy) {
      this.error = 'Sharing over the internet needs HTTPS (or a reverse proxy on this computer).';
      return;
    }
    try {
      const https = await tlsFor(h, this.state.dataDir);
      const app = await buildApp({
        access: 'remote',
        state: this.state,
        uiDir: this.opts.uiDir,
        logger: this.opts.logger,
        mode: h.mode,
        https,
        behindProxy: h.mode === 'internet' && h.behindProxy,
      });
      try {
        if (h.mode === 'internet' && h.behindProxy) {
          await app.listen({ host: '127.0.0.1', port: h.port });
        } else {
          // Every network this computer is on, IPv6 too where the system has it.
          await app
            .listen({ host: '::', port: h.port })
            .catch(async (err: NodeJS.ErrnoException) => {
              if (err.code !== 'EAFNOSUPPORT' && err.code !== 'EADDRNOTAVAIL') throw err;
              await app.listen({ host: '0.0.0.0', port: h.port });
            });
        }
      } catch (err) {
        await app.close();
        throw err;
      }
      this.app = app;
      this.listening = { port: h.port, https: !!https };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      this.error =
        code === 'EADDRINUSE'
          ? `Port ${h.port} is in use by another program. Choose another port.`
          : code === 'EACCES'
            ? `This computer won't let the app use port ${h.port}. Choose another port.`
            : `Could not start sharing: ${(err as Error).message}`;
    }
  }

  private async close() {
    this.error = null;
    this.listening = null;
    const app = this.app;
    this.app = null;
    await app?.close();
  }
}
