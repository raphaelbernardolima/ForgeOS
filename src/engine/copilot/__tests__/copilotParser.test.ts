import { describe, it, expect } from 'vitest';
import { parseCopilotPrompt } from '@/engine';

describe('ForgeOS Copilot — Deterministic Text-to-3D Parser', () => {
  it('parses contemporary mansion prompt in Portuguese', () => {
    const action = parseCopilotPrompt('mansão 12x8m concreto');
    expect(action.kind).toBe('build-assembly');
    if (action.kind === 'build-assembly') {
      expect(action.template).toBe('modern-mansion');
      expect(action.widthMm).toBe(12000);
      expect(action.depthMm).toBe(8000);
    }
  });

  it('parses pergola prompt with dimensions in meters and corten steel material', () => {
    const action = parseCopilotPrompt('pergolado 5x3m aço corten');
    expect(action.kind).toBe('build-assembly');
    if (action.kind === 'build-assembly') {
      expect(action.template).toBe('pergola-arch');
      expect(action.widthMm).toBe(5000);
      expect(action.depthMm).toBe(3000);
      expect(action.material).toBe('corten-steel');
    }
  });

  it('parses architectural room prompt with concrete material', () => {
    const action = parseCopilotPrompt('sala 6x4m concreto');
    expect(action.kind).toBe('build-assembly');
    if (action.kind === 'build-assembly') {
      expect(action.template).toBe('room-studio');
      expect(action.widthMm).toBe(6000);
      expect(action.depthMm).toBe(4000);
      expect(action.material).toBe('concrete');
    }
  });

  it('parses Blondel staircase prompt with height in meters', () => {
    const action = parseCopilotPrompt('escada altura 3.2m madeira');
    expect(action.kind).toBe('build-assembly');
    if (action.kind === 'build-assembly') {
      expect(action.template).toBe('stair-spine');
      expect(action.heightMm).toBe(3200);
      expect(action.material).toBe('oak-wood');
    }
  });

  it('parses freeform architectural wall and I-beam column prompts', () => {
    const wall = parseCopilotPrompt('adicionar parede 4.5m tijolo');
    expect(wall.kind).toBe('add-element');
    if (wall.kind === 'add-element') {
      expect(wall.elementKind).toBe('wall');
      expect(wall.lengthMm).toBe(4500);
      expect(wall.material).toBe('terracotta-brick');
    }

    const col = parseCopilotPrompt('adicionar pilar 3m viga I');
    expect(col.kind).toBe('add-element');
    if (col.kind === 'add-element') {
      expect(col.profileType).toBe('i-beam');
      expect(col.heightMm).toBe(3000);
    }
  });
});
