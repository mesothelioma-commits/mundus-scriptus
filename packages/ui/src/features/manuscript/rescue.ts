/**
 * Scene text that could not be saved because another device switched the shared world (or
 * the editor closed while a conflict was undecided). It is kept in this browser's storage,
 * and offered back the next time the scene is opened in that world.
 */
export interface RescuedScene {
  worldId: string;
  sceneId: string;
  title: string;
  content: unknown;
  text: string;
  at: string;
}

const KEY = 'wb:rescued-scenes';

function readAll(): RescuedScene[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? (raw as RescuedScene[]) : [];
  } catch {
    return [];
  }
}

function writeAll(list: RescuedScene[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage full: nothing more can be done from here.
  }
}

export function rescueScene(r: Omit<RescuedScene, 'at'>) {
  const others = readAll().filter((x) => !(x.worldId === r.worldId && x.sceneId === r.sceneId));
  writeAll([...others, { ...r, at: new Date().toISOString() }]);
}

export function rescuedFor(worldId: string, sceneId: string): RescuedScene | null {
  return readAll().find((x) => x.worldId === worldId && x.sceneId === sceneId) ?? null;
}

export function dropRescued(worldId: string, sceneId: string) {
  writeAll(readAll().filter((x) => !(x.worldId === worldId && x.sceneId === sceneId)));
}
