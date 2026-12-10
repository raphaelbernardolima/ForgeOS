import React, { useEffect } from 'react';
import {
  ArrowDownToLine,
  Component,
  Copy,
  Eye,
  EyeOff,
  Focus,
  Maximize2,
  Move,
  PaintBucket,
  RotateCw,
  Scissors,
  SquareDashed,
  Trash2,
} from 'lucide-react';

export interface ContextMenuState {
  elementId: string;
  elementName: string;
  x: number;
  y: number;
}

interface ContextMenu3DProps {
  menu: ContextMenuState | null;
  onClose: () => void;
  onAction: (action: string, elementId: string) => void;
}

export const ContextMenu3D: React.FC<ContextMenu3DProps> = ({ menu, onClose, onAction }) => {
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu, onClose]);

  if (!menu) return null;

  // Keep menu comfortably inside viewport bounds
  const left = Math.min(menu.x, window.innerWidth - 230);
  const top = Math.min(menu.y, window.innerHeight - 360);

  const run = (action: string) => {
    onAction(action, menu.elementId);
    onClose();
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40"
        onClick={onClose}
        onContextMenu={(e) => {
          e.preventDefault();
          onClose();
        }}
      />
      <div
        style={{ left, top }}
        className="fixed z-50 w-56 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-2xl backdrop-blur-md"
      >
        <p className="truncate border-b border-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-[#0F3D3E]">
          {menu.elementName}
        </p>

        <div className="py-1">
          <button
            type="button"
            onClick={() => run('move')}
            className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <span className="flex items-center gap-2">
              <Move className="h-3.5 w-3.5 text-slate-400" /> Mover
            </span>
            <kbd className="font-mono text-[10px] text-slate-400">M</kbd>
          </button>
          <button
            type="button"
            onClick={() => run('extrude')}
            className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <span className="flex items-center gap-2">
              <Maximize2 className="h-3.5 w-3.5 text-slate-400" /> Push / Pull
            </span>
            <kbd className="font-mono text-[10px] text-slate-400">P</kbd>
          </button>
          <button
            type="button"
            onClick={() => run('rotate90')}
            className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <span className="flex items-center gap-2">
              <RotateCw className="h-3.5 w-3.5 text-slate-400" /> Girar +90°
            </span>
          </button>
          <button
            type="button"
            onClick={() => run('paint')}
            className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <span className="flex items-center gap-2">
              <PaintBucket className="h-3.5 w-3.5 text-slate-400" /> Pintar Peça
            </span>
            <kbd className="font-mono text-[10px] text-slate-400">K</kbd>
          </button>
        </div>

        <div className="my-0.5 h-px bg-slate-100" />

        <div className="py-1">
          <button
            type="button"
            onClick={() => run('offset')}
            className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <span className="flex items-center gap-2">
              <SquareDashed className="h-3.5 w-3.5 text-slate-400" /> Offset (80mm)
            </span>
            <kbd className="font-mono text-[10px] text-slate-400">O</kbd>
          </button>
          <button
            type="button"
            onClick={() => run('csg')}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Scissors className="h-3.5 w-3.5 text-slate-400" /> Recortar Vão CSG
          </button>
          <button
            type="button"
            onClick={() => run('component')}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Component className="h-3.5 w-3.5 text-[#0F3D3E]" /> Instanciar Componente
          </button>
          <button
            type="button"
            onClick={() => run('duplicate')}
            className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <span className="flex items-center gap-2">
              <Copy className="h-3.5 w-3.5 text-slate-400" /> Duplicar
            </span>
            <kbd className="font-mono text-[10px] text-slate-400">Ctrl+D</kbd>
          </button>
          <button
            type="button"
            onClick={() => run('floor')}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <ArrowDownToLine className="h-3.5 w-3.5 text-slate-400" /> Apoiar no Piso
          </button>
        </div>

        <div className="my-0.5 h-px bg-slate-100" />

        <div className="py-1">
          <button
            type="button"
            onClick={() => run('focus')}
            className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <span className="flex items-center gap-2">
              <Focus className="h-3.5 w-3.5 text-slate-400" /> Focar Câmera
            </span>
            <kbd className="font-mono text-[10px] text-slate-400">F</kbd>
          </button>
          <button
            type="button"
            onClick={() => run('hide')}
            className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <span className="flex items-center gap-2">
              <EyeOff className="h-3.5 w-3.5 text-slate-400" /> Ocultar Peça
            </span>
            <kbd className="font-mono text-[10px] text-slate-400">H</kbd>
          </button>
          <button
            type="button"
            onClick={() => run('isolate')}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Eye className="h-3.5 w-3.5 text-slate-400" /> Isolar Peça
          </button>
          <button
            type="button"
            onClick={() => run('delete')}
            className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
          >
            <span className="flex items-center gap-2">
              <Trash2 className="h-3.5 w-3.5" /> Excluir
            </span>
            <kbd className="font-mono text-[10px] opacity-70">Del</kbd>
          </button>
        </div>
      </div>
    </>
  );
};
