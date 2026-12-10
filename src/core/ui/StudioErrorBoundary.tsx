import React from 'react';
import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react';

interface StudioErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Production React ErrorBoundary for ForgeOS Studio.
 * Prevents white-screen crashes from malformed .forge files or unexpected GPU/state issues,
 * giving the user safe 1-click recovery options.
 */
export class StudioErrorBoundary extends React.Component<
  { children: React.ReactNode },
  StudioErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): StudioErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado ao renderizar o estúdio 3D.',
    };
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetAndReload = () => {
    try {
      window.localStorage.removeItem('forgeos:studio-v1');
      if (window.location.hash.startsWith('#scene=')) {
        window.history.replaceState(null, '', window.location.pathname);
      }
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen w-screen items-center justify-center bg-[#F8FAFC] p-6 text-slate-900">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-base font-bold text-slate-900">
                Recuperação do ForgeOS Studio
              </h1>
              <p className="text-xs text-slate-500">
                Ocorreu uma instabilidade inesperada na cena 3D.
              </p>
            </div>
          </div>

          <p className="mb-5 rounded-xl bg-slate-50 p-3 font-mono text-[11px] text-slate-600">
            {this.state.errorMessage}
          </p>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F3D3E] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#0B2F30]"
            >
              <RotateCcw className="h-4 w-4" />
              Recarregar Estúdio
            </button>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
            >
              <Trash2 className="h-4 w-4" />
              Limpar Cache Local e Restaurar Cena Padrão
            </button>
          </div>
        </div>
      </div>
    );
  }
}
