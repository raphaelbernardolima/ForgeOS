import React, { useMemo, useState } from 'react';
import { PaintBucket, RotateCcw } from 'lucide-react';
import {
  SURFACE_FINISH_LIST,
  resolveColorInput,
  searchNamedColors,
  type SurfaceFinish,
} from '@/engine';

interface SmartColorPickerProps {
  colorHex: string;
  finish: SurfaceFinish;
  onApply: (hex: string, finish: SurfaceFinish) => void;
  onResetTexture?: () => void;
  compact?: boolean;
}

export const SmartColorPicker: React.FC<SmartColorPickerProps> = ({
  colorHex,
  finish,
  onApply,
  onResetTexture,
  compact = false,
}) => {
  const [query, setQuery] = useState(colorHex);
  const [focused, setFocused] = useState(false);

  const suggestions = useMemo(() => searchNamedColors(query, 8), [query]);
  const liveResolved = useMemo(() => resolveColorInput(query), [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (liveResolved) {
      onApply(liveResolved.hex, finish);
      setQuery(liveResolved.matchedName ? `${liveResolved.matchedName} (${liveResolved.hex})` : liveResolved.hex);
      setFocused(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
          <PaintBucket className="h-3.5 w-3.5 text-[#0F3D3E]" />
          Cor Livre (Nome PT-BR ou #HEX)
        </span>
        {onResetTexture && (
          <button
            type="button"
            onClick={onResetTexture}
            title="Voltar para textura PBR original"
            className="flex items-center gap-1 text-[10px] font-medium text-slate-400 hover:text-slate-700"
          >
            <RotateCcw className="h-3 w-3" />
            Textura PBR
          </button>
        )}
      </div>

      {/* Smart Input: accepts "azul bebe", "verde musgo", "#89CFF0", rgb(...) + Native Color Swatch */}
      <form onSubmit={handleSubmit} className="relative flex items-center gap-1.5">
        <label className="relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-slate-300 shadow-2xs">
          <input
            type="color"
            value={colorHex}
            onChange={(e) => {
              const hex = e.target.value.toUpperCase();
              setQuery(hex);
              onApply(hex, finish);
            }}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
          <span className="h-full w-full" style={{ backgroundColor: colorHex }} />
        </label>

        <div className="relative flex-1">
          <input
            type="text"
            value={query}
            onFocus={() => setFocused(true)}
            onBlur={() => window.setTimeout(() => setFocused(false), 160)}
            onChange={(e) => {
              const val = e.target.value;
              setQuery(val);
              const resolved = resolveColorInput(val);
              if (resolved && val.trim().length >= 4) {
                onApply(resolved.hex, finish);
              }
            }}
            placeholder='Ex: "azul bebê", "terracota", #89CFF0'
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 outline-none transition-all focus:border-[#0F3D3E] focus:ring-2 focus:ring-[#0F3D3E]/15"
          />

          {/* Autocomplete Popover */}
          {focused && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-10 z-30 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
              {suggestions.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setQuery(c.name);
                    onApply(c.hex, finish);
                    setFocused(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs hover:bg-slate-100"
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-black/15"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span className="font-medium text-slate-800">{c.name}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">{c.hex}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </form>

      {/* Surface Finish Pills */}
      {!compact && (
        <div className="grid grid-cols-5 gap-1">
          {SURFACE_FINISH_LIST.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onApply(colorHex, f.id)}
              className={`rounded-lg py-1 text-[10px] font-semibold transition-all ${
                finish === f.id
                  ? 'bg-[#0F3D3E] text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
