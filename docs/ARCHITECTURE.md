# Arquitetura Técnica — ForgeOS v2.0.0

Este documento descreve a arquitetura modular do **ForgeOS**, construída para operar um **Estúdio CAD 3D Universal (paridade SketchUp Pro + LayOut + BIM IFC 4)** alinhado ao design **ForgeFlow (Figma)**, mantendo os módulos operacionais (ERP) completamente desacoplados e carregados sob demanda (`React.lazy`).

---

## 1. Visão em Camadas

```mermaid
flowchart TB
  subgraph App["App Shell (src/app)"]
    Main["main.tsx · App.tsx\nStudioErrorBoundary · Lazy ERP Shell"]
  end

  subgraph Modules["Feature Modules (src/modules)"]
    Studio["CAD Studio 3D (src/modules/studio)\nViewport3D (R3F) · StudioInspector · ContextMenu3D\nLayOut A4 3-Vistas · ForgeScript API · Copilot Ctrl+K"]
    ERP["ERP Operacional [Opcional / Lazy] (src/modules/erp)\nOrçamentos · Produção · Estoque · Financeiro"]
  end

  subgraph Engine["Pure CAD & Engineering Engine (src/engine)"]
    CAD3D["cad3d/\n13 Formas · Perfis · PBR Procedural · Snapping\nUnits (mm/cm/m) · CSG · GLB/STL/OBJ/DXF · ShareCodec"]
    ENG["engineering/\nFEA NBR 8800 · Cut 1D (6m) · Nesting 2D · BIM IFC 4"]
    AI["copilot/\nParser Determinístico Text-to-3D"]
  end

  subgraph Core["Core Layer (src/core)"]
    Store["store/useStudioStore.ts\nZustand · Undo/Redo · Groups · Components · Underlay"]
    Types["types/ · theme/ · ui/ · utils/"]
  end

  subgraph Data["Data & Persistence (src/data)"]
    Repo["localStorageRepository · projectsRepository (IndexedDB)"]
  end

  Main --> Modules
  Studio --> Store
  Studio --> Engine
  Store --> Engine
  Store --> Repo
  ERP --> Engine
  ERP --> Data
```

---

## 2. Regras de Dependência (Boundary Rules)

Para manter velocidade de evolução sem regressões:

1. **`src/engine/` é 100% puro — não importa de `src/modules/` nem de `react`.**
   - Toda matemática geométrica (unidades `mm`/`cm`/`m`, snapping magnético, CSG, FEA Euler-Bernoulli NBR 8800, otimizadores 1D/2D, BIM IFC 4, exportadores `.OBJ`/`.STL`/`.DXF`/`.CSV` e `shareCodec`) roda de forma determinística e é testada diretamente no Vitest.
   - Armazenamento interno sempre em **milímetros (`mm`)**, evitando deriva de ponto flutuante ao alternar unidades de exibição (`mm` / `cm` / `m`).
2. **`src/core/` concentra estado global (`useStudioStore.ts`), tipos de domínio, tokens visuais (`FORGE_TOKENS`) e `StudioErrorBoundary`.**
3. **`src/modules/erp/` é plugável e lazy-loaded.**
   - Não impacta o bundle inicial do Estúdio 3D e pode ser desativado sem tocar no kernel CAD.
4. **Build & Performance (`vite.config.ts`)**:
   - Code-splitting dedicado (`vendor-three`, `vendor-r3f`, `vendor-icons`, `vendor-motion`) com **0 warnings** e Service Worker offline via `vite-plugin-pwa`.

---

## 3. Alinhamento com o Design System (Figma — ForgeFlow)

- **Superfícies claras e técnicas**: fundo `#F8FAFC`, superfícies glassmórficas `bg-white/92`, bordas `#CBD5E1` e ambiente HDRI procedural (`<Environment><Lightformer>`) com ACES Filmic.
- **Cor primária**: Deep Forge Teal (`#0F3D3E`).
- **Tipografia de precisão**: `JetBrains Mono` para cotas, VCB, escalas técnicas (`1:20`–`1:200`) e relatórios BIM; `Plus Jakarta Sans` e `Syne` para interface.

---

## 4. Qualidade & Resiliência

- **TypeScript Strict (`strict: true`)**: zero erros em todo o projeto.
- **Suíte Vitest**: 19 arquivos de teste · 88 testes unitários cobrindo engine, store e persistência.
- **Resiliência GPU/Runtime**: `StudioErrorBoundary` com recuperação segura de cache + listeners `webglcontextlost` / `webglcontextrestored` no `<Canvas>`.
