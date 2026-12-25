import { EQUIPMENT_LABELS, MUSCLE_LABELS } from '@/constants/Labels';
import { labelFor } from '@/utils/customExercise';

/** Gym short forms and other names people type, and what they stand for in the library. */
const SHORT_FORMS: Record<string, string> = {
  db: 'dumbbell',
  dbs: 'dumbbell',
  bb: 'barbell',
  kb: 'kettlebell',
  ohp: 'overhead press',
  rdl: 'romanian deadlift',
  sldl: 'stiff leg deadlift',
  ez: 'ez bar',
  bw: 'bodyweight',
  bp: 'bench press',
  abs: 'core',
  ab: 'core',
  pec: 'chest',
  pecs: 'chest',
  flye: 'fly',
  flyes: 'fly',
  flies: 'fly',
  single: 'one',
};

/**
 * Lower case without accents ("Développé" → "developpe"), and every run of anything that isn't a
 * letter or digit (in any script) becomes one space.
 */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const squash = (text: string) => normalize(text).replace(/ /g, '');

/** "rows" → "row", "presses" → "press"; short words ("abs", "press") are left alone. */
function singular(word: string): string {
  if (word.length > 4 && /(sh|ch|x|ss)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

type Hay = { words: string[]; name: string };

/** The words an exercise can be found by (name, equipment, muscle), and its name squashed. */
function haystack(exercise: { name: string; equipment: string; primaryMuscle: string }): Hay {
  const parts = [exercise.name, labelFor(EQUIPMENT_LABELS, exercise.equipment), labelFor(MUSCLE_LABELS, exercise.primaryMuscle)];
  return { words: normalize(parts.join(' ')).split(' ').filter(Boolean), name: squash(exercise.name) };
}

/**
 * One typed word against the exercise. A word of one or two letters must start a word of the
 * exercise ("t" in "T-Bar", not every name with a t; "ab" in "Ab Wheel", not "Cable"). Longer
 * words can appear anywhere in a word, or across the name's words ("pullup" in "Pull-Up").
 */
function termMatches(term: string, hay: Hay): boolean {
  if (term.length <= 2) return hay.words.some(w => w.startsWith(term));
  return hay.words.some(w => w.includes(term)) || hay.name.includes(term);
}

const shortForm = (word: string): string | undefined =>
  // Own keys only: "constructor" or "tostring" typed in the box must not reach Object's
  Object.prototype.hasOwnProperty.call(SHORT_FORMS, word) ? SHORT_FORMS[word] : undefined;

/**
 * A typed word matches as typed; failing that, as a singular ("rows"), or as what its short form
 * stands for ("db", "rdls"). Trying it as typed first keeps the list steady while typing ("pres"
 * finds the presses, not every "pre…").
 */
function wordMatches(word: string, hay: Hay): boolean {
  if (termMatches(word, hay)) return true;
  const one = singular(word);
  // The singular must be a whole word ("rows" → "Row"), so a half-typed word can't widen the
  // list ("pres" → "pre" must not find "Preacher")
  if (one !== word && hay.words.includes(one)) return true;
  const long = shortForm(word) ?? shortForm(one);
  return long !== undefined && normalize(long).split(' ').every(t => termMatches(t, hay));
}

/**
 * Whether an exercise matches what was typed. Forgiving: words in any order, case, accents,
 * spaces and hyphens don't matter, plurals match, and common gym short forms work ("db bench",
 * "ohp", "rdl"). Equipment and muscle count too ("cable chest"). An empty box matches everything;
 * text with no letters or digits in it matches nothing.
 */
export function matchesExercise(query: string, exercise: { name: string; equipment: string; primaryMuscle: string }): boolean {
  if (!query.trim()) return true;
  return matchWords(normalize(query).split(' ').filter(Boolean), haystack(exercise));
}

function matchWords(words: string[], hay: Hay) {
  // Empty after normalization means punctuation only.
  if (words.length === 0) return false;
  if (words.every(w => wordMatches(w, hay))) return true;
  // The whole query squashed, inside the squashed name ("t-bar" in "T-Bar Row")
  const whole = words.join('');
  return whole.length >= 3 && hay.name.includes(whole);
}

/**
 * How well a matching exercise's name fits, for ordering (lower is better): -1 for the exact
 * name, 0 when the name starts with what was typed, 1 when it contains it, 2 otherwise. Spaces
 * and hyphens are ignored ("pullup" starts "Pull-Up").
 */
export function matchRank(query: string, name: string): number {
  return rank(squash(query), squash(name));
}

function rank(q: string, n: string) {
  if (!q) return 2;
  if (n === q) return -1;
  if (n.startsWith(q)) return 0;
  return n.includes(q) ? 1 : 2;
}

/** Prepare the library once per load, then normalize just the query on each keystroke. */
export function indexExercises<T extends Parameters<typeof haystack>[0]>(rows: readonly T[]) {
  const index = rows.map(row => ({ row, hay: haystack(row) }));
  return (query: string) => {
    if (!query.trim()) return rows.slice();
    const words = normalize(query).split(' ').filter(Boolean);
    const key = words.join('');
    return index.filter(entry => matchWords(words, entry.hay))
      .sort((a, b) => rank(key, a.hay.name) - rank(key, b.hay.name))
      .map(entry => entry.row);
  };
}
