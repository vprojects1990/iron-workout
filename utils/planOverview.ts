type Movement = { muscle: string; sets: number | null; rest: number | null };

// Budget 45 seconds per set, the planned rests between sets and a minute for setup.
export function planOverview(rows: Movement[]) {
  const seconds = rows.reduce((total, row) => {
    const count = row.sets ?? 3;
    return total + 60 + 45 * count + Math.max(0, count - 1) * (row.rest ?? 90);
  }, 0);
  return {
    minutes: seconds ? Math.max(5, Math.round(seconds / 300) * 5) : 0,
    muscles: [...new Set(rows.map(row => row.muscle))],
  };
}
