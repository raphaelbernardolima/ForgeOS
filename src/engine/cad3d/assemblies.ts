/**
 * ForgeOS — Universal 3D Parametric Assembly Generators (Pure CAD Kernel)
 * Generates full architectural, structural, furniture, and metalwork assemblies:
 * - Architectural Room with Door & Glass Window Cutouts
 * - Spine Staircase (Blondel Formula 2e + p ≈ 630mm) with Oak Treads & Glass Guardrail
 * - Bioclimatic Pergola (ideal for Sun Study shadows)
 * - Industrial Steel Mezzanine (I-Beams, U-Channels, Oak Deck)
 * - Industrial Architectural Shelving Unit
 */

import type { CadElement3D, ParametricModelConfig } from './parametricBuilder';

export type AssemblyCategory = 'architecture' | 'structures' | 'furniture' | 'metalwork' | 'freeform';

export interface ShowroomTemplateSpec {
  id: ParametricModelConfig['template'];
  category: AssemblyCategory;
  name: string;
  modelCode: string;
  tagline: string;
  defaultWidthMm: number;
  defaultHeightMm: number;
  defaultDepthMm: number;
}

export const SHOWROOM_TEMPLATES: ShowroomTemplateSpec[] = [
  {
    id: 'modern-mansion',
    category: 'architecture',
    name: 'Mansão Contemporânea (2 Pav.)',
    modelCode: 'VILLA-VANGUARD',
    tagline: 'Balanço em concreto aparente, vidro panorâmico, brise carvalho, deck e piscina.',
    defaultWidthMm: 9600,
    defaultHeightMm: 6200,
    defaultDepthMm: 6400,
  },
  {
    id: 'pergola-arch',
    category: 'architecture',
    name: 'Pergolado Bioclimático',
    modelCode: 'ARCH-PERGOLA',
    tagline: 'Estrutura metálica com ripado superior — perfeito para Estudo Solar.',
    defaultWidthMm: 4200,
    defaultHeightMm: 2700,
    defaultDepthMm: 3200,
  },
  {
    id: 'stair-spine',
    category: 'architecture',
    name: 'Escada Espinha de Peixe',
    modelCode: 'BLONDEL-STAIR',
    tagline: 'Cálculo automático de Blondel, viga central, degraus em carvalho e vidro.',
    defaultWidthMm: 3200,
    defaultHeightMm: 2850,
    defaultDepthMm: 1100,
  },
  {
    id: 'room-studio',
    category: 'architecture',
    name: 'Ambiente / Sala Arquitetônica',
    modelCode: 'STUDIO-ROOM',
    tagline: 'Laje, paredes em alvenaria, vão de porta e janela panorâmica com vidro.',
    defaultWidthMm: 4800,
    defaultHeightMm: 2800,
    defaultDepthMm: 3800,
  },
  {
    id: 'mezzanine-steel',
    category: 'structures',
    name: 'Mezanino Industrial (Viga I)',
    modelCode: 'MEZZ-IBEAM',
    tagline: 'Pilares e vigas W/I, barrotes Perfil U, deck em carvalho e guarda-corpo.',
    defaultWidthMm: 5000,
    defaultHeightMm: 2900,
    defaultDepthMm: 3400,
  },
  {
    id: 'furniture-shelf',
    category: 'furniture',
    name: 'Estante Industrial Nobre',
    modelCode: 'FURN-SHELF',
    tagline: 'Estrutura tubular minimalista com 5 prateleiras em carvalho maciço.',
    defaultWidthMm: 2000,
    defaultHeightMm: 2100,
    defaultDepthMm: 420,
  },
  {
    id: 'g750-vanguard',
    category: 'metalwork',
    name: 'Portão G-750 Vanguard',
    modelCode: 'G-750 VANGUARD',
    tagline: 'Portão deslizante com brises horizontais, mão francesa e motor.',
    defaultWidthMm: 3500,
    defaultHeightMm: 2100,
    defaultDepthMm: 80,
  },
  {
    id: 'guardrail-nbr',
    category: 'metalwork',
    name: 'Guarda-Corpo NBR 14718',
    modelCode: 'NBR-14718 GUARD',
    tagline: 'Guarda-corpo normatizado com altura mínima de segurança 1100 mm.',
    defaultWidthMm: 3000,
    defaultHeightMm: 1100,
    defaultDepthMm: 60,
  },
  {
    id: 'blank-canvas',
    category: 'freeform',
    name: 'Canvas Livre 3D (SketchUp)',
    modelCode: 'CUSTOM SKETCH',
    tagline: 'Espaço limpo em milímetros para modelar qualquer coisa do zero.',
    defaultWidthMm: 4000,
    defaultHeightMm: 2500,
    defaultDepthMm: 3000,
  },
];

export function buildPergolaAssembly(config: ParametricModelConfig): CadElement3D[] {
  const W = Math.max(2000, Math.min(8000, config.widthMm));
  const H = Math.max(2200, Math.min(4500, config.heightMm));
  const D = Math.max(2000, Math.min(6000, config.depthMm > 400 ? config.depthMm : 3200));
  const col = 120;
  const beamH = 160;
  const t = config.profileThicknessMm;
  const mat = config.material;
  const els: CadElement3D[] = [];

  // 4 Corner Pillars
  const corners: [string, number, number][] = [
    ['Pilar Frontal Esq.', -W / 2 + col / 2, D / 2 - col / 2],
    ['Pilar Frontal Dir.', W / 2 - col / 2, D / 2 - col / 2],
    ['Pilar Traseiro Esq.', -W / 2 + col / 2, -D / 2 + col / 2],
    ['Pilar Traseiro Dir.', W / 2 - col / 2, -D / 2 + col / 2],
  ];
  corners.forEach(([name, x, z], i) => {
    els.push({
      id: `perg-col-${i + 1}`,
      name,
      layer: 'frame',
      positionMm: [x, (H - beamH) / 2, z],
      sizeMm: [col, H - beamH, col],
      rotationRad: [0, 0, 0],
      material: mat,
      profileType: 'metalon-square',
      hollowProfile: true,
      wallThicknessMm: t,
      visible: true,
      locked: false,
      isParametric: true,
    });
  });

  // Perimeter Master Beams
  els.push(
    {
      id: 'perg-beam-front',
      name: 'Viga Mestra Frontal',
      layer: 'frame',
      positionMm: [0, H - beamH / 2, D / 2 - col / 2],
      sizeMm: [W, beamH, col],
      rotationRad: [0, 0, 0],
      material: mat,
      profileType: 'metalon-rect',
      hollowProfile: true,
      wallThicknessMm: t,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'perg-beam-back',
      name: 'Viga Mestra Traseira',
      layer: 'frame',
      positionMm: [0, H - beamH / 2, -D / 2 + col / 2],
      sizeMm: [W, beamH, col],
      rotationRad: [0, 0, 0],
      material: mat,
      profileType: 'metalon-rect',
      hollowProfile: true,
      wallThicknessMm: t,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'perg-beam-left',
      name: 'Travessa Lateral Esq.',
      layer: 'frame',
      positionMm: [-W / 2 + col / 2, H - beamH / 2, 0],
      sizeMm: [col, beamH, D - col * 2],
      rotationRad: [0, 0, 0],
      material: mat,
      profileType: 'metalon-rect',
      hollowProfile: true,
      wallThicknessMm: t,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'perg-beam-right',
      name: 'Travessa Lateral Dir.',
      layer: 'frame',
      positionMm: [W / 2 - col / 2, H - beamH / 2, 0],
      sizeMm: [col, beamH, D - col * 2],
      rotationRad: [0, 0, 0],
      material: mat,
      profileType: 'metalon-rect',
      hollowProfile: true,
      wallThicknessMm: t,
      visible: true,
      locked: false,
      isParametric: true,
    },
  );

  // Roof Louver Slats (Wood Oak for warm architectural contrast, or user material if not steel)
  const slatCount = Math.max(5, Math.floor((W - col * 2) / 220));
  const spacing = (W - col * 2) / (slatCount + 1);
  const slatMat = mat === 'carbon-steel' ? 'oak-wood' : mat;

  for (let i = 1; i <= slatCount; i++) {
    const x = -W / 2 + col + i * spacing;
    els.push({
      id: `perg-slat-${i}`,
      name: `Ripa Bioclimática #${i}`,
      layer: 'slats',
      positionMm: [x, H - 55, 0],
      sizeMm: [50, 110, D - col * 2],
      rotationRad: [0, 0, 0],
      material: slatMat,
      profileType: slatMat === 'oak-wood' ? 'solid-box' : 'metalon-rect',
      hollowProfile: slatMat !== 'oak-wood',
      wallThicknessMm: 2.0,
      visible: true,
      locked: false,
      isParametric: true,
    });
  }

  // Warm Architectural Spotlights under Pergola Beams (2700K)
  [-W * 0.28, W * 0.28].forEach((lx, i) => {
    els.push({
      id: `perg-spot-${i + 1}`,
      name: `Spot Quente 2700K #${i + 1}`,
      layer: 'hardware',
      positionMm: [lx, H - 150, 0],
      sizeMm: [140, 60, 140],
      rotationRad: [0, 0, 0],
      material: 'brushed-brass',
      shapeType: 'cylinder',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 60,
      isLightSource: true,
      lightColorHex: '#FDE68A',
      lightIntensity: 18,
      visible: true,
      locked: false,
      isParametric: true,
    });
  });

  return els;
}

export function buildStairSpineAssembly(config: ParametricModelConfig): CadElement3D[] {
  const H = Math.max(1800, Math.min(4200, config.heightMm));
  const treadWidth = Math.max(850, Math.min(1800, config.depthMm > 400 ? config.depthMm : 1100));
  // Blondel formula: riser ~ 175–185mm, tread run ~ 275mm
  const steps = Math.max(8, Math.round(H / 178));
  const riser = H / steps;
  const run = 275;
  const totalRun = steps * run;
  const startX = -totalRun / 2;
  const mat = config.material;
  const els: CadElement3D[] = [];

  // Central inclined structural spine beam
  const spineLen = Math.hypot(totalRun, H);
  const slopeAngle = Math.atan2(H, totalRun);
  els.push({
    id: 'stair-spine-beam',
    name: 'Viga Central Espinha de Peixe',
    layer: 'frame',
    positionMm: [0, H / 2 - 90, 0],
    sizeMm: [spineLen, 160, 140],
    rotationRad: [0, 0, slopeAngle],
    material: mat,
    profileType: 'metalon-rect',
    hollowProfile: true,
    wallThicknessMm: Math.max(3.0, config.profileThicknessMm),
    visible: true,
    locked: false,
    isParametric: true,
  });

  // Individual Oak Wood Treads
  for (let i = 0; i < steps; i++) {
    const x = startX + (i + 0.5) * run;
    const y = (i + 1) * riser;
    els.push({
      id: `stair-tread-${i + 1}`,
      name: `Degrau Carvalho #${i + 1}`,
      layer: 'slats',
      positionMm: [x, y - 22, 0],
      sizeMm: [run + 25, 44, treadWidth],
      rotationRad: [0, 0, 0],
      material: 'oak-wood',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 44,
      visible: true,
      locked: false,
      isParametric: true,
    });
  }

  // Tempered Glass Guardrail + Handrail along one side
  els.push(
    {
      id: 'stair-glass-guard',
      name: 'Guarda-Corpo Vidro Temperado',
      layer: 'bracing',
      positionMm: [0, H / 2 + 520, treadWidth / 2 + 15],
      sizeMm: [spineLen, 980, 14],
      rotationRad: [0, 0, slopeAngle],
      material: 'clear-glass',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 14,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'stair-handrail',
      name: 'Corrimão Tubular',
      layer: 'hardware',
      positionMm: [0, H / 2 + 1020, treadWidth / 2 + 15],
      sizeMm: [spineLen, 45, 45],
      rotationRad: [0, 0, slopeAngle],
      material: mat,
      profileType: 'round-tube',
      hollowProfile: true,
      wallThicknessMm: 2.0,
      visible: true,
      locked: false,
      isParametric: true,
    },
  );

  return els;
}

export function buildRoomStudioAssembly(config: ParametricModelConfig): CadElement3D[] {
  const W = Math.max(2800, Math.min(8000, config.widthMm));
  const H = Math.max(2400, Math.min(4000, config.heightMm));
  const D = Math.max(2600, Math.min(7000, config.depthMm > 400 ? config.depthMm : 3800));
  const wallT = 150;
  const slabH = 120;
  const wallMat = config.material === 'concrete' || config.material === 'terracotta-brick'
    ? config.material
    : 'plaster-white';

  const els: CadElement3D[] = [
    // Architectural Floor Slab
    {
      id: 'room-floor-slab',
      name: 'Laje de Piso',
      layer: 'frame',
      positionMm: [0, slabH / 2, 0],
      sizeMm: [W, slabH, D],
      rotationRad: [0, 0, 0],
      material: 'travertine-marble',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: slabH,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Back Solid Wall
    {
      id: 'room-wall-back',
      name: 'Parede Fundo',
      layer: 'frame',
      positionMm: [0, slabH + H / 2, -D / 2 + wallT / 2],
      sizeMm: [W, H, wallT],
      rotationRad: [0, 0, 0],
      material: wallMat,
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: wallT,
      visible: true,
      locked: false,
      isParametric: true,
    },
  ];

  // Left Wall with Panoramic Glass Window Cutout (Sill + Header + Left/Right Piers + Glass)
  const winW = Math.min(2000, D * 0.55);
  const winH = 1350;
  const sillH = 950;
  const headerH = Math.max(300, H - sillH - winH);
  const sidePier = (D - wallT - winW) / 2;

  els.push(
    {
      id: 'room-wall-left-sill',
      name: 'Peitoril Janela Esq.',
      layer: 'frame',
      positionMm: [-W / 2 + wallT / 2, slabH + sillH / 2, wallT / 2],
      sizeMm: [wallT, sillH, winW],
      rotationRad: [0, 0, 0],
      material: wallMat,
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: wallT,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'room-wall-left-header',
      name: 'Verga Janela Esq.',
      layer: 'frame',
      positionMm: [-W / 2 + wallT / 2, slabH + sillH + winH + headerH / 2, wallT / 2],
      sizeMm: [wallT, headerH, winW],
      rotationRad: [0, 0, 0],
      material: wallMat,
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: wallT,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'room-wall-left-pier-back',
      name: 'Parede Esq. (Fundo)',
      layer: 'frame',
      positionMm: [-W / 2 + wallT / 2, slabH + H / 2, -D / 2 + wallT + sidePier / 2],
      sizeMm: [wallT, H, sidePier],
      rotationRad: [0, 0, 0],
      material: wallMat,
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: wallT,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'room-wall-left-pier-front',
      name: 'Parede Esq. (Frente)',
      layer: 'frame',
      positionMm: [-W / 2 + wallT / 2, slabH + H / 2, D / 2 - sidePier / 2],
      sizeMm: [wallT, H, sidePier],
      rotationRad: [0, 0, 0],
      material: wallMat,
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: wallT,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'room-window-glass',
      name: 'Vidro Panorâmico 10mm',
      layer: 'slats',
      positionMm: [-W / 2 + wallT / 2, slabH + sillH + winH / 2, wallT / 2],
      sizeMm: [24, winH - 40, winW - 40],
      rotationRad: [0, 0, 0],
      material: 'clear-glass',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 10,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'room-window-frame-top',
      name: 'Caixilho Janela Alumínio',
      layer: 'hardware',
      positionMm: [-W / 2 + wallT / 2, slabH + sillH + winH - 20, wallT / 2],
      sizeMm: [60, 40, winW],
      rotationRad: [0, 0, 0],
      material: 'carbon-steel',
      profileType: 'metalon-rect',
      hollowProfile: true,
      wallThicknessMm: 2.0,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Accent Wood Bench / Console inside the room
    {
      id: 'room-console-table',
      name: 'Aparador Carvalho',
      layer: 'bracing',
      positionMm: [0, slabH + 400, -D / 2 + wallT + 300],
      sizeMm: [1800, 800, 450],
      rotationRad: [0, 0, 0],
      material: 'oak-wood',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 40,
      visible: true,
      locked: false,
      isParametric: true,
    },
  );

  return els;
}

export function buildMezzanineAssembly(config: ParametricModelConfig): CadElement3D[] {
  const W = Math.max(2800, Math.min(8000, config.widthMm));
  const H = Math.max(2400, Math.min(4200, config.heightMm));
  const D = Math.max(2200, Math.min(6000, config.depthMm > 400 ? config.depthMm : 3400));
  const col = 150;
  const beamH = 180;
  const deckH = 45;
  const mat = config.material;
  const els: CadElement3D[] = [];

  // 4 I-Beam Columns
  const cols: [number, number][] = [
    [-W / 2 + col / 2, -D / 2 + col / 2],
    [W / 2 - col / 2, -D / 2 + col / 2],
    [-W / 2 + col / 2, D / 2 - col / 2],
    [W / 2 - col / 2, D / 2 - col / 2],
  ];
  cols.forEach(([x, z], i) => {
    els.push({
      id: `mezz-col-${i + 1}`,
      name: `Pilar Viga I #${i + 1}`,
      layer: 'frame',
      positionMm: [x, (H - beamH) / 2, z],
      sizeMm: [col, H - beamH, 100],
      rotationRad: [0, 0, 0],
      material: mat,
      profileType: 'i-beam',
      hollowProfile: true,
      wallThicknessMm: 5.0,
      visible: true,
      locked: false,
      isParametric: true,
    });
  });

  // 2 Main I-Beam Girders
  els.push(
    {
      id: 'mezz-girder-front',
      name: 'Viga Principal Frontal (W)',
      layer: 'frame',
      positionMm: [0, H - beamH / 2, D / 2 - col / 2],
      sizeMm: [W, beamH, 100],
      rotationRad: [0, 0, 0],
      material: mat,
      profileType: 'i-beam',
      hollowProfile: true,
      wallThicknessMm: 5.0,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mezz-girder-back',
      name: 'Viga Principal Traseira (W)',
      layer: 'frame',
      positionMm: [0, H - beamH / 2, -D / 2 + col / 2],
      sizeMm: [W, beamH, 100],
      rotationRad: [0, 0, 0],
      material: mat,
      profileType: 'i-beam',
      hollowProfile: true,
      wallThicknessMm: 5.0,
      visible: true,
      locked: false,
      isParametric: true,
    },
  );

  // Transverse U-Channel Joists
  const joistCount = Math.max(4, Math.floor(W / 750));
  const stepX = (W - col) / (joistCount - 1);
  for (let i = 0; i < joistCount; i++) {
    const x = -W / 2 + col / 2 + i * stepX;
    els.push({
      id: `mezz-joist-${i + 1}`,
      name: `Barrote Perfil U #${i + 1}`,
      layer: 'bracing',
      positionMm: [x, H - beamH / 2, 0],
      sizeMm: [60, 120, D - col],
      rotationRad: [0, 0, 0],
      material: mat,
      profileType: 'channel-u',
      hollowProfile: true,
      wallThicknessMm: 3.0,
      visible: true,
      locked: false,
      isParametric: true,
    });
  }

  // Oak Structural Deck + Front Glass Guardrail
  els.push(
    {
      id: 'mezz-deck',
      name: 'Piso Superior Carvalho',
      layer: 'slats',
      positionMm: [0, H + deckH / 2, 0],
      sizeMm: [W, deckH, D],
      rotationRad: [0, 0, 0],
      material: 'oak-wood',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: deckH,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mezz-guard-glass',
      name: 'Guarda-Corpo Vidro 10mm',
      layer: 'hardware',
      positionMm: [0, H + deckH + 550, D / 2 - 20],
      sizeMm: [W - 40, 1100, 14],
      rotationRad: [0, 0, 0],
      material: 'clear-glass',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 14,
      visible: true,
      locked: false,
      isParametric: true,
    },
  );

  return els;
}

export function buildFurnitureShelfAssembly(config: ParametricModelConfig): CadElement3D[] {
  const W = Math.max(900, Math.min(3600, config.widthMm));
  const H = Math.max(1200, Math.min(2800, config.heightMm));
  const D = Math.max(320, Math.min(700, config.depthMm > 200 ? config.depthMm : 420));
  const tube = 30;
  const mat = config.material;
  const els: CadElement3D[] = [];

  // 4 Slim Metalon Uprights
  const uprights: [number, number][] = [
    [-W / 2 + tube / 2, -D / 2 + tube / 2],
    [W / 2 - tube / 2, -D / 2 + tube / 2],
    [-W / 2 + tube / 2, D / 2 - tube / 2],
    [W / 2 - tube / 2, D / 2 - tube / 2],
  ];
  uprights.forEach(([x, z], i) => {
    els.push({
      id: `shelf-col-${i + 1}`,
      name: `Montante Tubular #${i + 1}`,
      layer: 'frame',
      positionMm: [x, H / 2, z],
      sizeMm: [tube, H, tube],
      rotationRad: [0, 0, 0],
      material: mat,
      profileType: 'metalon-square',
      hollowProfile: true,
      wallThicknessMm: 1.5,
      visible: true,
      locked: false,
      isParametric: true,
    });
  });

  // 5 Oak Wood Shelves
  const shelfCount = 5;
  const stepY = (H - 180) / (shelfCount - 1);
  for (let i = 0; i < shelfCount; i++) {
    const y = 120 + i * stepY;
    els.push({
      id: `shelf-board-${i + 1}`,
      name: `Prateleira Carvalho #${i + 1}`,
      layer: 'slats',
      positionMm: [0, y, 0],
      sizeMm: [W - tube * 2, 32, D - 10],
      rotationRad: [0, 0, 0],
      material: 'oak-wood',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 32,
      visible: true,
      locked: false,
      isParametric: true,
    });
  }

  return els;
}

/**
 * 2-Story Contemporary Architectural Mansion with Cantilevered Upper Volume,
 * Exposed Concrete, White Plaster, Oak Wood Louvers, Panoramic Physical Glass,
 * Timber Pool Deck & Reflective Swimming Pool.
 */
export function buildModernMansionAssembly(config: ParametricModelConfig): CadElement3D[] {
  const W = Math.max(7000, Math.min(14000, config.widthMm > 5000 ? config.widthMm : 9600));
  const H1 = 3000;
  const H2 = 2900;
  const D = Math.max(4800, Math.min(9000, config.depthMm > 4000 ? config.depthMm : 6400));
  const slab = 220;
  const wallT = 180;

  const els: CadElement3D[] = [
    // Landscaped Lawn Base around the Travertine Terrace
    {
      id: 'mansion-lawn-base',
      name: 'Jardim Gramado Entorno',
      layer: 'frame',
      positionMm: [0, 35, 200],
      sizeMm: [W + 5200, 70, D + 5800],
      rotationRad: [0, 0, 0],
      material: 'plaster-white',
      customColorHex: '#5A7D4C',
      surfaceFinish: 'matte',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 70,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Ground Platform & Travertine Terrace
    {
      id: 'mansion-terrace-slab',
      name: 'Plataforma Térreo Travertino',
      layer: 'frame',
      positionMm: [0, slab / 2, 0],
      sizeMm: [W + 1800, slab, D + 2600],
      rotationRad: [0, 0, 0],
      material: 'travertine-marble',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: slab,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Swimming Pool Basin + Reflective Water Surface in front
    {
      id: 'mansion-pool-deck',
      name: 'Deck Madeira Carvalho',
      layer: 'slats',
      positionMm: [-W * 0.24, slab + 30, D * 0.42],
      sizeMm: [W * 0.46, 60, 2600],
      rotationRad: [0, 0, 0],
      material: 'oak-wood',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 60,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Deep Pool Floor Basin (gives real depth beneath translucent water)
    {
      id: 'mansion-pool-basin',
      name: 'Fundo Piscina Pastilha',
      layer: 'hardware',
      positionMm: [W * 0.22, slab + 20, D * 0.42],
      sizeMm: [W * 0.48, 40, 2500],
      rotationRad: [0, 0, 0],
      material: 'concrete',
      customColorHex: '#0B4F6C',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 40,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Pool Marble Coping Rim
    {
      id: 'mansion-pool-rim-front',
      name: 'Borda Piscina Travertino',
      layer: 'frame',
      positionMm: [W * 0.22, slab + 55, D * 0.42 + 1310],
      sizeMm: [W * 0.50, 110, 160],
      rotationRad: [0, 0, 0],
      material: 'travertine-marble',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 110,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mansion-pool-water',
      name: 'Piscina Borda Infinita',
      layer: 'hardware',
      positionMm: [W * 0.22, slab + 72, D * 0.42],
      sizeMm: [W * 0.47, 44, 2460],
      rotationRad: [0, 0, 0],
      material: 'pool-water',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 44,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Ground Floor Back & Side Structural Walls
    {
      id: 'mansion-gf-back-wall',
      name: 'Parede Fundo Térreo',
      layer: 'frame',
      positionMm: [0, slab + H1 / 2, -D / 2 + wallT / 2],
      sizeMm: [W, H1, wallT],
      rotationRad: [0, 0, 0],
      material: 'plaster-white',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: wallT,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mansion-gf-left-wall',
      name: 'Parede Lateral Esq. Concreto',
      layer: 'frame',
      positionMm: [-W / 2 + wallT / 2, slab + H1 / 2, -D * 0.12],
      sizeMm: [wallT, H1, D * 0.76],
      rotationRad: [0, 0, 0],
      material: 'concrete',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: wallT,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Monumental Oak Pivot Entry Door
    {
      id: 'mansion-pivot-door',
      name: 'Porta Pivotante Carvalho',
      layer: 'hardware',
      positionMm: [-W * 0.34, slab + 1350, D * 0.14],
      sizeMm: [1350, 2700, 75],
      rotationRad: [0, 0, 0],
      material: 'oak-wood',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 75,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Ground Floor Panoramic Glass Facade (Living Room facing Pool)
    {
      id: 'mansion-gf-glass-facade',
      name: 'Fachada Panorâmica Vidro Térreo',
      layer: 'bracing',
      positionMm: [W * 0.12, slab + H1 / 2, D * 0.14],
      sizeMm: [W * 0.68, H1 - 120, 24],
      rotationRad: [0, 0, 0],
      material: 'clear-glass',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 24,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Slim Steel Structural Columns supporting Cantilever
    {
      id: 'mansion-steel-col-1',
      name: 'Pilar Metálico Fachada Dir.',
      layer: 'frame',
      positionMm: [W * 0.45, slab + H1 / 2, D * 0.14],
      sizeMm: [140, H1, 140],
      rotationRad: [0, 0, 0],
      material: 'carbon-steel',
      profileType: 'metalon-square',
      hollowProfile: true,
      wallThicknessMm: 5.0,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Mid-Floor Cantilevered Exposed Concrete Slab
    {
      id: 'mansion-mid-slab',
      name: 'Laje em Balanço Concreto Aparente',
      layer: 'frame',
      positionMm: [W * 0.05, slab + H1 + 140, -D * 0.02],
      sizeMm: [W * 1.08, 280, D * 0.92],
      rotationRad: [0, 0, 0],
      material: 'concrete',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 280,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Upper Floor Master Suite Volume (Cantilevered White + Concrete + Glass)
    {
      id: 'mansion-uf-back',
      name: 'Volume Superior Fundo',
      layer: 'frame',
      positionMm: [W * 0.06, slab + H1 + 280 + H2 / 2, -D * 0.46],
      sizeMm: [W * 0.96, H2, wallT],
      rotationRad: [0, 0, 0],
      material: 'plaster-white',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: wallT,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mansion-uf-right',
      name: 'Empena Superior Dir. Concreto',
      layer: 'frame',
      positionMm: [W * 0.54, slab + H1 + 280 + H2 / 2, -D * 0.04],
      sizeMm: [wallT, H2, D * 0.84],
      rotationRad: [0, 0, 0],
      material: 'concrete',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: wallT,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mansion-uf-left-box',
      name: 'Volume Superior Esq. Alvenaria',
      layer: 'frame',
      positionMm: [-W * 0.26, slab + H1 + 280 + H2 / 2, -D * 0.14],
      sizeMm: [W * 0.36, H2, D * 0.64],
      rotationRad: [0, 0, 0],
      material: 'plaster-white',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: wallT,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Upper Floor Panoramic Glass Suite + Smoked Glass Balcony Guardrail
    {
      id: 'mansion-uf-glass',
      name: 'Vidraça Suíte Master',
      layer: 'bracing',
      positionMm: [W * 0.24, slab + H1 + 280 + H2 / 2, D * 0.2],
      sizeMm: [W * 0.56, H2 - 140, 24],
      rotationRad: [0, 0, 0],
      material: 'clear-glass',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 24,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mansion-balcony-guard',
      name: 'Guarda-Corpo Varanda Fumê',
      layer: 'bracing',
      positionMm: [W * 0.05, slab + H1 + 280 + 520, D * 0.42],
      sizeMm: [W * 1.04, 1020, 14],
      rotationRad: [0, 0, 0],
      material: 'smoked-glass',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 14,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Slim Black Aluminum Handrail Cap & Glass Mullions (architectural realism)
    {
      id: 'mansion-balcony-handrail',
      name: 'Corrimão Metálico Varanda',
      layer: 'hardware',
      positionMm: [W * 0.05, slab + H1 + 280 + 1045, D * 0.42],
      sizeMm: [W * 1.04, 42, 52],
      rotationRad: [0, 0, 0],
      material: 'carbon-steel',
      profileType: 'metalon-rect',
      hollowProfile: true,
      wallThicknessMm: 2.5,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mansion-gf-mullion-1',
      name: 'Esquadria Fachada Térreo #1',
      layer: 'frame',
      positionMm: [-W * 0.05, slab + H1 / 2, D * 0.14],
      sizeMm: [52, H1 - 40, 72],
      rotationRad: [0, 0, 0],
      material: 'carbon-steel',
      profileType: 'metalon-rect',
      hollowProfile: true,
      wallThicknessMm: 2.5,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mansion-gf-mullion-2',
      name: 'Esquadria Fachada Térreo #2',
      layer: 'frame',
      positionMm: [W * 0.22, slab + H1 / 2, D * 0.14],
      sizeMm: [52, H1 - 40, 72],
      rotationRad: [0, 0, 0],
      material: 'carbon-steel',
      profileType: 'metalon-rect',
      hollowProfile: true,
      wallThicknessMm: 2.5,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mansion-uf-mullion-1',
      name: 'Esquadria Suíte Master #1',
      layer: 'frame',
      positionMm: [W * 0.15, slab + H1 + 280 + H2 / 2, D * 0.2],
      sizeMm: [48, H2 - 40, 68],
      rotationRad: [0, 0, 0],
      material: 'carbon-steel',
      profileType: 'metalon-rect',
      hollowProfile: true,
      wallThicknessMm: 2.5,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mansion-uf-mullion-2',
      name: 'Esquadria Suíte Master #2',
      layer: 'frame',
      positionMm: [W * 0.35, slab + H1 + 280 + H2 / 2, D * 0.2],
      sizeMm: [48, H2 - 40, 68],
      rotationRad: [0, 0, 0],
      material: 'carbon-steel',
      profileType: 'metalon-rect',
      hollowProfile: true,
      wallThicknessMm: 2.5,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Brass Pivot Door Handle
    {
      id: 'mansion-door-handle',
      name: 'Puxador Latão Porta Pivotante',
      layer: 'hardware',
      positionMm: [-W * 0.29, slab + 1250, D * 0.14 + 55],
      sizeMm: [36, 950, 48],
      rotationRad: [0, 0, 0],
      material: 'brushed-brass',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 36,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Layered Architectural Garden Tree beside Deck (Trunk + 3 Asymmetric Canopy Tiers, zero toy sphere)
    {
      id: 'mansion-tree-trunk',
      name: 'Árvore Jardim (Tronco)',
      layer: 'custom',
      positionMm: [-W * 0.56, 1050, D * 0.38],
      sizeMm: [230, 2100, 230],
      rotationRad: [0, 0, 0],
      material: 'oak-wood',
      customColorHex: '#5C4033',
      shapeType: 'cylinder',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 230,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mansion-tree-canopy-1',
      name: 'Árvore Jardim (Copa Inf.)',
      layer: 'custom',
      positionMm: [-W * 0.56 - 160, 2150, D * 0.38 + 110],
      sizeMm: [2150, 580, 2000],
      rotationRad: [0, 0, 0],
      material: 'plaster-white',
      customColorHex: '#3B6336',
      surfaceFinish: 'matte',
      shapeType: 'cylinder',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 2150,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mansion-tree-canopy-2',
      name: 'Árvore Jardim (Copa Média)',
      layer: 'custom',
      positionMm: [-W * 0.56 + 190, 2630, D * 0.38 - 130],
      sizeMm: [1750, 540, 1680],
      rotationRad: [0, 0, 0],
      material: 'plaster-white',
      customColorHex: '#467340',
      surfaceFinish: 'matte',
      shapeType: 'cylinder',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 1750,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mansion-tree-canopy-3',
      name: 'Árvore Jardim (Copa Topo)',
      layer: 'custom',
      positionMm: [-W * 0.56 - 40, 3060, D * 0.38 + 40],
      sizeMm: [1220, 460, 1180],
      rotationRad: [0, 0, 0],
      material: 'plaster-white',
      customColorHex: '#52824B',
      surfaceFinish: 'matte',
      shapeType: 'cylinder',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 1220,
      visible: true,
      locked: false,
      isParametric: true,
    },
    // Roof Floating Slab Canopy
    {
      id: 'mansion-roof-slab',
      name: 'Cobertura Platibanda Concreto',
      layer: 'frame',
      positionMm: [W * 0.08, slab + H1 + 280 + H2 + 160, -D * 0.02],
      sizeMm: [W * 1.06, 320, D * 0.94],
      rotationRad: [0, 0, 0],
      material: 'concrete',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 320,
      visible: true,
      locked: false,
      isParametric: true,
    },
  ];

  // Vertical Oak Wood Architectural Brise-Soleil on Upper Left Facade
  const briseCount = 9;
  const briseStart = -W * 0.42;
  const briseStep = (W * 0.32) / (briseCount - 1);
  for (let i = 0; i < briseCount; i++) {
    els.push({
      id: `mansion-brise-${i + 1}`,
      name: `Brise Carvalho Fachada #${i + 1}`,
      layer: 'slats',
      positionMm: [briseStart + i * briseStep, slab + H1 + 280 + H2 / 2, D * 0.21],
      sizeMm: [55, H2 - 80, 140],
      rotationRad: [0, 0, 0],
      material: 'oak-wood',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 55,
      visible: true,
      locked: false,
      isParametric: true,
    });
  }

  // Warm Architectural Facade & Pool Spotlights (2700K) for Night ArchViz
  const spots: [string, number, number, number][] = [
    ['Spot Fachada Térreo Esq.', -W * 0.28, slab + H1 - 40, D * 0.28],
    ['Spot Fachada Térreo Dir.', W * 0.26, slab + H1 - 40, D * 0.28],
    ['Spot Varanda Suíte Master', W * 0.16, slab + H1 + 280 + H2 - 40, D * 0.34],
  ];
  spots.forEach(([name, sx, sy, sz], idx) => {
    els.push({
      id: `mansion-spot-${idx + 1}`,
      name,
      layer: 'hardware',
      positionMm: [sx, sy, sz],
      sizeMm: [160, 50, 160],
      rotationRad: [0, 0, 0],
      material: 'brushed-brass',
      shapeType: 'cylinder',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 50,
      isLightSource: true,
      lightColorHex: '#FDE68A',
      lightIntensity: 26,
      visible: true,
      locked: false,
      isParametric: true,
    });
  });

  // Slim Black Aluminum Window Mullions (Esquadrias) & Balcony Handrail
  const mullionXs = [-W * 0.22, 0, W * 0.22, W * 0.46];
  mullionXs.forEach((mx, i) => {
    els.push({
      id: `mansion-gf-mullion-${i + 1}`,
      name: `Esquadria Preta Térreo #${i + 1}`,
      layer: 'frame',
      positionMm: [mx, slab + H1 / 2, D * 0.145],
      sizeMm: [45, H1 - 40, 55],
      rotationRad: [0, 0, 0],
      material: 'carbon-steel',
      profileType: 'metalon-square',
      hollowProfile: true,
      wallThicknessMm: 3,
      visible: true,
      locked: false,
      isParametric: true,
    });
  });

  els.push(
    {
      id: 'mansion-balcony-handrail',
      name: 'Corrimão Metálico Varanda',
      layer: 'frame',
      positionMm: [W * 0.05, slab + H1 + 280 + 1110, D * 0.42],
      sizeMm: [W * 1.05, 42, 48],
      rotationRad: [0, 0, 0],
      material: 'carbon-steel',
      profileType: 'metalon-rect',
      hollowProfile: true,
      wallThicknessMm: 3,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mansion-interior-sofa',
      name: 'Sofá Minimalista Sala',
      layer: 'custom',
      positionMm: [W * 0.08, slab + 340, -D * 0.14],
      sizeMm: [2600, 680, 960],
      rotationRad: [0, 0, 0],
      material: 'plaster-white',
      customColorHex: '#EAE4DC',
      bevelMm: 45,
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 100,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mansion-interior-table',
      name: 'Mesa Centro Carvalho',
      layer: 'custom',
      positionMm: [W * 0.08, slab + 190, -D * 0.01],
      sizeMm: [1400, 380, 750],
      rotationRad: [0, 0, 0],
      material: 'oak-wood',
      bevelMm: 25,
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 60,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'mansion-garden-left',
      name: 'Jardim Lateral Gramado',
      layer: 'custom',
      positionMm: [-W * 0.56, 45, 0],
      sizeMm: [1200, 90, D * 1.15],
      rotationRad: [0, 0, 0],
      material: 'plaster-white',
      customColorHex: '#567D52',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 90,
      visible: true,
      locked: false,
      isParametric: true,
    },
  );

  return els;
}
