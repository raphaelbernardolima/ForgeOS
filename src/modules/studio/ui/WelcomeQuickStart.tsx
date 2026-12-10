import React, { useState } from 'react';
import { Keyboard, LayoutGrid, Sparkles, X } from 'lucide-react';

const ONBOARDING_KEY = 'forgeos:onboarding-v2-seen';

interface WelcomeQuickStartProps {
  onStartBlank: () => void;
  onOpenShowroom: () => void;
  onOpenShortcuts: () => void;
}

export const WelcomeQuickStart: React.FC<WelcomeQuickStartProps> = ({
  onStartBlank,
  onOpenShowroom,
  onOpenShortcuts,
}) => {
  const [visible, setVisible] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(ONBOARDING_KEY) !== '1';
    } catch {
      return false;
    }
  });

  if (!visible) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(ONBOARDING_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setVisible(false);
  };

  return (
    <div className="absolute bottom-20 left-4 z-20 hidden w-72 rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-2xl backdrop-blur-md lg:left-18 lg:block">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#0F3D3E] text-white">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <div>
            <p className="font-display text-xs font-bold text-slate-900">Bem-vindo ao ForgeOS</p>
            <p className="text-[10px] text-slate-500">Estúdio 3D livre em mm, cm ou m</p>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          title="Fechar guia rápido"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="mb-3 text-[11px] leading-relaxed text-slate-600">
        Gire o 3D com o mouse, clique com o <strong>botão direito</strong> em qualquer peça ou use{' '}
        <kbd className="rounded bg-slate-100 px-1 font-mono text-[10px] font-bold">W</kbd>{' '}
        <kbd className="rounded bg-slate-100 px-1 font-mono text-[10px] font-bold">R</kbd>{' '}
        <kbd className="rounded bg-slate-100 px-1 font-mono text-[10px] font-bold">C</kbd> para desenhar.
      </p>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => {
            onStartBlank();
            dismiss();
          }}
          className="rounded-xl bg-[#0F3D3E] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#0B2F30]"
        >
          Terreno Livre
        </button>
        <button
          type="button"
          onClick={() => {
            onOpenShowroom();
            dismiss();
          }}
          className="flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
        >
          <LayoutGrid className="h-3 w-3" />
          Showroom
        </button>
      </div>

      <button
        type="button"
        onClick={() => {
          onOpenShortcuts();
          dismiss();
        }}
        className="mt-1.5 flex w-full items-center justify-center gap-1 rounded-lg py-1 text-[10px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
      >
        <Keyboard className="h-3 w-3" />
        Ver todos os atalhos (?)
      </button>
    </div>
  );
};
