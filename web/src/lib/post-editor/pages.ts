const NUMERALS: [number, string][] = [
  [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'],
  [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i'],
];

export function formatPage(page: number): string {
  if (page >= 0) return String(page);
  let rest = -page;
  let out = '';
  for (const [value, numeral] of NUMERALS) {
    while (rest >= value) {
      out += numeral;
      rest -= value;
    }
  }
  return out;
}

/** "p. 4", "pp. 4–6, 9", "pp. xi–xii, 1". Pages must be given in book order. */
export function formatPages(pages: number[]): string {
  const unique = [...new Set(pages)];
  if (!unique.length) return '';
  const groups: number[][] = [];
  for (const page of unique) {
    const group = groups[groups.length - 1];
    const last = group?.[group.length - 1];
    const follows = last !== undefined && Math.sign(last) === Math.sign(page) && Math.abs(page) === Math.abs(last) + 1;
    if (follows) group.push(page);
    else groups.push([page]);
  }
  const parts = groups.map((g) =>
    g.length === 1 ? formatPage(g[0]) : `${formatPage(g[0])}–${formatPage(g[g.length - 1])}`,
  );
  return `${unique.length === 1 ? 'p.' : 'pp.'} ${parts.join(', ')}`;
}
