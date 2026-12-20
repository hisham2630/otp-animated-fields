export type Selection = { start: number; end: number };

export function slotSelection(index: number, length: number, correcting: boolean): Selection {
  const start = Math.min(index, length);
  return { start, end: correcting && start < length ? start + 1 : start };
}

export function activeSlot(index: number, selection: Selection, length: number, boxCount: number) {
  const { start, end } = selection;
  return end > start ? index >= start && index < end : index === Math.min(start, length, boxCount - 1);
}

/** A complete paste replaces the PIN. Shorter edits can target a selected range. */
export function correctionEdit(
  digits: string, { start, end }: Selection, inserted: string, maxLength: number, dynamic: boolean,
) {
  if (inserted.length >= maxLength || (dynamic && inserted.length > 1 && end - start <= 1)) {
    return { value: inserted, position: inserted.length };
  }
  // A hardware arrow key can leave a collapsed caret before a filled box.
  const overwrite = digits.length === maxLength && start === end && inserted.length === 1;
  return {
    value: digits.slice(0, start) + inserted + digits.slice(overwrite ? end + 1 : end),
    position: start + inserted.length,
  };
}
