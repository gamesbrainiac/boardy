/**
 * Describes a board source string for the placeholder element.
 * Kept free of DOM and Lit imports so it can be unit-tested in Node.
 */
export function describeSource(source: string): string {
  if (source.length === 0) {
    return 'Empty board';
  }
  return `Source length: ${source.length}`;
}
