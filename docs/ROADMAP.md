# Roadmap — ForgeOS

Plano de evolução do **ForgeOS** de protótipo inicial até um **estúdio CAD paramétrico 3D próprio (estilo SketchUp)** com visual **ForgeFlow (Figma)** e módulos operacionais opcionais.

---

## Fase 1 — Fundação, Estrutura & Governança *(Concluída — v0.2.0)*
- [x] Limpeza de resquícios do AI Studio e dependências mortas
- [x] Arquitetura modular (`app/`, `core/`, `engine/`, `data/`, `modules/`, `styles/`)
- [x] TypeScript `strict: true` + path alias `@/*`
- [x] Governança completa: CI (GitHub Actions), `CODEOWNERS`, PR/Issue templates, `CONTRIBUTING.md`, `SECURITY.md`, `LICENSE`
- [x] Suíte de testes unitários com Vitest cobrindo a Engine Paramétrica
- [x] Tokens iniciais do Design System **ForgeFlow** (`src/core/theme/tokens.ts`)

## Fase 2 — Migração Visual Figma (`ForgeFlow`) & State Modular
- [ ] Substituir o tema escuro/laranja legado pela identidade visual **ForgeFlow** (Architectural Light + Deep Forge Teal `#0F3D3E`)
- [ ] Quebrar o `SerralheriaContext` monolítico em stores Zustand isoladas (`useStudioStore`, `useUIStore`, `useErpStore`)
- [ ] Implementar as telas prioritárias do Figma: **Showroom de Produtos**, **Personalização 3D** e **Orçamento Detalhado**
- [ ] Separar componentes monolíticos (`SimulatorSection`, `ReceiptModal`) em subcomponentes coesos

## Fase 3 — Engine CAD 3D (Modo "SketchUp Próprio")
- [ ] Viewport 3D interativa (Three.js / React Three Fiber) com câmera orbital, pan, zoom e vistas ortográficas (Frente, Topo, Lateral, Isométrica)
- [ ] Sistema de ferramentas CAD: Selecionar, Linha/Perfil, Retângulo, Empurrar/Puxar (Extrude), Mover, Rotacionar, Trena (Cotas em mm)
- [ ] Snapping de precisão (grid, endpoint, midpoint, eixo X/Y/Z) e histórico **Undo/Redo** (`Ctrl+Z` / `Ctrl+Y`)
- [ ] Materiais físicos reais (Aço Carbono, Alumínio, Aço Corten) com cálculo automático de massa (kg) e espessura de perfil (mm)
- [ ] Modo AR ("View in AR" — USDZ/GLB) conforme protótipo do Figma

## Fase 4 — Persistência, Exportação & Decisão do ERP
- [ ] Salvar/abrir projetos localmente em arquivos `.forge` (JSON versionado) e IndexedDB
- [ ] Exportadores técnicos: `.svg`, `.dxf`, `.glb`/`.stl` e Ficha Técnica A4
- [ ] Decidir escopo final dos módulos ERP (`orcamentos`, `producao`, `estoque`, `financeiro`) como pacote opcional ou plugin integrado ao Studio
