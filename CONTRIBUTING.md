# Contributing to ForgeOS

Obrigado pelo interesse em contribuir com o **ForgeOS**! Este guia define os padrões de engenharia, arquitetura e governança do repositório para manter a base limpa, previsível e escalável.

---

## Princípios Arquiteturais

1. **Engine Pura (`src/engine/`)**: todo cálculo matemático, geração de geometria, estimativa de massa/custo e lógica CAD **não pode importar React, DOM ou estado de UI**. Deve ser 100% testável via Vitest.
2. **Módulos Desacoplados (`src/modules/`)**: o `studio` (CAD/Simulador estilo SketchUp) é o coração do produto. Módulos operacionais (`erp`, `marketing`) consomem a engine e o `core`, nunca o contrário.
3. **Design System como Fonte Única**: cores, superfícies e tipografia devem seguir os tokens de `src/core/theme/tokens.ts` (alinhados ao Figma `ForgeFlow`), eliminando hexadecimais soltos.
4. **Identificadores ASCII**: nomes de arquivos, tipos, funções e variáveis em código devem ser ASCII puro (ex.: `OrcamentoItem`, nunca `OrçamentoItem`).

---

## Fluxo de Branches & Commits

- **`main`**: branch estável de produção (protegida por CI).
- **`develop`**: branch de integração contínua de features.
- **Feature branches**: crie a partir de `develop` usando prefixos claros:
  - `feat/<nome>` — nova ferramenta CAD, tela ou recurso
  - `fix/<nome>` — correção de bug ou cálculo
  - `refactor/<nome>` — melhoria estrutural
  - `docs/<nome>` — documentação e ADRs

### Conventional Commits

Use mensagens objetivas no padrão [Conventional Commits](https://www.conventionalcommits.org/):

```text
feat(engine): add millimeter snapping and profile thickness calculation
fix(studio): prevent negative bar spacing on narrow gate dimensions
refactor(core): split CAD and ERP domain types
docs(arch): document 3D viewport migration plan
```

---

## Checklist Local Obrigatório antes de abrir PR

```bash
npm run typecheck   # TypeScript strict (tsc --noEmit)
npm test            # Suíte de testes unitários (Vitest)
npm run build       # Build de produção (Vite)
```

Todos os checks acima também rodam automaticamente no GitHub Actions (`.github/workflows/ci.yml`). PRs com CI vermelho não devem ser mergeados.
