/**
 * The options of a dropdown, plus the record that is linked now if it is not
 * among them: it may be inactive, or the options may not have loaded. Without
 * it the form would look as if nothing was linked.
 */
export function withCurrentOption<T extends { id: string }>(options: T[], current: T | null | undefined): T[] {
  return current && !options.some((option) => option.id === current.id) ? [...options, current] : options;
}
