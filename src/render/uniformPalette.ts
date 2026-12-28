import type { InspectionKind } from '../game/state';

type Ramp = [shadow: number, light: number];
type Outfit = { shirt: Ramp; cap?: Ramp; hair?: Ramp };
type Inspection = Exclude<InspectionKind, 'complaint'>;

const counters: Record<string, Outfit> = {
  sbarrito: { shirt: [0x874711, 0xcf781a], cap: [0xcf781a, 0xff9f1c] },
  teriyaki: { shirt: [0x841a2c, 0xc4302e], cap: [0x1b1622, 0x463d48] },
  jubilee: { shirt: [0x1e2f6d, 0x2e52ae], cap: [0x841a2c, 0xc4302e] },
  cinnabomb: { shirt: [0x1b1622, 0x3d4655], cap: [0xc99b5e, 0xffc93e] },
};

const auburn: Ramp = [0x3a2318, 0x80532f];
const denim: Ramp = [0x262c38, 0x5a6574];
const brown: Ramp = [0x4b2b20, 0x7a4a33];

// Galaxy keeps the brick polo from the source sheet.
const stores: Record<string, Outfit> = {
  samgroovy: { shirt: [0x874711, 0xcf781a], hair: auburn },
  hotspot: { shirt: [0x2e2734, 0x5f5561] },
  radiohut: { shirt: [0xc4302e, 0xec5b3c], hair: denim },
  ebgamez: { shirt: [0x1e2f6d, 0x4f8ae6], hair: brown },
  spenceleys: { shirt: [0x48298a, 0x7a4be0] },
  abercromp: { shirt: [0x2b3a55, 0x5a7a9e], hair: auburn },
  boundaries: { shirt: [0x55103d, 0x951c66], hair: brown },
  blockbusted: { shirt: [0x1e2f6d, 0x2e52ae] },
  claire: { shirt: [0x951c66, 0xff6db3], hair: auburn },
  petpalace: { shirt: [0x163824, 0x3e9a48], hair: brown },
  bbw: { shirt: [0x17767a, 0x5ccfc2] },
  kbtoyz: { shirt: [0xcf781a, 0xffc93e], hair: denim },
  zalez: { shirt: [0x262c38, 0x3d4655], hair: auburn },
  searz: { shirt: [0x3f5878, 0x86a3c0] },
  dillmans: { shirt: [0x45101c, 0x841a2c], hair: brown },
};

// Helmet and vest have distinct four-step ramps.
const safety = [0xffc93e, 0xff9f1c, 0xcf781a, 0x874711, 0xec5b3c, 0xc4302e, 0x841a2c, 0x45101c];
const inspectors: Record<Inspection, number[]> = {
  power: [0xfbf6ec, 0xcbd3d8, 0x86a3c0, 0x5a7a9e, 0x9dc9ff, 0x4f8ae6, 0x2e52ae, 0x111a3a],
  pest: [0xc4ed7c, 0x7bc95b, 0x3e9a48, 0x286a3b, 0xfbf6ec, 0xa9eedf, 0x2aa6a0, 0x0f4a52],
  fire: [0xec5b3c, 0xc4302e, 0x841a2c, 0x45101c, 0xffc93e, 0xff9f1c, 0x874711, 0x3a2318],
  sweep: [0x86a3c0, 0x3f5878, 0x2b3a55, 0x111a3a, 0x5a7a9e, 0x2e52ae, 0x1e2f6d, 0x111a3a],
};

export interface Uniform {
  id: string;
  room: string;
  outfit?: Outfit;
  inspection?: Inspection;
}

function staff(base: string, outfits: Record<string, Outfit>): Uniform[] {
  return Object.entries(outfits).map(([room, outfit]) => ({ id: `${base}.${room}`, room, outfit }));
}

const uniforms: Record<string, Uniform[]> = {
  'char.npc.cook': staff('char.npc.cook', counters),
  'char.npc.retail': staff('char.npc.retail', stores),
  'char.npc.inspector': (Object.keys(inspectors) as Inspection[]).map((inspection) => ({
    id: `char.npc.inspector.${inspection}`,
    room: inspection,
    inspection,
  })),
};

export function uniformVariants(baseId: string): Uniform[] {
  return uniforms[baseId] ?? [];
}

export function uniformPixels(data: Uint8ClampedArray | Uint8Array, width: number, frame: number, uniform: Uniform) {
  const { outfit, inspection } = uniform;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const original = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    let color: number | undefined;
    if (inspection) color = inspectors[inspection][safety.indexOf(original)];
    if (outfit) {
      const y = Math.floor(i / 4 / width) % frame;
      if (outfit.hair && y < 17 && (original === 0x2e2734 || original === 0x5f5561)) {
        color = outfit.hair[original === 0x2e2734 ? 0 : 1];
      }
      if (original === 0x841a2c || original === 0xc4302e) {
        // Cooks use the same red on the cap, mouth and apron. Skip the face.
        if (outfit.cap && y >= 13 && y < 20) continue;
        const ramp = outfit.cap && y < 13 ? outfit.cap : outfit.shirt;
        color = ramp[original === 0x841a2c ? 0 : 1];
      }
    }
    if (color === undefined) continue;
    data[i] = color >> 16;
    data[i + 1] = (color >> 8) & 255;
    data[i + 2] = color & 255;
  }
}
