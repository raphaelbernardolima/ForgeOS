# Changelog

Todas as mudanças notáveis no **ForgeOS** são documentadas neste arquivo seguindo o formato [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e [Semantic Versioning](https://semver.org/).

## [3.1.0] - 2026-12-17

### Changed
- **Motor Visual ArchViz 3D (Iluminação, Céu & Sombras Reais)**: céu atmosférico `<Sky>` ligado por padrão em Dia/Pôr do Sol, contraste direcional calibrado (`ambientLight` reduzido de `0.78` → `0.14` e sol principal elevado para `2.65`) revelando sombras reais sob marquises e brises, `ContactShadows` aprofundado e horizonte suave integrado ao piso.
- **Materiais Físicos PBR & Mansão Contemporânea Detalhada**: vidro arquitetônico fumê/transparente real (`ior: 1.52`, `depthWrite: false`, reflexo físico do céu), piscina com fundo rebaixado + borda travertino + água turquesa translúcida, esquadrias metálicas nas fachadas de vidro, corrimão na varanda, puxador em latão, jardim gramado e árvore minimalista.
- **Faxina Radical nos Painéis (Modo Estúdio Limpo vs. Modo Pro)**:
  - Por padrão, o app abre em **Modo Estúdio Limpo** (3 abas: `Design`, `Catálogo`, `Cena`), escondendo orçamento `R$`, `Oficina`, `Eng.`, `Stress`, `X-Ray`, `Orto/Persp`, `FOV` e `Perfil Metálico`.
  - No Inspetor, **Tamanho (L × H × P)** e **Cor & Material** ficam visíveis direto; **Posição, Giro & Chanfro** ficam recolhidos sob demanda.
  - Um clique no botão **`Modo Pro`** no topo ativa todas as ferramentas avançadas de engenharia e orçamento.

---

## [3.0.0] - 2026-12-17

### Added
- **True 3D Raycast Surface Inference (`snapPointFull3D`)**: desenhe Linhas/Perfis (`L`), Retângulos (`R`), Paredes (`W`), Círculos (`C`) e meça com Trena (`T`) diretamente **sobre qualquer face 3D existente** (paredes, lajes, telhados), com indicador visual em `[X, Y, Z]` (*Ponto Final* verde, *Ponto Médio* ciano, *Na Face* azul).
- **Retângulos Verticais & Perfis Diagonais 3D**: Retângulos (`R`) desenhados em paredes verticais orientam automaticamente no plano `±X`/`±Z` da face; Perfis (`L`) suportam inclinação 3D completa (`[0, yaw, pitchZ]`) para mãos-francesas, terças inclinadas, corrimãos e pilares.
- **Mover Ponto-a-Ponto (`M` → `Ponto → Ponto A→B`)**: clique no canto/face de origem (A) em uma peça e encaixe com **0,0 mm de folga** em qualquer canto, ponto médio ou face de destino (B), com linha-guia tracejada 3D.
- **Push/Pull (`P`) em Polígonos, Cilindros, Cunhas e Arcos + Alças de Vértice 3D**: extrusão direta nas faces de `polygon`, `cylinder`, `wedge` e `arch`, além de alças 3D clicáveis nos vértices de polígonos selecionados (`updatePolygonVertex`).
- **Iluminação ArchViz Aprimorada**: sombras direcionais suavizadas (`shadow-radius={4}`) e `ContactShadows` com maior profundidade no piso.

---

## [2.10.0] - 2026-12-16

### Added
- **Plano de Trabalho / Andares Dinâmicos (`workplaneYmm`)**: desenhe paredes (`W`), retângulos (`R`), círculos (`C`) e perfis (`L`) diretamente no **Térreo (`0m`)**, **2º Andar (`2.8m`)**, **Cobertura (`5.6m`)** ou no **Topo da Peça selecionada** com grade visual elevada em 3D.
- **Ímã Face-a-Face ao Mover (`M`)**: novo kernel puro `snapElementPositionToNeighbors` encaixa peças rente umas às outras com **0 mm de folga** ao soltar o Gizmo (com botão liga/desliga no dock).
- **Desenho Vertical com Seta `↑` (Eixo Y Verde)**: ao desenhar perfis metálicos (`L`), pressione `↑` para puxar pilares, postes de portão e montantes verticais direto no 3D (ou digite a altura no VCB).
- **Gerador Visual de Ripado / Grades / Repetição (`X / Y / Z`)**: seletor de eixo `X | Y | Z` + presets 1-clique (`Grade 10×`, `Ripado 8×`, `Níveis Y 4×`) no Inspetor.
- **Gestão Segura de Projetos**: título do projeto editável no topo, botão **Salvar** visível, aviso antes de trocar template sobre peças editadas, e ações **Duplicar Projeto** + **Baixar `.forge`** no Hub de Projetos.

---

## [2.9.0] - 2026-12-13

### Added
- **Seleção & Limpeza Total (`Ctrl+A`, `Delete` em Massa e `Limpar Tudo`)**:
  - `Ctrl+A` (e botão **Selecionar Tudo** na aba *Peças*) seleciona todas as peças visíveis.
  - `Delete` / `Backspace` e o botão vermelho **Excluir** no card de multi-seleção agora apagam **todas as peças selecionadas de uma vez** (com `Ctrl+Z` restaurando tudo).
  - Botão **Limpar Tudo** na aba *Peças* zera a cena para `blank-canvas` em 1 clique (reversível via `Ctrl+Z`).
- **Copiar & Colar Multi-Peças (`Ctrl+C` / `Ctrl+V`)**: copia 1 ou N peças selecionadas e cola com deslocamento limpo (`+300mm`) já selecionadas.
- **Paredes Encadeadas Contínuas (`W`)**: ao fechar uma parede no ponto B, a próxima já começa colada no ponto B automaticamente (4 cliques fecham um cômodo inteiro; `Esc` solta).
- **Ghost 3D para Todo o Catálogo ("Construir")**: clicar em qualquer móvel, porta, janela, escada ou árvore ativa o posicionamento ao vivo no mouse (`Espaço` gira 90°).
- **Furo Vivo em Paredes (`resolveLiveCutouts`)**: portas e janelas (`isOpeningCutter: true`) recortam automaticamente vãos reais não-destrutivos em paredes sobrepostas — arraste ou apague a janela e o furo anda junto ou fecha sozinho atrás!

---

## [2.8.0] - 2026-12-13

### Added
- **Modo Construtor Livre (`E`) — Estilo Minecraft × SketchUp Pro**:
  - **Hotbar Flutuante `1–9`**: Bloco Concreto, Parede Reboco, Tijolo Aparente, Deck Madeira, Vidro Panorâmico, Pilar Metálico, Laje/Piso, Telhado/Rampa e Luminária LED Quente.
  - **Face-Snap Ghost 3D em Tempo Real** (`computeFaceSnapPlacement`): aponte para o chão, o topo de um bloco ou qualquer lateral e clique para empilhar/encaixar rente sem sobreposição e sem Z-fighting.
  - **Rotação `90°` com `Espaço`** antes de soltar + **`Alt + Clique` para quebrar/remover bloco** instantaneamente com Undo/Redo (`Ctrl+Z`).

### Fixed
- **Blindagem `Undo`/`Redo` & Import**: limpeza automática de `selectedId` / `selectedIds` fantasmas quando a peça selecionada deixa de existir após desfazer/refazer ou importar `.forge`.
- **Blindagem de Atalhos de Teclado**: ignora `<select>`, elementos `isContentEditable` e desativa atalhos de edição no Modo Apresentação Cliente (`?mode=client`).
- **Blindagem do Motor BVH-CSG**: proteção contra interseções vazias (0 triângulos), dimensões `NaN`/negativas e limite de profundidade recursiva (`MAX_CSG_DEPTH = 8`).
- **Timer de Notificações (Toast)**: cancela o timeout anterior via `toastTimerRef` evitando que avisos consecutivos sumam antes da hora.

---

## [2.7.0] - 2026-12-13

### Added
- **UVs Métricas em Escala Real (`applyMetricBoxUVs`)**: texturas de tijolo, madeira, concreto e mármore preservam escala física idêntica em peças pequenas e grandes sem distorção.
- **Exportadores `.STL` e `.OBJ` 100% Fiéis à Malha Real**: triangulação direta via `buildElementBufferGeometry` (exporta cilindros, arcos, terrenos, peças torneadas, chanfros e recortes BVH-CSG de verdade).
- **Duplo Clique Repeat no Push/Pull (`P`)**: duplo clique em qualquer face repete instantaneamente o último deslocamento aplicado.
- **Seleção em Caixa (Box / Marquee Selection)**: segure `Shift + Arrastar` no viewport para selecionar múltiplas peças de uma vez.
- **Modo Apresentação para Cliente (`?mode=client`)**: visualizador limpo com alternância Dia/Pôr do Sol/Noite, Orçamento Detalhado e botão **"Aprovar via WhatsApp"**.

### Changed
- **Modularização do Viewport 3D**: `CadMesh` e `SceneEnvironment` extraídos de `Viewport3D.tsx` para `src/modules/studio/ui/viewport/` (~870 linhas removidas do arquivo principal).
- **Versionamento**: sincronização de `package.json`, `README.md` e `docs/ROADMAP.md` para `v2.7.0`.

---

## [2.6.0] - 2026-12-10

### Added
- **Push/Pull Real por Face Clicada (`P`)** mantendo a face oposta 100% ancorada mesmo em peças rotacionadas.
- **Linhas-Guia Pontilhadas da Trena (`T`) + Transferidor Angular (`30° / 45° / 60°`)** com snap magnético automático.
- **Booleanas de Malha Arbitrária Real (`three-bvh-csg`)** não-destrutivas (`csg-mesh`) em chunk isolado `vendor-csg`.
- **PWA Auto-Update** (`cleanupOutdatedCaches`, `skipWaiting`, `clientsClaim` + reload em `controllerchange`).

---

## [2.5.0] - 2026-12-10

### Added
- **Motor Visual ArchViz PBR**: água periódica sem emendas, vidro arquitetônico cristalino, luz solar quente + horizonte com fog e arestas hairline estilo SketchUp.

---

## [2.2.0 - 2.4.0] - 2026-12-10

### Added
- **Engenharia Pro ABNT (NBR 8800/6120/6123)**: flambagem de Euler, cargas de vento, marcador CoG 3D, Clash Detection 3D e Memorial A4 imprimível.
- **UX Detox Industrial**: barra lateral de 7 grupos retráteis, Inspetor em acordeões Figma, Outliner com busca/olho/cadeado, Bottom Sheet mobile, HUD ao vivo no Gizmo e `Alt + Arrastar` para clonar.

---

## [2.0.0] - 2026-12-10

### Added
- **Paridade SketchUp Pro + LayOut**:
  - **Snapping Magnético (Vértices Verde + Midpoints Ciano)** + trava de eixo por teclado (`→` X Vermelho, `←` Z Azul).
  - **Menu Contextual 3D (Botão Direito)** com 13 ações rápidas, **Grupos Reais (`Ctrl+G`)**, **Componentes Instanciados** com sincronização ao vivo, **Offset (`O`)**, **Ocultar/Isolar (`H`/`Shift+H`)** e **Câmera Inteligente (`F` / `Shift+Z`)**.
  - **Sistema Universal de Unidades (`mm` / `cm` / `m`)** com parser inteligente (`3.5m`, `80cm`, `450mm`) + **VCB `*5` / `/5`** + **Array Radial 360°**.
  - **Construção Livre Total**: 13 formas 3D (`box`, `cylinder`, `arch`, `stairs`, `wedge`, `cone`, `sphere`, `torus`, `capsule`, `polygon`, `terrain` Sandbox esculpível, `text3d` e Revolução 360° `lathe`/Follow Me), ferramenta **Círculo (`C`)**, **Planta Baixa de Referência no Piso**, **Upload de Foto/Textura Própria** em qualquer peça 3D e **Catálogo Universal** (Casas, Móveis, Externo, Decor + Terreno Livre 1-clique).
  - **Câmera & Mídia**: **Projeção Paralela (Ortogonal) + FOV**, **Anotações 3D (Callouts)**, **Gravação de Vídeo (`.webm`)** e **Link 3D Compartilhável (`#scene=...`)**.
  - **BIM, LayOut & Extensibilidade**: **Classificador BIM IFC 4 + Relatório Quantitativo `.CSV`**, **Exportação `.OBJ`**, **Prancha A4 LayOut 3-Vistas com Escala Real (`1:20`–`1:200`)**, **ForgeScript API (Plugins JS)** e **PWA Offline (`vite-plugin-pwa`)**.

### Changed
- **Otimização de Bundle**: separação limpa em `vendor-three` e `vendor-r3f` no `vite.config.ts`.
- **Suíte QA**: expandida para **19 arquivos de teste · 88 testes unitários** no Vitest.

---

## [1.0.0] - 2026-12-09

### Added
- **Estúdio CAD 3D Universal (Three.js + R3F + Drei + Zustand)**:
  - **12 Materiais PBR Universais**: Metais (Aço Carbono, Alumínio, Aço Corten, Latão), Arquitetura (Concreto, Alvenaria, Tijolo, Mármore) e Madeira & Vidro (Carvalho, MDF Grafite, Vidro Temperado transparente, Vidro Fumê).
  - **8 Geradores Paramétricos Multi-Domínio + Showroom**: Pergolado Bioclimático, Escada Espinha de Peixe (Fórmula de Blondel), Ambiente/Sala Arquitetônica, Mezanino Industrial (Viga I), Estante Industrial, Portão G-750 Vanguard, Guarda-Corpo NBR 14718 e Canvas Livre 3D.
  - **Modelagem Direta Estilo SketchUp**: Perfis metálicos extrudados reais (`Metalon`, `Cantoneira L`, `Perfil U`, `Viga I`, `Tubo Redondo`), Desenhar Perfil no 3D (`L`), **VCB (Value Control Box)** numérico, Gizmo 3D (`M/P/Q`), Trena 3D (`T`), Array Linear, Espelho X, Outliner interativo e Undo/Redo (`Ctrl+Z` / `Ctrl+Y`).
  - **Forge Copilot Text-to-3D (`Ctrl+K`)**: motor determinístico offline para construir estruturas 3D por linguagem natural.
  - **Engenharia em Tempo Real**: Análise Estrutural Euler-Bernoulli com **Heatmap de Tensão/Flecha (NBR 8800)**, **Otimizador de Corte 1D (barras 6m)**, **Otimizador 2D de Chapas (MDF/Vidro/Aço)** e **Prancha Técnica A4**.
  - **Cinema & Apresentação**: Vista Explodida (`0% → 100%`), Estudo Solar físico (`6h–18h`), Corte Arquitetônico 3D (`Section Plane`), Modo Cinema 360° e **Orçamento Detalhado ForgeFlow (Figma)**.
  - **Persistência & Exportação**: Hub Multi-Projetos (IndexedDB com thumbnails 3D) e exportadores `.GLB` (AR/Blender), `.STL`, `.DXF` (AutoCAD), `.CSV`, `.PNG` e `.forge`.
  - **Suíte QA**: 12 arquivos de teste, **60 testes unitários** passando no Vitest.

### Changed
- **Redesign Completo de UX/UI (ForgeFlow × Shapr3D × Figma)**: header minimalista com barra Copilot central e popover de Exportação, dock lateral flutuante glassmórfica com tooltips de atalhos, barra inferior flutuante de Câmera/Render/Ambiente com sliders contextuais e Inspector em 3 abas (`Design`, `Peças`, `Engenharia`).

---

## [0.2.0] - 2026-12-09

### Added
- **Governança de Engenharia**: GitHub Actions CI (`.github/workflows/ci.yml`), `CODEOWNERS`, templates de Issue (`bug_report.yml`, `feature_request.yml`, `config.yml`), `PULL_REQUEST_TEMPLATE.md`, `CONTRIBUTING.md`, `SECURITY.md`, `LICENSE` (MIT) e `.editorconfig`.
- **Documentação Técnica**: `README.md` completo, `docs/ARCHITECTURE.md` e `docs/ROADMAP.md`.
- **Testes Unitários (Vitest)**: suíte inicial de testes para a engine paramétrica (`seedParaGenes`, `calcularMetricas`, `gerarSvgPeca`) e utilitários do core.
- **Core Layer**: tokens semânticos alinhados ao Figma (`src/core/theme/tokens.ts`), formatadores de engenharia (`src/core/utils/formatters.ts`), tratamento humano de erros (`src/core/utils/friendlyErrors.ts`) e repositório de persistência desacoplado (`src/data/repositories/localStorageRepository.ts`).

### Changed
- **Arquitetura Modular**: reorganização completa de `src/` em `app/`, `core/`, `engine/`, `data/`, `modules/` (`studio`, `erp`, `marketing`) e `styles/`.
- **TypeScript Strict**: ativação de `strict: true` e path alias `@/* -> ./src/*` no `tsconfig.json` e `vite.config.ts`.
- **Tipagem Limpa**: separação entre tipos CAD (`src/core/types/cad.ts`) e ERP (`src/core/types/erp.ts`), padronizando `OrcamentoItem` em ASCII puro.

### Removed
- Dependências não utilizadas e artefatos de template do AI Studio (`metadata.json`, `express`, `@google/genai`, `dotenv`, `tsx`, `esbuild`, `autoprefixer`).

---

## [0.1.0] - 2026-12-09

### Added
- Protótipo inicial do simulador paramétrico SVG e módulos operacionais de serralheria com visualização de impressão A4 e modo simplificado.
