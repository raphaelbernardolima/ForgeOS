/**
 * ForgeOS — Real Metal Structural Profile Library (Pure CAD Kernel)
 * Defines industrial cross-sections (Metalon, L-Angle, U-Channel, I-Beam, Round Tube)
 * with exact cross-sectional area (mm²) for physical mass computation and 2D contour
 * geometry for Three.js ExtrudeGeometry rendering.
 */

export type MetalProfileType =
  | 'metalon-square'
  | 'metalon-rect'
  | 'angle-l'
  | 'channel-u'
  | 'i-beam'
  | 'round-tube'
  | 'solid-box';

export interface MetalProfileSpec {
  id: MetalProfileType;
  label: string;
  shortLabel: string;
  defaultSectionMm: [number, number]; // [width, depth]
  defaultWallMm: number;
  description: string;
}

export const METAL_PROFILES: Record<MetalProfileType, MetalProfileSpec> = {
  'metalon-square': {
    id: 'metalon-square',
    label: 'Metalon Quadrado',
    shortLabel: 'Metalon □',
    defaultSectionMm: [80, 80],
    defaultWallMm: 2.5,
    description: 'Tubo estrutural quadrado vazado — padrão para quadros e colunas.',
  },
  'metalon-rect': {
    id: 'metalon-rect',
    label: 'Metalon Retangular',
    shortLabel: 'Metalon ▭',
    defaultSectionMm: [80, 40],
    defaultWallMm: 2.0,
    description: 'Tubo retangular para travessas, brises e portões modernos.',
  },
  'angle-l': {
    id: 'angle-l',
    label: 'Cantoneira em L',
    shortLabel: 'Perfil L',
    defaultSectionMm: [50, 50],
    defaultWallMm: 4.5,
    description: 'Cantoneira estrutural em L para trilhos, guias e reforços.',
  },
  'channel-u': {
    id: 'channel-u',
    label: 'Perfil U Enrijecido',
    shortLabel: 'Perfil U',
    defaultSectionMm: [100, 50],
    defaultWallMm: 3.0,
    description: 'Perfil U dobrado para vigas, terças e marcos de portão.',
  },
  'i-beam': {
    id: 'i-beam',
    label: 'Viga I / Perfil W',
    shortLabel: 'Viga I',
    defaultSectionMm: [150, 80],
    defaultWallMm: 5.0,
    description: 'Viga estrutural de alta inércia para mezaninos e vãos longos.',
  },
  'round-tube': {
    id: 'round-tube',
    label: 'Tubo Redondo',
    shortLabel: 'Tubo ○',
    defaultSectionMm: [50, 50],
    defaultWallMm: 2.0,
    description: 'Tubo circular ideal para corrimãos e guarda-corpos NBR 14718.',
  },
  'solid-box': {
    id: 'solid-box',
    label: 'Bloco / Chapa Maciça',
    shortLabel: 'Bloco',
    defaultSectionMm: [200, 200],
    defaultWallMm: 10.0,
    description: 'Volume maciço ou conjunto mecânico (motores, bases, blocos).',
  },
};

export const METAL_PROFILE_LIST: MetalProfileSpec[] = Object.values(METAL_PROFILES);

/**
 * Computes exact cross-sectional metal area in mm² for a given profile type,
 * outer section dimensions [a, b] in mm, and wall thickness t in mm.
 */
export function computeProfileSectionAreaMm2(
  profile: MetalProfileType,
  secAMm: number,
  secBMm: number,
  wallMm: number,
): number {
  const a = Math.max(4, secAMm);
  const b = Math.max(4, secBMm);
  const t = Math.max(0.8, Math.min(wallMm, a / 2, b / 2));

  switch (profile) {
    case 'metalon-square':
    case 'metalon-rect': {
      const outer = a * b;
      const inner = Math.max(0, a - 2 * t) * Math.max(0, b - 2 * t);
      return outer - inner;
    }
    case 'angle-l': {
      // L-section: vertical leg a*t + horizontal leg (b - t)*t
      return a * t + Math.max(0, b - t) * t;
    }
    case 'channel-u': {
      // U-section: web a*t + two flanges 2 * (b - t) * t
      return a * t + 2 * Math.max(0, b - t) * t;
    }
    case 'i-beam': {
      // I-beam: two flanges 2 * b * t + web (a - 2t) * t
      return 2 * b * t + Math.max(0, a - 2 * t) * t;
    }
    case 'round-tube': {
      const rOuter = Math.min(a, b) / 2;
      const rInner = Math.max(0, rOuter - t);
      return Math.PI * (rOuter * rOuter - rInner * rInner);
    }
    case 'solid-box':
    default:
      return a * b * 0.35;
  }
}

/**
 * Returns normalized 2D polygon vertices (centered around [0, 0] in mm)
 * for non-rectangular structural cross-sections (L-angle, U-channel, I-beam).
 */
export function getProfile2DPolygonMm(
  profile: 'angle-l' | 'channel-u' | 'i-beam',
  widthMm: number,
  depthMm: number,
  wallMm: number,
): [number, number][] {
  const hw = widthMm / 2;
  const hd = depthMm / 2;
  const t = Math.max(3, Math.min(wallMm * 2.2, widthMm * 0.28, depthMm * 0.28));

  if (profile === 'angle-l') {
    return [
      [-hw, -hd],
      [hw, -hd],
      [hw, -hd + t],
      [-hw + t, -hd + t],
      [-hw + t, hd],
      [-hw, hd],
    ];
  }

  if (profile === 'channel-u') {
    return [
      [-hw, -hd],
      [hw, -hd],
      [hw, -hd + t],
      [-hw + t, -hd + t],
      [-hw + t, hd - t],
      [hw, hd - t],
      [hw, hd],
      [-hw, hd],
    ];
  }

  // I-beam
  const webHalf = t / 2;
  return [
    [-hw, -hd],
    [hw, -hd],
    [hw, -hd + t],
    [webHalf, -hd + t],
    [webHalf, hd - t],
    [hw, hd - t],
    [hw, hd],
    [-hw, hd],
    [-hw, hd - t],
    [-webHalf, hd - t],
    [-webHalf, -hd + t],
    [-hw, -hd + t],
  ];
}
