# Security Policy — ForgeOS

## Versões Suportadas

| Versão | Suporte de Segurança |
|---|---|
| `0.2.x` (`main`) | Ativo |
| `< 0.2.0` | Descontinuado |

## Princípios de Segurança do Projeto

- **Zero segredos no repositório**: chaves de API e credenciais nunca são commitadas (`.env*` ignorado via `.gitignore`, apenas `.env.example` versionado).
- **Sanitização e Tratamento Seguro de Erros**: erros de runtime, persistência ou rede passam por `src/core/utils/friendlyErrors.ts`, sem vazar stack traces ou dados sensíveis na UI.
- **Isolamento de Persistência**: toda leitura e escrita local passa por `src/data/repositories/`, preparado para validação de schema e futura camada RLS caso conectado ao Supabase.

## Reportando Vulnerabilidades

Se você identificar uma vulnerabilidade de segurança:

1. **Não** abra uma Issue pública.
2. Entre em contato diretamente com o mantenedor (`@raphaelbernardolima`) ou utilize o recurso **GitHub Security Advisories** ("Report a vulnerability") na aba *Security* do repositório.
3. Inclua passos de reprodução, impacto estimado e, se possível, sugestão de mitigação.
