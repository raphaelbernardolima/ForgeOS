import { describe, expect, it } from 'vitest';
import {
  displayToMm,
  formatLength,
  getUnitStep,
  mmToDisplay,
  parseMeasurementInput,
} from '../units';

describe('Universal Measurement Units Engine (mm / cm / m)', () => {
  it('formats millimeter lengths cleanly in mm, cm, and m', () => {
    expect(formatLength(2400, 'mm')).toBe('2400 mm');
    expect(formatLength(2400, 'cm')).toBe('240 cm');
    expect(formatLength(2455, 'cm')).toBe('245.5 cm');
    expect(formatLength(2400, 'm')).toBe('2.40 m');
  });

  it('converts bidirectionally between mm and display units', () => {
    expect(mmToDisplay(3500, 'm')).toBe(3.5);
    expect(mmToDisplay(800, 'cm')).toBe(80);
    expect(displayToMm(3.5, 'm')).toBe(3500);
    expect(displayToMm(80, 'cm')).toBe(800);
    expect(getUnitStep('m')).toBe(0.05);
    expect(getUnitStep('cm')).toBe(5);
    expect(getUnitStep('mm')).toBe(50);
  });

  it('parses explicit unit suffixes (m, cm, mm, comma decimals) regardless of active unit', () => {
    expect(parseMeasurementInput('3.5m', 'mm')).toBe(3500);
    expect(parseMeasurementInput('3,5 m', 'mm')).toBe(3500);
    expect(parseMeasurementInput('80cm', 'm')).toBe(800);
    expect(parseMeasurementInput('450mm', 'm')).toBe(450);
    expect(parseMeasurementInput('1.2', 'm')).toBe(1200);
    expect(parseMeasurementInput('120', 'cm')).toBe(1200);
    expect(parseMeasurementInput('invalid', 'mm')).toBeNull();
  });
});
