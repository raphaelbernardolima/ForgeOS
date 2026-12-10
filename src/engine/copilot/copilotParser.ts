/**
 * ForgeOS Copilot — Deterministic Text-to-3D Parser (Zero Latency / 100% Offline)
 * Translates natural Portuguese/English architectural prompts into structured
 * CAD Studio actions (templates, dimensions in mm, materials, or freeform elements).
 */

import type { BaseMaterial } from '@/core/types';
import type { CadTemplateId } from '../cad3d/parametricBuilder';
import type { MetalProfileType } from '../cad3d/profiles';

export type CopilotAction =
  | {
      kind: 'build-assembly';
      template: CadTemplateId;
      widthMm?: number;
      heightMm?: number;
      depthMm?: number;
      material?: BaseMaterial;
      summary: string;
    }
  | {
      kind: 'add-element';
      elementKind: 'wall' | 'beam' | 'column' | 'box';
      lengthMm: number;
      heightMm: number;
      material?: BaseMaterial;
      profileType?: MetalProfileType;
      summary: string;
    }
  | {
      kind: 'set-material';
      material: BaseMaterial;
      summary: string;
    }
  | {
      kind: 'unknown';
      summary: string;
    };

function extractMaterial(text: string): BaseMaterial | undefined {
  if (/corten/.test(text)) return 'corten-steel';
  if (/alum[ií]nio|aluminum/.test(text)) return 'aluminum';
  if (/lat[aã]o|brass|dourado/.test(text)) return 'brushed-brass';
  if (/concreto|concrete/.test(text)) return 'concrete';
  if (/tijolo|brick/.test(text)) return 'terracotta-brick';
  if (/m[aá]rmore|marble|travertino/.test(text)) return 'travertine-marble';
  if (/alvenaria|branc[oa]|gesso/.test(text)) return 'plaster-white';
  if (/mdf|grafite/.test(text)) return 'mdf-graphite';
  if (/madeira|carvalho|wood|oak/.test(text)) return 'oak-wood';
  if (/vidro\s*fum[eê]|smoked/.test(text)) return 'smoked-glass';
  if (/vidro|glass/.test(text)) return 'clear-glass';
  if (/a[cç]o|metal|steel|preto/.test(text)) return 'carbon-steel';
  return undefined;
}

function toMm(val: number, unit?: string): number {
  if (unit === 'mm') return Math.round(val);
  if (unit === 'cm') return Math.round(val * 10);
  // Default meters if <= 20, else mm
  return val <= 20 ? Math.round(val * 1000) : Math.round(val);
}

function extractDimensionsMm(text: string): {
  widthMm?: number;
  depthOrHeightMm?: number;
  singleMm?: number;
} {
  // Match patterns like "5x3m", "4.5 x 3.2 m", "3500x2100mm"
  const pairMatch = text.match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?/);
  if (pairMatch) {
    const a = Number(pairMatch[1].replace(',', '.'));
    const b = Number(pairMatch[2].replace(',', '.'));
    const unit = pairMatch[3];
    return {
      widthMm: toMm(a, unit),
      depthOrHeightMm: toMm(b, unit),
    };
  }

  // Match single dimension like "3m", "2800mm", "2.5 m"
  const singleMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(mm|cm|m)\b/);
  if (singleMatch) {
    const val = Number(singleMatch[1].replace(',', '.'));
    return { singleMm: toMm(val, singleMatch[2]) };
  }

  return {};
}

export function parseCopilotPrompt(rawPrompt: string): CopilotAction {
  const text = rawPrompt.trim().toLowerCase();
  if (!text) {
    return { kind: 'unknown', summary: 'Digite um comando 3D (ex: "pergolado 4x3m aço corten").' };
  }

  const material = extractMaterial(text);
  const dims = extractDimensionsMm(text);

  // 1. Assembly Generators
  if (/mans[aã]o|villa|casa\s*moderna|sobrado|mansion/.test(text)) {
    return {
      kind: 'build-assembly',
      template: 'modern-mansion',
      widthMm: dims.widthMm ?? dims.singleMm ?? 9600,
      depthMm: dims.depthOrHeightMm ?? 6400,
      material,
      summary: `Mansão Contemporânea 2 Pavimentos (${dims.widthMm ?? dims.singleMm ?? 9600}×${dims.depthOrHeightMm ?? 6400} mm)`,
    };
  }

  if (/pergolado|pergola/.test(text)) {
    return {
      kind: 'build-assembly',
      template: 'pergola-arch',
      widthMm: dims.widthMm ?? dims.singleMm ?? 4200,
      depthMm: dims.depthOrHeightMm ?? 3200,
      material,
      summary: `Pergolado Bioclimático (${dims.widthMm ?? dims.singleMm ?? 4200}×${dims.depthOrHeightMm ?? 3200} mm)`,
    };
  }

  if (/escada|stair/.test(text)) {
    const heightMm = dims.depthOrHeightMm ?? dims.singleMm ?? 2850;
    return {
      kind: 'build-assembly',
      template: 'stair-spine',
      heightMm,
      material,
      summary: `Escada Espinha de Peixe Blondel (H = ${heightMm} mm)`,
    };
  }

  if (/sala|quarto|ambiente|casa|room|studio/.test(text)) {
    return {
      kind: 'build-assembly',
      template: 'room-studio',
      widthMm: dims.widthMm ?? dims.singleMm ?? 4800,
      depthMm: dims.depthOrHeightMm ?? 3800,
      material,
      summary: `Ambiente Arquitetônico (${dims.widthMm ?? dims.singleMm ?? 4800}×${dims.depthOrHeightMm ?? 3800} mm)`,
    };
  }

  if (/mezanino|galp[aã]o|mezzanine/.test(text)) {
    return {
      kind: 'build-assembly',
      template: 'mezzanine-steel',
      widthMm: dims.widthMm ?? dims.singleMm ?? 5000,
      depthMm: dims.depthOrHeightMm ?? 3400,
      material,
      summary: `Mezanino Industrial Viga I (${dims.widthMm ?? dims.singleMm ?? 5000}×${dims.depthOrHeightMm ?? 3400} mm)`,
    };
  }

  if (/estante|prateleira|m[oó]vel|shelf|bancada/.test(text)) {
    return {
      kind: 'build-assembly',
      template: 'furniture-shelf',
      widthMm: dims.widthMm ?? dims.singleMm ?? 2000,
      heightMm: dims.depthOrHeightMm ?? 2100,
      material,
      summary: `Estante Industrial (${dims.widthMm ?? dims.singleMm ?? 2000} mm)`,
    };
  }

  if (/guarda[-\s]?corpo|guardrail|corrim[aã]o/.test(text)) {
    return {
      kind: 'build-assembly',
      template: 'guardrail-nbr',
      widthMm: dims.widthMm ?? dims.singleMm ?? 3000,
      heightMm: 1100,
      material,
      summary: `Guarda-Corpo NBR 14718 (${dims.widthMm ?? dims.singleMm ?? 3000} mm)`,
    };
  }

  if (/port[aã]o|gate|vanguard/.test(text)) {
    return {
      kind: 'build-assembly',
      template: 'g750-vanguard',
      widthMm: dims.widthMm ?? dims.singleMm ?? 3500,
      heightMm: dims.depthOrHeightMm ?? 2100,
      material,
      summary: `Portão G-750 Vanguard (${dims.widthMm ?? dims.singleMm ?? 3500}×${dims.depthOrHeightMm ?? 2100} mm)`,
    };
  }

  if (/limpar|canvas\s*livre|zerar|novo\s*livre/.test(text)) {
    return {
      kind: 'build-assembly',
      template: 'blank-canvas',
      summary: 'Canvas Livre 3D pronto para modelagem do zero',
    };
  }

  // 2. Single Freeform Elements
  if (/parede|wall|muro/.test(text)) {
    const lengthMm = dims.widthMm ?? dims.singleMm ?? 3500;
    const heightMm = dims.depthOrHeightMm ?? 2800;
    return {
      kind: 'add-element',
      elementKind: 'wall',
      lengthMm,
      heightMm,
      material: material ?? 'plaster-white',
      summary: `Parede Arquitetônica (${lengthMm}×${heightMm} mm)`,
    };
  }

  if (/pilar|coluna|viga|perfil|barra/.test(text)) {
    const profileType: MetalProfileType = /viga\s*i|perfil\s*w/.test(text)
      ? 'i-beam'
      : /perfil\s*u/.test(text)
        ? 'channel-u'
        : /cantoneira|perfil\s*l/.test(text)
          ? 'angle-l'
          : /tubo|redond/.test(text)
            ? 'round-tube'
            : 'metalon-square';

    const heightMm = dims.singleMm ?? dims.depthOrHeightMm ?? 2800;
    return {
      kind: 'add-element',
      elementKind: 'column',
      lengthMm: 120,
      heightMm,
      material,
      profileType,
      summary: `Pilar/Perfil Estrutural (${heightMm} mm)`,
    };
  }

  // 3. Pure Material Change
  if (material) {
    return {
      kind: 'set-material',
      material,
      summary: `Material alterado para ${material}`,
    };
  }

  return {
    kind: 'unknown',
    summary:
      'Não entendi o comando. Tente: "pergolado 4x3m corten", "escada 3m", "sala 5x4m" ou "parede 4m".',
  };
}
