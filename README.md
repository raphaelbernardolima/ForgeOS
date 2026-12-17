# ForgeOS

[![CI — Quality & Build](https://github.com/raphaelbernardolima/ForgeOS/actions/workflows/ci.yml/badge.svg)](https://github.com/raphaelbernardolima/ForgeOS/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8%20Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-123%20tests-6E9F18?style=flat-square&logo=vitest&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-BVH--CSG%20%2B%20PBR-0F3D3E?style=flat-square&logo=threedotjs&logoColor=white)
![Live](https://img.shields.io/badge/Live-Vercel-000000?style=flat-square&logo=vercel&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Offline%20Ready-0F3D3E?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-0F3D3E?style=flat-square)

> **App em Produção:** https://forgeos-rosy.vercel.app

**ForgeOS v2.10** é um **Estúdio CAD 3D Universal (paridade SketchUp Pro + Multi-Andares + Construtor Livre por Face estilo Minecraft + Furo Vivo em Paredes + Ímã Face-a-Face + LayOut + BIM IFC 4 + BVH-CSG Real), Motor de Engenharia Estrutural ABNT (NBR 8800/6120/6123) e Plataforma de Fabricação** — construído com React 19, TypeScript Strict, Three.js (`@react-three/fiber` + `@react-three/drei` + `three-bvh-csg`), Zustand e PWA offline com auto-update, com UX industrial sóbria inspirada em **Figma / Shapr3D / ForgeFlow**.

Construa **Casas, Mansões, Móveis Planejados, Estruturas Metálicas, Jardins, Terrenos Esculpíveis ou Peças Torneadas do zero** em **milímetros (`mm`), centímetros (`cm`) ou metros (`m`)**, com **Push/Pull Real por Face (`P`) + Duplo Clique Repeat**, **Booleanas de Malha Arbitrária Real (`three-bvh-csg`)**, **Linhas-Guia Pontilhadas da Trena + Transferidor Angular (`T`)**, **Seleção em Caixa (`Shift + Arrastar`)**, **UVs Métricas sem Distorção**, **Detecção de Colisões 3D (Clash Detection)**, **Memorial Estrutural ABNT A4**, **Modo Apresentação para Cliente (`?mode=client`)** e exportação fiel à malha real em **`.GLB`, `.STL`, `.OBJ`, `.DXF`, Relatório BIM IFC 4 (`.CSV`), Prancha LayOut A4 e `.forge`**.

---

## Sumário

- [Visão do Produto](#visão-do-produto)
- [Arquitetura](#arquitetura)
- [Módulos Principais](#módulos-principais)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Scripts](#scripts)
- [Estrutura do Projeto](#estrutura-do-projeto)
- [Governança & Qualidade](#governança--qualidade)
- [Roadmap](#roadmap)

---

## Visão do Produto

Ferramentas CAD desktop são pesadas demais para abrir no navegador e não trazem inteligência de fabricação, enquanto planilhas de orçamento não enxergam a geometria 3D. O **ForgeOS** une os dois mundos em um app web/PWA instantâneo:

- **Engine CAD 3D Universal (`src/engine/`):** 16 formas 3D (incluindo Arco, Parede Curva `A`, Follow Me Tubo `U`, Escada, Terreno Sandbox, Texto 3D, Revolução 360° `Lathe` e **Booleanas BVH-CSG `csg-mesh`**), **UVs Métricas em Escala Real** (sem esticamento de textura), **Push/Pull por Face Clicada (`P`) com face oposta ancorada**, perfis metálicos reais (`Metalon`, `Viga I`, `U`, `L`), materiais PBR procedurais sem emendas, Snapping Magnético (vértices + midpoints + guias + trava `←/→`), **Engenharia ABNT NBR 8800/6120/6123** (flambagem de Euler, vento, CoG 3D e Clash Detection) e exportadores `.STL`/`.OBJ` 100% fiéis à malha.
- **Produtividade SketchUp Pro + Apresentação Cliente:** Seleção em Caixa (`Shift + Arrastar`), Duplo Clique Push/Pull, Linhas-Guia Pontilhadas + Transferidor (`30°/45°/60°`), Grupos (`Ctrl+G`), Componentes Instanciados, Offset (`O`), Array Linear/Radial + VCB (`*5`/`/5`), Menu Contextual 3D, Outliner Figma (busca/olho/cadeado), **Modo Apresentação Cliente (`?mode=client`)** com aprovação via WhatsApp, Cenas + Gravação `.webm` e **ForgeScript API (JS)**.
- **Módulos Operacionais Plugáveis (`src/modules/erp/`):** orçamentos, kanban de produção, estoque, financeiro e ficha de corte A4 isolados da engine — opcionais e desacoplados do núcleo CAD.

---

## Arquitetura

```mermaid
flowchart TB
  subgraph Surfaces["Módulos de Interface (src/modules)"]
    Studio["CAD Studio (src/modules/studio)\nViewport Paramétrica · Presets · Inspector"]
    ERP["ERP Operacional [Opcional] (src/modules/erp)\nOrçamentos · Produção · Estoque · Financeiro · PDF A4"]
    Showroom["Showroom / Landing (src/modules/marketing)"]
  end

  subgraph Engine["Pure CAD Engine (src/engine)"]
    Parametric["Parametric Kernel\nseedParaGenes · SVG Generator · Structural Metrics"]
  end

  subgraph Core["Core Layer (src/core)"]
    Types["Domain Types\ncad.ts · erp.ts"]
    Theme["ForgeFlow Design Tokens\n#0F3D3E · Architectural Light"]
    UI["UI Primitives\nButton · Badge · Toast · ConfirmDialog"]
    Utils["Engineering Utils\nformatters · friendlyErrors"]
  end

  subgraph Data["Data Layer (src/data)"]
    Repo["Persistence Repository\nlocalStorage -> IndexedDB / .forge / Cloud"]
    Seeds["Initial Seeds"]
  end

  Studio --> Engine
  Studio --> Core
  ERP --> Engine
  ERP --> Core
  ERP --> Data
  Showroom --> Studio
  Engine --> Types
```

> Para detalhes completos de boundaries, decisões técnicas e plano da engine 3D, consulte [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Módulos Principais

| Camada / Módulo | Caminho | Responsabilidade |
|---|---|---|
| **CAD Engine (Pura)** | `src/engine/` | Derivação determinística de genes, geração procedural SVG e cálculos estruturais/financeiros sem dependência de React. |
| **CAD Studio** | `src/modules/studio/` | Interface interativa de configuração geométrica, presets de estilo e preview em tempo real. |
| **Core Layer** | `src/core/` | Tipos de domínio (`cad.ts` / `erp.ts`), tokens do Figma (`tokens.ts`), componentes UI reutilizáveis e utilitários. |
| **Data Layer** | `src/data/` | Abstração de persistência (`localStorageRepository.ts`) e seeds iniciais (`mockData.ts`). |
| **ERP Operacional *(Opcional)*** | `src/modules/erp/` | Gestão de orçamentos, assinatura digital, kanban de produção, estoque, instalações, financeiro e impressão técnica A4. |
| **Showroom / Marketing** | `src/modules/marketing/` | Vitrine de apresentação e entrada rápida para o estúdio CAD. |

---

## Tech Stack

| Camada | Tecnologia | Notas |
|---|---|---|
| **UI & Linguagem** | React 19 + TypeScript 5.8 (`strict: true`) | Tipagem estrita com separação entre domínio CAD e ERP |
| **Estilização** | Tailwind CSS 4 + `FORGE_TOKENS` | Tokens preparados para o Design System **ForgeFlow** (Figma) |
| **Animações** | `motion` + `lucide-react` | Transições suaves e iconografia técnica |
| **Build** | Vite 6 | Code splitting manual (`vendor`, `vendor-icons`, `vendor-motion`) |
| **Testes & CI** | Vitest + Testing Library + GitHub Actions | `typecheck`, `test` e `build` automatizados em todo push/PR |

---

## Getting Started

### Pré-requisitos

- **Node.js** `>= 20.x`
- **npm** `>= 10.x`

### Instalação Local

```bash
# 1. Clone o repositório
git clone https://github.com/raphaelbernardolima/ForgeOS.git
cd ForgeOS

# 2. Instale as dependências
npm install

# 3. Configure variáveis de ambiente (opcional)
cp .env.example .env

# 4. Inicie o servidor de desenvolvimento
npm run dev
```

A aplicação estará disponível em `http://localhost:3000`.

---

## Scripts

| Comando | Descrição |
|---|---|
| `npm run dev` | Inicia o servidor Vite com HMR na porta `3000` |
| `npm run typecheck` | Executa checagem estática TypeScript (`tsc --noEmit`) |
| `npm test` | Executa a suíte completa de testes unitários com Vitest |
| `npm run test:watch` | Executa Vitest em modo interativo (*watch*) |
| `npm run build` | Gera o bundle de produção otimizado em `dist/` |
| `npm run preview` | Sobe preview local do build de produção |
| `npm run clean` | Remove a pasta `dist/` (cross-platform) |

---

## Estrutura do Projeto

```text
ForgeOS/
├── .github/
│   ├── workflows/ci.yml             # CI: Typecheck, Vitest & Production Build
│   ├── ISSUE_TEMPLATE/              # Formulários estruturados de Bug & Feature
│   ├── PULL_REQUEST_TEMPLATE.md     # Checklist de qualidade CAD & Design System
│   └── CODEOWNERS
├── docs/
│   ├── ARCHITECTURE.md              # Arquitetura em camadas & plano 3D SketchUp
│   └── ROADMAP.md                   # Fases de evolução do produto
├── src/
│   ├── app/                         # Bootstrap (main.tsx, App.tsx)
│   ├── core/
│   │   ├── theme/                   # Tokens semânticos Figma ForgeFlow
│   │   ├── types/                   # Domínio CAD (cad.ts) e ERP (erp.ts)
│   │   ├── ui/                      # Primitivos de UI reutilizáveis
│   │   └── utils/                   # Formatadores de engenharia & friendlyErrors
│   ├── engine/
│   │   ├── parametric/              # Motor geométrico puro + testes Vitest
│   │   └── index.ts                 # API pública da Engine CAD
│   ├── data/
│   │   ├── repositories/            # Abstração de persistência
│   │   └── seeds/                   # Dados iniciais
│   ├── modules/
│   │   ├── studio/                  # Estúdio CAD / Simulador
│   │   ├── erp/                     # Módulo ERP desacoplado (opcional)
│   │   └── marketing/               # Showroom / Landing
│   └── styles/                      # CSS global & folha de impressão A4
├── CONTRIBUTING.md
├── SECURITY.md
├── CHANGELOG.md
├── LICENSE
└── vite.config.ts
```

---

## Governança & Qualidade

- **CI Obrigatório:** todo push ou Pull Request para `main` e `develop` executa `npm run typecheck`, `npm test` e `npm run build`.
- **Commits & PRs:** siga [Conventional Commits](https://www.conventionalcommits.org/) e o guia em [CONTRIBUTING.md](CONTRIBUTING.md).
- **Segurança:** consulte [SECURITY.md](SECURITY.md) para reportar vulnerabilidades e entender os controles de isolamento de dados.
- **Histórico de Versões:** acompanhado em [CHANGELOG.md](CHANGELOG.md).

---

## Roadmap

Consulte o plano detalhado em [docs/ROADMAP.md](docs/ROADMAP.md):

1. **Fase 1 (Concluída):** Fundação modular, TypeScript strict, governança de engenharia e testes Vitest.
2. **Fase 2 (Próxima):** Migração visual para o Design System **ForgeFlow (Figma)** + migração de estado para Zustand.
3. **Fase 3:** Engine CAD 3D interativa estilo SketchUp (Three.js / R3F, snapping em `mm`, extrusão e AR).
4. **Fase 4:** Exportação técnica (`.forge`, `.dxf`, `.stl`, `.glb`) e decisão de empacotamento do módulo ERP.

---

Mantido por [Raphael Bernardo](https://github.com/raphaelbernardolima) · Licença [MIT](LICENSE).
