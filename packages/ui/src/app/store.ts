import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Area = 'manuscript' | 'codex' | 'tools' | 'maps' | 'settings' | 'network';
/** How wide the writing page is: the whole window, wide, or a printed book's line length. */
export type EditorWidth = 'full' | 'wide' | 'book';
export type PanelTab = 'reference' | 'comments' | 'plan';
export type BrainstormTab = 'board' | 'characters' | 'structure' | 'scenes';

interface UiState {
  area: Area;
  /** Scene open in the manuscript editor. */
  sceneId: string | null;
  /** The Manuscript area shows its bookshelf rather than the editor. */
  shelf: boolean;
  /** The scene last open in each book, to carry on where you left off. */
  lastScenes: Record<string, string>;
  /** Entry open in the codex area. */
  codexEntryId: string | null;
  /** Entry type filter in the codex area (null = all). */
  codexType: string | null;
  /** Entry shown in the reference panel beside the manuscript. */
  panelEntryId: string | null;
  panelOpen: boolean;
  /** Which tab the side panel shows beside the manuscript. */
  panelTab: PanelTab;
  /** Pinned reference entries, per world id. */
  pins: Record<string, string[]>;
  /** Underline known names that are not linked yet. */
  detectNames: boolean;
  editorWidth: EditorWidth;
  /** Widths the writer dragged the binder and reference panel to, in pixels (null = default). */
  binderWidth: number | null;
  panelWidth: number | null;
  /** Open tool in the Tools area, and the magic system open in it. */
  tool: string | null;
  magicSystemId: string | null;
  /** Map open in the Maps area. */
  mapId: string | null;
  /** Timeline: calendar used for display, and the selected event. */
  calendarId: string | null;
  timelineEventId: string | null;
  /** Government open in the Governments tool. */
  governmentId: string | null;
  /** Settlement open in the Settlement builder. */
  settlementId: string | null;
  techId: string | null;
  /** Faction open in the Factions tool, and the person selected in Family trees. */
  factionId: string | null;
  familyPersonId: string | null;
  /** Brainstorm tool: open tab, and the board, character and book open in it. */
  brainstormTab: BrainstormTab;
  brainstormBoardId: string | null;
  brainstormCharacterId: string | null;
  brainstormBookId: string | null;

  setArea: (area: Area) => void;
  openScene: (id: string | null) => void;
  showShelf: () => void;
  rememberScene: (bookId: string, sceneId: string) => void;
  openEntry: (id: string | null) => void;
  setCodexType: (type: string | null) => void;
  showInPanel: (id: string | null) => void;
  togglePanel: () => void;
  setPanelTab: (tab: PanelTab) => void;
  togglePin: (worldId: string, entryId: string) => void;
  setDetectNames: (on: boolean) => void;
  setEditorWidth: (w: EditorWidth) => void;
  setBinderWidth: (px: number | null) => void;
  setPanelWidth: (px: number | null) => void;
  openTool: (tool: string | null) => void;
  openMagicSystem: (id: string | null) => void;
  openMap: (id: string | null) => void;
  setCalendar: (id: string | null) => void;
  openTimelineEvent: (id: string | null) => void;
  openGovernment: (id: string | null) => void;
  openSettlement: (id: string | null) => void;
  openTechnology: (id: string | null) => void;
  openFaction: (id: string | null) => void;
  openFamily: (personId: string | null) => void;
  openBrainstorm: (
    tab: BrainstormTab,
    open?: { boardId?: string | null; characterId?: string | null; bookId?: string | null },
  ) => void;
  resetForWorld: () => void;
}

export const useUi = create<UiState>()(
  persist(
    (set, get) => ({
      area: 'manuscript',
      sceneId: null,
      shelf: true,
      lastScenes: {},
      codexEntryId: null,
      codexType: null,
      panelEntryId: null,
      panelOpen: true,
      panelTab: 'reference',
      pins: {},
      detectNames: true,
      editorWidth: 'full',
      binderWidth: null,
      panelWidth: null,
      tool: null,
      magicSystemId: null,
      mapId: null,
      calendarId: null,
      timelineEventId: null,
      governmentId: null,
      settlementId: null,
      techId: null,
      factionId: null,
      familyPersonId: null,
      brainstormTab: 'board',
      brainstormBoardId: null,
      brainstormCharacterId: null,
      brainstormBookId: null,

      setArea: (area) => set({ area }),
      openScene: (sceneId) => set({ sceneId, area: 'manuscript', shelf: false }),
      showShelf: () => set({ area: 'manuscript', shelf: true }),
      rememberScene: (bookId, sceneId) =>
        get().lastScenes[bookId] === sceneId ||
        set({ lastScenes: { ...get().lastScenes, [bookId]: sceneId } }),
      openEntry: (codexEntryId) => set({ codexEntryId, area: 'codex' }),
      setCodexType: (codexType) => set({ codexType, codexEntryId: null }),
      showInPanel: (panelEntryId) =>
        set({ panelEntryId, panelOpen: panelEntryId ? true : get().panelOpen }),
      togglePanel: () => set({ panelOpen: !get().panelOpen }),
      setPanelTab: (panelTab) => set({ panelTab }),
      togglePin: (worldId, entryId) => {
        const current = get().pins[worldId] ?? [];
        const next = current.includes(entryId)
          ? current.filter((id) => id !== entryId)
          : [...current, entryId];
        set({ pins: { ...get().pins, [worldId]: next } });
      },
      setDetectNames: (detectNames) => set({ detectNames }),
      setEditorWidth: (editorWidth) => set({ editorWidth }),
      setBinderWidth: (binderWidth) => set({ binderWidth }),
      setPanelWidth: (panelWidth) => set({ panelWidth }),
      openTool: (tool) => set({ tool, area: 'tools' }),
      openMagicSystem: (magicSystemId) => set({ magicSystemId, tool: 'magic', area: 'tools' }),
      openMap: (mapId) => set({ mapId, area: 'maps' }),
      setCalendar: (calendarId) => set({ calendarId }),
      openGovernment: (governmentId) => set({ governmentId, tool: 'government', area: 'tools' }),
      openSettlement: (settlementId) => set({ settlementId, tool: 'settlement', area: 'tools' }),
      openTechnology: (techId) => set({ techId, tool: 'technology', area: 'tools' }),
      openFaction: (factionId) => set({ factionId, tool: 'factions', area: 'tools' }),
      openFamily: (familyPersonId) => set({ familyPersonId, tool: 'family', area: 'tools' }),
      openBrainstorm: (brainstormTab, open = {}) =>
        set({
          brainstormTab,
          tool: 'brainstorm',
          area: 'tools',
          ...(open.boardId !== undefined ? { brainstormBoardId: open.boardId } : {}),
          ...(open.characterId !== undefined ? { brainstormCharacterId: open.characterId } : {}),
          ...(open.bookId !== undefined ? { brainstormBookId: open.bookId } : {}),
        }),
      openTimelineEvent: (timelineEventId) =>
        set({ timelineEventId, tool: 'timeline', area: 'tools' }),
      resetForWorld: () =>
        set({
          sceneId: null,
          shelf: true,
          lastScenes: {},
          codexEntryId: null,
          codexType: null,
          panelEntryId: null,
          area: 'manuscript',
          tool: null,
          magicSystemId: null,
          mapId: null,
          timelineEventId: null,
          governmentId: null,
          settlementId: null,
          techId: null,
          factionId: null,
          familyPersonId: null,
          brainstormBoardId: null,
          brainstormCharacterId: null,
          brainstormBookId: null,
          // Calendars belong to a world; the next world picks its own first calendar.
          calendarId: null,
        }),
    }),
    {
      name: 'wb.ui',
      partialize: (s) => ({
        panelOpen: s.panelOpen,
        panelTab: s.panelTab,
        pins: s.pins,
        area: s.area,
        sceneId: s.sceneId,
        lastScenes: s.lastScenes,
        detectNames: s.detectNames,
        editorWidth: s.editorWidth,
        binderWidth: s.binderWidth,
        panelWidth: s.panelWidth,
        calendarId: s.calendarId,
      }),
    },
  ),
);
