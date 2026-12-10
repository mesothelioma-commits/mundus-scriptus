import { Plus } from 'lucide-react';
import { currentHolder, type Entry } from '@wb/core/shared';
import { assetUrl } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Portrait } from '@/components/ui/Portrait';

interface ChartProps {
  offices: Entry[];
  people: Entry[];
  selected: string | null;
  onSelect: (id: string) => void;
  onAdd: (parentId: string) => void;
}

/**
 * Who answers to whom: the government at the top, its offices below, drawn as a tree with
 * connecting lines. Every card is a button; the + under a card adds an office that reports to it.
 */
export function OrgChart({ government, ...props }: ChartProps & { government: Entry }) {
  const top = props.offices.filter((o) => o.parentId === government.id);
  return (
    <div data-scroll-x className="org-chart overflow-auto px-4 sm:px-8 py-5 sm:py-8">
      <ul>
        <li>
          <div className="flex flex-col items-center">
            <div className="rounded-card border-2 border-accent bg-accent-soft px-4 py-2.5 text-center">
              <div className="font-heading text-lg">{government.name}</div>
              {typeof government.fields.system === 'string' && (
                <div className="text-sm text-muted">{government.fields.system}</div>
              )}
            </div>
            <AddButton label="Add a top office" onClick={() => props.onAdd(government.id)} />
          </div>
          {top.length > 0 && (
            <ul>
              {top.map((o) => (
                <OfficeNode key={o.id} office={o} {...props} />
              ))}
            </ul>
          )}
        </li>
      </ul>
    </div>
  );
}

function OfficeNode({ office, ...props }: ChartProps & { office: Entry }) {
  const { offices, people, selected, onSelect, onAdd } = props;
  const term = currentHolder(office);
  const holder = term ? people.find((p) => p.id === term.holderId) : undefined;
  const seats =
    typeof office.fields.seats === 'number' && office.fields.seats > 1 ? office.fields.seats : null;
  const kids = offices.filter((o) => o.parentId === office.id);
  return (
    <li>
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={() => onSelect(office.id)}
          aria-pressed={office.id === selected}
          className={cn(
            'w-[12.5rem] rounded-card border bg-surface px-3 py-2.5 text-left transition-colors hover:border-line-strong',
            office.id === selected && 'border-accent outline-2 outline-accent',
          )}
        >
          <div className="truncate font-heading text-md">{office.name}</div>
          <div className="mt-1 flex items-center gap-2 text-sm">
            {holder ? (
              <>
                <Portrait
                  shape="circle"
                  name={holder.name}
                  image={assetUrl(holder.image)}
                  size="1.5rem"
                />
                <span className="truncate">{holder.name}</span>
              </>
            ) : (
              <span className="text-warning">Vacant</span>
            )}
          </div>
          {seats && <div className="mt-0.5 text-xs text-muted">{seats} seats</div>}
        </button>
        <AddButton label={`Add an office under ${office.name}`} onClick={() => onAdd(office.id)} />
      </div>
      {kids.length > 0 && (
        <ul>
          {kids.map((k) => (
            <OfficeNode key={k.id} office={k} {...props} />
          ))}
        </ul>
      )}
    </li>
  );
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="mt-1 flex size-6 items-center justify-center rounded-full border bg-raised text-muted hover:border-accent hover:text-accent"
    >
      <Plus className="size-3.5" />
    </button>
  );
}
