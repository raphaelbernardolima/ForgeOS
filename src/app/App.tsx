import React, { Suspense, lazy } from 'react';
import { ArrowLeft, Box } from 'lucide-react';
import { useStudioStore } from '@/core/store/useStudioStore';
import { StudioErrorBoundary } from '@/core/ui/StudioErrorBoundary';
import { CadStudioWorkspace } from '@/modules/studio/ui/CadStudioWorkspace';

// Lazy-load the optional ERP module so the 3D CAD Studio boots fast and stays decoupled
const ErpWorkspaceShell = lazy(async () => {
  const [{ SerralheriaProvider }, { AppLayout }] = await Promise.all([
    import('@/modules/erp/context/SerralheriaContext'),
    import('@/modules/erp/ui/layout/AppLayout'),
  ]);

  const Shell: React.FC<{ onBackToStudio: () => void }> = ({ onBackToStudio }) => (
    <div className="min-h-screen flex flex-col">
      <div className="no-print flex items-center justify-between border-b border-slate-800 bg-[#0F3D3E] px-4 py-2 text-white">
        <button
          type="button"
          onClick={onBackToStudio}
          className="flex items-center gap-2 text-xs font-semibold tracking-wide hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar ao ForgeOS CAD Studio 3D
        </button>
        <span className="flex items-center gap-1.5 font-mono text-[11px] opacity-85">
          <Box className="h-3.5 w-3.5" />
          MODO OFICINA (ERP OPCIONAL)
        </span>
      </div>
      <SerralheriaProvider>
        <AppLayout />
      </SerralheriaProvider>
    </div>
  );

  return { default: Shell };
});

export default function App() {
  const { surfaceMode, setSurfaceMode } = useStudioStore();

  if (surfaceMode === 'erp') {
    return (
      <StudioErrorBoundary>
        <Suspense
          fallback={
            <div className="flex h-screen w-screen items-center justify-center bg-[#F8FAFC] font-mono text-xs text-slate-600">
              Carregando Módulo Oficina (ERP)...
            </div>
          }
        >
          <ErpWorkspaceShell onBackToStudio={() => setSurfaceMode('studio')} />
        </Suspense>
      </StudioErrorBoundary>
    );
  }

  return (
    <StudioErrorBoundary>
      <CadStudioWorkspace />
    </StudioErrorBoundary>
  );
}
