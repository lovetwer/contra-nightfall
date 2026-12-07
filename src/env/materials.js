import * as THREE from "three";
import {
  canvasTexture,
  makeGroundTexture,
  makeStoneTexture,
  makeRockTexture,
  makeBarkTexture,
  makeMetalTexture,
  makeWoodTexture,
  applyWind,
  createWaterMaterial,
  createWaterfallMaterial,
} from "./common.js";

export function createMaterials(renderer) {
  const aniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() ?? 4);
  const groundCanvas = makeGroundTexture();
  const groundMap = canvasTexture(groundCanvas, { repeat: true, repeatX: 22, repeatY: 5, aniso });
  const pathMap = canvasTexture(groundCanvas, { repeat: true, repeatX: 16, repeatY: 2, aniso });
  const stoneCanvas = makeStoneTexture();
  const stoneMap = canvasTexture(stoneCanvas, { repeat: true, repeatX: 2, repeatY: 2, aniso });
  const rockCanvas = makeRockTexture();
  const rockMap = canvasTexture(rockCanvas, { repeat: true, repeatX: 2, repeatY: 2, aniso });
  const barkMap = canvasTexture(makeBarkTexture(), { repeat: true, repeatX: 2, repeatY: 4, aniso });
  const metalCanvas = makeMetalTexture();
  const metalMap = canvasTexture(metalCanvas, { repeat: true, repeatX: 2, repeatY: 2, aniso });
  const metalMapLarge = canvasTexture(metalCanvas, { repeat: true, repeatX: 8, repeatY: 3, aniso });
  const woodMap = canvasTexture(makeWoodTexture(), { repeat: true, repeatX: 1, repeatY: 1, aniso });

  const windUniforms = { time: { value: 0 } };
  const windUniformsStrong = { time: { value: 0 } };

  const materials = {
    ground: new THREE.MeshStandardMaterial({
      map: groundMap,
      bumpMap: groundMap,
      bumpScale: 0.055,
      color: 0xb6ae8d,
      roughness: 0.94,
      metalness: 0.0,
    }),
    path: new THREE.MeshStandardMaterial({
      map: pathMap,
      bumpMap: pathMap,
      bumpScale: 0.04,
      color: 0x9f9678,
      roughness: 0.92,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    cliff: new THREE.MeshStandardMaterial({
      map: rockMap,
      bumpMap: rockMap,
      bumpScale: 0.12,
      color: 0x776e58,
      roughness: 0.96,
      flatShading: true,
    }),
    stone: new THREE.MeshStandardMaterial({
      map: stoneMap,
      bumpMap: stoneMap,
      bumpScale: 0.065,
      color: 0xa7a18b,
      roughness: 0.9,
      metalness: 0.0,
    }),
    stoneDark: new THREE.MeshStandardMaterial({
      map: stoneMap,
      color: 0x625e50,
      roughness: 0.94,
    }),
    rock: new THREE.MeshStandardMaterial({
      map: rockMap,
      bumpMap: rockMap,
      bumpScale: 0.1,
      color: 0x807a66,
      roughness: 0.95,
      flatShading: true,
    }),
    bark: new THREE.MeshStandardMaterial({
      map: barkMap,
      bumpMap: barkMap,
      bumpScale: 0.08,
      color: 0x9b896f,
      roughness: 0.93,
    }),
    metal: new THREE.MeshStandardMaterial({
      map: metalMap,
      bumpMap: metalMap,
      bumpScale: 0.035,
      color: 0x9aa7a3,
      metalness: 0.72,
      roughness: 0.42,
    }),
    metalDark: new THREE.MeshStandardMaterial({
      map: metalMapLarge,
      bumpMap: metalMapLarge,
      bumpScale: 0.04,
      color: 0x626c6b,
      metalness: 0.62,
      roughness: 0.54,
    }),
    rust: new THREE.MeshStandardMaterial({
      map: metalMap,
      color: 0x945f40,
      metalness: 0.52,
      roughness: 0.65,
    }),
    wood: new THREE.MeshStandardMaterial({
      map: woodMap,
      color: 0x9f7951,
      roughness: 0.85,
    }),
    sandbag: new THREE.MeshStandardMaterial({
      map: groundMap,
      color: 0x9e9270,
      roughness: 1,
    }),
    rope: new THREE.MeshStandardMaterial({ color: 0x6a5a3e, roughness: 1 }),
    leafDeep: new THREE.MeshStandardMaterial({ color: 0x173c2b, roughness: 0.78, metalness: 0.0, side: THREE.DoubleSide }),
    leafMid: new THREE.MeshStandardMaterial({ color: 0x2d5c35, roughness: 0.76, metalness: 0.0, side: THREE.DoubleSide }),
    leafWarm: new THREE.MeshStandardMaterial({ color: 0x61652e, roughness: 0.8, side: THREE.DoubleSide }),
    leafDark: new THREE.MeshStandardMaterial({ color: 0x0c201d, roughness: 0.86, side: THREE.DoubleSide }),
    grass: new THREE.MeshStandardMaterial({ color: 0x596330, roughness: 0.86, side: THREE.DoubleSide }),
    glassGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x78ffdf).multiplyScalar(1.9) }),
    amberGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa13c).multiplyScalar(2.1) }),
    redGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2b3d).multiplyScalar(2.4) }),
    cyanGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x67eaff).multiplyScalar(2.0) }),
    whiteGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe5fff7).multiplyScalar(2.2) }),
    hazard: new THREE.MeshStandardMaterial({ color: 0x55605d, metalness: 0.5, roughness: 0.55 }),
  };

  applyWind(materials.leafDeep, windUniforms, 0.1);
  applyWind(materials.leafMid, windUniforms, 0.12);
  applyWind(materials.leafWarm, windUniforms, 0.1);
  applyWind(materials.leafDark, windUniformsStrong, 0.07);
  applyWind(materials.grass, windUniformsStrong, 0.16);
  for (const mat of [materials.leafDeep, materials.leafMid, materials.leafWarm, materials.leafDark]) {
    mat.shadowSide = THREE.DoubleSide;
  }

  // Hero / interaction materials.
  materials.checkpointMat = new THREE.MeshStandardMaterial({
    color: 0x1a2424,
    metalness: 0.6,
    roughness: 0.4,
    emissive: 0x7f4a12,
    emissiveIntensity: 0.7,
  });
  materials.checkpointGlow = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xffa948).multiplyScalar(2.1),
    transparent: true,
    opacity: 0.9,
  });

  return {
    materials,
    maps: { groundMap, stoneMap, rockMap, barkMap, metalMap, woodMap },
    windUniforms,
    windUniformsStrong,
    waterMaterialFactory: createWaterMaterial,
    waterfallMaterialFactory: createWaterfallMaterial,
  };
}
