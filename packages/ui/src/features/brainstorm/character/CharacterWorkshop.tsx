import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  Link2,
  Pin,
  PinOff,
  Plus,
  Send,
  Shuffle,
  SkipForward,
  Trash2,
} from 'lucide-react';
import {
  ARC_FIELD,
  CORE_FIELDS,
  CORE_LINKS,
  appendText,
  INTERVIEW_QUESTIONS,
  QUESTION_GROUPS,
  VOICE_FIELDS,
  VOICE_MOMENTS,
  suggestField,
  newPlanId,
  newSeed,
  seededRandom,
  type Brainstorm,
  type CharacterWorkshop as Workshop,
  type Entry,
  type InterviewAnswer,
  type QuestionGroup,
  type VoiceMoment,
} from '@wb/core/shared';
import { assetUrl } from '@/lib/api';
import {
  codexApi,
  useBrainstorms,
  useCodexMutation,
  useCreateBrainstorm,
  useEntries,
  useTemplates,
  useUpdateBrainstorm,
} from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Select, Textarea } from '@/components/ui/Field';
import { Portrait } from '@/components/ui/Portrait';
import { Segmented } from '@/components/ui/Segmented';
import { toast, toastError } from '@/components/ui/Toast';
import { AutoText } from '../AutoText';
import { EntryChips } from '../EntrySlots';
import { SendToEntry, type SendItem } from './SendToEntry';
import { ListPane } from '@/components/ui/SidePane';

/** Find a character: their core, an interview answered in their voice, and how they sound. */
export function CharacterWorkshop() {
  const characters = useEntries('character');
  const workshops = useBrainstorms('character');
  const { brainstormCharacterId, openBrainstorm } = useUi();
  const list = useMemo(
    () => [...(characters.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [characters.data],
  );
  const started = new Set(
    (workshops.data ?? []).filter((w) => hasContent(w.data)).map((w) => w.subjectId),
  );
  const current = list.find((c) => c.id === brainstormCharacterId);

  return (
    <div className="flex h-full min-h-0 max-lg:flex-col">
      <ListPane
        label="Characters"
        current={current?.name}
        className="w-[16rem] shrink-0 overflow-y-auto border-r bg-surface p-2"
      >
        <h2 className="px-2 pt-1 pb-2 font-ui text-sm font-medium text-muted">Characters</h2>
        {list.length === 0 && (
          <p className="px-2 text-sm text-muted">
            Add characters in the Codex to work on them here.
          </p>
        )}
        <ul>
          {list.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => openBrainstorm('characters', { characterId: c.id })}
                className={cn(
                  'flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left',
                  c.id === current?.id ? 'bg-accent-soft' : 'hover:bg-bg',
                )}
              >
                <Portrait shape="circle" name={c.name} image={assetUrl(c.image)} size="1.75rem" />
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                {started.has(c.id) && (
                  <span aria-label="Workshop started" className="size-1.5 rounded-full bg-accent" />
                )}
              </button>
            </li>
          ))}
        </ul>
      </ListPane>
      <div className="min-w-0 flex-1 overflow-y-auto px-4 sm:px-8 py-6">
        {current ? (
          workshops.data && (
            <WorkshopFor
              key={current.id}
              entry={current}
              workshop={workshops.data.find((w) => w.subjectId === current.id)}
            />
          )
        ) : (
          <EmptyState title="Find your characters">
            Choose a character to work out what drives them, interview them in their own voice, and
            hear how they sound next to the others.
          </EmptyState>
        )}
      </div>
    </div>
  );
}

function WorkshopFor({ entry, workshop }: { entry: Entry; workshop?: Brainstorm<'character'> }) {
  const create = useCreateBrainstorm();
  const update = useUpdateBrainstorm('character');
  const openEntry = useUi((s) => s.openEntry);
  const [view, setView] = useState<'core' | 'interview' | 'voice'>('core');

  // One workshop per character, made the first time they are opened here.
  const asked = useRef(false);
  useEffect(() => {
    if (workshop || asked.current) return;
    asked.current = true;
    create.mutate({ kind: 'character', subjectId: entry.id }, { onError: toastError });
  }, [workshop, create, entry.id]);

  const set = (dataPatch: Partial<Workshop>) => {
    if (workshop) update.mutate({ id: workshop.id, dataPatch }, { onError: toastError });
  };
  const data: Workshop = workshop?.data ?? {
    core: {
      want: '',
      need: '',
      wound: '',
      lie: '',
      fear: '',
      contradiction: '',
      secret: '',
      arcFrom: '',
      arcTo: '',
    },
    answers: [],
    skipped: [],
    voice: {
      register: '',
      rhythm: '',
      favourite: '',
      never: '',
      tics: '',
      notices: '',
      sample: '',
    },
    moments: [],
  };

  return (
    <div className="mx-auto max-w-[52rem]">
      <div className="flex flex-wrap items-center gap-4">
        <Portrait shape="circle" name={entry.name} image={assetUrl(entry.image)} size="3.5rem" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-heading text-2xl">{entry.name}</h2>
          {entry.summary && <p className="line-clamp-2 text-sm text-muted">{entry.summary}</p>}
        </div>
        <Button variant="quiet" size="sm" onClick={() => openEntry(entry.id)}>
          <ExternalLink className="size-3.5" /> Open in Codex
        </Button>
      </div>
      <Segmented
        className="mt-5"
        label="Workshop"
        value={view}
        onChange={setView}
        options={[
          { value: 'core', label: 'Core' },
          {
            value: 'interview',
            label: `Interview${data.answers.length ? ` (${data.answers.length})` : ''}`,
          },
          { value: 'voice', label: 'Voice' },
        ]}
      />
      <div className="mt-5">
        {view === 'core' && <Core entry={entry} data={data} set={set} />}
        {view === 'interview' && <Interview entry={entry} data={data} set={set} />}
        {view === 'voice' && <Voice entry={entry} data={data} set={set} />}
      </div>
    </div>
  );
}

type SetFn = (p: Partial<Workshop>) => void;

function hasContent(w: Workshop) {
  return (
    w.answers.length > 0 ||
    w.moments.length > 0 ||
    Object.values(w.core).some((v) => v.trim()) ||
    Object.values(w.voice).some((v) => v.trim())
  );
}

/** Who has a field for each linked core item, and saves into the entry. */
function useEntryFields(entry: Entry) {
  const templates = useTemplates().data ?? [];
  const update = useCodexMutation(codexApi.updateEntry);
  const keys = templates.find((t) => t.type === entry.type)?.fields.map((f) => f.key) ?? [];
  const text = (key: string) => {
    const v = entry.fields[key];
    return typeof v === 'string' ? v : '';
  };
  const save = (fieldsPatch: Record<string, string>) =>
    update.mutate({ id: entry.id, fieldsPatch }, { onError: toastError });
  return { keys, text, save, update };
}

function LinkedMark() {
  return (
    <span
      className="ml-1.5 inline-flex items-center gap-0.5 text-xs font-normal text-muted"
      title="The same text as in the Codex entry: change it in either place."
    >
      <Link2 className="size-3" /> Codex
    </span>
  );
}

function Core({ entry, data, set }: { entry: Entry; data: Workshop; set: SetFn }) {
  const { keys, text, save, update } = useEntryFields(entry);
  const field = (k: string) => (keys.includes(k) ? k : null);
  const arc = field(ARC_FIELD);
  const backstory = field('backstory');
  const wound = data.core.wound.trim();
  const inBackstory = !!wound && text('backstory').includes(wound);

  return (
    <div>
      <p className="text-sm text-muted">
        Start here. A character with a clear want, need and wound gives every interview answer
        something to push against. Boxes marked <LinkedMark /> are the same text as {entry.name}’s
        Codex entry.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-x-5 gap-y-4">
        {CORE_FIELDS.filter((f) => !(arc && (f.key === 'arcFrom' || f.key === 'arcTo'))).map(
          (f) => {
            const linked = CORE_LINKS[f.key] ? field(CORE_LINKS[f.key]!) : null;
            return (
              <label key={f.key} className="block">
                <span className="block text-sm font-medium">
                  {f.label}
                  {linked && <LinkedMark />}
                </span>
                <AutoText
                  aria-label={f.label}
                  placeholder={f.hint}
                  value={linked ? text(linked) : data.core[f.key]}
                  onSave={(v) =>
                    linked ? save({ [linked]: v }) : set({ core: { ...data.core, [f.key]: v } })
                  }
                />
                {f.key === 'wound' && backstory && wound && (
                  <button
                    type="button"
                    disabled={inBackstory || update.isPending}
                    className="mt-1 inline-flex items-center gap-1 text-xs text-accent hover:underline disabled:text-muted disabled:no-underline"
                    onClick={() =>
                      update.mutate(
                        {
                          id: entry.id,
                          fieldsPatch: { backstory: appendText(text('backstory'), wound) },
                        },
                        {
                          onSuccess: () => toast(`Added to ${entry.name}’s backstory`),
                          onError: toastError,
                        },
                      )
                    }
                  >
                    {inBackstory ? (
                      'In the backstory'
                    ) : (
                      <>
                        <Send className="size-3" /> Add to Backstory
                      </>
                    )}
                  </button>
                )}
              </label>
            );
          },
        )}
        {arc && (
          <label className="col-span-2 block">
            <span className="block text-sm font-medium">
              Character arc
              <LinkedMark />
            </span>
            <AutoText
              aria-label="Character arc"
              placeholder="From who they are on page one to who the story turns them into."
              value={text(arc)}
              onSave={(v) => save({ [arc]: v })}
            />
          </label>
        )}
      </div>
    </div>
  );
}

function Interview({ entry, data, set }: { entry: Entry; data: Workshop; set: SetFn }) {
  const [group, setGroup] = useState<QuestionGroup | 'all'>('all');
  const [seed, setSeed] = useState(newSeed);
  const [own, setOwn] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const answered = new Set(data.answers.map((a) => a.questionId));
  const pool = INTERVIEW_QUESTIONS.filter(
    (q) =>
      (group === 'all' || q.group === group) && !answered.has(q.id) && !data.skipped.includes(q.id),
  );
  const question = pool.length ? pool[Math.floor(seededRandom(seed)() * pool.length)] : undefined;
  const asking = own ?? question?.text;

  const keep = () => {
    if (!asking || !draft.trim()) return;
    const answer: InterviewAnswer = {
      id: newPlanId(),
      questionId: own === null ? (question?.id ?? null) : null,
      question: asking,
      answer: draft.trim(),
      pinned: false,
    };
    set({ answers: [...data.answers, answer] });
    setDraft('');
    setOwn(null);
    setSeed(newSeed());
  };
  const change = (id: string, p: Partial<InterviewAnswer>) =>
    set({ answers: data.answers.map((a) => (a.id === id ? { ...a, ...p } : a)) });
  const ordered = [...data.answers].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  const items: SendItem[] = ordered.map((a) => ({
    label: a.question,
    text: a.answer,
    suggest: suggestField(a.questionId, ['personality', 'backstory', 'voice']),
  }));

  return (
    <div>
      <div className="rounded-card border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Select
            aria-label="Kind of question"
            value={group}
            onChange={(e) => {
              setGroup(e.target.value as QuestionGroup | 'all');
              setOwn(null);
            }}
            className="h-8 w-auto py-0 text-sm"
          >
            <option value="all">Any question</option>
            {Object.entries(QUESTION_GROUPS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
          <div className="flex items-center gap-1">
            <Button variant="quiet" size="sm" onClick={() => setOwn('')}>
              <Plus className="size-3.5" /> My own question
            </Button>
            {question && own === null && (
              <>
                <Button variant="quiet" size="sm" onClick={() => setSeed(newSeed())}>
                  <Shuffle className="size-3.5" /> Another
                </Button>
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={() => {
                    set({ skipped: [...data.skipped, question.id] });
                    setSeed(newSeed());
                  }}
                >
                  <SkipForward className="size-3.5" /> Skip for good
                </Button>
              </>
            )}
          </div>
        </div>
        {own !== null ? (
          <input
            aria-label="Your question"
            autoFocus
            className="mt-4 w-full bg-transparent font-heading text-xl outline-none"
            placeholder="Ask them anything…"
            value={own}
            onChange={(e) => setOwn(e.target.value)}
          />
        ) : asking ? (
          <p className="mt-4 font-heading text-xl">{asking}</p>
        ) : (
          <p className="mt-4 text-muted">
            You’ve been through every question here.{' '}
            {data.skipped.length > 0 && (
              <button
                type="button"
                className="text-accent hover:underline"
                onClick={() => set({ skipped: [] })}
              >
                Bring back the {data.skipped.length} skipped
              </button>
            )}
          </p>
        )}
        {asking !== undefined && (
          <>
            <Textarea
              aria-label="Answer"
              className="mt-3 font-manuscript"
              placeholder={`Answer as ${entry.name} would, in their words…`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <div className="mt-2 flex justify-end">
              <Button size="sm" disabled={!draft.trim() || !asking.trim()} onClick={keep}>
                Keep answer
              </Button>
            </div>
          </>
        )}
      </div>

      {ordered.length > 0 && (
        <section className="mt-6">
          <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
            <div>
              <h3 className="font-ui text-sm font-medium text-muted">What {entry.name} said</h3>
              <p className="text-xs text-muted">
                Pinned answers also show in {entry.name}’s Codex entry.
              </p>
            </div>
            <Button variant="quiet" size="sm" onClick={() => setSending(true)}>
              <Send className="size-3.5" /> Add to entry…
            </Button>
          </div>
          <ul className="mt-2 space-y-3">
            {ordered.map((a) => (
              <li key={a.id} className="rounded-card border bg-surface p-3">
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 text-sm font-medium">{a.question}</p>
                  <Button
                    variant="quiet"
                    size="icon-sm"
                    aria-label={a.pinned ? 'Unpin answer' : 'Pin answer'}
                    onClick={() => change(a.id, { pinned: !a.pinned })}
                  >
                    {a.pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
                  </Button>
                  <Button
                    variant="quiet"
                    size="icon-sm"
                    aria-label="Delete answer"
                    onClick={() => set({ answers: data.answers.filter((x) => x.id !== a.id) })}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
                <AutoText
                  aria-label={`Answer to ${a.question}`}
                  className="mt-1 font-manuscript"
                  value={a.answer}
                  onSave={(answer) => change(a.id, { answer })}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      <SendToEntry entry={entry} items={items} open={sending} onOpenChange={setSending} />
    </div>
  );
}

function Voice({ entry, data, set }: { entry: Entry; data: Workshop; set: SetFn }) {
  const entries = useEntries().data ?? [];
  const [sending, setSending] = useState(false);
  const items: SendItem[] = VOICE_FIELDS.filter((f) => data.voice[f.key].trim()).map((f) => ({
    label: f.label,
    text: data.voice[f.key],
    suggest: 'voice',
  }));
  const setMoments = (moments: VoiceMoment[]) => set({ moments });
  const addMoment = () => {
    const unused = VOICE_MOMENTS.filter((m) => !data.moments.some((x) => x.situation === m));
    const situation = (unused.length ? unused : VOICE_MOMENTS)[
      Math.floor(Math.random() * (unused.length || VOICE_MOMENTS.length))
    ]!;
    setMoments([{ id: newPlanId(), situation, lines: { [entry.id]: '' } }, ...data.moments]);
  };

  return (
    <div>
      <div className="grid grid-cols-2 gap-x-5 gap-y-4">
        {VOICE_FIELDS.map((f) => (
          <label key={f.key} className={cn('block', f.key === 'sample' && 'col-span-2')}>
            <span className="block text-sm font-medium">{f.label}</span>
            <AutoText
              aria-label={f.label}
              placeholder={f.hint}
              className={f.key === 'sample' ? 'font-manuscript' : undefined}
              value={data.voice[f.key]}
              onSave={(v) => set({ voice: { ...data.voice, [f.key]: v } })}
            />
          </label>
        ))}
      </div>
      {items.length > 0 && (
        <Button className="mt-4" variant="secondary" size="sm" onClick={() => setSending(true)}>
          <Send className="size-3.5" /> Add to {entry.name}’s entry…
        </Button>
      )}

      <section className="mt-8">
        <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
          <div>
            <h3 className="font-heading text-lg">Same moment, many voices</h3>
            <p className="text-sm text-muted">
              Write what each character would say in the same situation, side by side. If the lines
              could be swapped, the voices need more work.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={addMoment}>
            <Plus className="size-3.5" /> New moment
          </Button>
        </div>
        <ul className="mt-3 space-y-4">
          {data.moments.map((m) => {
            const who = Object.keys(m.lines);
            const setMoment = (p: Partial<VoiceMoment>) =>
              setMoments(data.moments.map((x) => (x.id === m.id ? { ...x, ...p } : x)));
            return (
              <li key={m.id} className="rounded-card border bg-surface p-4">
                <div className="flex items-start gap-2">
                  <AutoText
                    multiline={false}
                    aria-label="Situation"
                    className="flex-1 font-medium"
                    value={m.situation}
                    onSave={(situation) => setMoment({ situation })}
                  />
                  <Button
                    variant="quiet"
                    size="icon"
                    aria-label="Delete moment"
                    onClick={() => setMoments(data.moments.filter((x) => x.id !== m.id))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                <div className="mt-3">
                  <EntryChips
                    label="this moment"
                    type="character"
                    value={who}
                    onChange={(ids) =>
                      setMoment({
                        lines: Object.fromEntries(ids.map((id) => [id, m.lines[id] ?? ''])),
                      })
                    }
                  />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  {who.map((id) => {
                    const name = entries.find((e) => e.id === id)?.name ?? 'Someone';
                    return (
                      <label key={id} className="block">
                        <span className="block text-sm font-medium">{name}</span>
                        <AutoText
                          aria-label={`${name}’s line`}
                          className="font-manuscript"
                          placeholder={`What would ${name} say?`}
                          value={m.lines[id] ?? ''}
                          onSave={(v) => setMoment({ lines: { ...m.lines, [id]: v } })}
                        />
                      </label>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      <SendToEntry entry={entry} items={items} open={sending} onOpenChange={setSending} />
    </div>
  );
}
