/** Groups thousands with spaces, but leaves four-digit numbers such as years ungrouped. */
export function formatNumber(value: number, maximumFractionDigits = 2): string {
  const useGrouping = Math.abs(value) >= 10_000;
  return value.toLocaleString('en-US', { maximumFractionDigits, useGrouping }).replace(/,/g, ' ');
}
