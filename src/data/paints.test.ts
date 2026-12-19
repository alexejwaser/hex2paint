import { describe, expect, it } from 'vitest';
import { ACRYLIC_LIBRARY, PALETTE_PRESETS, STARTER_PALETTE_IDS } from './paints';

const ids = new Set(ACRYLIC_LIBRARY.map((p) => p.id));

describe('ACRYLIC_LIBRARY', () => {
  it('has a reasonable number of paints', () => {
    expect(ACRYLIC_LIBRARY.length).toBeGreaterThanOrEqual(40);
  });

  it('has unique, kebab-case ids', () => {
    expect(ids.size).toBe(ACRYLIC_LIBRARY.length);
    for (const p of ACRYLIC_LIBRARY) expect(p.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('uses valid lowercase #rrggbb hex', () => {
    for (const p of ACRYLIC_LIBRARY) expect(p.hex, p.id).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('has positive tinting strength, acrylic medium, pigments and a name', () => {
    for (const p of ACRYLIC_LIBRARY) {
      expect(p.tintingStrength, p.id).toBeGreaterThan(0);
      expect(p.medium).toBe('acrylic');
      expect(p.name.length).toBeGreaterThan(0);
      expect(p.pigments?.length, p.id).toBeGreaterThan(0);
      if (p.reflectance) expect(p.reflectance).toHaveLength(38);
    }
  });
});

describe('palettes', () => {
  it('starter ids exist and are unique', () => {
    expect(STARTER_PALETTE_IDS.length).toBeGreaterThan(0);
    expect(new Set(STARTER_PALETTE_IDS).size).toBe(STARTER_PALETTE_IDS.length);
    for (const id of STARTER_PALETTE_IDS) expect(ids.has(id), id).toBe(true);
  });

  it('presets have unique ids and only reference existing paints', () => {
    expect(new Set(PALETTE_PRESETS.map((p) => p.id)).size).toBe(PALETTE_PRESETS.length);
    for (const preset of PALETTE_PRESETS) {
      expect(preset.paintIds.length, preset.id).toBeGreaterThan(0);
      for (const id of preset.paintIds) expect(ids.has(id), `${preset.id}: ${id}`).toBe(true);
    }
  });
});
