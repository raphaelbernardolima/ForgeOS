import React from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const GROUPS: { title: string; items: { key: string; desc: string }[] }[] = [
  {
    title: 'Desenho & Criação',
    items: [
      { key: 'W', desc: 'Erguer Parede 3D no Grid' },
      { key: 'L', desc: 'Desenhar Perfil Metálico 3D' },
      { key: 'R', desc: 'Desenhar Retângulo 3D (Laje/Bloco)' },
      { key: 'C', desc: 'Desenhar Círculo / Cilindro 3D' },
      { key: 'A', desc: 'Parede Curva / Arco 3-Cliques' },
      { key: 'U', desc: 'Follow Me / Tubo por Caminho' },
      { key: 'G', desc: 'Polígono 2D Livre → Extrudar 3D' },
      { key: 'O', desc: 'Offset Paralelo 80mm na Peça' },
      { key: '← / →', desc: 'Travar Eixo Z (Azul) / X (Vermelho)' },
      { key: 'B', desc: 'Adicionar Perfil Metalon Rápido' },
    ],
  },
  {
    title: 'Transformação & Pintura',
    items: [
      { key: 'V', desc: 'Selecionar (Shift+Click: Multi)' },
      { key: 'M', desc: 'Mover com Gizmo 3D (Grupos juntos)' },
      { key: 'P', desc: 'Push / Pull (Extrudar 3D)' },
      { key: 'Q', desc: 'Rotacionar (Snap 15°)' },
      { key: 'K', desc: 'Balde de Tinta (Cores PT-BR / #HEX)' },
      { key: 'I', desc: 'Conta-Gotas (Capturar Cor no 3D)' },
      { key: 'T', desc: 'Trena 3D (Medição em mm)' },
      { key: 'Botão Dir.', desc: 'Menu Contextual 3D na Peça' },
    ],
  },
  {
    title: 'Produtividade & Navegação',
    items: [
      { key: 'Ctrl + K', desc: 'Forge Copilot Text-to-3D' },
      { key: 'Ctrl + G', desc: 'Agrupar Seleção (Shift: Desagrupar)' },
      { key: 'Ctrl + D', desc: 'Duplicar Peça Selecionada' },
      { key: 'Shift + D', desc: 'Duplicar e Empilhar no Topo (Andar)' },
      { key: 'F / Shift+Z', desc: 'Focar Peça / Zoom Extents (Tudo)' },
      { key: 'H / Shift+H', desc: 'Ocultar Peça / Mostrar Ocultas' },
      { key: 'Ctrl + Z / Y', desc: 'Desfazer / Refazer' },
      { key: 'W A S D', desc: 'Caminhar 1ª Pessoa (no Modo Caminhar)' },
      { key: 'Esc', desc: 'Cancelar ferramenta / Sair do Modo Cinema' },
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0F3D3E] text-white">
              <Keyboard className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Atalhos de Teclado — ForgeOS Studio
              </h2>
              <p className="text-xs text-slate-500">
                Padrão profissional compatível com SketchUp & Figma
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0F3D3E]">
                {group.title}
              </p>
              <div className="space-y-1.5">
                {group.items.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs"
                  >
                    <span className="text-slate-700">{item.desc}</span>
                    <kbd className="shrink-0 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-800 shadow-2xs">
                      {item.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
