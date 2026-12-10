/**
 * ForgeOS — Universal Measurement Units Engine (Pure CAD Kernel)
 * Internal storage is always millimeter-accurate (mm) to avoid floating-point drift
 * and preserve 100% compatibility with cut optimizers, FEA, and .forge project files.
 * Users can switch seamlessly between mm, cm, and m in real time, and type values
 * with explicit suffixes like "3.5m", "80cm", or "450mm".
 */

export type DisplayUnit = 'mm' | 'cm' | 'm';

export const DISPLAY_UNITS: { id: DisplayUnit; label: string; name: string }[] = [
  { id: 'mm', label: 'mm', name: 'Milímetros' },
  { id: 'cm', label: 'cm', name: 'Centímetros' },
  { id: 'm', label: 'm', name: 'Metros' },
];

/** Converts millimeters to a rounded display number in the target unit. */
export function mmToDisplay(mm: number, unit: DisplayUnit): number {
  if (unit === 'm') return Number((mm / 1000).toFixed(3));
  if (unit === 'cm') return Number((mm / 10).toFixed(1));
  return Math.round(mm);
}

/** Converts a user-entered value in the given unit back to integer millimeters. */
export function displayToMm(value: number, unit: DisplayUnit): number {
  if (!Number.isFinite(value)) return 0;
  if (unit === 'm') return Math.round(value * 1000);
  if (unit === 'cm') return Math.round(value * 10);
  return Math.round(value);
}

/** Formats a millimeter measurement cleanly in the chosen unit (e.g. "2400 mm", "240 cm", "2.40 m"). */
export function formatLength(mm: number, unit: DisplayUnit): string {
  if (unit === 'm') return `${(mm / 1000).toFixed(2)} m`;
  if (unit === 'cm') {
    const cm = mm / 10;
    return Number.isInteger(cm) ? `${cm} cm` : `${cm.toFixed(1)} cm`;
  }
  return `${Math.round(mm)} mm`;
}

/** Returns a comfortable numeric input step for the active unit. */
export function getUnitStep(unit: DisplayUnit): number {
  if (unit === 'm') return 0.05;
  if (unit === 'cm') return 5;
  return 50;
}

/**
 * Parses a free-typed measurement string (e.g. "3.5m", "3,5 m", "80cm", "450mm", or "120")
 * into millimeters. Explicit unit suffixes override the fallbackUnit.
 */
export function parseMeasurementInput(raw: string, fallbackUnit: DisplayUnit): number | null {
  const cleaned = raw.trim().toLowerCase().replace(/,/g, '.');
  const match = cleaned.match(/^(-?\d+(?:\.\d+)?)\s*(mm|cm|m)?$/);
  if (!match) return null;

  const num = Number(match[1]);
  if (!Number.isFinite(num)) return null;

  const unit = (match[2] as DisplayUnit | undefined) ?? fallbackUnit;
  return displayToMm(num, unit);
}
