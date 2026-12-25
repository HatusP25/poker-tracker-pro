import * as THREE from 'three';

/** Half-height of a chip of radius 1. A real one is about this squat. */
export const CHIP_HALF = 0.11;

/**
 * One chip of radius 1, lying flat, as a single lathe. The texture is a mask in
 * lathe space (u runs round the rim, v runs along the profile): red is how much
 * ivory shows, green is how much the colour darkens. The colour itself comes
 * per instance, so 480 chips in nine colours are one draw call.
 */
const PROFILE: [radius: number, height: number][] = [
  [0, -1],
  [0.5, -1],
  [0.56, -1],
  [0.9, -1],
  [0.975, -0.78],
  [1, -0.55],
  [1, 0.55],
  [0.975, 0.78],
  [0.9, 1],
  [0.56, 1],
  [0.5, 1],
  [0, 1],
];

const SPOTS = 6;

export function chipGeometry(segments: number): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    PROFILE.map(([r, h]) => new THREE.Vector2(r, h * CHIP_HALF)),
    segments
  );
}

function chipMask(): THREE.CanvasTexture {
  const W = 1536;
  const BAND = 32;
  const bands = PROFILE.length - 1;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = BAND * bands;
  const ctx = canvas.getContext('2d')!;
  // Canvas y runs down and texture v runs up, but the profile is symmetrical.
  const band = (i: number, color: string, x = 0, w = W) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, i * BAND, w, BAND);
  };
  const BASE = '#000';
  const DARK = 'rgb(0,255,0)';
  const LIGHT = 'rgb(255,0,0)';

  for (let i = 0; i < bands; i++) band(i, BASE);
  // Inlay and its ring, both faces.
  for (const i of [0, bands - 1]) band(i, DARK);
  for (const i of [1, bands - 2]) band(i, LIGHT);

  const period = W / SPOTS;
  for (let s = 0; s < SPOTS; s++) {
    const x = s * period;
    // Ivory spots wrap over the rim...
    for (const i of [3, 4, 5, 6, 7]) band(i, LIGHT, x, period * 0.42);
    // ...and reach partway in across both faces.
    for (const i of [2, bands - 3]) {
      const outer = i === 2 ? 0.45 : 0;
      ctx.fillStyle = LIGHT;
      ctx.fillRect(x, (i + outer) * BAND, period * 0.42, BAND * 0.55);
      ctx.fillStyle = DARK;
      ctx.fillRect(x + period * 0.68, (i + 0.3) * BAND, period * 0.06, BAND * 0.4);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  return texture;
}

export function chipMaterial(): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({
    map: chipMask(),
    roughness: 0.38,
    clearcoat: 0.5,
    clearcoatRoughness: 0.3,
  });
  material.onBeforeCompile = (shader) => {
    // Spelling a word, a chip is a dozen pixels wide and its ivory trim swamps
    // the colour. Let the trim fade as the chip gets small.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vChipSize;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvChipSize = length( instanceMatrix[ 0 ].xyz );'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vChipSize;')
      .replace('#include <map_fragment>', 'vec4 chipMask = texture2D( map, vMapUv );')
      .replace(
        '#include <color_fragment>',
        `vec3 chipBase = vColor.rgb * mix( 1.0, 0.62, chipMask.g );
         diffuseColor.rgb = mix( chipBase, vec3( 0.94, 0.86, 0.71 ), chipMask.r * mix( 0.16, 1.0, smoothstep( 0.17, 0.36, vChipSize ) ) );`
      );
  };
  return material;
}

/** Faint woven grain. Without it the table reads as a flat CSS colour. */
export function feltTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const weave = ((i % size) + Math.floor(i / size)) % 2 ? 8 : 0;
    const v = 222 + Math.random() * 25 + weave;
    image.data.set([v, v, v, 255], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(50, 50);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
