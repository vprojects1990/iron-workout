type Lift = { id: string; name: string; primaryMuscle: string; equipment: string };

// Order matters for compound names such as "leg press" and "upright row".
// Unknown custom names get a muscle match only.
const patterns = [
  /pullover|straight arm pulldown/,
  /face pull|rear delt|bent over lateral/,
  /upright row/,
  /row\b/,
  /pulldown|pull up|chin up/,
  /shrug/,
  /fly|crossover/,
  /front raise/,
  /lateral raise/,
  /pushdown/,
  /skull crusher|triceps? extension|overhead extension/,
  /kickback/,
  /dip\b/,
  /wrist curl/,
  /leg curl|hamstring curl/,
  /curl/,
  /calf/,
  /leg extension/,
  /squat|leg press/,
  /lunge|step up/,
  /deadlift|good morning|rack pull/,
  /hip thrust|glute bridge/,
  /press|push up/,
  /plank/,
  /crunch|sit up/,
  /leg raise|knee raise/,
  /twist|woodchop/,
  /abduction/,
  /adduction/,
];
function movement(lift: Lift) {
  const name = lift.name.toLowerCase().replace(/[-_]/g, ' ');
  return {
    pattern: patterns.findIndex((p) => p.test(name)),
    variant: name.match(
      /incline|decline|wide grip|close grip|squeeze|push up|romanian|reverse|hammer|preacher|upright|one arm/,
    )?.[0],
    base: name.replace(/\b(barbell|dumbbell|cable|machine)\b/g, '').trim(),
  };
}

export function alternatives<T extends Lift>(
  source: Lift,
  candidates: T[],
  occupied: readonly string[],
  available?: readonly string[],
) {
  const original = movement(source);
  return candidates
    .filter(
      (lift) =>
        lift.id !== source.id && !occupied.includes(lift.id) && (!available || available.includes(lift.equipment)),
    )
    .map((lift) => {
      const other = movement(lift);
      const muscle = source.primaryMuscle === lift.primaryMuscle;
      const pattern = original.pattern !== -1 && original.pattern === other.pattern;
      const sameVariant = original.variant === other.variant;
      const exact = original.base === other.base && pattern;
      const differentGear = source.equipment !== lift.equipment;
      const match = !muscle
        ? undefined
        : !pattern
          ? 'Same muscle'
          : sameVariant
            ? 'Close match'
            : 'Similar movement';
      const score =
        Number(muscle) * 16 +
        Number(pattern) * 8 +
        Number(exact) * 4 +
        Number(sameVariant) * 2 +
        Number(differentGear);
      return { ...lift, match, score };
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}
