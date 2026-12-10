/**
 * Humanizes technical/storage/runtime errors before showing them to end users.
 * Never exposes raw stack traces or internal identifiers in UI toasts.
 */
export function humanizeError(error: unknown, fallback = 'Não foi possível concluir a operação.'): string {
  if (!error) return fallback;

  const message =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : String(error);

  const normalized = message.toLowerCase();

  if (normalized.includes('quotaexceedederror') || normalized.includes('storage')) {
    return 'Espaço de armazenamento local cheio. Exporte ou limpe projetos antigos para continuar.';
  }
  if (normalized.includes('network') || normalized.includes('failed to fetch')) {
    return 'Sem conexão com o servidor. Suas alterações continuam salvas localmente.';
  }
  if (normalized.includes('json') || normalized.includes('unexpected token')) {
    return 'O arquivo de projeto parece estar corrompido ou em um formato incompatível.';
  }

  return fallback;
}
