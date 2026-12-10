import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface InspectorAccordionProps {
  title: string;
  badge?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

/**
 * Clean Figma / Shapr3D-style collapsible inspector section.
 * Eliminates vertical scroll fatigue while keeping every CAD property 1 click away.
 */
export const InspectorAccordion: React.FC<InspectorAccordionProps> = ({
  title,
  badge,
  defaultOpen = false,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border-t border-slate-200/80 pt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between py-1 text-left transition-colors hover:text-slate-900"
      >
        <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          <span>{title}</span>
          {badge && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] font-semibold normal-case text-slate-600">
              {badge}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>
      {open && <div className="mt-2 space-y-2.5 pb-1">{children}</div>}
    </div>
  );
};
