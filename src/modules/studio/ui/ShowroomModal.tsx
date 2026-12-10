import React, { useState } from 'react';
import { Building2, Columns3, Grid, Layers, Sparkles, X } from 'lucide-react';
import {
  SHOWROOM_TEMPLATES,
  type AssemblyCategory,
  type CadTemplateId,
} from '@/engine';

interface ShowroomModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeTemplate: CadTemplateId;
  onSelectTemplate: (id: CadTemplateId) => void;
}

const CATEGORIES: { id: 'all' | AssemblyCategory; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'architecture', label: 'Arquitetura' },
  { id: 'structures', label: 'Estruturas' },
  { id: 'furniture', label: 'Mobiliário' },
  { id: 'metalwork', label: 'Serralheria' },
  { id: 'freeform', label: 'Canvas Livre' },
];

const CATEGORY_ICON: Record<AssemblyCategory, React.ReactNode> = {
  architecture: <Building2 className="h-4 w-4 text-[#0F3D3E]" />,
  structures: <Columns3 className="h-4 w-4 text-[#0F3D3E]" />,
  furniture: <Layers className="h-4 w-4 text-[#0F3D3E]" />,
  metalwork: <Grid className="h-4 w-4 text-[#0F3D3E]" />,
  freeform: <Sparkles className="h-4 w-4 text-[#0F3D3E]" />,
};

export const ShowroomModal: React.FC<ShowroomModalProps> = ({
  isOpen,
  onClose,
  activeTemplate,
  onSelectTemplate,
}) => {
  const [filter, setFilter] = useState<'all' | AssemblyCategory>('all');

  if (!isOpen) return null;

  const filtered =
    filter === 'all'
      ? SHOWROOM_TEMPLATES
      : SHOWROOM_TEMPLATES.filter((t) => t.category === filter);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col border border-slate-300 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#0F3D3E]">
              FORGEOS UNIVERSAL CAD · SHOWROOM 3D
            </p>
            <h2 className="font-display text-lg font-extrabold text-slate-900">
              Escolha um Ponto de Partida — Modele Qualquer Coisa em 3D
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-slate-200 p-1.5 text-slate-500 hover:border-slate-300 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-6 py-3">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilter(cat.id)}
              className={`border px-3 py-1 font-mono text-[11px] font-semibold transition-colors ${
                filter === cat.id
                  ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Templates Grid */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((tpl) => {
            const isCurrent = activeTemplate === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  onSelectTemplate(tpl.id);
                  onClose();
                }}
                className={`group flex flex-col justify-between border p-4 text-left transition-all ${
                  isCurrent
                    ? 'border-[#0F3D3E] bg-[#E6F0F0]/55 ring-1 ring-[#0F3D3E]'
                    : 'border-slate-200 bg-white hover:border-[#0F3D3E] hover:shadow-md'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-8 w-8 items-center justify-center border border-slate-200 bg-slate-50">
                      {CATEGORY_ICON[tpl.category]}
                    </div>
                    <span className="font-mono text-[10px] font-semibold text-slate-400">
                      {tpl.modelCode}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-sm font-bold text-slate-900 group-hover:text-[#0F3D3E]">
                    {tpl.name}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">{tpl.tagline}</p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-2.5 font-mono text-[10px] text-slate-500">
                  <span>
                    {tpl.defaultWidthMm} × {tpl.defaultHeightMm} mm
                  </span>
                  <span className="font-bold text-[#0F3D3E]">
                    {isCurrent ? 'ATIVO' : 'ABRIR →'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
