## Resumo

<!-- Descreva em 2–3 linhas o que este PR resolve e qual impacto gera no estúdio CAD ou nos módulos operacionais. -->

## Issue relacionada

Closes #

## Tipo de mudança

- [ ] `feat` — Nova funcionalidade (CAD, ferramenta 3D, ou módulo)
- [ ] `fix` — Correção de bug ou precisão matemática/geométrica
- [ ] `ux/ui` — Alinhamento com o Design System Figma (`ForgeFlow`), acessibilidade ou motion
- [ ] `perf` — Otimização de renderização, cena, cálculos ou bundle
- [ ] `refactor` — Reestruturação de arquitetura/dados sem mudança de comportamento
- [ ] `chore` — Governança, CI, dependências ou documentação

## Checklist de Qualidade ForgeOS

- [ ] `npm run typecheck` (`tsc --noEmit` com `strict: true`) passou sem erros
- [ ] `npm test` (`vitest run`) passou 100% — lógica nova em `src/engine/` ou `src/core/` tem cobertura de teste
- [ ] `npm run build` passou sem erros nem warnings críticos
- [ ] Engine CAD (`src/engine/`) permanece 100% pura (zero imports de React ou DOM)
- [ ] Cores e tipografia respeitam os tokens semânticos (`src/core/theme/tokens.ts` / Figma `ForgeFlow`)
- [ ] Erros de usuário passam por `humanizeError` (sem stack traces expostos)
- [ ] Testado em desktop e mobile (375px+)
