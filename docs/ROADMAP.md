# Roadmap — ForgeOS

Plano de evolução do **ForgeOS** — do protótipo inicial até um **Estúdio CAD 3D Universal (paridade SketchUp Pro + LayOut + BIM IFC 4)** com visual **ForgeFlow (Figma)**, PWA offline e módulos operacionais opcionais.

---

## Fase 1 — Fundação, Estrutura & Governança *(Concluída — v0.2.0)*
- [x] Limpeza de resquícios do AI Studio e dependências mortas
- [x] Arquitetura modular (`app/`, `core/`, `engine/`, `data/`, `modules/`, `styles/`)
- [x] TypeScript `strict: true` + path alias `@/*`
- [x] Governança completa: CI (GitHub Actions), `CODEOWNERS`, PR/Issue templates, `CONTRIBUTING.md`, `SECURITY.md`, `LICENSE`
- [x] Suíte inicial de testes unitários com Vitest cobrindo a Engine Paramétrica
- [x] Tokens do Design System **ForgeFlow** (`src/core/theme/tokens.ts`)

## Fase 2 — Identidade ForgeFlow (Figma) & Store Modular *(Concluída — v1.0.0)*
- [x] Migração visual completa para o tema **ForgeFlow** (Architectural Light + Deep Forge Teal `#0F3D3E`)
- [x] Store Zustand dedicada (`useStudioStore`) com pilha **Undo/Redo** (50 estados) e persistência automática
- [x] Telas prioritárias do Figma: **Showroom Multi-Domínio**, **Personalização 3D** e **Orçamento Detalhado**
- [x] UX minimalista estilo Figma/Shapr3D com docks flutuantes glassmórficos e zero poluição no header

## Fase 3 — Engine CAD 3D Universal & Paridade SketchUp Pro + LayOut *(Concluída — v2.0.0)*
- [x] Viewport 3D (Three.js + R3F + Drei) com câmera orbital, **Projeção Paralela (Ortogonal) + FOV**, `F` (Focar), `Shift+Z` (Zoom Extents), Cenas Salvas + Auto-Tour, Caminhar WASD e **Gravação de Vídeo (`.webm`)**
- [x] 13 formas 3D (`box`, `cylinder`, `arch`, `stairs`, `wedge`, `cone`, `sphere`, `torus`, `capsule`, `polygon`, **Terreno Sandbox Smoove**, **Texto 3D** e **Revolução 360° `LatheGeometry` / Follow Me**) + perfis metálicos reais (`Metalon`, `Viga I`, `U`, `L`)
- [x] Ferramentas CAD: `W` (Parede), `L` (Perfil), `R` (Retângulo), `C` (Círculo), `G` (Polígono 2D→3D), `M/P/Q` (Gizmo), `O` (Offset), `K/I` (Balde/Conta-Gotas PT-BR/`#HEX`), `T` (Trena 3D), **Planta Baixa de Referência no Piso** e **Upload de Foto/Textura Própria**
- [x] **Snapping Magnético** (vértices verde + midpoints ciano + trava `←/→`), **Menu Contextual 3D**, **Grupos Reais (`Ctrl+G`)**, **Componentes Instanciados**, **Ocultar/Isolar (`H`/`Shift+H`)**, **Array Linear/Radial + VCB `*5`/`/5`** e **Unidades Universais (`mm` / `cm` / `m`)**
- [x] **Engenharia & BIM**: Análise Estrutural FEA (NBR 8800), Otimizador 1D (barras 6m), Nesting 2D (chapas), **Classificador BIM IFC 4 + Relatório Quantitativo `.CSV`**, **Prancha A4 LayOut 3-Vistas com Escala (`1:20`–`1:200`)** e **ForgeScript API (Plugins JS)**

## Fase 4 — Persistência, Interoperabilidade, PWA & Blindagem *(Concluída — v2.0.0)*
- [x] Hub Multi-Projetos (IndexedDB com thumbnails 3D), arquivos `.forge` e **Link 3D Compartilhável (`#scene=...`)**
- [x] Exportadores `.GLB` (AR/Blender), `.STL`, `.OBJ`, `.DXF`, `.CSV` (Corte + BIM IFC 4), `.PNG` e `.webm` + Importação `.GLB`/`.STL`
- [x] **PWA Instalável Offline** (`vite-plugin-pwa`) + code-splitting `vendor-three` / `vendor-r3f` (0 warnings)
- [x] Blindagem de produção (`StudioErrorBoundary` + recuperação `webglcontextlost`) + `WelcomeQuickStart` + **88 testes unitários**
- [x] Módulo ERP (`src/modules/erp/`) totalmente opcional e carregado sob demanda (`React.lazy`)

## Fase 4.5 — Engenharia Pro ABNT, ArchViz PBR & SketchUp Precision Core *(Concluída — v2.2 → v2.7)*
- [x] Deploy contínuo em produção na Vercel (`https://forgeos-rosy.vercel.app`) com Rulesets GitHub protegendo `main`, `develop` e tags `v*`
- [x] Engenharia Estrutural ABNT (NBR 8800/6120/6123): flambagem de Euler, cargas dinâmicas de vento, marcador CoG 3D, Clash Detection 3D e Memorial A4 imprimível
- [x] UX Detox Industrial (barra lateral 7 grupos retráteis, Inspetor em acordeões Figma, Outliner com busca/olho/cadeado, Bottom Sheet mobile, HUD ao vivo no Gizmo e Alt+Arrastar clone)
- [x] Motor Visual ArchViz PBR: água com cáusticas periódicas sem emendas, vidro arquitetônico cristalino, luz solar quente + horizonte com fog, arestas hairline SketchUp e UVs métricas em escala real
- [x] Push/Pull Real por Face (`P`) + Duplo Clique Repeat, Linhas-Guia Pontilhadas + Transferidor (`30°/45°/60°`), Booleanas de Malha Arbitrária Real (`three-bvh-csg`), Seleção em Caixa (`Shift + Arrastar`), Exportadores `.STL`/`.OBJ` fiéis à malha e **Modo Apresentação Cliente (`?mode=client`)**

## Fase 5 — v3.0 SaaS, Nuvem & IA *(Próxima Fronteira)*
- [ ] Contas de usuário, sincronização em nuvem e links curtos reais via **Supabase** (equivalente ao Trimble Connect)
- [ ] **3D Warehouse Comunitário** para publicação e busca de blocos/componentes `.forge`
- [ ] **Render Fotorrealista por IA** (geração de imagem estilo V-Ray/Lumion a partir do snapshot da câmera 3D)
