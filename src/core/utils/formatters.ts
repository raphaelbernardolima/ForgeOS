/**
 * ForgeOS — Engineering & Commercial Formatters
 */

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function formatMillimeters(cm: number): string {
  return `${Math.round(cm * 10)} mm`;
}

export function formatWeightKg(kg: number): string {
  return `${kg.toFixed(1)} kg`;
}

export function formatLinearMeters(meters: number): string {
  return `${meters.toFixed(2)} m`;
}
