// Pixieset-style collection date label, e.g. "JULY 15TH, 2026"
export function formatCollectionDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;

  const day = d.getUTCDate();
  const suffix =
    day % 10 === 1 && day !== 11
      ? 'ST'
      : day % 10 === 2 && day !== 12
        ? 'ND'
        : day % 10 === 3 && day !== 13
          ? 'RD'
          : 'TH';
  const month = d
    .toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })
    .toUpperCase();
  return `${month} ${day}${suffix}, ${d.getUTCFullYear()}`;
}
