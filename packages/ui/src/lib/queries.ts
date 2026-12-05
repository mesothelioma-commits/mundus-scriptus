import { useMemo } from 'react';
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  hiddenTypes,
  type Brainstorm,
  type BrainstormDataMap,
  type BrainstormKind,
  type CreateBrainstormInput,
  NO_HIGHLIGHT_CHANGES,
  type WorldHighlights,
  type BookDraft,
  type BookDraftFull,
  type Comment,
  type CreateDraftInput,
  type Member,
  type MemberStatus,
  type ParentKind,
  type PartnerKind,
  type Stance,
  type RestoreDraftInput,
  type UpdateDraftInput,
  type WorldTools,
} from '@wb/core/shared';
import type {
  AppSettings,
  Calendar,
  CalendarDef,
  EconomySettings,
  Appearance,
  BinderBook,
  CurrentWorld,
  Entry,
  EntryTemplate,
  Genre,
  GoalsSummary,
  GovernmentDetail,
  SettlementDetail,
  TechSettings,
  MagicSystemDetail,
  MapPin,
  WorldMap,
  Relation,
  Scene,
  Theme,
  WorldSummary,
} from '@wb/core/shared';
import { del, get, patch, post, put } from './api';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 },
  },
});

export const keys = {
  current: ['world', 'current'] as const,
  recent: ['world', 'recent'] as const,
  settings: ['settings'] as const,
  binder: ['binder'] as const,
  scene: (id: string) => ['scene', id] as const,
  templates: ['templates'] as const,
  entries: (type?: string) => ['entries', type ?? 'all'] as const,
  entry: (id: string) => ['entry', id] as const,
  search: (q: string, kind?: string) => ['search', q, kind ?? 'all'] as const,
  goals: ['goals'] as const,
  magicSystems: ['magic', 'systems'] as const,
  magicSystem: (id: string) => ['magic', 'system', id] as const,
  maps: ['maps'] as const,
  map: (id: string) => ['maps', id] as const,
};

// World

export function useCurrentWorld() {
  return useQuery({
    queryKey: keys.current,
    queryFn: () => get<{ current: CurrentWorld | null }>('/worlds/current').then((r) => r.current),
  });
}

export function useRecentWorlds() {
  return useQuery({
    queryKey: keys.recent,
    queryFn: () =>
      get<{
        recent: WorldSummary[];
        worldsDir: string;
        genres: { id: Genre; label: string; description: string }[];
      }>('/worlds/recent'),
  });
}

/** Opening, creating or closing a world swaps every piece of world data. */
function useWorldSwitch<TArgs>(fn: (args: TArgs) => Promise<{ current: CurrentWorld | null }>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (res) => {
      // Drop the old world's data, but keep the queries the app shell is watching:
      // removing an observed query would leave the screen stuck on stale state.
      qc.removeQueries({
        predicate: (q) => q.queryKey[0] !== 'settings' && q.queryKey[0] !== 'world',
      });
      qc.setQueryData(keys.current, res.current);
      void qc.invalidateQueries({ queryKey: keys.recent });
    },
  });
}

export const useCreateWorld = () =>
  useWorldSwitch((input: { name: string; genre: Genre; parentDir?: string }) =>
    post('/worlds', input),
  );
export const useOpenWorld = () => useWorldSwitch((path: string) => post('/worlds/open', { path }));
export const useCloseWorld = () => useWorldSwitch(() => post('/worlds/close'));

export function useForgetWorld() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (path: string) => post('/worlds/forget', { path }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.recent }),
  });
}

export function useRenameWorld() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => patch<{ current: CurrentWorld }>('/worlds/current', { name }),
    onSuccess: (res) => qc.setQueryData(keys.current, res.current),
  });
}

// Settings

export interface SettingsResponse {
  settings: AppSettings;
  presets: Theme[];
}

export function useSettings() {
  return useQuery({
    queryKey: keys.settings,
    queryFn: () => get<SettingsResponse>('/settings'),
    staleTime: Infinity,
  });
}

export function useUpdateAppearance() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ['appearance'],
    mutationFn: (p: Partial<Appearance>) => patch<SettingsResponse>('/settings/appearance', p),
    onMutate: async (p) => {
      // Apply immediately so theme changes feel instant.
      await qc.cancelQueries({ queryKey: keys.settings });
      const prev = qc.getQueryData<SettingsResponse>(keys.settings);
      if (prev) {
        qc.setQueryData<SettingsResponse>(keys.settings, {
          ...prev,
          settings: { ...prev.settings, appearance: { ...prev.settings.appearance, ...p } },
        });
      }
      return { prev };
    },
    onError: (_e, _p, ctx) => ctx?.prev && qc.setQueryData(keys.settings, ctx.prev),
    // A quicker second change is already showing; an older reply mustn't undo it.
    onSuccess: (res) => {
      if (qc.isMutating({ mutationKey: ['appearance'] }) <= 1) qc.setQueryData(keys.settings, res);
    },
  });
}

// Manuscript

export function useBinder() {
  return useQuery({
    queryKey: keys.binder,
    queryFn: () => get<{ books: BinderBook[] }>('/binder').then((r) => r.books),
  });
}

export function useScene(id: string | null) {
  return useQuery({
    queryKey: keys.scene(id ?? ''),
    queryFn: () => get<Scene>(`/scenes/${id}`),
    enabled: !!id,
    staleTime: Infinity,
  });
}

/** A mutation that refreshes the binder afterwards. */
export function useBinderMutation<TArgs, TRes = unknown>(fn: (args: TArgs) => Promise<TRes>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.binder }),
  });
}

// Codex

export function useTemplates() {
  return useQuery({
    queryKey: keys.templates,
    queryFn: () => get<{ templates: EntryTemplate[] }>('/templates').then((r) => r.templates),
  });
}

export function useEntries(type?: string) {
  return useQuery({
    queryKey: keys.entries(type),
    queryFn: () =>
      get<{ entries: Entry[] }>(`/entries${type ? `?type=${encodeURIComponent(type)}` : ''}`).then(
        (r) => r.entries,
      ),
  });
}

export interface EntryDetail {
  entry: Entry;
  relations: Relation[];
  appearances: {
    sceneId: string;
    sceneTitle: string;
    chapterTitle: string;
    bookTitle: string;
    count: number;
  }[];
  children: Entry[];
  maps: { mapId: string; mapName: string; pinId: string }[];
}

export function useEntry(id: string | null) {
  return useQuery({
    queryKey: keys.entry(id ?? ''),
    queryFn: () => get<EntryDetail>(`/entries/${id}`),
    enabled: !!id,
  });
}

/** A mutation that refreshes every codex query afterwards. */
export function useCodexMutation<TArgs, TRes = unknown>(fn: (args: TArgs) => Promise<TRes>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['entries'] });
      void qc.invalidateQueries({ queryKey: ['entry'] });
      void qc.invalidateQueries({ queryKey: keys.templates });
      void qc.invalidateQueries({ queryKey: ['search'] });
      void qc.invalidateQueries({ queryKey: ['magic'] });
      void qc.invalidateQueries({ queryKey: ['timeline'] });
      void qc.invalidateQueries({ queryKey: ['economy'] });
      void qc.invalidateQueries({ queryKey: ['governments'] });
      void qc.invalidateQueries({ queryKey: ['settlements'] });
      void qc.invalidateQueries({ queryKey: ['technology'] });
      void qc.invalidateQueries({ queryKey: ['factions'] });
    },
  });
}

export const codexApi = {
  createEntry: (input: Partial<Entry> & { type: string; name: string }) =>
    post<Entry>('/entries', input),
  updateEntry: ({
    id,
    ...input
  }: Partial<Entry> & { id: string; fieldsPatch?: Record<string, unknown> }) =>
    patch<Entry>(`/entries/${id}`, input),
  deleteEntry: (id: string) => del(`/entries/${id}`),
  createRelation: (input: { fromId: string; toId: string; label: string }) =>
    post<Relation>('/relations', input),
  deleteRelation: (id: string) => del(`/relations/${id}`),
  createTemplate: (t: Omit<EntryTemplate, 'position' | 'builtIn'>) =>
    post<EntryTemplate>('/templates', t),
  updateTemplate: ({
    original,
    ...t
  }: Omit<EntryTemplate, 'position' | 'builtIn'> & { original: string }) =>
    put<EntryTemplate>(`/templates/${encodeURIComponent(original)}`, t),
  deleteTemplate: (type: string) => del(`/templates/${encodeURIComponent(type)}`),
};

export interface SearchHit {
  kind: 'entry' | 'scene';
  id: string;
  title: string;
  snippet: string;
}

export function useSearch(q: string, kind?: 'entry' | 'scene') {
  return useQuery({
    queryKey: keys.search(q, kind),
    queryFn: () =>
      get<{ hits: SearchHit[] }>(
        `/search?q=${encodeURIComponent(q)}${kind ? `&kind=${kind}` : ''}`,
      ).then((r) => r.hits),
    enabled: q.trim().length > 0,
    placeholderData: (prev) => prev,
  });
}

// Goals

export function useGoals() {
  return useQuery({ queryKey: keys.goals, queryFn: () => get<GoalsSummary>('/goals') });
}

export function useSetDailyGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dailyGoal: number | null) => patch<GoalsSummary>('/goals', { dailyGoal }),
    onSuccess: (s) => qc.setQueryData(keys.goals, s),
  });
}

// Magic systems

export function useMagicSystems() {
  return useQuery({
    queryKey: keys.magicSystems,
    queryFn: () => get<{ systems: Entry[] }>('/magic/systems').then((r) => r.systems),
  });
}

export function useMagicArchetypes() {
  return useQuery({
    queryKey: ['magic', 'archetypes'],
    queryFn: () =>
      get<{ archetypes: { id: string; label: string; description: string }[] }>(
        '/magic/archetypes',
      ).then((r) => r.archetypes),
    staleTime: Infinity,
  });
}

export function useMagicSystem(id: string | null) {
  return useQuery({
    queryKey: keys.magicSystem(id ?? ''),
    queryFn: () => get<MagicSystemDetail>(`/magic/systems/${id}`),
    enabled: !!id,
  });
}

export const magicApi = {
  createSystem: (input: { name: string; archetype: string }) =>
    post<Entry>('/magic/systems', input),
  deleteSystem: (id: string) => del(`/magic/systems/${id}`),
};

// Maps

export interface MapDetail {
  map: WorldMap;
  pins: MapPin[];
  parents: WorldMap[];
}

export function useMaps() {
  return useQuery({
    queryKey: keys.maps,
    queryFn: () => get<{ maps: WorldMap[] }>('/maps').then((r) => r.maps),
  });
}

export function useMap(id: string | null) {
  return useQuery({
    queryKey: keys.map(id ?? ''),
    queryFn: () => get<MapDetail>('/maps/' + id),
    enabled: !!id,
  });
}

/** A mutation that refreshes map queries (and entry pages, which list maps) afterwards. */
export function useMapMutation<TArgs, TRes = unknown>(fn: (args: TArgs) => Promise<TRes>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.maps });
      void qc.invalidateQueries({ queryKey: ['entry'] });
    },
  });
}

export const mapApi = {
  createMap: (input: {
    name: string;
    image: string;
    width: number;
    height: number;
    entryId?: string | null;
  }) => post<WorldMap>('/maps', input),
  updateMap: ({ id, ...input }: { id: string; name?: string; entryId?: string | null }) =>
    patch<WorldMap>('/maps/' + id, input),
  deleteMap: (id: string) => del('/maps/' + id),
  createPin: (input: Partial<MapPin> & { mapId: string; x: number; y: number }) =>
    post<MapPin>('/pins', input),
  updatePin: ({ id, ...input }: Partial<MapPin> & { id: string }) =>
    patch<MapPin>('/pins/' + id, input),
  deletePin: (id: string) => del('/pins/' + id),
};

// Timeline

export interface TimelineData {
  calendars: Calendar[];
  events: Entry[];
}

export function useTimeline() {
  return useQuery({ queryKey: ['timeline'], queryFn: () => get<TimelineData>('/timeline') });
}

export function useCalendarMutation<TArgs, TRes = unknown>(fn: (args: TArgs) => Promise<TRes>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['timeline'] }),
  });
}

export const calendarApi = {
  create: (input: { name: string; def: CalendarDef }) => post<Calendar>('/calendars', input),
  update: ({ id, ...input }: { id: string; name: string; def: CalendarDef }) =>
    put<Calendar>('/calendars/' + id, input),
  remove: (id: string) => del('/calendars/' + id),
};

// Economy

export interface EconomyData {
  settings: EconomySettings;
  currencies: Entry[];
  goods: Entry[];
  routes: Entry[];
}

export function useEconomy() {
  return useQuery({ queryKey: ['economy'], queryFn: () => get<EconomyData>('/economy') });
}

export function useSaveEconomySettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (s: EconomySettings) => put<EconomySettings>('/economy/settings', s),
    onMutate: (s) => {
      const prev = qc.getQueryData<EconomyData>(['economy']);
      if (prev) qc.setQueryData<EconomyData>(['economy'], { ...prev, settings: s });
      return { prev };
    },
    onError: (_e, _s, ctx) => ctx?.prev && qc.setQueryData(['economy'], ctx.prev),
  });
}

// Governments

export function useGovernments() {
  return useQuery({
    queryKey: ['governments'],
    queryFn: () =>
      get<{
        governments: Entry[];
        archetypes: { id: string; label: string; description: string }[];
      }>('/governments'),
  });
}

export function useGovernment(id: string | null) {
  return useQuery({
    queryKey: ['governments', id],
    queryFn: () => get<GovernmentDetail>('/governments/' + id),
    enabled: !!id,
  });
}

export const governmentApi = {
  create: (input: { name: string; archetype: string }) => post<Entry>('/governments', input),
  remove: (id: string) => del('/governments/' + id),
};

// Settlements

export function useSettlements() {
  return useQuery({
    queryKey: ['settlements'],
    queryFn: () =>
      get<{ settlements: Entry[]; settlementType: string | null; genre: Genre }>('/settlements'),
  });
}

export function useSettlement(id: string | null) {
  return useQuery({
    queryKey: ['settlements', id],
    queryFn: () => get<SettlementDetail>('/settlements/' + id),
    enabled: !!id,
  });
}

// Technology

export interface TechnologyData {
  settings: TechSettings;
  technologies: Entry[];
}

export function useTechnology() {
  return useQuery({ queryKey: ['technology'], queryFn: () => get<TechnologyData>('/technology') });
}

export function useSaveTechSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (s: TechSettings) => put<TechSettings>('/technology/settings', s),
    onMutate: (s) => {
      const prev = qc.getQueryData<TechnologyData>(['technology']);
      if (prev) qc.setQueryData<TechnologyData>(['technology'], { ...prev, settings: s });
      return { prev };
    },
    onError: (_e, _s, ctx) => ctx?.prev && qc.setQueryData(['technology'], ctx.prev),
  });
}

export const techApi = {
  addStarter: () => post<{ added: number }>('/technology/starter', {}),
};

// Tools in use, and comments

export function useWorldTools() {
  return useQuery({
    queryKey: ['tools'] as const,
    queryFn: () => get<WorldTools>('/tools'),
  });
}

export function useSetWorldTools() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ['tools'],
    mutationFn: (tools: WorldTools) => put<WorldTools>('/tools', tools),
    // Switch at once; an older reply mustn't undo a quicker second change.
    onMutate: async (tools) => {
      await qc.cancelQueries({ queryKey: ['tools'] });
      const prev = qc.getQueryData<WorldTools>(['tools']);
      qc.setQueryData(['tools'], tools);
      return { prev };
    },
    onError: (_e, _t, ctx) => qc.setQueryData(['tools'], ctx?.prev),
    onSuccess: (tools) => {
      if (qc.isMutating({ mutationKey: ['tools'] }) <= 1) qc.setQueryData(['tools'], tools);
    },
  });
}

const NO_TOOLS_OFF: WorldTools = { disabled: [] };

/** Entry types of switched-off tools: kept out of lists, pickers and suggestions. */
export function useHiddenTypes(): Set<string> {
  const tools = useWorldTools().data ?? NO_TOOLS_OFF;
  return useMemo(() => hiddenTypes(tools), [tools]);
}

/** The world's tools settings, with nothing switched off until they load. */
export function useToolsOff(): WorldTools {
  return useWorldTools().data ?? NO_TOOLS_OFF;
}

// Brainstorms

const brainstormKey = (kind: BrainstormKind) => ['brainstorm', kind] as const;

/** Every brainstorm of a kind (the lists are small; views filter by subject themselves). */
export function useBrainstorms<K extends BrainstormKind>(kind: K) {
  return useQuery({
    queryKey: brainstormKey(kind),
    queryFn: () =>
      get<{ brainstorms: Brainstorm<K>[] }>(`/brainstorm?kind=${kind}`).then((r) => r.brainstorms),
  });
}

export function useCreateBrainstorm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBrainstormInput) => post<Brainstorm>('/brainstorm', input),
    onSuccess: (b) =>
      qc.setQueryData<Brainstorm[]>(brainstormKey(b.kind), (old) =>
        old ? [...old.filter((x) => x.id !== b.id), b] : [b],
      ),
  });
}

/**
 * Change a brainstorm: shown at once, saved in the background. Data changes are merged on the
 * server key by key, so only the keys passed are sent.
 */
export function useUpdateBrainstorm<K extends BrainstormKind>(kind: K) {
  const qc = useQueryClient();
  const key = brainstormKey(kind);
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      title?: string;
      subjectId?: string | null;
      dataPatch?: Partial<BrainstormDataMap[K]>;
    }) => patch<Brainstorm<K>>(`/brainstorm/${id}`, body),
    onMutate: ({ id, title, subjectId, dataPatch }) => {
      const prev = qc.getQueryData<Brainstorm<K>[]>(key);
      qc.setQueryData<Brainstorm<K>[]>(key, (old) =>
        old?.map((b) =>
          b.id === id
            ? {
                ...b,
                ...(title !== undefined ? { title } : {}),
                ...(subjectId !== undefined ? { subjectId } : {}),
                data: { ...b.data, ...dataPatch },
              }
            : b,
        ),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(key, ctx.prev),
  });
}

export function useDeleteBrainstorm(kind: BrainstormKind) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => del(`/brainstorm/${id}`),
    onSuccess: (_r, id) =>
      qc.setQueryData<Brainstorm[]>(brainstormKey(kind), (old) => old?.filter((b) => b.id !== id)),
  });
}

// How the manuscript marks codex names

export function useHighlights(): WorldHighlights {
  return (
    useQuery({
      queryKey: ['highlights'] as const,
      queryFn: () => get<WorldHighlights>('/highlights'),
    }).data ?? NO_HIGHLIGHT_CHANGES
  );
}

export function useSetHighlights() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ['highlights'],
    mutationFn: (h: WorldHighlights) => put<WorldHighlights>('/highlights', h),
    onMutate: async (h) => {
      // A reload already on its way would land after this and undo it.
      await qc.cancelQueries({ queryKey: ['highlights'] });
      const prev = qc.getQueryData<WorldHighlights>(['highlights']);
      qc.setQueryData(['highlights'], h);
      return { prev };
    },
    onError: (_e, _h, ctx) => qc.setQueryData(['highlights'], ctx?.prev),
    // A quicker second change is already showing; an older reply mustn't undo it.
    onSuccess: (h) => {
      if (qc.isMutating({ mutationKey: ['highlights'] }) <= 1) qc.setQueryData(['highlights'], h);
    },
  });
}

export function useComments(sceneId?: string) {
  return useQuery({
    queryKey: ['comments', sceneId ?? 'all'] as const,
    queryFn: () =>
      get<{ comments: Comment[] }>(
        `/comments${sceneId ? `?sceneId=${encodeURIComponent(sceneId)}` : ''}`,
      ).then((r) => r.comments),
  });
}

export const commentsApi = {
  create: (input: { id: string; sceneId: string; quote: string; body: string }) =>
    post<Comment>('/comments', input),
  update: ({ id, ...body }: { id: string; body?: string; resolved?: boolean }) =>
    patch<Comment>(`/comments/${id}`, body),
  remove: (id: string) => del(`/comments/${id}`),
};

export function useCommentMutation<TArgs, TRes = unknown>(fn: (args: TArgs) => Promise<TRes>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['comments'] }),
  });
}

// Drafts of a book

export function useDrafts(bookId: string | null) {
  return useQuery({
    queryKey: ['drafts', bookId ?? ''] as const,
    queryFn: () => get<{ drafts: BookDraft[] }>(`/books/${bookId}/drafts`).then((r) => r.drafts),
    enabled: !!bookId,
  });
}

export function useDraft(id: string | null) {
  return useQuery({
    queryKey: ['draft', id ?? ''] as const,
    queryFn: () => get<BookDraftFull>(`/drafts/${id}`),
    enabled: !!id,
    // A saved draft never changes its text.
    staleTime: Infinity,
  });
}

export const draftsApi = {
  create: ({ bookId, ...input }: CreateDraftInput & { bookId: string }) =>
    post<BookDraft>(`/books/${bookId}/drafts`, input),
  update: ({ id, ...input }: UpdateDraftInput & { id: string }) =>
    patch<BookDraft>(`/drafts/${id}`, input),
  remove: (id: string) => del(`/drafts/${id}`),
  restore: ({ id, ...target }: RestoreDraftInput & { id: string }) =>
    post<{ sceneIds: string[]; safety: BookDraft }>(`/drafts/${id}/restore`, target),
};

export function useDraftMutation<TArgs, TRes = unknown>(fn: (args: TArgs) => Promise<TRes>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['drafts'] }),
  });
}

// Factions and family trees

export function useFactions() {
  return useQuery({
    queryKey: ['factions'] as const,
    queryFn: () => get<{ factions: Entry[] }>('/factions').then((r) => r.factions),
  });
}

export const factionApi = {
  create: (input: { name: string; kind?: string; parentId?: string | null }) =>
    post<Entry>('/factions', input),
  setStanding: ({
    id,
    otherId,
    ...body
  }: {
    id: string;
    otherId: string;
    stance: Stance | null;
    note?: string;
  }) => put(`/factions/${id}/standings/${otherId}`, body),
  addMember: ({
    id,
    ...body
  }: {
    id: string;
    entryId: string;
    role?: string;
    status?: MemberStatus;
  }) => post<Member>(`/factions/${id}/members`, body),
  updateMember: ({
    id,
    memberId,
    ...body
  }: {
    id: string;
    memberId: string;
    role?: string;
    status?: MemberStatus;
    note?: string;
  }) => patch<Member>(`/factions/${id}/members/${memberId}`, body),
  removeMember: ({ id, memberId }: { id: string; memberId: string }) =>
    del(`/factions/${id}/members/${memberId}`),
};

export const familyApi = {
  setParent: ({ id, parentId, kind }: { id: string; parentId: string; kind?: ParentKind }) =>
    put(`/family/${id}/parents/${parentId}`, { kind }),
  removeParent: ({ id, parentId }: { id: string; parentId: string }) =>
    del(`/family/${id}/parents/${parentId}`),
  setPartners: ({
    id,
    partnerId,
    kind,
    note,
  }: {
    id: string;
    partnerId: string;
    kind?: PartnerKind;
    note?: string;
  }) => put(`/family/${id}/partners/${partnerId}`, { kind, note }),
  removePartners: ({ id, partnerId }: { id: string; partnerId: string }) =>
    del(`/family/${id}/partners/${partnerId}`),
  addRelative: ({
    id,
    ...body
  }: {
    id: string;
    relation: 'parent' | 'child' | 'partner' | 'sibling';
    entryId?: string;
    name?: string;
    withPartnerId?: string | null;
    kind?: string;
  }) => post<Entry>(`/family/${id}/relatives`, body),
};
