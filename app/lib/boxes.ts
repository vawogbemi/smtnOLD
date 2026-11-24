import { chargeableWeight } from "./pricing";
import type { BoxInput } from "./types";

// Box sizes typed in by customers on /form. Inches and kilograms, like the counter.

export const MAX_SIDE = 200;
export const MAX_KG = 500;

export const emptyBox = (): BoxInput => ({ length: 0, width: 0, height: 0, weight: 0 });

const n = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace(/\.0$/, ""));

/** "18 × 18 × 16 in · 12 kg" */
export const boxLine = (b: BoxInput) => `${n(b.length)} × ${n(b.width)} × ${n(b.height)} in · ${n(b.weight)} kg`;

export const totalCharged = (boxes: BoxInput[]) => boxes.reduce((sum, b) => sum + chargeableWeight(b), 0);

/** Every side and the weight filled in and in range. */
export function boxError(b: BoxInput) {
  const sides = [b.length, b.width, b.height];
  if (sides.some((s) => !(s > 0)) || !(b.weight > 0)) return "Fill in all three sides and the weight.";
  if (sides.some((s) => s > MAX_SIDE)) return `Sides are in inches, up to ${MAX_SIDE}.`;
  if (b.weight > MAX_KG) return `Weight is in kilograms, up to ${MAX_KG}.`;
  return null;
}

/** Parse what came from a form post. */
export function parseBoxes(raw: unknown): BoxInput[] {
  if (!Array.isArray(raw)) return [];
  const num = (v: unknown) => {
    const x = Math.round(Number(v) * 10) / 10;
    return Number.isFinite(x) && x > 0 ? x : 0;
  };
  return raw.slice(0, 50).map((b: Record<string, unknown>) => ({
    length: num(b?.length),
    width: num(b?.width),
    height: num(b?.height),
    weight: num(b?.weight),
  }));
}
