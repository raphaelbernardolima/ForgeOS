# Arquitetura Técnica — ForgeOS

Este documento descreve a arquitetura modular do **ForgeOS**, desenhada para suportar a evolução de um simulador paramétrico 2D para um **estúdio CAD 3D próprio (estilo SketchUp)** alinhado ao design **ForgeFlow (Figma)**, mantendo os módulos operacionais (ERP) completamente desacoplados.

---

## 1. Visão em Camadas

```mermaid
flowchart TB
  subgraph App["App Shell (src/app)"]
    Main["main.tsx · App.tsx"]
  end

  subgraph Modules["Feature Modules (src/modules)"]
    Studio["Studio CAD (src/modules/studio)\nViewport 2D/3D · Inspector · Presets"]
    ERP["ERP Operacional [Opcional] (src/modules/erp)\nOrçamentos · Produção · Estoque · Financeiro"]
    Marketing["Showroom / Landing (src/modules/marketing)"]
  end

  subgraph Engine["Pure CAD Engine (src/engine)"]
    Parametric["Parametric Generator\nseedParaGenes · SVG · Métricas Estruturais"]
    Future3D["[Fase 3] 3D Scene Kernel\nGeometria · Extrusão · Snapping · Undo/Redo"]
  end

  subgraph Core["Core Layer (src/core)"]
    Types["Domain Types\ncad.ts · erp.ts"]
    Theme["Design Tokens\nForgeFlow Figma (#0F3D3E)"]
    UI["Base UI Primitives\nButton · Badge · Toast · ConfirmDialog"]
    Utils["Utils\nformatters.ts · friendlyErrors.ts"]
  end

  subgraph Data["Data & Persistence (src/data)"]
    Repo["Repositories\nlocalStorageRepository -> IndexedDB / .forge / Cloud"]
    Seeds["Initial Seeds\nmockData.ts"]
  end

  Main --> Modules
  Studio --> Engine
  Studio --> Core
  ERP --> Engine
  ERP --> Core
  ERP --> Data
  Engine --> Types
```

---

## 2. Regras de Dependência (Boundary Rules)

Para evitar acoplamento e regressões conforme o projeto cresce:

1. **`src/engine/` não pode importar de `src/modules/` nem de `react`.**
   - A engine recebe parâmetros geométricos puros (`DimensoesPeca`, `GenesPeca`, material) e retorna geometria, SVG/mesh e métricas estruturais (`MetricasCalculadas`).
   - Isso garante que a mesma matemática funcione em testes unitários, Web Workers, exportadores DXF/STL e futura viewport 3D.
2. **`src/core/` é compartilhado, mas sem regras de negócio de módulo.**
   - Contém apenas tipos, tokens visuais (`FORGE_TOKENS`), componentes atômicos de UI e utilitários puros.
3. **`src/modules/erp/` é plugável/opcional.**
   - O `studio` (estúdio CAD) funciona de forma independente. Se o produto decidir focar 100% no estúdio CAD estilo SketchUp (ou oferecer o ERP como add-on), o módulo `erp` pode ser desativado ou extraído sem quebrar a engine nem o studio.
4. **`src/data/repositories/` abstrai persistência.**
   - Nenhum componente de UI deve chamar `localStorage` diretamente; toda persistência passa pela interface `PersistenceRepository`, permitindo migrar facilmente para IndexedDB, arquivos `.forge` locais ou Supabase.

---

## 3. Alinhamento com o Design System (Figma — ForgeFlow)

O design oficial no Figma (`ForgeFlow`) adota uma linguagem **Industrial Architectural CAD**:

- **Superfícies claras e técnicas**: fundo `#F8FAFC`, painéis `#FFFFFF` com bordas finas `#CBD5E1` e backdrop neutro de estúdio `#E2E8F0` para destacar o modelo 3D/2D.
- **Cor primária**: Deep Forge Teal (`#0F3D3E`), substituindo o tema escuro/laranja herdado do protótipo inicial.
- **Tipografia de precisão**: `JetBrains Mono` para dimensões (`3500 mm`), espessuras (`2.5 mm`), massa (`142 kg`) e estimativas; `Plus Jakarta Sans` e `Syne` para interface e títulos.

Todos os tokens iniciais já estão centralizados em [src/core/theme/tokens.ts](../src/core/theme/tokens.ts).

---

## 4. Caminho para o "SketchUp Próprio" (Engine 3D)

A arquitetura atual foi preparada para evoluir em 3 camadas incrementais sem reescrever o projeto:

1. **Scene Graph & State (Zustand)**: substituir o `SerralheriaContext` monolítico por stores isoladas (`useSceneStore`, `useToolsStore`, `useViewportStore`) com pilha de **Undo/Redo** (Command Pattern).
2. **Kernel Geométrico 3D (`src/engine/cad3d/`)**: modelagem paramétrica e direta com Three.js / React Three Fiber — câmera orbital, planos de referência, snapping em milímetros, perfis metálicos extrudados (metalon, cantoneira, aço corten, alumínio) e cálculo de massa real por densidade do material.
3. **Exportação Técnica**: exportação de vistas ortográficas (SVG/DXF), modelo 3D (GLTF/STL) e prancha técnica A4 / lista de corte.
