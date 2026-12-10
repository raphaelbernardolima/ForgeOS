import { describe, it, expect } from 'vitest';
import {
  formatCurrencyBRL,
  formatLinearMeters,
  formatMillimeters,
  formatWeightKg,
} from '@/core/utils/formatters';
import { humanizeError } from '@/core/utils/friendlyErrors';

describe('Engineering & Commercial Formatters', () => {
  it('converts cm dimensions to mm string', () => {
    expect(formatMillimeters(350)).toBe('3500 mm');
    expect(formatMillimeters(210)).toBe('2100 mm');
  });

  it('formats weight in kg with 1 decimal', () => {
    expect(formatWeightKg(142)).toBe('142.0 kg');
  });

  it('formats linear meters with 2 decimals', () => {
    expect(formatLinearMeters(18.5)).toBe('18.50 m');
  });

  it('formats BRL currency', () => {
    const formatted = formatCurrencyBRL(2850);
    expect(formatted).toContain('2.850,00');
  });
});

describe('humanizeError', () => {
  it('returns friendly message for storage quota errors', () => {
    expect(humanizeError(new Error('QuotaExceededError: storage full'))).toContain(
      'armazenamento local cheio',
    );
  });

  it('returns friendly message for network errors', () => {
    expect(humanizeError(new Error('TypeError: Failed to fetch'))).toContain('Sem conexão');
  });

  it('never leaks raw stack traces on unknown errors', () => {
    const result = humanizeError(new Error('Internal XYZ-999 panic'));
    expect(result).not.toContain('XYZ-999');
  });
});
