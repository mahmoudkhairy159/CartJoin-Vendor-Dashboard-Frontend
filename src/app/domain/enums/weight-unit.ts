// ---------------------------------------------------------------------------
// Hand-written for Phase 1 (see plan §6) — mirrors
// `Modules/Product/App/Enums/WeightUnit.php` (backed by int).
// ---------------------------------------------------------------------------

export const WeightUnit = {
  G: 1,
  KG: 2,
  LB: 3,
} as const;

export type WeightUnit = (typeof WeightUnit)[keyof typeof WeightUnit];

export const WeightUnitValues: readonly WeightUnit[] = Object.values(WeightUnit);

export function isWeightUnit(value: unknown): value is WeightUnit {
  return (WeightUnitValues as readonly unknown[]).includes(value);
}
