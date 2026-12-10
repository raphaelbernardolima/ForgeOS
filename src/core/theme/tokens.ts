/**
 * ForgeOS Design Tokens
 * Aligned with the ForgeFlow Figma design system (Industrial Architectural CAD aesthetic).
 * Replaces legacy hardcoded hex colors across components during the visual migration.
 */

export const FORGE_TOKENS = {
  brand: {
    primary: '#0F3D3E',        // Deep Forge Teal (Figma ForgeFlow primary)
    primaryHover: '#0B2F30',
    primarySubtle: '#E6F0F0',
    accent: '#1E5F61',
  },
  surface: {
    canvas: '#F8FAFC',         // Architectural light paper/grid canvas
    panel: '#FFFFFF',
    panelMuted: '#F1F5F9',
    viewport: '#E2E8F0',       // 3D/2D CAD neutral studio backdrop
    border: '#CBD5E1',
    borderSubtle: '#E2E8F0',
  },
  text: {
    primary: '#0F172A',        // Slate 900
    secondary: '#475569',      // Slate 600
    muted: '#64748B',          // Slate 500
    inverse: '#FFFFFF',
  },
  status: {
    success: '#15803D',
    warning: '#B45309',
    danger: '#B91C1C',
    info: '#0369A1',
  },
  typography: {
    display: "'Syne', sans-serif",
    sans: "'Plus Jakarta Sans', sans-serif",
    mono: "'JetBrains Mono', monospace",
  },
} as const;

export type ForgeTokens = typeof FORGE_TOKENS;
