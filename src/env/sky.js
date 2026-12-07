import * as THREE from "three";
import { makeRng, rand } from "../utils.js";

export function createSky(world) {
  const uniforms = {
    uTime: { value: 0 },
    uTopColor: { value: new THREE.Color(0x07161e) },
    uHorizonColor: { value: new THREE.Color(0xc27c4b) },
    uHazeColor: { value: new THREE.Color(0x5d6655) },
    uSunColor: { value: new THREE.Color(0xffdfa0) },
    uCloudColor: { value: new THREE.Color(0x543a37) },
    uSunDir: { value: new THREE.Vector3(-0.42, 0.14, -0.9).normalize() },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPosition;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPosition = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uHazeColor;
      uniform vec3 uSunColor;
      uniform vec3 uCloudColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldPosition;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = p * 2.03 + vec2(13.7, 7.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldPosition - cameraPosition);
        float h = clamp(dir.y, -0.2, 1.0);
        float up = max(h, 0.0);

        vec3 base = mix(uHorizonColor, uTopColor, pow(up, 0.46));
        base = mix(base, uHazeColor, smoothstep(0.11, -0.02, h) * 0.7);

        float sd = max(dot(dir, normalize(uSunDir)), 0.0);
        float disc = smoothstep(0.99955, 0.9999, sd);
        float inner = pow(sd, 420.0);
        float bloom = pow(sd, 30.0);
        float wash = pow(sd, 5.0);
        vec3 sun = uSunColor * (disc * 2.2 + inner * 0.9 + bloom * 0.32 + wash * 0.075);

        // Layered, streaky dusk clouds near the horizon.
        float ang = atan(dir.z, dir.x);
        vec2 cuv = vec2(ang * 3.4 + uTime * 0.0015, up * 8.5);
        float clouds = fbm(cuv * vec2(1.4, 1.6) + vec2(0.0, uTime * 0.003));
        float detail = fbm(cuv * vec2(4.1, 3.8) - vec2(uTime * 0.005, 0.0));
        clouds = smoothstep(0.48, 0.78, clouds * 0.72 + detail * 0.28);
        float belt = smoothstep(0.018, 0.075, h) * smoothstep(0.52, 0.17, h);
        float lit = pow(max(dot(dir, normalize(uSunDir + vec3(0.0, 0.26, 0.0))), 0.0), 8.0);
        vec3 cloudCol = mix(uCloudColor * 0.55, uCloudColor * 1.5 + uSunColor * 0.18, lit);
        base = mix(base, cloudCol, clouds * belt * 0.6);

        base += sun;

        // Sparse cold stars in the upper atmosphere.
        vec2 starUv = vec2(ang * 58.0, up * 95.0);
        float starCell = hash(floor(starUv));
        float star = smoothstep(0.994, 1.0, starCell) * smoothstep(0.28, 0.85, up);
        float twinkle = 0.55 + 0.45 * sin(uTime * 1.6 + starCell * 40.0);
        base += vec3(0.6, 0.78, 0.82) * star * twinkle * 0.7 * (1.0 - wash);

        // Thin luminous band on the horizon.
        float band = smoothstep(0.09, 0.0, h) * smoothstep(-0.05, 0.015, h);
        base += uSunColor * band * 0.06;

        gl_FragColor = vec4(base, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const geometry = new THREE.SphereGeometry(220, 48, 24);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = -100;
  mesh.frustumCulled = false;
  world.group.add(mesh);
  world.sky = mesh;
  world.skyUniforms = uniforms;
}

function ridgeGeometry(x0, x1, step, baseY, peak, rng, jagged = 1) {
  const positions = [];
  const indices = [];
  let column = 0;
  for (let x = x0; x <= x1; x += step) {
    const n =
      Math.sin(x * 0.043 + 1.7) * 0.4 +
      Math.sin(x * 0.111 + 4.2) * 0.22 +
      Math.sin(x * 0.31 + 0.5) * 0.08 * jagged +
      (rng() - 0.5) * 0.05 * jagged;
    const top = baseY + peak * (0.35 + n * 0.7 + 0.35 * Math.sin(x * 0.013 + 2.0));
    positions.push(x, -22, 0);
    positions.push(x, top, 0);
    if (column > 0) {
      const a = (column - 1) * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    column++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createBackdrop(world) {
  const rng = makeRng(7452);
  const layers = [
    { z: -78, base: 18, peak: 15, color: 0x243c3a, opacity: 1 },
    { z: -62, base: 14, peak: 17, color: 0x172e2c, opacity: 1 },
    { z: -47, base: 8, peak: 16, color: 0x0d2220, opacity: 1 },
    { z: -35, base: 3, peak: 12, color: 0x071817, opacity: 1 },
  ];
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    const geo = ridgeGeometry(-110, 330, 3.4, layer.base, layer.peak, makeRng(240 + i * 17), 1 + i * 0.8);
    const mat = new THREE.MeshBasicMaterial({
      color: layer.color,
      side: THREE.DoubleSide,
      fog: true,
      transparent: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.z = layer.z;
    mesh.renderOrder = -60 + i;
    world.group.add(mesh);
  }

  // Bottom mist layer that hides the base of the mountains.
  const mistGeo = new THREE.PlaneGeometry(460, 28);
  const mistMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0x53645a) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
      void main(){
        float n = noise(vUv*vec2(4.0,2.0)+vec2(uTime*0.01,0.0));
        float fade = smoothstep(0.0,0.45,vUv.y)*smoothstep(1.0,0.45,vUv.y);
        gl_FragColor = vec4(uColor, fade*0.24*(0.65+n*0.35));
      }
    `,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const mist = new THREE.Mesh(mistGeo, mistMat);
  mist.position.set(100, 4, -30);
  mist.renderOrder = -20;
  world.group.add(mist);
  world.backdropMist = mist;

  // God rays from the low sun.
  const rayMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0xffc77a) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
      void main(){
        float edge = smoothstep(0.0,0.42,vUv.x)*smoothstep(1.0,0.58,vUv.x);
        float fade = smoothstep(0.0,0.35,vUv.y)*smoothstep(1.0,0.55,vUv.y);
        float n = noise(vec2(vUv.x*4.0+uTime*0.02, vUv.y*7.0-uTime*0.015))*0.6+0.4;
        float stripes = 0.55 + 0.45*sin(vUv.x*13.0 + n*4.0);
        gl_FragColor = vec4(uColor, edge*fade*n*stripes*0.075);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  world.rayMaterial = rayMat;
  const rayPositions = [
    [8, 16, -25, 0.45],
    [36, 19, -28, 0.36],
    [71, 15, -24, 0.5],
    [101, 20, -26, 0.3],
    [136, 17, -27, 0.34],
  ];
  for (const [x, y, z, tilt] of rayPositions) {
    const geo = new THREE.PlaneGeometry(8, 34);
    const mesh = new THREE.Mesh(geo, rayMat);
    mesh.position.set(x, y, z);
    mesh.rotation.z = tilt;
    mesh.renderOrder = -15;
    world.group.add(mesh);
  }

  // Clouds of drifting high haze.
  const hazeTex = world.textures.soft;
  for (let i = 0; i < 5; i++) {
    const mat = new THREE.SpriteMaterial({
      map: hazeTex,
      color: new THREE.Color(i > 2 ? 0xca8b5f : 0x8a9b86),
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(rand(-20, 220), rand(8, 18), rand(-32, -22));
    sprite.scale.set(rand(35, 70), rand(7, 15), 1);
    world.group.add(sprite);
    world.hazeSprites ??= [];
    world.hazeSprites.push(sprite);
  }
}
