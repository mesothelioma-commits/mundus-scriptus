import type { CoreKey, VoiceKey } from './schemas.js';

/**
 * The character workshop's built-in material: the core every character needs, a voice
 * profile, and an interview deck. All questions are written for this app.
 */

export const CORE_FIELDS: { key: CoreKey; label: string; hint: string }[] = [
  { key: 'want', label: 'Want', hint: 'What they are consciously chasing.' },
  { key: 'need', label: 'Need', hint: 'What would actually make them whole, often unseen.' },
  { key: 'wound', label: 'Wound', hint: 'The past hurt that still shapes their choices.' },
  { key: 'lie', label: 'The lie they believe', hint: 'The false idea the wound taught them.' },
  { key: 'fear', label: 'Fear', hint: 'What they would do almost anything to avoid.' },
  {
    key: 'contradiction',
    label: 'Contradiction',
    hint: 'Two true things about them that pull against each other.',
  },
  { key: 'secret', label: 'Secret', hint: 'What they hide, and from whom.' },
  { key: 'arcFrom', label: 'At the start they are…', hint: 'Who they are on page one.' },
  { key: 'arcTo', label: 'By the end they are…', hint: 'Who the story turns them into.' },
];

export const VOICE_FIELDS: { key: VoiceKey; label: string; hint: string }[] = [
  {
    key: 'register',
    label: 'How they speak',
    hint: 'Formal or loose, educated or street, regional, careful, crude…',
  },
  {
    key: 'rhythm',
    label: 'Rhythm',
    hint: 'Clipped fragments, long winding sentences, questions, silence.',
  },
  { key: 'favourite', label: 'Words they reach for', hint: 'Pet phrases, oaths, metaphors.' },
  { key: 'never', label: 'Words they would never use', hint: 'And why it would sound wrong.' },
  { key: 'tics', label: 'Habits', hint: 'Deflecting with jokes, repeating, trailing off…' },
  {
    key: 'notices',
    label: 'What they notice first',
    hint: 'Walking into a room: exits, faces, prices, smells, who is in charge?',
  },
  { key: 'sample', label: 'A line only they would say', hint: 'Write it in their voice.' },
];

export type QuestionGroup = 'core' | 'past' | 'relationships' | 'voice' | 'pressure' | 'everyday';

export const QUESTION_GROUPS: Record<QuestionGroup, string> = {
  core: 'Who you are',
  past: 'Your past',
  relationships: 'Other people',
  voice: 'How you talk',
  pressure: 'Under pressure',
  everyday: 'Everyday life',
};

export interface InterviewQuestion {
  id: string;
  group: QuestionGroup;
  text: string;
}

const q = (group: QuestionGroup, list: string[]): InterviewQuestion[] =>
  list.map((text, i) => ({ id: `${group}-${i + 1}`, group, text }));

/** Asked of the character directly, to be answered in their voice. */
export const INTERVIEW_QUESTIONS: InterviewQuestion[] = [
  ...q('core', [
    'What do you want more than anything right now?',
    'What would you never forgive?',
    'What are you proudest of, and who knows about it?',
    'What do you believe about the world that most people around you don’t?',
    'If you could change one thing about yourself, what would it be?',
    'What does a good day look like for you?',
    'What would you die for? What would you kill for?',
    'What are you pretending not to want?',
    'Who do you think you are, in one sentence?',
    'What do other people get wrong about you?',
    'What makes you laugh when you shouldn’t?',
    'What would make you walk away from everything?',
    'Which rule do you always break?',
    'What do you owe, and to whom?',
    'What would the person you were ten years ago think of you now?',
  ]),
  ...q('past', [
    'What is your earliest memory?',
    'Who raised you, and what did they teach you without meaning to?',
    'When did you first realise the adults didn’t have it all figured out?',
    'What happened the worst day of your life?',
    'What did you lose that you never got back?',
    'What did you want to be when you were small?',
    'Which mistake do you still replay at night?',
    'Who was your first love, and how did it end?',
    'Where did you feel safest growing up?',
    'What did your family never talk about?',
    'When did you first lie and get away with it?',
    'What is the bravest thing you have ever done?',
    'Who did you let down?',
    'What smell takes you straight back to childhood?',
    'What promise did you make that you haven’t kept?',
  ]),
  ...q('relationships', [
    'Who would you call at three in the morning?',
    'Who do you envy, and why?',
    'Who do you look after, and who looks after you?',
    'Who is the one person you can’t lie to?',
    'Who do you avoid, and what would happen if you met them?',
    'What do you find hardest to forgive in a friend?',
    'How do you behave around people who have power over you?',
    'How do you treat people who have none?',
    'Who taught you to fight, in any sense?',
    'Whose approval do you still want?',
    'What do you do when someone cries in front of you?',
    'Who would be relieved if you disappeared?',
    'What do you look for in someone you trust?',
    'Describe your enemy in a way they would agree with.',
    'Who have you never told how you feel?',
  ]),
  ...q('voice', [
    'Tell me about your home, the way you would to a stranger.',
    'How would you insult someone you respect?',
    'What do you say when you’re angry and trying not to show it?',
    'Describe your best friend in three words, then explain them.',
    'How do you talk your way out of trouble?',
    'What’s a saying your family uses that outsiders don’t get?',
    'Tell me a story you always tell at parties.',
    'How do you apologise, if you do?',
    'What do you call the place you’re from, and what do others call it?',
    'Talk me through your morning, in your own words.',
    'What do you say to someone you’re trying to impress?',
    'How do you swear?',
    'Explain your job to a child.',
    'What do you say when you don’t know the answer?',
    'Describe the last meal you really enjoyed.',
  ]),
  ...q('pressure', [
    'You have five minutes to leave home forever. What do you take?',
    'Someone you love is lying to you. What do you do?',
    'You are offered exactly what you want, but someone else pays for it. Do you take it?',
    'What do you do first when you are frightened?',
    'You are caught doing something shameful. How do you react?',
    'What would make you betray your closest ally?',
    'You lose everything you own. Who do you become?',
    'What do you do when you are wrong and everyone knows it?',
    'Your plan fails in front of everyone. What happens next?',
    'Someone weaker needs help, and helping costs you. What do you do?',
    'How do you behave when you are winning?',
    'What do you do with your hands when you are nervous?',
    'You are told you have a year to live. What changes?',
    'Who do you blame when things go wrong?',
    'What would it take for you to give up?',
  ]),
  ...q('everyday', [
    'What do you carry in your pockets?',
    'What do you eat when nobody is watching?',
    'How do you spend money, and what do you refuse to spend it on?',
    'What keeps you awake at night?',
    'What do you do on your day off, if you have one?',
    'What is the most valuable thing you own, and what is it worth to you?',
    'What do you do to calm down?',
    'What is your room like?',
    'What do you do that you think is normal but isn’t?',
    'What chore do you secretly enjoy?',
    'How do you dress, and what are you trying to say with it?',
    'What are you bad at, and does it bother you?',
    'What do you collect, keep or hoard?',
    'What sound do you love?',
    'What do you do first when you arrive somewhere new?',
  ]),
];

/** Situations for "Same moment, many voices": write each character's line. */
export const VOICE_MOMENTS: string[] = [
  'A stranger asks for directions while they are in a hurry.',
  'They are handed a gift they don’t like.',
  'They walk in on two friends whispering about them.',
  'They have to tell someone bad news.',
  'Someone thanks them for something they didn’t do.',
  'They are asked to keep a secret they disagree with.',
  'They lose a game they expected to win.',
  'They are introduced to someone powerful.',
  'They are caught somewhere they shouldn’t be.',
  'A child asks them what they are afraid of.',
  'Their plan has just failed and everyone is looking at them.',
  'Someone they love asks them to stay.',
];

/**
 * Core fields that are the same thing as a Codex character field. In the workshop these
 * read and write the entry itself, so there is one copy of the text.
 */
export const CORE_LINKS: Partial<Record<CoreKey, string>> = {
  want: 'wants',
  fear: 'fears',
  need: 'need',
  lie: 'lie',
  contradiction: 'contradiction',
  secret: 'secret',
};
/** The Codex field the arc's start and end live in, as one text. */
export const ARC_FIELD = 'arc';

/** The arc's two halves as one sentence, for the Codex arc field. */
export function joinArc(from: string, to: string): string {
  const a = from.trim();
  const b = to.trim();
  if (a && b) return `From ${a} to ${b}`;
  if (a) return `At the start: ${a}`;
  if (b) return `By the end: ${b}`;
  return '';
}

/** Add text to the end of a field, after a blank line, unless it is already there. */
export function appendText(before: unknown, text: string): string {
  const old = typeof before === 'string' ? before.trim() : '';
  const add = text.trim();
  if (!add || old.includes(add)) return old;
  return old ? `${old}\n\n${add}` : add;
}

const GROUP_FIELD: Record<QuestionGroup, string> = {
  core: 'personality',
  past: 'backstory',
  relationships: 'personality',
  voice: 'voice',
  pressure: 'personality',
  everyday: 'personality',
};
/** The summary, which every entry has, as a send target. */
export const SUMMARY_TARGET = '__summary';

/**
 * Where an interview answer most likely belongs in the Codex entry, from its question's
 * group. Your own questions count as "who you are". Falls back to the summary when the
 * character's type doesn't have the field.
 */
export function suggestField(questionId: string | null, fieldKeys: string[]): string {
  const q = questionId ? INTERVIEW_QUESTIONS.find((x) => x.id === questionId) : undefined;
  const key = GROUP_FIELD[q?.group ?? 'core'];
  return fieldKeys.includes(key) ? key : SUMMARY_TARGET;
}
