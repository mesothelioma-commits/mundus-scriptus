import { ArrowLeft } from 'lucide-react';
import { useUi, type BrainstormTab } from '@/app/store';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Segmented';
import { IdeaBoards } from './board/IdeaBoards';
import { CharacterWorkshop } from './character/CharacterWorkshop';
import { StructurePlanner } from './structure/StructurePlanner';
import { ScenePlanner } from './scene/ScenePlanner';

const TABS: { value: BrainstormTab; label: string }[] = [
  { value: 'board', label: 'Idea board' },
  { value: 'characters', label: 'Characters' },
  { value: 'structure', label: 'Structure' },
  { value: 'scenes', label: 'Scenes' },
];

/**
 * Brainstorm: thinking before and beside the writing. An idea board with sparks, a workshop
 * for finding characters and their voices, a structure planner for the book, and scene cards.
 * No AI: every idea is the writer's own; the tool asks questions and shuffles the codex.
 */
export function BrainstormTool() {
  const { brainstormTab, openBrainstorm, openTool } = useUi();
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-4 border-b bg-surface px-6 py-3 max-sm:gap-x-2 max-sm:gap-y-2 max-sm:px-3 max-sm:py-2">
        <Button variant="quiet" size="sm" onClick={() => openTool(null)}>
          <ArrowLeft className="size-4" /> Tools
        </Button>
        <h1 className="font-heading text-xl">Brainstorm</h1>
        <Segmented
          label="Brainstorm"
          value={brainstormTab}
          onChange={(t) => openBrainstorm(t)}
          options={TABS}
        />
      </header>
      <div className="min-h-0 flex-1">
        {brainstormTab === 'board' && <IdeaBoards />}
        {brainstormTab === 'characters' && <CharacterWorkshop />}
        {brainstormTab === 'structure' && <StructurePlanner />}
        {brainstormTab === 'scenes' && <ScenePlanner />}
      </div>
    </div>
  );
}
