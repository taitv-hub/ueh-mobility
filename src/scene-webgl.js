// WebGL Three.js 3D Mesh Renderer cho Campus A (campus-a-geometry.json + bối cảnh M01 + GLB lazy-load),
// Campus E (GLB tối ưu từ DAE, giữ hệ tọa độ từng tầng + bối cảnh Nguyễn Văn Thủ),
// và Tuyến phố (Xe buýt điện FLEX & Xe đạp điện 3D + vỉa hè, cây, khối phố, xe minh họa).
// Hỗ trợ OrbitControls, Theo chân / Toàn cảnh / Cắt tầng, và tự giải phóng tài nguyên khi đổi màn hình.

import {
  CAMPUS_A_ELEVATIONS,
  CAMPUS_E_RULES,
} from './campus-nav.js?v=20261217-campus-link';
import { roomsForCampus } from './data.js';
import { createModelToggle } from './model-toggle.js';
import { addBikeBay } from './bay-scene.js';
import { createCampusENeighborhood, loadCampusENeighborhood } from './campus-e-neighborhood.js';
import { CAMPUS_E_STOREY_HEIGHT, buildCampusEJointBacking, campusEStoreyPlacement } from './campus-e-stack.js';

let webglSupportedCache = null;
export function isWebGLAvailable() {
  if (webglSupportedCache !== null) return webglSupportedCache;
  try {
    if (typeof window === 'undefined' || typeof THREE === 'undefined' || !window.WebGLRenderingContext) {
      webglSupportedCache = false;
      return false;
    }
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
    webglSupportedCache = Boolean(gl);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webglSupportedCache = false;
  }
  return webglSupportedCache;
}

// ============================================================================
// 1. TRIANGULATE POLYGON VỚI LỖ THÔNG TẦNG (KHÔNG FAN LẤP SÂN THÔNG TẦNG)
// ============================================================================

export function triangulatePlanarFace(verts, outerIdx, holesIdx) {
  if (!holesIdx?.length) {
    if (outerIdx.length === 3) return [[outerIdx[0], outerIdx[1], outerIdx[2]]];
    if (outerIdx.length === 4) {
      return [
        [outerIdx[0], outerIdx[1], outerIdx[2]],
        [outerIdx[0], outerIdx[2], outerIdx[3]],
      ];
    }
  }
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < outerIdx.length; i++) {
    const c = verts[outerIdx[i]];
    const n = verts[outerIdx[(i + 1) % outerIdx.length]];
    nx += (c[1] - n[1]) * (c[2] + n[2]);
    ny += (c[2] - n[2]) * (c[0] + n[0]);
    nz += (c[0] - n[0]) * (c[1] + n[1]);
  }
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
  let proj;
  if (az >= ax && az >= ay) {
    proj = nz >= 0 ? (p) => new THREE.Vector2(p[0], p[1]) : (p) => new THREE.Vector2(p[1], p[0]);
  } else if (ay >= ax) {
    proj = ny >= 0 ? (p) => new THREE.Vector2(p[2], p[0]) : (p) => new THREE.Vector2(p[0], p[2]);
  } else {
    proj = nx >= 0 ? (p) => new THREE.Vector2(p[1], p[2]) : (p) => new THREE.Vector2(p[2], p[1]);
  }
  const contour = outerIdx.map((idx) => proj(verts[idx]));
  const holes = (holesIdx || []).map((loop) => loop.map((idx) => proj(verts[idx])));
  const allIndices = [...outerIdx, ...(holesIdx || []).flat()];
  const tris = THREE.ShapeUtils.triangulateShape(contour, holes);
  return tris.map(([a, b, c]) => [allIndices[a], allIndices[b], allIndices[c]]);
}

// Phép đổi hệ mét Campus A (X_plan, Y_plan, Z_up) -> Three.js Y-up giữ nguyên tỉ lệ 1:1 (det = +1)
export const CAMPUS_A_CENTER = [35, 20];
export function campusAToThreeVec([x, y, z]) {
  return new THREE.Vector3(x - CAMPUS_A_CENTER[0], z, CAMPUS_A_CENTER[1] - y);
}

// ============================================================================
// 2. BỘ NHỚ ĐỆM LAZY-LOAD CHO MÔ HÌNH CAMPUS A & CAMPUS E
// ============================================================================

let campusACachePromise = null;
let campusAContextPromise = null;
let campusAGlbPromise = null;
let campusELitePromise = null;

function classifyCampusATag(tag = '') {
  if (tag === '07_Luoi_kiem_tra') return 'hidden';
  if (tag === '01a_San_tret' || tag === '08a_Ground_walls') return 'floor-0';
  if (tag === '01b_San_lau_1' || tag === '08b_L1_walls') return 'floor-1';
  if (tag === '01c_San_lau_2' || tag === '08c_L2_walls') return 'floor-2';
  if (tag === '01d_San_lau_3' || tag === '08d_L3_walls') return 'floor-3';
  if (tag === '01e_San_mai' || tag === '05_Mai_va_san_trong') return 'floor-4';
  if (tag === '06_Be_de') return 'base';
  return 'shell';
}

function compileJsonGroupBuckets(jsonData, bucketFn) {
  const buckets = new Map(); // key -> Map(matKey -> number[] positions)
  const matDefs = jsonData.materials || {};

  function pushMesh(bucketKey, m) {
    const matInfo = matDefs[m.material] || { color: [215, 220, 214] };
    const opacity = matInfo.opacity ?? 1;
    const rgb = matInfo.color || [215, 220, 214];
    const matKey = `${rgb[0]},${rgb[1]},${rgb[2]},${opacity}`;
    if (!buckets.has(bucketKey)) buckets.set(bucketKey, new Map());
    const byMat = buckets.get(bucketKey);
    if (!byMat.has(matKey)) byMat.set(matKey, { rgb, opacity, positions: [] });
    const arr = byMat.get(matKey).positions;
    const verts = m.vertices;
    for (const f of m.faces || []) {
      const outer = Array.isArray(f) ? f : f.indices;
      const holes = Array.isArray(f) ? [] : f.holes || [];
      const tris = triangulatePlanarFace(verts, outer, holes);
      for (const [i0, i1, i2] of tris) {
        const p0 = verts[i0], p1 = verts[i1], p2 = verts[i2];
        if (!p0 || !p1 || !p2) continue;
        arr.push(
          p0[0] - CAMPUS_A_CENTER[0], p0[2], CAMPUS_A_CENTER[1] - p0[1],
          p1[0] - CAMPUS_A_CENTER[0], p1[2], CAMPUS_A_CENTER[1] - p1[1],
          p2[0] - CAMPUS_A_CENTER[0], p2[2], CAMPUS_A_CENTER[1] - p2[1]
        );
      }
    }
  }

  function walk(g, inheritedTag) {
    if (g.visible === false) return;
    const tag = g.tag || inheritedTag || '';
    const bKey = bucketFn(tag);
    if (bKey === 'hidden') return;
    for (const m of g.meshes || []) pushMesh(bKey, m);
    for (const child of g.groups || []) walk(child, tag);
  }

  for (const g of jsonData.groups || []) walk(g, g.tag);

  // Build BufferGeometries once
  const compiled = new Map();
  for (const [bKey, byMat] of buckets.entries()) {
    const items = [];
    for (const { rgb, opacity, positions } of byMat.values()) {
      if (!positions.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.computeVertexNormals();
      items.push({ geo, rgb, opacity });
    }
    compiled.set(bKey, items);
  }
  return compiled;
}

async function loadCampusAArchitecture() {
  if (!campusACachePromise) {
    campusACachePromise = fetch('./assets/models/campus-a-geometry.json')
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(data => compileJsonGroupBuckets(data, classifyCampusATag))
      .catch(error => { campusACachePromise = null; throw error; });
  }
  return campusACachePromise;
}

async function loadCampusAContext() {
  if (!campusAContextPromise) {
    campusAContextPromise = fetch('./assets/models/campus-a-context-lite.json')
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(data => compileJsonGroupBuckets(data, () => 'context'))
      .catch(error => { campusAContextPromise = null; throw error; });
  }
  return campusAContextPromise;
}

async function loadCampusAGlb() {
  if (!THREE.GLTFLoader) throw new Error('Thiếu GLTFLoader');
  if (!campusAGlbPromise) {
    campusAGlbPromise = new Promise((resolve, reject) => {
      const loader = new THREE.GLTFLoader();
      loader.load(
        './assets/models/Masterplan_Hien_Trang_M01.glb',
        (gltf) => resolve(gltf.scene),
        undefined,
        reject
      );
    }).catch(error => { campusAGlbPromise = null; throw error; });
  }
  return campusAGlbPromise;
}

async function loadCampusELiteFloors() {
  if (!THREE.GLTFLoader) throw new Error('Thiếu GLTFLoader');
  if (!campusELitePromise) {
    campusELitePromise = (async () => {
      const { MeshoptDecoder } = await import('../vendor/meshopt_decoder.js');
      const loader = new THREE.GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const gltf = await loader.loadAsync('./assets/models/campus-e-lite.glb');
      const model = gltf.scene;
      const { floors, horizontalCenter } = model.userData;
      if (!Array.isArray(floors) || floors.length !== 8 || !Array.isArray(horizontalCenter)) {
        throw new Error('Thiếu mốc tọa độ Cơ sở E');
      }
      const floorDefs = floors.map(({ floor, min, max }) => {
        const group = model.getObjectByName('Floor_' + floor);
        if (!group) throw new Error('Thiếu mô hình tầng ' + floor);
        const surfaces = [];
        group.traverse(child => {
          if (!child.isMesh) return;
          surfaces.push({ geometry: child.geometry, kind: child.userData.surface });
          child.material.dispose();
        });
        return { floor, bounds: new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)), surfaces };
      });
      return { floorDefs, horizontalCenter };
    })().catch(error => { campusELitePromise = null; throw error; });
  }
  return campusELitePromise;
}

// ============================================================================
// 3. DỰNG NHÂN VẬT, XE FLEX, XE ĐẠP ĐIỆN 3D & MŨI TÊN CHỈ ĐƯỜNG
// ============================================================================

function makeWalkerMesh() {
  const group = new THREE.Group();
  const legMat = new THREE.MeshStandardMaterial({ color: 0x1e353d, roughness: 0.8 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x005e69, roughness: 0.65 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xf26f33, roughness: 0.6 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xdca47c, roughness: 0.75 });

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.2), legMat);
  leftLeg.position.set(-0.13, 0.36, 0);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.2), legMat);
  rightLeg.position.set(0.13, 0.36, 0);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.65, 0.28), shirtMat);
  torso.position.set(0, 1.04, 0);
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.16), accentMat);
  backpack.position.set(0, 1.06, -0.2);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), skinMat);
  head.position.set(0, 1.56, 0);

  group.add(leftLeg, rightLeg, torso, backpack, head);
  group.userData = { leftLeg, rightLeg };
  return group;
}

function makeAmbientCarMesh(colorHex, trackGeo, trackMat) {
  const group = new THREE.Group();
  const bodyMat = trackMat(new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.14 }));
  const cabinMat = trackMat(new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.46, metalness: 0.1 }));
  const glassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x26444c, roughness: 0.18, metalness: 0.35 }));
  const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1a2022, roughness: 0.88 }));
  const rimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc2ccd0, roughness: 0.35, metalness: 0.6 }));
  const headMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf7f2d0 }));
  const tailMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xd94b34 }));

  // Forward along +Z
  const lower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.76, 0.56, 3.88)), bodyMat);
  lower.position.set(0, 0.52, 0);
  const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.52, 0.54, 2.08)), cabinMat);
  cabin.position.set(0, 1.04, -0.18);
  const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.42, 2.12)), glassMat);
  windshield.position.set(0, 1.03, -0.18);
  const sideGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.55, 0.38, 1.72)), glassMat);
  sideGlass.position.set(0, 1.04, -0.2);

  group.add(lower, cabin, windshield, sideGlass);

  for (const lx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.14, 0.06)), headMat);
    hl.position.set(lx, 0.56, 1.94);
    const tl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.14, 0.06)), tailMat);
    tl.position.set(lx, 0.58, -1.94);
    group.add(hl, tl);
  }

  const wheels = [];
  for (const wx of [-0.82, 0.82]) {
    for (const wz of [-1.22, 1.22]) {
      const wheel = new THREE.Group();
      wheel.position.set(wx, 0.30, wz);
      const tire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.30, 0.30, 0.22, 12)), tireMat);
      tire.rotation.z = Math.PI / 2;
      const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.24, 10)), rimMat);
      hub.rotation.z = Math.PI / 2;
      wheel.add(tire, hub);
      group.add(wheel);
      wheels.push(wheel);
    }
  }
  group.userData = { wheels };
  return group;
}

function makeAmbientSidewalkWalker(shirtColor, trackGeo, trackMat) {
  const group = new THREE.Group();
  const legMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x223339, roughness: 0.82 }));
  const shirtMat = trackMat(new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.68 }));
  const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd9a27c, roughness: 0.78 }));

  const leftLeg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.68, 0.18)), legMat);
  leftLeg.position.set(-0.11, 0.34, 0);
  const rightLeg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.68, 0.18)), legMat);
  rightLeg.position.set(0.11, 0.34, 0);
  const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.58, 0.24)), shirtMat);
  torso.position.set(0, 0.96, 0);
  const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 10, 8)), skinMat);
  head.position.set(0, 1.42, 0);

  group.add(leftLeg, rightLeg, torso, head);
  group.userData = { leftLeg, rightLeg };
  return group;
}

function makeFlexBusMesh() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x005e69, roughness: 0.45 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf26f33, roughness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x9fd0dc, roughness: 0.2, transparent: true, opacity: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xf4f7f6, roughness: 0.6 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1d2528, roughness: 0.9 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.55, 2.15, 7.2), bodyMat);
  body.position.y = 1.45;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.28, 7.24), stripeMat);
  stripe.position.y = 1.05;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.92, 5.9), glassMat);
  glass.position.set(0, 1.85, 0.2);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 6.8), roofMat);
  roof.position.y = 2.62;
  group.add(body, stripe, glass, roof);

  for (const wx of [-1.22, 1.22]) {
    for (const wz of [-2.2, 2.2]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.28, 16), wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.44, wz);
      group.add(wheel);
    }
  }
  return group;
}

function makeEbikeMesh() {
  const group = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e282a, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xb9c7ca, roughness: 0.4 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x005e69, roughness: 0.45 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xf26f33, roughness: 0.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x263235, roughness: 0.7 });

  const wheels = [];
  for (const wz of [-0.95, 0.95]) {
    const wGroup = new THREE.Group();
    wGroup.position.set(0, 0.52, wz);
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.075, 10, 24), tireMat);
    tire.rotation.y = Math.PI / 2;
    wGroup.add(tire);
    for (let s = 0; s < 6; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.9, 0.02), rimMat);
      spoke.rotation.x = (s * Math.PI) / 6;
      wGroup.add(spoke);
    }
    group.add(wGroup);
    wheels.push(wGroup);
  }

  const addTube = (p1, p2, r, mat) => {
    const a = new THREE.Vector3(...p1);
    const b = new THREE.Vector3(...p2);
    const d = b.clone().sub(a);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), mat);
    cyl.position.copy(a).add(b).multiplyScalar(0.5);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    group.add(cyl);
  };

  addTube([0, 0.52, -0.95], [0, 1.12, -0.32], 0.045, frameMat);
  addTube([0, 0.52, -0.95], [0, 0.55, 0.05], 0.045, frameMat);
  addTube([0, 0.55, 0.05], [0, 1.18, -0.35], 0.05, frameMat);
  addTube([0, 0.55, 0.05], [0, 1.24, 0.68], 0.06, frameMat);
  addTube([0, 1.12, -0.32], [0, 1.22, 0.65], 0.045, frameMat);
  addTube([0, 0.52, 0.95], [0, 1.56, 0.62], 0.045, frameMat);

  // Pin điện khung xe màu cam UEH
  const battery = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.62), accentMat);
  battery.position.set(0, 0.88, 0.34);
  battery.rotation.x = -0.78;
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.36), darkMat);
  saddle.position.set(0, 1.26, -0.38);
  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.92, 10), darkMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 1.56, 0.62);
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.32), accentMat);
  basket.position.set(0, 1.32, 0.84);
  group.add(battery, saddle, handlebar, basket);

  // Người đạp xe minh họa
  const rider = makeWalkerMesh();
  rider.scale.setScalar(0.92);
  rider.position.set(0, 0.55, -0.25);
  group.add(rider);

  group.userData = { wheels };
  return group;
}

function buildRouteVisuals(parent, points3D, radius = 0.22) {
  const routeGroup = new THREE.Group();
  const arrows = [];
  if (points3D.length >= 2) {
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf26f33 });
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0xfff5ec });
    for (let i = 1; i < points3D.length; i++) {
      const a = points3D[i - 1];
      const b = points3D[i];
      const len = a.distanceTo(b);
      if (len < 0.05) continue;
      const curve = new THREE.LineCurve3(a, b);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(4, Math.ceil(len / 2)), radius, 8, false), lineMat);
      routeGroup.add(tube);
      const dir = b.clone().sub(a).normalize();
      const count = Math.max(1, Math.min(4, Math.floor(len / 6)));
      for (let k = 0; k < count; k++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(radius * 1.85, radius * 4.2, 10), arrowMat);
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        routeGroup.add(cone);
        arrows.push({ mesh: cone, a, b, phase: k / count + i * 0.17 });
      }
    }
    const startPin = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 2.4, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0x005e69 })
    );
    startPin.position.copy(points3D[0]);
    const endPin = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 2.8, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xf26f33 })
    );
    endPin.position.copy(points3D[points3D.length - 1]);
    const beaconRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 4.2, radius * 0.65, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xf26f33 })
    );
    beaconRing.rotation.x = Math.PI / 2;
    beaconRing.position.copy(points3D[points3D.length - 1]);
    routeGroup.add(startPin, endPin, beaconRing);
  }
  parent.add(routeGroup);
  return { routeGroup, arrows };
}

// ============================================================================
// 4. MOUNT CẢNH WEBGL THỰC (CAMPUS A / CAMPUS E / TUYẾN PHỐ)
// ============================================================================

export function mountWebGLScene(host, world, onFinish = () => {}, onPosition) {
  if (!isWebGLAvailable() || !host) return null;
  const oldCanvas = host.querySelector('canvas');
  if (!oldCanvas) return null;

  // Thay canvas cũ bằng canvas mới để nhận WebGL context sạch (tránh xung đột nếu trước đó đã gọi getContext('2d'))
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-label', oldCanvas.getAttribute('aria-label') || 'Mô hình 3D');
  oldCanvas.replaceWith(canvas);

  const inspect = host.dataset.sceneInspect === 'true';
  const compact = window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: compact ? 'low-power' : 'default' });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(compact ? 1.25 : 1.75, window.devicePixelRatio || 1));
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe3ecee);
  scene.fog = new THREE.Fog(0xe3ecee, 140, 420);

  const camera = new THREE.PerspectiveCamera(44, 1, 0.2, 1600);
  const controls = THREE.OrbitControls ? new THREE.OrbitControls(camera, canvas) : null;
  if (controls) {
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 4;
    controls.maxDistance = 320;
    if (inspect) {
      canvas.tabIndex = 0;
      canvas.setAttribute('aria-describedby','model-gesture-help');
      controls.listenToKeyEvents?.(canvas);
    }
  }

  scene.add(new THREE.HemisphereLight(0xffffff, 0x748790, 0.80));
  const sun = new THREE.DirectionalLight(0xfff5e8, 0.73);
  sun.position.set(65, 115, 75);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xcfe8ec, 0.25);
  fill.position.set(-55, 45, -60);
  scene.add(fill);

  const button = host.querySelector('[data-play]');
  const seek = host.querySelector('[data-seek]');
  const caption = host.querySelector('output');

  const isCampusA = world.kind === 'walk' && world.campus === 'A';
  const isCampusE = world.kind === 'walk' && world.campus === 'E';
  const isRoad = world.kind !== 'walk';
  let modelReady = isRoad;

  let camMode = 'follow'; // 'follow' | 'overview'
  let cutaway = world.kind === 'walk'; // Mặc định bật cắt tầng khi đi trong nhà để thấy rõ phòng & cửa
  let disposed = false;
  let overviewBounds = null;

  // Thanh điều khiển 3D & trạng thái mô hình
  let viewBar = host.querySelector('.scene-view-bar');
  if (!viewBar) {
    viewBar = document.createElement('div');
    viewBar.className = 'scene-view-bar';
    if (inspect) canvas.parentElement.after(viewBar);
    else canvas.parentElement.insertBefore(viewBar, canvas);
  }
  viewBar.innerHTML = `
    <button type="button" data-cam="follow" aria-pressed="true" class="is-active">Theo chân</button>
    <button type="button" data-cam="overview" aria-pressed="false">Toàn cảnh</button>
    ${world.kind === 'walk' ? `<button type="button" data-cutaway aria-pressed="true" class="is-active">Cắt tầng</button>` : ''}
    ${inspect && controls ? '<button type="button" data-zoom="in" aria-label="Phóng to">+</button><button type="button" data-zoom="out" aria-label="Thu nhỏ">−</button>' : ''}
    ${isCampusA ? `<button type="button" data-load-glb aria-pressed="false">Hiện bối cảnh 3D</button>` : ''}
    <span class="scene-status-chip" role="status" data-scene-status>${
      isCampusA ? 'Đang tải mô hình Cơ sở A…' : isCampusE ? 'Đang tải mô hình nhẹ Cơ sở E…' : 'WebGL 3D · Bối cảnh giao thông'
    }</span>
    ${inspect ? '<p id="model-gesture-help" class="scene-gesture">Kéo để xoay. Chụm hai ngón để thu phóng; kéo hai ngón để dịch góc nhìn.</p>' : ''}`;

  const statusChip = viewBar.querySelector('[data-scene-status]');
  let lastStatus;
  const setStatus = txt => {
    if (statusChip && lastStatus !== txt) { statusChip.textContent = txt; lastStatus = txt; }
  };
  const modelLoaded = txt => {
    setStatus(txt);
    modelReady = true;
    host.dispatchEvent(new Event('scene:asset-ready'));
  };
  const modelFailed = txt => {
    setStatus(txt);
    modelReady = true;
    host.dispatchEvent(new Event('scene:asset-error'));
  };

  // Vật liệu dùng riêng cho instance này (sẽ được dispose khi unmount, không làm hỏng BufferGeometry cache)
  const ownedGeometries = [];
  const ownedMaterials = [];
  const trackGeo = (g) => {
    ownedGeometries.push(g);
    return g;
  };
  const trackMat = (m) => {
    ownedMaterials.push(m);
    return m;
  };

  // Mặt phẳng cắt ngang cho ngoại thất khi bật Cắt tầng
  let showExtraContext = () => {};
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 500);

  // Danh sách điểm 3D theo thế giới Three.js thực
  let routePoints = [];
  let actor = null;
  const ambientMovers = [];
  let updateCutawayVisibility = () => {};
  let rebuildRouteVisual = () => {};
  let activeArrows = [];
  let routeVisualHolder = new THREE.Group();
  scene.add(routeVisualHolder);

  // --------------------------------------------------------------------------
  // A. KHỞI TẠO CẢNH CAMPUS A (TỪ campus-a-geometry.json + bối cảnh M01)
  // --------------------------------------------------------------------------
  if (isCampusA) {
    const rawWaypoints = world.nav.waypoints3D.map((pt) => campusAToThreeVec(pt).add(new THREE.Vector3(0, 0.15, 0)));
    routePoints = rawWaypoints;
    actor = makeWalkerMesh();
    scene.add(actor);

    // Mặt nền tạm trong vài trăm ms chờ nạp JSON
    const ground = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(360, 360)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xdce5e2, roughness: 1 }))
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.62;
    scene.add(ground);
    if(world.baySnapshot) {
      addBikeBay(THREE,scene,world.baySnapshot,{
        toWorld:([x,y],h=0)=>campusAToThreeVec([x,y,-.55+h]),trackGeo,trackMat,
      });
      host.dataset.bayId=world.baySnapshot.id;
      host.dataset.bayFree=world.baySnapshot.docks??'unknown';
    }

    // Đánh dấu khối sáng nhẹ tại đúng phòng đích (ví dụ A.201)
    const r = world.room;
    if (r?.box) {
      const [x1, y1, x2, y2] = r.box;
      const zBase = CAMPUS_A_ELEVATIONS[r.floor] || 8.1;
      const roomHighlight = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(Math.abs(x2 - x1) - 0.3, 0.22, Math.abs(y2 - y1) - 0.3)),
        trackMat(new THREE.MeshBasicMaterial({ color: 0xf26f33, transparent: true, opacity: 0.42 }))
      );
      roomHighlight.position.copy(campusAToThreeVec([(x1 + x2) / 2, (y1 + y2) / 2, zBase + 0.12]));
      scene.add(roomHighlight);
    }

    const rVis = buildRouteVisuals(routeVisualHolder, routePoints, 0.22);
    activeArrows = rVis.arrows;

    // Xe mô phỏng hai chiều đúng làn trên Nguyễn Đình Chiểu & Phạm Ngọc Thạch + người đi bộ vỉa hè
    const aCarSpecs = [
      { axis: 'x', fixed: CAMPUS_A_CENTER[1] - (-7.2), min: -65, max: 65, speed: 7.4, dir: -1, phase: 0.1, color: 0x0f6772 },
      { axis: 'x', fixed: CAMPUS_A_CENTER[1] - (-10.6), min: -65, max: 65, speed: 8.6, dir: 1, phase: 0.62, color: 0xd9753b },
      { axis: 'z', fixed: -5.8 - CAMPUS_A_CENTER[0], min: -45, max: 55, speed: 6.8, dir: -1, phase: 0.25, color: 0x2b5d6b },
      { axis: 'z', fixed: -9.4 - CAMPUS_A_CENTER[0], min: -45, max: 55, speed: 7.9, dir: 1, phase: 0.78, color: 0x4b746f },
    ];
    for (const sp of aCarSpecs) {
      const car = makeAmbientCarMesh(sp.color, trackGeo, trackMat);
      scene.add(car);
      ambientMovers.push({ obj: car, ...sp, y: -0.5 });
    }
    const aWalkerSpecs = [
      { axis: 'x', fixed: CAMPUS_A_CENTER[1] - (-3.8), min: -34, max: 30, speed: 1.25, dir: 1, phase: 0.18, color: 0x005e69 },
      { axis: 'x', fixed: CAMPUS_A_CENTER[1] - (-4.2), min: -34, max: 30, speed: 1.15, dir: -1, phase: 0.72, color: 0xd9753b },
      { axis: 'z', fixed: -3.2 - CAMPUS_A_CENTER[0], min: -16, max: 20, speed: 1.2, dir: -1, phase: 0.44, color: 0x3f6e62 },
    ];
    for (const wp of aWalkerSpecs) {
      const walker = makeAmbientSidewalkWalker(wp.color, trackGeo, trackMat);
      scene.add(walker);
      ambientMovers.push({ obj: walker, ...wp, y: -0.45 });
    }

    const floorGroups = new Map();
    const architectureGroup = new THREE.Group();
    const contextGroup = new THREE.Group();
    scene.add(architectureGroup,contextGroup);
    let detailedModel = null;
    let aMeshAvailable = false;
    const routeSchematic = new THREE.Group();
    for (const [x, y, z, w, h, d, color] of world.boxes) {
      // Keep the surfaces and footprint blocks, not solid markers in door/core openings.
      if (['#165f4a','#3d6e5d','#7b74bc','#73958c'].includes(color)) continue;
      const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w*3.2,h*3.2,d*3.2)),
        trackMat(new THREE.MeshStandardMaterial({color, roughness:.9})));
      mesh.position.set(x*3.2,y*3.2+h*1.6,z*3.2);
      routeSchematic.add(mesh);
    }
    scene.add(routeSchematic);

    updateCutawayVisibility = (walkerY) => {
      const showModel = camMode === 'overview' && (aMeshAvailable || detailedModel);
      const detailed = Boolean(showModel && detailedModel);
      architectureGroup.visible = Boolean(showModel && !detailed);
      contextGroup.visible = Boolean(!detailed && (showModel || world.baySnapshot && walkerY<1));
      if(contextGroup.visible && world.baySnapshot)showExtraContext();
      if (detailedModel) detailedModel.visible = detailed;
      ground.visible = !detailed;
      routeSchematic.visible = !showModel;
      routeVisualHolder.visible = camMode !== 'overview';
      actor.visible = routeVisualHolder.visible;
      if (aMeshAvailable) setStatus(showModel ? 'Mô hình 3D Cơ sở A' : 'Sơ đồ dẫn đường 3D · Cơ sở A');
      const refFloor =
        camMode === 'overview' || !cutaway
          ? 99
          : walkerY < 3.6
            ? 0
            : walkerY < 7.6
              ? 1
              : walkerY < 11.8
                ? 2
                : 3;
      for (const mesh of routeSchematic.children) {
        mesh.visible = !cutaway || camMode === 'overview' || mesh.position.y - mesh.geometry.parameters.height / 2 < (CAMPUS_A_ELEVATIONS[refFloor] ?? 99) + 0.4;
      }
      for (const [fIdx, grp] of floorGroups.entries()) {
        grp.visible = fIdx <= refFloor;
      }
      if (refFloor >= 99) {
        clipPlane.constant = 500;
      } else {
        const floorZ = CAMPUS_A_ELEVATIONS[refFloor] ?? 8.1;
        clipPlane.constant = floorZ + 2.55;
      }
    };

    const activeFloorA = world.room.floor;
    const floorTintA = [0x8b9ea4, 0x95a8ae, 0x8ea2a8, 0x99acb1, 0x7e9298];
    loadCampusAArchitecture()
      .then(arch => {
        if (disposed) return;
        const buildingBounds = new THREE.Box3();
        for (const [bKey, items] of arch.entries()) {
          const holder = new THREE.Group();
          const isFloor = bKey.startsWith('floor-');
          const floorIdx = isFloor ? Number(bKey.split('-')[1]) : -1;
          const isActiveFloor = isFloor && floorIdx === activeFloorA;
          const isShell = bKey === 'shell';
          const tintHex = isActiveFloor
            ? 0xc6bba8
            : isFloor
              ? floorTintA[floorIdx % floorTintA.length]
              : isShell
                ? 0x738892
                : 0x839798;
          for (const { geo, rgb, opacity } of items) {
            const mat = trackMat(
              new THREE.MeshStandardMaterial({
                color: new THREE.Color(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255)
                  .lerp(new THREE.Color(tintHex), isActiveFloor ? 0.48 : 0.38),
                roughness: isActiveFloor ? 0.72 : 0.80,
                metalness: 0.04,
                transparent: opacity < 0.99,
                opacity,
                side: THREE.DoubleSide,
                clippingPlanes: isShell ? [clipPlane] : null,
              })
            );
            const mesh = new THREE.Mesh(geo, mat);
            holder.add(mesh);
          }
          architectureGroup.add(holder);
          if (bKey !== 'base') buildingBounds.union(new THREE.Box3().setFromObject(holder));
          if (isFloor) {
            floorGroups.set(Number(bKey.split('-')[1]), holder);
          }
        }
        aMeshAvailable = true;
        overviewBounds = buildingBounds;
        if (camMode === 'overview') syncActorAndHud(performance.now(), true);
        modelLoaded(camMode === 'overview' ? 'Mô hình 3D Cơ sở A' : 'Sơ đồ dẫn đường 3D · Cơ sở A');
      })
      .catch(() => {
        if (!disposed) modelFailed('WebGL 3D Cơ sở A (lược đồ)');
      });

    let contextRequested = false;
    showExtraContext = () => {
      if (contextRequested || !contextGroup.visible) return;
      contextRequested = true;
      loadCampusAContext().then(context => {
        if (disposed) return;
        for (const [, items] of context.entries()) {
          for (const { geo, rgb, opacity } of items) {
            const mat = trackMat(
              new THREE.MeshStandardMaterial({
                color: new THREE.Color(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255),
                roughness: 0.86,
                transparent: opacity < 0.99,
                opacity,
                side: THREE.DoubleSide,
              })
            );
            contextGroup.add(new THREE.Mesh(geo, mat));
          }
        }
      }).catch(() => { contextRequested = false; });
    };

    const glbBtn = viewBar.querySelector('[data-load-glb]');
    if (glbBtn) {
      glbBtn.onclick = createModelToggle({
        load: async () => {
          const glbScene = await loadCampusAGlb();
          if (disposed) throw new Error('Scene disposed');
          const clone = glbScene.clone(true);
          clone.position.set(-CAMPUS_A_CENTER[0], 0, CAMPUS_A_CENTER[1]);
          scene.add(clone);
          return clone;
        },
        onVisibility: (model, visible) => {
          if (disposed) return;
          detailedModel = visible ? model : null;
          model.visible = false;
          if (visible) viewBar.querySelector('[data-cam="overview"]')?.click();
          else {
            syncActorAndHud(performance.now(), true);
            if (!compact) showExtraContext();
          }
          glbBtn.textContent = visible ? 'Ẩn bối cảnh 3D' : 'Hiện bối cảnh 3D';
          glbBtn.setAttribute('aria-pressed',String(visible));
        },
        onLoading: loading => {
          if (disposed) return;
          glbBtn.disabled = loading;
          if (loading) glbBtn.textContent = 'Đang tải bối cảnh…';
        },
        onError: () => {
          if (disposed) return;
          glbBtn.textContent = 'Hiện bối cảnh 3D';
          setStatus('Không tải được bối cảnh. Bấm để thử lại.');
        },
      });
    }
  }

  // --------------------------------------------------------------------------
  // B. KHỞI TẠO CẢNH CAMPUS E (MẶT BẰNG TỨC THỜI + GLB NHẸ)
  // --------------------------------------------------------------------------
  else if (isCampusE) {
    const SCALE_E = 2.57;
    const FLOOR_STEP_M = CAMPUS_E_STOREY_HEIGHT;
    // DAE gốc có sân/mặt tiền ở phía +X. Mobility đặt đường Nguyễn Văn Thủ
    // ở +X; giữ chung trục này cho tòa, cổng và đoạn nối vỉa hè. Viewer TCH
    // quay tòa -PI/2 vì đường của viewer nằm ở +Z, khác bố trí cảnh tại đây.
    const DAE_YAW = 0;
    const toEMeters = ([lx, lyHeight, lz]) =>
      new THREE.Vector3((lx - 5.1) * SCALE_E, (lyHeight / 2.4) * FLOOR_STEP_M + 0.16, (lz - 3.6) * SCALE_E);
    if(world.baySnapshot) {
      addBikeBay(THREE,scene,world.baySnapshot,{
        toWorld:([x,z],h=0)=>toEMeters([x,h,z]),trackGeo,trackMat,
      });
      host.dataset.bayId=world.baySnapshot.id;
      host.dataset.bayFree=world.baySnapshot.docks??'unknown';
    }

    routePoints = world.nav.waypoints3D.map(toEMeters);
    actor = makeWalkerMesh();
    scene.add(actor);

    // Khối lược đồ tức thời trong lúc chờ tải mesh đã đóng gói.
    const fallbackBuilding = new THREE.Group();
    const semanticFloors = new Map();
    for (let f = 0; f <= Math.max(world.room.floor, 3); f++) {
      const fg = new THREE.Group();
      const y = f * FLOOR_STEP_M;
      const slabW = (f === 0 ? 13.1 : 10.35) * SCALE_E;
      const slabD = (f === 0 ? 9.0 : 7.4) * SCALE_E;
      const slabCx = ((f === 0 ? 6.45 : 5.1) - 5.1) * SCALE_E;
      const slabCz = ((f === 0 ? 4.4 : 3.6) - 3.6) * SCALE_E;
      const isActiveE = f === world.room.floor;
      const slabColor = isActiveE ? 0xc2b9a8 : f % 2 === 0 ? 0x96a9ae : 0xa3b4b7;
      const slab = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(slabW, 0.22, slabD)),
        trackMat(new THREE.MeshStandardMaterial({ color: slabColor, roughness: 0.85 }))
      );
      slab.position.set(slabCx, y - 0.11, slabCz);
      fg.add(slab);

      for (const rb of CAMPUS_E_RULES.floorBoxesByFloor(f)) {
        const [x1, z1, x2, z2] = rb.box;
        const isTarget = rb.id === world.room.id;
        const rw = (x2 - x1 - 0.08) * SCALE_E;
        const rd = (z2 - z1 - 0.08) * SCALE_E;
        const roomMesh = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(rw, isTarget ? 1.55 : 0.95, rd)),
          trackMat(
            new THREE.MeshStandardMaterial({
              color: isTarget ? 0xf26f33 : 0x9ab8be,
              roughness: 0.7,
              transparent: true,
              opacity: isTarget ? 0.9 : 0.72,
            })
          )
        );
        roomMesh.position.set(((x1 + x2) / 2 - 5.1) * SCALE_E, y + (isTarget ? 0.78 : 0.48), ((z1 + z2) / 2 - 3.6) * SCALE_E);
        fg.add(roomMesh);
      }
      fallbackBuilding.add(fg);
      semanticFloors.set(f, fg);
    }
    for (const z of [6.65, 7.75]) {
      const gatepost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(.27,2.5,.27)),
        trackMat(new THREE.MeshStandardMaterial({color:0x005e69,roughness:.8})));
      gatepost.position.copy(toEMeters([14.1,0,z]));
      gatepost.position.y = 1.25;
      fallbackBuilding.add(gatepost);
    }
    scene.add(fallbackBuilding);

    // Keep the current frontage and 3D path fixed. This straight, lightweight
    // preview strip only appears while the open-data neighborhood loads.
    const streetX = (16.5 - 5.1) * SCALE_E;
    const temporaryRoad = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(7.5, 0.14, 96)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x687178, roughness: 0.95 }))
    );
    temporaryRoad.position.set(streetX, -0.15, 4);
    scene.add(temporaryRoad);
    loadCampusENeighborhood().then(([data,tree])=>{
      if(disposed) return;
      const ctx = createCampusENeighborhood(THREE, data, tree, trackGeo, trackMat);
      temporaryRoad.visible=false;
      scene.add(ctx);
      host.dataset.campusContextReady='true';
      host.dataset.contextBuildings=String(ctx.userData.neighborhood.buildings);
      host.dataset.contextTrees=String(ctx.userData.neighborhood.trees);
      const credit=document.createElement('p');
      credit.className='scene-context-credit';
      credit.append(document.createTextNode('Bối cảnh minh họa · '));
      for (const [i,[name,url]] of [
        ['© OpenStreetMap contributors','https://www.openstreetmap.org/copyright'],
        ['Microsoft Building Footprints','https://github.com/microsoft/GlobalMLBuildingFootprints']
      ].entries()) {
        if (i) credit.append(document.createTextNode(' · '));
        const link=document.createElement('a');
        link.textContent=name;link.href=url;link.target='_blank';link.rel='noopener noreferrer';credit.append(link);
      }
      host.append(credit);
    }).catch(()=>{
      if (!disposed) host.dataset.campusContextReady='unavailable';
    });
    const eCarSpecs = [
      { fixed: streetX - 1.9, min: -42, max: 48, speed: 7.5, dir: 1, phase: 0.15, color: 0x0f6772 },
      { fixed: streetX - 1.9, min: -42, max: 48, speed: 8.6, dir: 1, phase: 0.65, color: 0x3b6c75 },
      { fixed: streetX + 1.9, min: -42, max: 48, speed: 7.8, dir: -1, phase: 0.30, color: 0xd9753b },
      { fixed: streetX + 1.9, min: -42, max: 48, speed: 9.0, dir: -1, phase: 0.82, color: 0x4b746f },
    ];
    for (const sp of eCarSpecs) {
      const car = makeAmbientCarMesh(sp.color, trackGeo, trackMat);
      scene.add(car);
      ambientMovers.push({ obj: car, axis: 'z', ...sp, y: 0 });
    }
    const sidewalkX = (14.85 - 5.1) * SCALE_E;
    const eWalkerSpecs = [
      { fixed: sidewalkX - 0.35, min: -34, max: 38, speed: 1.25, dir: 1, phase: 0.22, color: 0x005e69 },
      { fixed: sidewalkX + 0.35, min: -34, max: 38, speed: 1.18, dir: -1, phase: 0.68, color: 0xd9753b },
    ];
    for (const wp of eWalkerSpecs) {
      const walker = makeAmbientSidewalkWalker(wp.color, trackGeo, trackMat);
      scene.add(walker);
      ambientMovers.push({ obj: walker, axis: 'z', ...wp, y: 0 });
    }

    let modelFloorRecords = null;
    let jointBacking = null;
    rebuildRouteVisual = () => {
      const mats = new Set();
      routeVisualHolder.traverse(obj => {
        if (!obj.isMesh) return;
        obj.geometry.dispose();
        mats.add(obj.material);
      });
      mats.forEach(mat => mat.dispose());
      routeVisualHolder.clear();
      const rv = buildRouteVisuals(routeVisualHolder, routePoints, 0.19);
      activeArrows = rv.arrows;
    };
    rebuildRouteVisual();

    updateCutawayVisibility = (walkerY) => {
      const overview = camMode === 'overview';
      const showModel = Boolean(modelFloorRecords) && overview;
      const curFloor = overview || !cutaway ? 99 : Math.max(0, Math.round((walkerY - 0.15) / FLOOR_STEP_M));
      fallbackBuilding.visible = !showModel;
      routeVisualHolder.visible = !overview;
      actor.visible = !overview;
      for (const [f, grp] of semanticFloors.entries()) grp.visible = !showModel && f <= curFloor;
      if (modelFloorRecords) {
        for (const rec of modelFloorRecords.values()) rec.container.visible = showModel;
        jointBacking.visible = showModel;
        clipPlane.constant = 500;
        setStatus(showModel ? 'Mô hình nhẹ Cơ sở E' : 'Sơ đồ dẫn đường 3D · Cơ sở E');
      }
    };

    loadCampusELiteFloors()
      .then(({ floorDefs, horizontalCenter }) => {
        if (disposed || !floorDefs.length) return;
        const daeRoot = new THREE.Group();
        daeRoot.name = 'Campus E assembled building';
        daeRoot.rotation.y = DAE_YAW;
        scene.add(daeRoot);

        const palette = {
          floor: [0x8b9a9c, 0xc9beab],
          floorAlt: [0x95a4a6, 0xc9beab],
          slab: [0x7e9396, 0xb1bcae],
          wall: [0x618088, 0x7a969b],
        };
        const records = new Map();
        for (const def of floorDefs) {
          const container = new THREE.Group();
          const placement = campusEStoreyPlacement(def.floor, def.bounds.min.y, def.bounds.max.y);
          container.name = 'Campus E storey ' + def.floor;
          container.position.set(-horizontalCenter[0], placement.y, -horizontalCenter[1]);
          container.scale.y = placement.scaleY;
          const active = Number(def.floor === world.room.floor);
          const parityPalette = partKind =>
            partKind === 'floor' && !active && def.floor % 2 === 1
              ? palette.floorAlt[0]
              : (palette[partKind] || palette.wall)[active];
          for (const part of def.surfaces) {
            const mat = trackMat(new THREE.MeshStandardMaterial({
              color: parityPalette(part.kind),
              roughness: active ? 0.88 : 0.94,
              metalness: 0,
              flatShading: true,
              side: THREE.DoubleSide,
              polygonOffset: part.kind !== 'wall',
              polygonOffsetFactor: 1,
              polygonOffsetUnits: 1,
              clippingPlanes: [clipPlane],
            }));
            container.add(new THREE.Mesh(part.geometry, mat));
          }
          daeRoot.add(container);
          records.set(def.floor, { ...def, container });
        }

        // The survey mesh has no registered door/core anchors. Keep its
        // overview separate from the route in the shared plan coordinates.
        jointBacking = buildCampusEJointBacking(THREE, horizontalCenter, clipPlane, trackGeo, trackMat);
        daeRoot.add(jointBacking);
        modelFloorRecords = records;
        overviewBounds = new THREE.Box3().setFromObject(daeRoot);
        syncActorAndHud(performance.now(), true);
        modelLoaded(camMode === 'overview' ? 'Mô hình nhẹ Cơ sở E' : 'Sơ đồ dẫn đường 3D · Cơ sở E');
      })
      .catch(() => {
        if (!disposed) modelFailed('Cơ sở E · Lược đồ 3D');
      });
  }

  // --------------------------------------------------------------------------
  // C. KHỞI TẠO CẢNH TUYẾN PHỐ 3D (XE BUÝT FLEX & XE ĐẠP ĐIỆN 3D)
  // --------------------------------------------------------------------------
  else if (isRoad) {
    routePoints = world.points.map((p) => p.clone());
    actor = world.kind === 'flex' ? makeFlexBusMesh() : makeEbikeMesh();
    scene.add(actor);

    const ground = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2400, 2400)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xdfe8e2, roughness: 1 }))
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.15;
    scene.add(ground);

    // Mặt đường nhựa & vỉa hè dọc toàn bộ hình học tuyến
    if (routePoints.length >= 2) {
      const curvePts = routePoints.filter((pt, idx) => idx === 0 || idx === routePoints.length - 1 || pt.distanceTo(routePoints[idx - 1]) > 0.5);
      const pathCurve = new THREE.CatmullRomCurve3(curvePts, false, 'centripetal', 0.1);
      const sidewalkTube = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(pathCurve, Math.min(220, curvePts.length * 5), 7.5, 6, false)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd4ce, roughness: 0.95 }))
      );
      sidewalkTube.scale.y = 0.04;
      sidewalkTube.position.y = -0.06;
      const asphaltTube = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(pathCurve, Math.min(220, curvePts.length * 5), 5.2, 6, false)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x677477, roughness: 0.92 }))
      );
      asphaltTube.scale.y = 0.04;
      asphaltTube.position.y = -0.02;
      scene.add(sidewalkTube, asphaltTube);
    }

    // Dựng cây xanh và khối nhà hai bên đường từ dữ liệu world.boxes
    const bldgMatA = trackMat(new THREE.MeshStandardMaterial({ color: 0xd0dad8, roughness: 0.85 }));
    const bldgMatB = trackMat(new THREE.MeshStandardMaterial({ color: 0xc1ced0, roughness: 0.85 }));
    const treeStemMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x644734, roughness: 0.9 }));
    const treeCrownMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x487958, roughness: 0.85 }));

    for (const [bx, by, bz, bw, bh, bd, col] of world.boxes || []) {
      const isTrunk = col === '#6b4c37';
      const isCrown = col === '#4e7d5c';
      const geo = trackGeo(
        isCrown ? new THREE.IcosahedronGeometry(bw * 0.52, 1) : new THREE.BoxGeometry(bw, bh, bd)
      );
      const mat = isTrunk ? treeStemMat : isCrown ? treeCrownMat : bh > 12 ? bldgMatA : bldgMatB;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(bx, by + bh / 2, bz);
      scene.add(m);
    }

    const rVis = buildRouteVisuals(
      routeVisualHolder,
      routePoints.map((p) => p.clone().add(new THREE.Vector3(0, 0.25, 0))),
      0.38
    );
    activeArrows = rVis.arrows;
  }

  // --------------------------------------------------------------------------
  // D. VÒNG LẶP ANIMATION, CAMERA ORBIT / FOLLOW & HỦY TÀI NGUYÊN
  // --------------------------------------------------------------------------

  function computeDistances(pts) {
    const d = [0];
    for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + pts[i].distanceTo(pts[i - 1]));
    return d;
  }

  const duration = world.kind === 'walk' ? 14500 : 16500;
  let progress = 0;
  let running = false;
  let last = 0;
  let frame = 0;
  let finished = false;
  let cameraInitialized = false;
  let previousRoute = null;
  let previousDistances = [];
  let previousCaption = '';

  function applyCameraForMode(pos, forwardDir, forceSnap = false) {
    if (camMode === 'overview') {
      if (forceSnap || !cameraInitialized) {
        if (overviewBounds && !overviewBounds.isEmpty()) {
          // Fit the authored building (not the actor, street or distant context).
          const { center, radius } = overviewBounds.getBoundingSphere(new THREE.Sphere());
          const halfVertical = THREE.MathUtils.degToRad(camera.fov / 2);
          const halfHorizontal = Math.atan(Math.tan(halfVertical) * camera.aspect);
          const distance = radius * (isCampusE ? 1.34 : 1.12) / Math.sin(Math.min(halfVertical, halfHorizontal));
          if (controls) {
            controls.target.copy(center);
            controls.maxDistance = Math.max(320, distance * 1.9);
          }
          camera.position.copy(center).add(new THREE.Vector3(.72,.68,.82).setLength(distance));
          camera.lookAt(center);
        } else {
          const span = isRoad ? 210 : isCampusA ? 68 : 42;
          if (controls) controls.target.copy(pos);
          camera.position.set(pos.x + span * 0.72, pos.y + span * 0.68, pos.z + span * 0.82);
          camera.lookAt(pos);
        }
      }
    } else {
      const dist = isRoad ? 28 : isCampusA ? 18 : 14;
      const height = isRoad ? 16 : isCampusA ? 13 : 10;
      const desiredTarget = pos.clone().add(new THREE.Vector3(0, 1.2, 0));
      const backOffset =
        forwardDir.lengthSq() > 0.001
          ? forwardDir.clone().normalize().multiplyScalar(-dist * 0.55).add(new THREE.Vector3(dist * 0.62, height, dist * 0.55))
          : new THREE.Vector3(dist * 0.7, height, dist * 0.8);
      if (forceSnap || !cameraInitialized) {
        if (controls) controls.target.copy(desiredTarget);
        camera.position.copy(desiredTarget).add(backOffset);
      } else if (running && controls) {
        const delta = desiredTarget.clone().sub(controls.target);
        controls.target.add(delta.multiplyScalar(0.14));
        camera.position.add(delta);
      }
    }
    cameraInitialized = true;
  }

  function syncActorAndHud(nowMs = performance.now(), snapCam = false) {
    if (!routePoints.length) return;
    if (routePoints !== previousRoute) {
      previousRoute = routePoints;
      previousDistances = computeDistances(routePoints);
    }
    const dists = previousDistances;
    const total = Math.max(0.01, dists[dists.length - 1]);
    const targetDist = total * progress;
    let i = 1;
    while (i < routePoints.length - 1 && dists[i] < targetDist) i++;
    const seg = dists[i] - dists[i - 1] || 1;
    const portion = (targetDist - dists[i - 1]) / seg;
    const pos = routePoints[i - 1].clone().lerp(routePoints[i], portion);
    const dir = routePoints[i].clone().sub(routePoints[i - 1]);

    if (actor) {
      actor.position.copy(pos);
      if (Math.hypot(dir.x, dir.z) > 0.01) {
        actor.rotation.y = Math.atan2(dir.x, dir.z);
      }
      if (actor.userData.leftLeg) {
        const sw = running ? Math.sin(targetDist * 3.5) * 0.45 : 0;
        actor.userData.leftLeg.rotation.x = sw;
        actor.userData.rightLeg.rotation.x = -sw;
      }
      if (actor.userData.wheels) {
        for (const w of actor.userData.wheels) w.rotation.x = targetDist * 1.4;
      }
    }

    if (isRoad && world.coords?.[i - 1] && world.coords?.[i]) {
      const ca = world.coords[i - 1];
      const cb = world.coords[i];
      onPosition?.([ca[1] + (cb[1] - ca[1]) * portion, ca[0] + (cb[0] - ca[0]) * portion]);
    }

    updateCutawayVisibility(pos.y);
    applyCameraForMode(pos, dir, snapCam);

    // Cập nhật chú thích bước hiện hành
    const { indices, labels } = world;
    let current = 0;
    for (let k = 1; k < indices.length; k++) {
      const idx = Math.min(dists.length - 1, indices[k]);
      if (targetDist + 0.01 >= dists[idx]) current = k;
    }
    const next = Math.min(current + 1, labels.length - 1);
    const nextCaption = current === next ? labels[current] : `${labels[current]} → ${labels[next]}`;
    if (caption && nextCaption !== previousCaption) {
      caption.textContent = nextCaption;
      previousCaption = nextCaption;
    }
    if (seek) seek.value = String(Math.round(progress * 1000));

    // Animation mũi tên dẫn đường & xe minh họa ngoài phố
    const tSec = nowMs / 1000;
    for (const ar of activeArrows) {
      ar.mesh.position.copy(ar.a).lerp(ar.b, (tSec * 0.48 + ar.phase) % 1);
    }
    for (const mv of ambientMovers) {
      const span = mv.max - mv.min;
      const phaseOffset = (mv.phase || 0) * span;
      const off = ((tSec * mv.speed + phaseOffset) % span + span) % span;
      const val = mv.dir > 0 ? mv.min + off : mv.max - off;
      if (mv.axis === 'x') {
        mv.obj.position.set(val, mv.y, mv.fixed);
        mv.obj.rotation.y = mv.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        mv.obj.position.set(mv.fixed, mv.y, val);
        mv.obj.rotation.y = mv.dir > 0 ? 0 : Math.PI;
      }
      if (mv.obj.userData.wheels) {
        for (const w of mv.obj.userData.wheels) w.rotation.x = tSec * mv.speed * 2.2;
      }
      if (mv.obj.userData.leftLeg) {
        const legSwing = Math.sin(tSec * mv.speed * 3.8 + phaseOffset) * 0.42;
        mv.obj.userData.leftLeg.rotation.x = legSwing;
        mv.obj.userData.rightLeg.rotation.x = -legSwing;
      }
    }
  }

  function resize() {
    if (disposed) return;
    const width = Math.max(240, canvas.clientWidth || host.clientWidth || 360);
    const height = Math.max(200, canvas.clientHeight || 265);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function complete() {
    if (finished) return;
    finished = true;
    running = false;
    if (button) button.textContent = 'Chạy lại';
    onFinish();
  }

  let frameAt = 0;
  let inView = !('IntersectionObserver' in window);
  const interval = compact ? 1000 / 30 : 0;
  const mayRender = () => host.isConnected && inView && !document.hidden && !disposed;
  function schedule() {
    if (mayRender() && !frame) frame = requestAnimationFrame(renderLoop);
    if (!mayRender()) {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    }
  }
  function renderLoop(now = performance.now()) {
    frame = 0;
    if (!mayRender()) return;
    schedule();
    if (now - frameAt < interval - 1) return;
    frameAt = now;
    if (running) {
      progress = Math.min(1, progress + (last ? Math.min(now - last, 100) : 0) / duration);
      last = now;
      if (progress >= 1) complete();
    }
    syncActorAndHud(now, false);
    controls?.update();
    renderer.render(scene, camera);
    if (modelReady && host.dataset.sceneReady !== 'true') host.dataset.sceneReady = 'true';
  }
  const visibility = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    inView = entries[0]?.isIntersecting ?? false;
    schedule();
  }) : null;
  visibility?.observe(canvas);
  document.addEventListener('visibilitychange', schedule);

  viewBar.querySelectorAll('[data-cam]').forEach((btn) => {
    btn.onclick = (ev) => {
      ev.preventDefault();
      camMode = btn.dataset.cam;
      if (camMode === 'overview' && !compact) showExtraContext();
      viewBar.querySelectorAll('[data-cam]').forEach(b => {
        const active = b.dataset.cam === camMode;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      // Overview deliberately shows every floor; follow restores the chosen cutaway.
      const cutCommand = viewBar.querySelector('[data-cutaway]');
      if (cutCommand) {
        const enabled = camMode !== 'overview';
        cutCommand.disabled = !enabled;
        cutCommand.classList.toggle('is-active', enabled && cutaway);
        cutCommand.setAttribute('aria-pressed',String(enabled && cutaway));
      }
      syncActorAndHud(performance.now(), true);
    };
  });

  const cutBtn = viewBar.querySelector('[data-cutaway]');
  if (cutBtn) {
    cutBtn.onclick = (ev) => {
      ev.preventDefault();
      cutaway = !cutaway;
      cutBtn.classList.toggle('is-active', cutaway);
      cutBtn.setAttribute('aria-pressed',String(cutaway));
      syncActorAndHud(performance.now(), false);
    };
  }

  for (const zoom of viewBar.querySelectorAll('[data-zoom]')) {
    zoom.onclick = () => {
      if (!controls) return;
      const offset = camera.position.clone().sub(controls.target);
      const length = THREE.MathUtils.clamp(offset.length() * (zoom.dataset.zoom === 'in' ? .8 : 1.25),
        controls.minDistance, controls.maxDistance);
      camera.position.copy(controls.target).add(offset.setLength(length));
      controls.update();
    };
  }

  // Lost contexts can occur when the operating system reclaims GPU memory.
  const contextLost = () => host.dispatchEvent(new Event('scene:asset-error'));
  canvas.addEventListener('webglcontextlost', contextLost);

  if (button) {
    button.onclick = () => {
      if (progress >= 1) {
        progress = 0;
        finished = false;
      }
      running = !running;
      last = 0;
      button.textContent = running ? 'Tạm dừng' : 'Tiếp tục';
    };
  }
  if (seek) {
    seek.oninput = () => {
      progress = Number(seek.value) / 1000;
      syncActorAndHud(performance.now(), camMode==='follow');
    };
    seek.onchange = () => {
      if (progress >= 1) complete();
    };
  }

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  syncActorAndHud(performance.now(), true);
  schedule();

  return () => {
    disposed = true;
    running = false;
    cancelAnimationFrame(frame);
    ro.disconnect();
    visibility?.disconnect();
    document.removeEventListener('visibilitychange', schedule);
    controls?.dispose();
    for (const g of ownedGeometries) g.dispose();
    for (const m of ownedMaterials) m.dispose();
    routeVisualHolder.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((mt) => mt.dispose());
        else obj.material?.dispose();
      }
    });
    canvas.removeEventListener('webglcontextlost', contextLost);
    renderer.dispose();
    if (inspect) renderer.forceContextLoss?.();
  };
}
