import React, { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, Search, X } from 'lucide-react';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onExecutePrompt: (prompt: string) => void;
}

const EXAMPLE_PROMPTS = [
  'mansão 12x8m concreto',
  'pergolado 4.5x3m aço corten',
  'escada altura 3m madeira',
  'sala 5x4m concreto',
  'mezanino 6x4m aço carbono',
  'estante 2.2m madeira',
  'adicionar parede 4m alvenaria',
  'adicionar pilar 3m viga I',
  'portão 4x2.2m alumínio',
  'canvas livre',
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onExecutePrompt,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    onExecutePrompt(query.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 px-4 pt-20 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl border border-slate-300 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Command Input */}
        <form onSubmit={handleSubmit} className="flex items-center border-b border-slate-200 px-4 py-3.5">
          <Search className="mr-3 h-4 w-4 shrink-0 text-slate-500" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='Comandos rápidos: ex. "pergolado 5x3m corten" ou "sala 5x4m concreto"...'
            className="w-full bg-transparent text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400"
          />
          <button
            type="submit"
            className="ml-2 flex items-center gap-1 rounded-lg bg-[#0F3D3E] px-2.5 py-1 font-mono text-[10px] font-semibold text-white hover:bg-[#0B2F30]"
          >
            Executar
            <CornerDownLeft className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="ml-2 p-1 text-slate-400 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </form>

        {/* Quick Examples */}
        <div className="p-4">
          <p className="mb-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Ações & Modelos Rápidos (clique para executar)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {EXAMPLE_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => {
                  onExecutePrompt(prompt);
                  onClose();
                }}
                className="border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] font-medium text-slate-700 transition-colors hover:border-[#0F3D3E] hover:bg-[#E6F0F0] hover:text-[#0F3D3E]"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
