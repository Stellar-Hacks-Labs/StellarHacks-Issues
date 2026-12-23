/**
 * Marks as a judge types them, and as the contract keeps them.
 *
 * Shared by the scoresheet and the calibration round, because practising on a
 * different scale from the real one would calibrate nothing.
 */

/** What one criterion is worth on a hundred point card. */
export function worthOf(criterion: { weightBps: number }): number {
  return criterion.weightBps / 100;
}

/**
 * A mark out of the criterion's weight, as the contract wants it.
 *
 * Every criterion is nought to a hundred on chain and the weight is applied
 * there, so a thirty seven out of forty is a ninety two and a half out of a
 * hundred. The contract takes whole numbers, which puts the finest mark this
 * form can express at a hundredth of the criterion's weight — four tenths of a
 * point on a forty point criterion. Rounding here is the interface rounding,
 * which is the only place in this product allowed to.
 */
export function rawOf(points: number, worth: number): number {
  if (worth <= 0) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round((points / worth) * 100)));
}

/**
 * What was typed, kept inside the criterion.
 *
 * A mark above the weight is not a stricter judge, it is a card the rubric
 * cannot hold, so it is clamped as it is typed rather than refused at the end.
 * A decimal point is allowed through because a criterion worth forty is not
 * marked in whole numbers by everybody.
 */
export function within(typed: string, worth: number): string {
  const kept = typed.replace(/[^0-9.]/g, "").replace(/(\.[^.]*)\./g, "$1");

  if (kept.length === 0) {
    return "";
  }

  const value = Number(kept);

  return Number.isFinite(value) && value > worth ? figure(worth) : kept.slice(0, 5);
}

/** A number as a rubric writes it: no trailing zero where it says nothing. */
export function figure(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10);
}
