import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { MAGIC_ABILITY, type Entry, type MagicSystemDetail } from '@wb/core/shared';
import { codexApi, useCodexMutation } from '@/lib/queries';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { FieldRow, Input, Select } from '@/components/ui/Field';
import { toastError } from '@/components/ui/Toast';

const text = (e: Entry, k: string) => {
  const v = e.fields[k];
  return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
};

export function AbilitiesTab({
  detail,
  selected,
  onSelect,
}: {
  detail: MagicSystemDetail;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const [school, setSchool] = useState<string>('all');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const schoolName = (id: string | null) =>
    detail.schools.find((s) => s.id === id)?.name ?? 'Unsorted';

  const rows = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase();
    return detail.abilities
      .filter((a) => school === 'all' || a.parentId === school)
      .filter(
        (a) =>
          !needle ||
          a.name.toLocaleLowerCase().includes(needle) ||
          a.summary.toLocaleLowerCase().includes(needle),
      )
      .sort(
        (a, b) =>
          schoolName(a.parentId).localeCompare(schoolName(b.parentId)) ||
          Number(text(a, 'tier') || 0) - Number(text(b, 'tier') || 0) ||
          a.name.localeCompare(b.name),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.abilities, detail.schools, school, q]);

  return (
    <div className="px-4 sm:px-8 py-6">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select
          aria-label="Filter by school"
          value={school}
          onChange={(e) => setSchool(e.target.value)}
          className="w-auto"
        >
          <option value="all">All schools</option>
          {detail.schools.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <Input
          aria-label="Filter abilities"
          placeholder="Filter by name or summary"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="w-[16rem]"
        />
        <Button
          className="ml-auto"
          disabled={detail.schools.length === 0}
          onClick={() => setAdding(true)}
          title={detail.schools.length === 0 ? 'Add a school first' : undefined}
        >
          <Plus className="size-4" /> Add spell or ability
        </Button>
      </div>

      {detail.abilities.length === 0 ? (
        <EmptyState
          title="No spells or abilities yet"
          action={
            detail.schools.length > 0 && (
              <Button onClick={() => setAdding(true)}>Add the first one</Button>
            )
          }
        >
          {detail.schools.length === 0
            ? 'Add a school in the Schools section first; abilities belong to a school.'
            : 'What can practitioners actually do?'}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-card border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-muted">
              <tr>
                {['Name', 'School', 'Tier', 'Cost', 'Casting time', 'Range', 'Duration'].map(
                  (h) => (
                    <th key={h} scope="col" className="px-3 py-2 font-medium">
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((a) => (
                <tr
                  key={a.id}
                  className={cn(
                    'cursor-pointer hover:bg-bg',
                    a.id === selected && 'bg-accent-soft',
                  )}
                  onClick={() => onSelect(a.id)}
                >
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="text-left font-medium hover:text-accent"
                      onClick={() => onSelect(a.id)}
                    >
                      {a.name}
                    </button>
                    {a.summary && (
                      <div className="line-clamp-1 text-xs text-muted">{a.summary}</div>
                    )}
                  </td>
                  <td className="px-3 py-2">{schoolName(a.parentId)}</td>
                  <td className="px-3 py-2 tabular-nums">{text(a, 'tier') || <Missing />}</td>
                  <td className="px-3 py-2">{text(a, 'cost') || <Missing />}</td>
                  <td className="px-3 py-2">{text(a, 'castingTime')}</td>
                  <td className="px-3 py-2">{text(a, 'range')}</td>
                  <td className="px-3 py-2">{text(a, 'duration')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && (
            <p className="px-3 py-4 text-sm text-muted">Nothing matches these filters.</p>
          )}
        </div>
      )}

      <AddAbilityDialog
        open={adding}
        onOpenChange={setAdding}
        detail={detail}
        defaultSchool={school === 'all' ? (detail.schools[0]?.id ?? '') : school}
        onCreated={onSelect}
      />
    </div>
  );
}

function Missing() {
  return <span className="text-muted">Not set</span>;
}

function AddAbilityDialog({
  open,
  onOpenChange,
  detail,
  defaultSchool,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  detail: MagicSystemDetail;
  defaultSchool: string;
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [school, setSchool] = useState(defaultSchool);
  const [tier, setTier] = useState('1');
  const [cost, setCost] = useState('');
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName('');
      setSchool(defaultSchool);
      setTier('1');
      setCost('');
    }
  }
  const create = useCodexMutation(codexApi.createEntry);
  const submit = () =>
    create.mutate(
      {
        type: MAGIC_ABILITY,
        name: name.trim(),
        parentId: school,
        fields: { tier: Number(tier) || null, cost },
      },
      {
        onSuccess: (e) => {
          onOpenChange(false);
          onCreated(e.id);
        },
        onError: toastError,
      },
    );

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add a spell or ability"
      width="w-[28rem]"
      footer={
        <>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!name.trim() || !school || create.isPending} onClick={submit}>
            Add spell or ability
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <FieldRow label="Name" className="col-span-2">
          {(id) => (
            <Input id={id} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          )}
        </FieldRow>
        <FieldRow label="School" className="col-span-2">
          {(id) => (
            <Select id={id} value={school} onChange={(e) => setSchool(e.target.value)}>
              {detail.schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
        </FieldRow>
        <FieldRow label="Tier">
          {(id) => (
            <Input
              id={id}
              type="number"
              min={1}
              value={tier}
              onChange={(e) => setTier(e.target.value)}
            />
          )}
        </FieldRow>
        <FieldRow label="Cost">
          {(id) => (
            <Input
              id={id}
              value={cost}
              placeholder="What it takes"
              onChange={(e) => setCost(e.target.value)}
            />
          )}
        </FieldRow>
      </div>
      <p className="mt-3 text-xs text-muted">
        Everything else (components, range, effect, counters) is in the editor that opens next.
      </p>
    </Dialog>
  );
}
