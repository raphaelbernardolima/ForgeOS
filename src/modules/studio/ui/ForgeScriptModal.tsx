import React, { useState } from 'react';
import { Code2, Play, Sparkles, X } from 'lucide-react';
import type { BaseMaterial } from '@/core/types';
import type { CadElement3D, CadShapeType, DisplayUnit } from '@/engine';
import { useStudioStore } from '@/core/store/useStudioStore';

interface ForgeScriptModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PRESET_SCRIPTS: { id: string; title: string; code: string }[] = [
  {
    id: 'spiral-stair',
    title: 'Escada Caracol (14 Degraus)',
    code: `// Escada Caracol Paramétrica em Madeira & Aço
forge.clear();
forge.addCylinder({ name: 'Coluna Central', pos: [0, 1400, 0], size: [220, 2800, 220], material: 'carbon-steel' });
for (let i = 0; i < 14; i++) {
  const angle = i * 0.42;
  const r = 620;
  forge.addBox({
    name: 'Degrau ' + (i + 1),
    pos: [Math.cos(angle) * r, 180 + i * 190, Math.sin(angle) * r],
    size: [950, 55, 300],
    rot: [0, -angle, 0],
    material: 'oak-wood',
  });
}`,
  },
  {
    id: 'colonnade',
    title: 'Colunata Clássica (Arcos)',
    code: `// Colunata Arquitetônica em Travertino
forge.clear();
forge.addBox({ name: 'Piso Travertino', pos: [0, 60, 0], size: [9200, 120, 3200], material: 'travertine-marble' });
for (let i = -2; i <= 2; i++) {
  forge.addShape('arch', {
    name: 'Arco ' + (i + 3),
    pos: [i * 1800, 1400, -1000],
    size: [1800, 2600, 320],
    material: 'travertine-marble',
  });
}`,
  },
  {
    id: 'pavilion',
    title: 'Pavilhão Paramétrico',
    code: `// Pavilhão Contemporâneo com Pórticos Ripados
forge.clear();
forge.addBox({ name: 'Deck Base', pos: [0, 50, 0], size: [6400, 100, 3600], material: 'oak-wood' });
for (let i = 0; i < 9; i++) {
  const x = -2800 + i * 700;
  const h = 2400 + Math.sin(i * 0.55) * 450;
  forge.addBox({ name: 'Pórtico ' + (i + 1), pos: [x, h / 2, 0], size: [110, h, 3200], material: 'carbon-steel' });
}`,
  },
];

export const ForgeScriptModal: React.FC<ForgeScriptModalProps> = ({ isOpen, onClose }) => {
  const [code, setCode] = useState(PRESET_SCRIPTS[0].code);
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { setTemplate, setDisplayUnit, addCustomElementDirect, addText3DElement } =
    useStudioStore();

  if (!isOpen) return null;

  const runScript = () => {
    setError(null);
    let createdCount = 0;

    const addShapeInternal = (
      shapeType: CadShapeType,
      opts: {
        name?: string;
        pos?: [number, number, number];
        size?: [number, number, number];
        rot?: [number, number, number];
        material?: BaseMaterial;
        color?: string;
      },
    ) => {
      createdCount += 1;
      const el: CadElement3D = {
        id: `script-${Date.now()}-${createdCount}-${Math.random().toString(36).slice(2, 6)}`,
        name: opts.name ?? `Script ${shapeType} #${createdCount}`,
        layer: 'custom',
        positionMm: opts.pos ?? [0, 400, 0],
        sizeMm: opts.size ?? [800, 800, 800],
        rotationRad: opts.rot ?? [0, 0, 0],
        material: opts.material ?? 'concrete',
        customColorHex: opts.color,
        shapeType,
        profileType: 'solid-box',
        hollowProfile: false,
        wallThicknessMm: 80,
        visible: true,
        locked: false,
        isParametric: false,
      };
      addCustomElementDirect(el);
    };

    const forgeApi = {
      clear: () => setTemplate('blank-canvas'),
      setUnit: (u: DisplayUnit) => setDisplayUnit(u),
      addBox: (opts: Parameters<typeof addShapeInternal>[1]) => addShapeInternal('box', opts),
      addCylinder: (opts: Parameters<typeof addShapeInternal>[1]) =>
        addShapeInternal('cylinder', opts),
      addShape: (shape: CadShapeType, opts: Parameters<typeof addShapeInternal>[1]) =>
        addShapeInternal(shape, opts),
      addText: (text: string) => {
        createdCount += 1;
        addText3DElement(text);
      },
    };

    try {
      const fn = new Function('forge', code);
      fn(forgeApi);
      setOutput(`Executado com sucesso · ${createdCount} elemento(s) 3D criados na cena.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao executar script');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0F3D3E] text-white">
              <Code2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                ForgeScript API — Plugins & Modelagem Paramétrica (JS)
              </h2>
              <p className="text-[11px] text-slate-500">
                Equivalente moderno à Ruby API do SketchUp · Use <code className="font-mono">forge.addBox</code>,{' '}
                <code className="font-mono">forge.addCylinder</code>, <code className="font-mono">forge.addShape</code>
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

        {/* 1-Click Presets */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5">
          <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <Sparkles className="h-3 w-3 text-[#0F3D3E]" />
            Exemplos 1-Clique:
          </span>
          {PRESET_SCRIPTS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setCode(p.code);
                setOutput(null);
                setError(null);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
            >
              {p.title}
            </button>
          ))}
        </div>

        {/* Code Editor */}
        <div className="p-4">
          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            rows={12}
            spellCheck={false}
            className="w-full rounded-xl border border-slate-200 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-emerald-300 outline-none focus:border-[#0F3D3E]"
          />

          {output && (
            <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-1.5 font-mono text-xs font-semibold text-emerald-800">
              {output}
            </p>
          )}
          {error && (
            <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 font-mono text-xs font-semibold text-red-700">
              Erro: {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={runScript}
            className="flex items-center gap-1.5 rounded-xl bg-[#0F3D3E] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#0B2F30]"
          >
            <Play className="h-3.5 w-3.5" />
            Executar Script no 3D
          </button>
        </div>
      </div>
    </div>
  );
};
