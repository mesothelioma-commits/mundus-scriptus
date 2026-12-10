/**
 * Counts every change made through the API, remembering which page (client id) made each
 * recent one. A page asks "anything new since revision N not made by me?" and refetches only
 * then, so its own typing never makes it reload what it is showing.
 */
export class ChangeLog {
  private revision = 0;
  private recent: { rev: number; client: string }[] = [];
  private static readonly KEEP = 500;

  get current() {
    return this.revision;
  }

  bump(client: string) {
    this.revision += 1;
    this.recent.push({ rev: this.revision, client });
    if (this.recent.length > ChangeLog.KEEP)
      this.recent.splice(0, this.recent.length - ChangeLog.KEEP);
  }

  /** Was anything after `since` made by another page? Unknown history counts as yes. */
  foreignSince(since: number, client: string): boolean {
    if (since >= this.revision) return false;
    const oldest = this.recent[0]?.rev ?? this.revision + 1;
    if (since < oldest - 1) return true;
    return this.recent.some((c) => c.rev > since && c.client !== client);
  }
}
