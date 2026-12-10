import type { ReactNode } from 'react';
import {
  Coins,
  Crown,
  Hourglass,
  Sparkles,
  Building2,
  Cpu,
  Shield,
  Network,
  Lightbulb,
} from 'lucide-react';
import { TOOL_IDS, type ToolId } from '@wb/core/shared';
import { useBackHandler } from '@/lib/back';
import { useUi } from '@/app/store';
import { useSetWorldTools, useToolsOff } from '@/lib/queries';
import { cn } from '@/lib/cn';
import { toastError } from '@/components/ui/Toast';
import { MagicTool } from '@/features/magic/MagicTool';
import { TimelineTool } from '@/features/timeline/TimelineTool';
import { EconomyTool } from '@/features/economy/EconomyTool';
import { GovernmentTool } from '@/features/government/GovernmentTool';
import { SettlementTool } from '@/features/settlement/SettlementTool';
import { TechnologyTool } from '@/features/technology/TechnologyTool';
import { FactionTool } from '@/features/factions/FactionTool';
import { FamilyTool } from '@/features/family/FamilyTool';
import { BrainstormTool } from '@/features/brainstorm/BrainstormTool';

const TOOLS: { id: ToolId; label: string; description: string; icon: ReactNode; ready: boolean }[] =
  [
    {
      id: 'magic',
      label: 'Magic systems',
      description: 'Sources of power, schools, spells, costs and the laws nobody can break.',
      icon: <Sparkles />,
      ready: true,
    },
    {
      id: 'timeline',
      label: 'Timelines',
      description: 'Calendars, eras and events tied to characters and scenes.',
      icon: <Hourglass />,
      ready: true,
    },
    {
      id: 'economy',
      label: 'Economy',
      description: 'Currencies, resources, prices and trade routes.',
      icon: <Coins />,
      ready: true,
    },
    {
      id: 'government',
      label: 'Governments',
      description: 'Ruling structures, offices, succession and law.',
      icon: <Crown />,
      ready: true,
    },
    {
      id: 'settlement',
      label: 'Settlement builder',
      description: 'Districts, population, services and daily life.',
      icon: <Building2 />,
      ready: true,
    },
    {
      id: 'technology',
      label: 'Technology',
      description: 'Tech trees and how inventions change a society.',
      icon: <Cpu />,
      ready: true,
    },
    {
      id: 'factions',
      label: 'Factions',
      description: 'Houses, guilds, faiths, armies and peoples: members, ranks and rivalries.',
      icon: <Shield />,
      ready: true,
    },
    {
      id: 'family',
      label: 'Family trees',
      description: 'Parents, partners and children, drawn generation by generation.',
      icon: <Network />,
      ready: true,
    },
    {
      id: 'brainstorm',
      label: 'Brainstorm',
      description:
        'Idea boards and sparks, character interviews and voices, plot and scene planning.',
      icon: <Lightbulb />,
      ready: true,
    },
  ];

export function ToolsView() {
  const { tool, openTool } = useUi();
  // Phones: Back leaves a tool for the list of tools.
  useBackHandler(!!tool, () => openTool(null));
  const tools = useToolsOff();
  const setTools = useSetWorldTools();
  const off = new Set(tools.disabled);
  const isOff = (id: string) => off.has(id as ToolId);
  if (tool && !isOff(tool)) {
    if (tool === 'magic') return <MagicTool />;
    if (tool === 'timeline') return <TimelineTool />;
    if (tool === 'economy') return <EconomyTool />;
    if (tool === 'government') return <GovernmentTool />;
    if (tool === 'settlement') return <SettlementTool />;
    if (tool === 'technology') return <TechnologyTool />;
    if (tool === 'factions') return <FactionTool />;
    if (tool === 'family') return <FamilyTool />;
    if (tool === 'brainstorm') return <BrainstormTool />;
  }

  const toggle = (id: ToolId, use: boolean) =>
    setTools.mutate(
      { disabled: TOOL_IDS.filter((t) => (t === id ? !use : off.has(t))) },
      { onError: toastError },
    );

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-10 py-5 sm:py-8">
      <h1 className="text-2xl sm:text-display">Tools</h1>
      <p className="mt-1 max-w-[40rem] text-muted">
        Builders for the systems that make a world hold together. Everything you make here is part
        of your codex. Switch off the ones this world doesn’t need: their entry types and fields
        stop appearing in the codex, in entry pages and in pickers. Nothing is deleted, and
        switching a tool back on brings it all back.
      </p>
      <ul className="mt-8 grid max-w-[60rem] grid-cols-1 gap-4 max-sm:mt-5 sm:grid-cols-2">
        {TOOLS.map((t) => {
          const used = !isOff(t.id);
          return (
            <li
              key={t.id}
              className={cn(
                'flex h-full items-stretch rounded-card border bg-surface transition-colors',
                used ? 'hover:border-line-strong' : 'opacity-70',
              )}
            >
              <button
                type="button"
                disabled={!t.ready || !used}
                onClick={() => openTool(t.id)}
                className="flex min-w-0 flex-1 items-start gap-4 p-5 text-left"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent [&_svg]:size-5">
                  {t.icon}
                </span>
                <span>
                  <span className="flex items-center gap-2 font-heading text-lg">
                    {t.label}
                    {!used && <span className="font-ui text-xs text-muted">Switched off</span>}
                  </span>
                  <span className="mt-1 block text-sm text-muted">{t.description}</span>
                </span>
              </button>
              <label className="flex shrink-0 cursor-pointer items-start gap-2 border-l px-4 py-5 text-sm">
                <input
                  type="checkbox"
                  checked={used}
                  aria-label={`Use ${t.label} in this world`}
                  onChange={(e) => toggle(t.id, e.target.checked)}
                />
                In use
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
