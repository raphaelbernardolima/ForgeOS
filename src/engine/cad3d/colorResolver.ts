/**
 * ForgeOS — Smart Color Resolver (Pure Engine)
 * Resolves natural Portuguese & English color names (e.g., "azul bebê", "verde musgo",
 * "off-white", "cinza chumbo", "terracota", "rosa queimado") as well as #RGB, #RRGGBB,
 * and rgb() strings into normalized hexadecimal colors, plus PBR surface finishes.
 */

export type SurfaceFinish = 'matte' | 'satin' | 'glossy' | 'metallic' | 'glass';

export interface SurfaceFinishSpec {
  id: SurfaceFinish;
  label: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  transmission: number;
}

export const SURFACE_FINISHES: Record<SurfaceFinish, SurfaceFinishSpec> = {
  matte: {
    id: 'matte',
    label: 'Fosco',
    roughness: 0.88,
    metalness: 0.04,
    clearcoat: 0,
    transmission: 0,
  },
  satin: {
    id: 'satin',
    label: 'Acetinado',
    roughness: 0.45,
    metalness: 0.08,
    clearcoat: 0.25,
    transmission: 0,
  },
  glossy: {
    id: 'glossy',
    label: 'Brilhante',
    roughness: 0.14,
    metalness: 0.05,
    clearcoat: 0.9,
    transmission: 0,
  },
  metallic: {
    id: 'metallic',
    label: 'Metálico',
    roughness: 0.26,
    metalness: 0.88,
    clearcoat: 0.3,
    transmission: 0,
  },
  glass: {
    id: 'glass',
    label: 'Vidro',
    roughness: 0.06,
    metalness: 0.05,
    clearcoat: 1,
    transmission: 0.82,
  },
};

export const SURFACE_FINISH_LIST: SurfaceFinishSpec[] = Object.values(SURFACE_FINISHES);

export interface NamedColor {
  name: string;
  hex: string;
  aliases?: string[];
}

export const NAMED_COLORS_PT: NamedColor[] = [
  // Whites & Neutrals
  { name: 'Branco Neve', hex: '#FFFFFF', aliases: ['branco', 'white', 'branco puro'] },
  { name: 'Off-White', hex: '#F5F2EB', aliases: ['off white', 'branco gelo', 'algodao'] },
  { name: 'Branco Gelo', hex: '#F0F4F8', aliases: ['gelo', 'branco frio'] },
  { name: 'Marfim', hex: '#FFFFF0', aliases: ['ivory', 'creme claro'] },
  { name: 'Creme', hex: '#F3E5AB', aliases: ['cream', 'baunilha', 'vanilla'] },
  { name: 'Bege Areia', hex: '#D8C8B4', aliases: ['bege', 'areia', 'sand', 'beige'] },
  { name: 'Fendi', hex: '#B5A89A', aliases: ['greige', 'taupe', 'cinza quente'] },
  { name: 'Cappuccino', hex: '#9C7E66', aliases: ['cafe com leite', 'avela'] },
  { name: 'Cinza Claro', hex: '#D1D5DB', aliases: ['light gray', 'cinza prata', 'prata'] },
  { name: 'Cinza Cimento', hex: '#94A3B8', aliases: ['cimento', 'cimento queimado', 'cinza'] },
  { name: 'Cinza Grafite', hex: '#4B5563', aliases: ['grafite', 'graphite', 'cinza escuro'] },
  { name: 'Cinza Chumbo', hex: '#36454F', aliases: ['chumbo', 'charcoal', 'antracite'] },
  { name: 'Preto Fosco', hex: '#181B20', aliases: ['preto', 'black', 'onix', 'ebano'] },

  // Blues
  { name: 'Azul Bebê', hex: '#89CFF0', aliases: ['azul bebe', 'baby blue', 'azul claro'] },
  { name: 'Azul Celeste', hex: '#7DD3FC', aliases: ['celeste', 'azul ceu', 'sky blue'] },
  { name: 'Azul Turquesa', hex: '#14B8A6', aliases: ['turquesa', 'turquoise', 'tiffany', 'azul tiffany'] },
  { name: 'Azul Petróleo', hex: '#0F3D3E', aliases: ['petroleo', 'azul petroleo', 'teal', 'forge'] },
  { name: 'Azul Royal', hex: '#2563EB', aliases: ['azul', 'blue', 'azul bic', 'azul caneta'] },
  { name: 'Azul Cobalto', hex: '#1D4ED8', aliases: ['cobalto', 'cobalt'] },
  { name: 'Azul Marinho', hex: '#1E3A5F', aliases: ['marinho', 'navy', 'azul escuro'] },
  { name: 'Azul Jeans', hex: '#4A6FA5', aliases: ['jeans', 'denim', 'azul acinzentado'] },
  { name: 'Azul Serenity', hex: '#92A8D1', aliases: ['serenity', 'azul pastel'] },

  // Greens
  { name: 'Verde Menta', hex: '#98FF98', aliases: ['menta', 'mint', 'verde agua', 'verde claro'] },
  { name: 'Verde Sálvia', hex: '#9CAF88', aliases: ['salvia', 'sage', 'verde acinzentado'] },
  { name: 'Verde Pistache', hex: '#B5D69E', aliases: ['pistache', 'pistachio'] },
  { name: 'Verde Oliva', hex: '#6B7B3A', aliases: ['oliva', 'olive'] },
  { name: 'Verde Musgo', hex: '#4A5D23', aliases: ['musgo', 'moss', 'verde militar'] },
  { name: 'Verde Esmeralda', hex: '#10B981', aliases: ['esmeralda', 'emerald', 'verde', 'green'] },
  { name: 'Verde Floresta', hex: '#1B4332', aliases: ['floresta', 'forest', 'verde escuro', 'verde bandeira'] },

  // Reds, Pinks & Terracottas
  { name: 'Rosa Bebê', hex: '#F4C2C2', aliases: ['rosa bebe', 'baby pink', 'rosa claro'] },
  { name: 'Rosa Queimado', hex: '#C08081', aliases: ['rosa antigo', 'rose', 'nude rosado'] },
  { name: 'Rosa Choque', hex: '#EC4899', aliases: ['pink', 'magenta', 'fucsia', 'rosa'] },
  { name: 'Coral', hex: '#FF7F50', aliases: ['salmao', 'salmon', 'pessego', 'peach'] },
  { name: 'Terracota', hex: '#C65D3B', aliases: ['tijolo', 'barro', 'telha', 'corten'] },
  { name: 'Vermelho Ferrari', hex: '#DC2626', aliases: ['vermelho', 'red', 'rubi', 'escarlate'] },
  { name: 'Vinho Marsala', hex: '#722F37', aliases: ['marsala', 'vinho', 'bordo', 'burgundy'] },

  // Yellows, Oranges & Browns
  { name: 'Amarelo Pastel', hex: '#FEF08A', aliases: ['amarelo bebe', 'amarelo claro', 'manteiga'] },
  { name: 'Amarelo Sol', hex: '#FACC15', aliases: ['amarelo', 'yellow', 'canario'] },
  { name: 'Mostarda', hex: '#D97706', aliases: ['ocre', 'mustard', 'mel'] },
  { name: 'Laranja Vibrante', hex: '#F97316', aliases: ['laranja', 'orange', 'tangerina'] },
  { name: 'Caramelo', hex: '#B68656', aliases: ['carvalho', 'madeira', 'mel escuro', 'canela'] },
  { name: 'Marrom Café', hex: '#4A3222', aliases: ['marrom', 'brown', 'chocolate', 'tabaco', 'nogueira'] },

  // Purples & Metallics
  { name: 'Lavanda', hex: '#C4B5FD', aliases: ['lilas', 'lilac', 'roxo claro'] },
  { name: 'Roxo Ametista', hex: '#7C3AED', aliases: ['roxo', 'purple', 'violeta', 'violet'] },
  { name: 'Roxo Berinjela', hex: '#4C1D95', aliases: ['berinjela', 'roxo escuro', 'uva'] },
  { name: 'Dourado Champanhe', hex: '#D4AF37', aliases: ['dourado', 'ouro', 'gold', 'latao', 'champanhe'] },
  { name: 'Cobre Rosé', hex: '#B87333', aliases: ['cobre', 'copper', 'rose gold', 'bronze'] },
];

export function normalizeColorQuery(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/**
 * Resolves a hex string, rgb() expression, or Portuguese/English color name to #RRGGBB.
 * Returns null if the input cannot be resolved.
 */
export function resolveColorInput(input: string): { hex: string; matchedName?: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1. Direct #RRGGBB or #RGB (with or without leading #)
  const hexMatch = trimmed.match(/^#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/);
  if (hexMatch) {
    const rawHex = hexMatch[1];
    const expanded =
      rawHex.length === 3
        ? rawHex
            .split('')
            .map((c) => c + c)
            .join('')
        : rawHex;
    return { hex: `#${expanded.toUpperCase()}` };
  }

  // 2. rgb(r, g, b)
  const rgbMatch = trimmed.match(/^rgb\s*\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i);
  if (rgbMatch) {
    return {
      hex: rgbToHex(Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])),
    };
  }

  // 3. Exact or partial match on normalized Portuguese/English color dictionary
  const q = normalizeColorQuery(trimmed);

  // Exact match first
  for (const entry of NAMED_COLORS_PT) {
    if (normalizeColorQuery(entry.name) === q) {
      return { hex: entry.hex, matchedName: entry.name };
    }
    if (entry.aliases?.some((a) => normalizeColorQuery(a) === q)) {
      return { hex: entry.hex, matchedName: entry.name };
    }
  }

  // Prefix / substring match
  for (const entry of NAMED_COLORS_PT) {
    const normName = normalizeColorQuery(entry.name);
    if (normName.includes(q) || entry.aliases?.some((a) => normalizeColorQuery(a).includes(q))) {
      return { hex: entry.hex, matchedName: entry.name };
    }
  }

  return null;
}

/**
 * Returns live autocomplete color suggestions for a user query.
 */
export function searchNamedColors(query: string, limit = 8): NamedColor[] {
  const q = normalizeColorQuery(query);
  if (!q) return NAMED_COLORS_PT.slice(0, limit);

  return NAMED_COLORS_PT.filter((entry) => {
    const normName = normalizeColorQuery(entry.name);
    if (normName.includes(q)) return true;
    return entry.aliases?.some((a) => normalizeColorQuery(a).includes(q)) ?? false;
  }).slice(0, limit);
}
