import React, { useEffect, useState } from 'react';
import { Copy, Download, FolderKanban, Plus, Trash2, X } from 'lucide-react';
import {
  projectsRepository,
  type SavedForgeProject,
} from '@/data/repositories/projectsRepository';
import { useStudioStore } from '@/core/store/useStudioStore';

interface ProjectsHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  captureThumbnail: () => string | undefined;
  onNotify: (msg: string) => void;
}

export const ProjectsHubModal: React.FC<ProjectsHubModalProps> = ({
  isOpen,
  onClose,
  captureThumbnail,
  onNotify,
}) => {
  const [projects, setProjects] = useState<SavedForgeProject[]>([]);
  const [projectName, setProjectName] = useState('');

  const { config, projectTitle, customElements, loadProjectSnapshot, setProjectTitle } =
    useStudioStore();

  const refreshList = async () => {
    const items = await projectsRepository.list();
    setProjects(items);
  };

  useEffect(() => {
    if (isOpen) {
      void refreshList();
      setProjectName(projectTitle || `${config.modelCode} — ${new Date().toLocaleDateString('pt-BR')}`);
    }
  }, [isOpen, projectTitle, config.modelCode]);

  if (!isOpen) return null;

  const handleSaveCurrent = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = projectName.trim();
    if (!trimmed) return;

    const record: SavedForgeProject = {
      id: `proj-${Date.now()}`,
      name: trimmed,
      modelCode: config.modelCode,
      updatedAt: new Date().toISOString(),
      thumbnailDataUrl: captureThumbnail(),
      config: { ...config },
      customElements: customElements.map((el) => ({ ...el })),
    };

    await projectsRepository.save(record);
    await refreshList();
    onNotify(`Projeto "${trimmed}" salvo no IndexedDB!`);
  };

  const handleDelete = async (id: string) => {
    await projectsRepository.remove(id);
    await refreshList();
    onNotify('Projeto removido');
  };

  const handleDuplicate = async (proj: SavedForgeProject) => {
    const copy: SavedForgeProject = {
      ...proj,
      id: `proj-${Date.now()}`,
      name: `${proj.name} (Cópia)`,
      updatedAt: new Date().toISOString(),
    };
    await projectsRepository.save(copy);
    await refreshList();
    onNotify(`Cópia "${copy.name}" criada!`);
  };

  const handleDownloadForge = (proj: SavedForgeProject) => {
    const json = JSON.stringify(
      {
        format: 'forgeos-cad',
        version: '2.10.0',
        exportedAt: new Date().toISOString(),
        config: proj.config,
        customElements: proj.customElements,
      },
      null,
      2,
    );
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${proj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.forge`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Arquivo .forge baixado!`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col border border-slate-300 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center bg-[#0F3D3E] text-white">
              <FolderKanban className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Meus Projetos 3D (IndexedDB Local)
              </h2>
              <p className="font-mono text-[11px] text-slate-500">
                Salve versões ilimitadas com thumbnail automático capturado da viewport 3D
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-slate-200 p-1.5 text-slate-500 hover:border-slate-300 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Save Current Project Bar */}
        <form
          onSubmit={handleSaveCurrent}
          className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-6 py-3.5"
        >
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="Nome do projeto ou versão..."
            className="flex-1 border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#0F3D3E]"
          />
          <button
            type="submit"
            className="flex items-center gap-1.5 bg-[#0F3D3E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B2F30]"
          >
            <Plus className="h-3.5 w-3.5" />
            Salvar Cena Atual
          </button>
        </form>

        {/* Saved Projects Grid */}
        <div className="flex-1 overflow-y-auto p-6">
          {projects.length === 0 ? (
            <div className="border border-dashed border-slate-300 py-12 text-center">
              <p className="text-sm font-semibold text-slate-700">Nenhum projeto salvo ainda</p>
              <p className="mt-1 text-xs text-slate-500">
                Clique em <strong>Salvar Cena Atual</strong> acima para criar seu primeiro snapshot com thumbnail 3D.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((proj) => (
                <div
                  key={proj.id}
                  className="flex flex-col overflow-hidden border border-slate-200 bg-white transition-shadow hover:shadow-md"
                >
                  <div className="h-32 w-full overflow-hidden border-b border-slate-200 bg-[#E8EEF3]">
                    {proj.thumbnailDataUrl ? (
                      <img
                        src={proj.thumbnailDataUrl}
                        alt={proj.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center font-mono text-xs text-slate-400">
                        {proj.modelCode}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-3.5">
                    <div>
                      <p className="truncate text-sm font-bold text-slate-900">{proj.name}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                        {proj.modelCode} · {new Date(proj.updatedAt).toLocaleString('pt-BR')}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          loadProjectSnapshot(proj.config, proj.customElements);
                          setProjectTitle(proj.name);
                          onNotify(`Projeto "${proj.name}" carregado!`);
                          onClose();
                        }}
                        className="flex-1 bg-[#0F3D3E] py-1.5 text-xs font-semibold text-white hover:bg-[#0B2F30]"
                      >
                        Abrir Projeto
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDuplicate(proj)}
                        title="Duplicar projeto (Versão A / Versão B)"
                        className="border border-slate-200 p-1.5 text-slate-600 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadForge(proj)}
                        title="Baixar arquivo .forge"
                        className="border border-slate-200 p-1.5 text-slate-600 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(proj.id)}
                        title="Excluir projeto"
                        className="border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
