/**
 * Story structures to plan a book with. Each is a list of beats with a short note on what
 * happens there and roughly where it falls (a percentage of the book). Wording is our own;
 * the shapes are common craft knowledge, credited where they come from.
 */

export interface FrameworkBeat {
  name: string;
  guidance: string;
  position: number | null;
}

export interface Framework {
  id: string;
  name: string;
  credit: string;
  summary: string;
  beats: FrameworkBeat[];
}

const b = (name: string, position: number | null, guidance: string): FrameworkBeat => ({
  name,
  position,
  guidance,
});

export const FRAMEWORKS: Framework[] = [
  {
    id: 'three-act',
    name: 'Three acts',
    credit: 'The classic shape, after Aristotle and Syd Field',
    summary: 'Setup, confrontation, resolution: the simplest frame that still holds a novel up.',
    beats: [
      b('Setup', 0, 'Who the story is about, what their world is like, and what is missing.'),
      b('Inciting incident', 10, 'The event that knocks ordinary life off balance.'),
      b('First turning point', 25, 'The hero commits: there is no going back to how things were.'),
      b('Rising complications', 37, 'Attempts, allies, enemies; each step costs more.'),
      b('Midpoint', 50, 'A reversal or revelation that changes what the story is about.'),
      b('Things fall apart', 62, 'Pressure mounts; plans fail; the cost becomes personal.'),
      b('Second turning point', 75, 'The lowest point, and the choice or insight that leads out.'),
      b('Climax', 88, 'The final confrontation, where the central question is answered.'),
      b('Resolution', 97, 'The new normal; what changed and what it cost.'),
    ],
  },
  {
    id: 'fifteen-beats',
    name: '15 beats',
    credit: 'After Blake Snyder’s Save the Cat! beat sheet, as adapted for novels',
    summary: 'A detailed three-act map with fifteen named turns.',
    beats: [
      b('Opening image', 0, 'A snapshot of the hero and their world before the change.'),
      b('Theme stated', 5, 'Someone hints at the lesson the hero will have to learn.'),
      b('Setup', 5, 'The hero’s life, flaws and what they think they want.'),
      b('Catalyst', 10, 'The event that sets the story moving.'),
      b('Debate', 15, 'The hero hesitates: should they go? What will it cost?'),
      b('Break into two', 20, 'The hero chooses to step into a new world or situation.'),
      b('B story', 22, 'A new relationship that carries the theme.'),
      b('Fun and games', 30, 'The promise of the premise: what the reader came for.'),
      b('Midpoint', 50, 'A false victory or false defeat; the stakes rise.'),
      b('Bad guys close in', 55, 'Outer pressure and inner doubt both tighten.'),
      b('All is lost', 75, 'The worst moment; something or someone is lost.'),
      b('Dark night of the soul', 77, 'The hero grieves and faces the truth they avoided.'),
      b('Break into three', 80, 'The insight that shows the way forward.'),
      b('Finale', 85, 'The hero acts on what they learned and confronts the problem.'),
      b('Final image', 100, 'A mirror of the opening image, showing how much has changed.'),
    ],
  },
  {
    id: 'heros-journey',
    name: 'Hero’s journey',
    credit: 'After Joseph Campbell, as streamlined by Christopher Vogler',
    summary: 'A departure, an ordeal and a return: suits quests and coming-of-age stories.',
    beats: [
      b('Ordinary world', 0, 'The hero at home, before the adventure.'),
      b('Call to adventure', 8, 'A problem, challenge or invitation appears.'),
      b('Refusal of the call', 12, 'Fear or duty holds the hero back.'),
      b('Meeting the mentor', 17, 'Someone offers advice, a gift or courage.'),
      b('Crossing the threshold', 25, 'The hero leaves the known world.'),
      b('Tests, allies, enemies', 35, 'The hero learns the rules of the new world.'),
      b('Approach', 45, 'Preparing for the central ordeal; doubts return.'),
      b('The ordeal', 55, 'A life-or-death crisis; something must die, even if only an idea.'),
      b('Reward', 65, 'The hero seizes what they came for.'),
      b('The road back', 75, 'Consequences follow; the way home is dangerous.'),
      b('Resurrection', 88, 'A final test where everything learned is used.'),
      b('Return with the elixir', 97, 'The hero comes home changed, bringing something of value.'),
    ],
  },
  {
    id: 'seven-point',
    name: 'Seven points',
    credit: 'After Dan Wells’ seven-point story structure',
    summary: 'Plan the ending first, then the beginning as its opposite, then the turns between.',
    beats: [
      b('Hook', 0, 'The hero in a state opposite to how they will end.'),
      b('Plot turn 1', 15, 'The world changes and the conflict is introduced.'),
      b('Pinch 1', 30, 'Pressure applied: the antagonist shows its strength.'),
      b('Midpoint', 50, 'The hero moves from reacting to acting.'),
      b('Pinch 2', 65, 'Pressure again, harder: the plan fails, allies are lost.'),
      b('Plot turn 2', 80, 'The hero finds the last piece needed to win.'),
      b('Resolution', 95, 'The climax and the change complete.'),
    ],
  },
  {
    id: 'story-circle',
    name: 'Story circle',
    credit: 'After Dan Harmon’s story circle',
    summary: 'Eight steps around a circle: a character goes, gets, pays and comes back changed.',
    beats: [
      b('You', 0, 'A character in a zone of comfort.'),
      b('Need', 12, 'But they want something.'),
      b('Go', 25, 'They enter an unfamiliar situation.'),
      b('Search', 37, 'They adapt to it.'),
      b('Find', 50, 'They get what they wanted.'),
      b('Take', 62, 'They pay a heavy price for it.'),
      b('Return', 75, 'They go back to the familiar situation.'),
      b('Change', 90, 'Having changed.'),
    ],
  },
  {
    id: 'kishotenketsu',
    name: 'Kishōtenketsu',
    credit: 'A four-part shape from Chinese and Japanese storytelling',
    summary: 'Introduction, development, twist, reconciliation: change without central conflict.',
    beats: [
      b('Ki: introduction', 0, 'Characters and setting, presented plainly.'),
      b('Shō: development', 25, 'The situation deepens; nothing is overturned yet.'),
      b('Ten: twist', 50, 'Something unexpected that recasts everything before it.'),
      b('Ketsu: reconciliation', 80, 'The parts come together into a new understanding.'),
    ],
  },
  {
    id: 'mystery',
    name: 'Mystery',
    credit: 'The usual turns of a whodunit',
    summary: 'A crime, an investigation and a reveal, with clues fairly placed.',
    beats: [
      b('The crime', 0, 'The puzzle is set: a body, a theft, a disappearance.'),
      b('The detective takes the case', 10, 'Why this person, and why they can’t walk away.'),
      b('Suspects and clues', 25, 'Interviews, alibis, the first false trail.'),
      b('Complication', 45, 'A second crime or a twist that discredits the obvious answer.'),
      b('The detective in danger', 65, 'Someone wants the investigation stopped.'),
      b('The key realisation', 80, 'A clue seen anew; the pieces click.'),
      b('The reveal', 90, 'The solution, explained so the reader could have got there.'),
      b('Aftermath', 98, 'Justice, or its failure, and what it cost the detective.'),
    ],
  },
  {
    id: 'romance',
    name: 'Romance',
    credit: 'The usual turns of a love story',
    summary: 'Meet, resist, fall, break, and choose each other.',
    beats: [
      b('Two lives apart', 0, 'Each lead, and what is missing in their life.'),
      b('The meeting', 10, 'They meet, and it does not go smoothly.'),
      b('Forced together', 20, 'Circumstances keep them close.'),
      b('Growing attraction', 35, 'Glimpses of who the other really is.'),
      b('First real intimacy', 50, 'A kiss, a confession, a night: the relationship becomes real.'),
      b('Doubts', 60, 'Old wounds and outside pressure push back.'),
      b('The break', 75, 'The relationship falls apart, seemingly for good.'),
      b('Grand gesture', 88, 'One or both change and prove it.'),
      b('Together', 97, 'A future they choose.'),
    ],
  },
];

/** Premise expansion, after Randy Ingermanson's Snowflake Method: one line, then more. */
export const PREMISE_STEPS = [
  {
    key: 'logline' as const,
    label: 'One sentence',
    hint: 'Who wants what, what stands in the way, and what happens if they fail.',
  },
  {
    key: 'paragraph' as const,
    label: 'One paragraph',
    hint: 'Setup, three disasters, and the ending, in five sentences or so.',
  },
  {
    key: 'page' as const,
    label: 'One page',
    hint: 'Expand each sentence of the paragraph into its own paragraph.',
  },
];
