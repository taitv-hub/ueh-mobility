// The COLLADA viewer separated the storeys for level selection. The GLB retained
// those placements, including a stair tail hanging below the principal L1 slab.
// Restore continuous building heights without changing plan or wayfinding.
export const CAMPUS_E_STOREY_HEIGHT = 3.6;

// Top of the largest horizontal slab, measured above each exported mesh box.
// L1's minimum is a stair below the slab, not its walking elevation.
const SLAB_TOP_FROM_MIN = [0.200, 1.498, 0.200, 0.200, 0.200, 0.200, 0.200, 0.200];
const SLAB_DEPTH = 0.20;
const SEAM_OVERLAP = 0.025;

export function campusEStoreyPlacement(floor, minY, maxY) {
  const slabTop = minY + SLAB_TOP_FROM_MIN[floor];
  const standingY = floor * CAMPUS_E_STOREY_HEIGHT;
  const sourceClear = maxY - slabTop;
  // Match the following slab underside; small overlap closes the pixel seam
  // while keeping the next walking plane and all x/z coordinates unchanged.
  // The last storey's roof retains the authored rise.
  const scaleY = floor < 7
    ? (CAMPUS_E_STOREY_HEIGHT + SEAM_OVERLAP) / (sourceClear + SLAB_DEPTH)
    : 1;
  return { y: standingY - slabTop * scaleY, scaleY, slabTop, standingY };
}

// Simplified exterior outline measured from the largest connected upper slab in
// the same GLB. The setback keeps the original cladding, balustrades and steps
// in front; only sky-through voids at the floor joins acquire a backing.
const UPPER_SLAB = [
  [5.8, -229.68], [5.12, -215.43], [9.04, -215.43], [16.69, -214.31],
  [16.7, -215.30], [25.69, -213.26], [26.89, -213.26], [26.89, -229.68],
];
const CORE_CENTER = [15.9, -222];

function insetOutline(factor) {
  return UPPER_SLAB.map(([x, z], i) => {
    // Keep the open balcony recess along the irregular face and keep the
    // forecourt (+X) and lobby at grade separate from the upper envelope.
    const inward = i >= 1 && i <= 5 ? factor - 0.035 : factor;
    return [
      CORE_CENTER[0] + (x - CORE_CENTER[0]) * inward,
      CORE_CENTER[1] + (z - CORE_CENTER[1]) * inward,
    ];
  });
}

function loopGeometry(THREE, outline, low, high, center) {
  const verts = [];
  const idx = [];
  for (const [x, z] of outline) {
    verts.push(x - center[0], low, z - center[1], x - center[0], high, z - center[1]);
  }
  for (let i = 0; i < outline.length; ++i) {
    const a = i * 2, b = ((i + 1) % outline.length) * 2;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function seamReturnGeometry(THREE, outer, inner, y, center) {
  const verts = [];
  const idx = [];
  for (let i = 0; i < outer.length; ++i) {
    const [[xo, zo], [xi, zi]] = [outer[i], inner[i]];
    verts.push(xo - center[0], y, zo - center[1], xi - center[0], y, zi - center[1]);
  }
  for (let i = 0; i < outer.length; ++i) {
    const a = i * 2, b = ((i + 1) % outer.length) * 2;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function buildCampusEJointBacking(THREE, center, clipPlane, trackGeo, trackMat) {
  const shell = new THREE.Group();
  shell.name = 'Campus E recessed floor connections';
  // No face at grade, and no roof over the open terrace.
  const shadowGlass = trackMat(new THREE.MeshStandardMaterial({
    color: 0x496a74, roughness: 0.50, side: THREE.DoubleSide,
    clippingPlanes: [clipPlane], flatShading: true,
  }));
  const slabNose = trackMat(new THREE.MeshStandardMaterial({
    color: 0x647c82, roughness: 0.78, side: THREE.DoubleSide,
    clippingPlanes: [clipPlane], flatShading: true,
  }));
  const inner = insetOutline(0.968);
  const edge = insetOutline(0.989);
  const step = CAMPUS_E_STOREY_HEIGHT;
  // Continue to the underside of the top cover. A taller opening below the
  // last roof is visible from above; stopping the backing at the slab left
  // this bright slit exposed, even after the storeys met vertically.
  const roofUnderside = 7 * step + 2.47;
  shell.add(new THREE.Mesh(trackGeo(loopGeometry(THREE, inner, step - 0.58, roofUnderside, center)), shadowGlass));
  for (let f = 1; f <= 7; f++) {
    const y = f * CAMPUS_E_STOREY_HEIGHT;
    const group = new THREE.Group();
    group.name = 'Campus E connection at level ' + f;
    group.add(new THREE.Mesh(trackGeo(loopGeometry(THREE, edge, y - 0.22, y + 0.05, center)), slabNose));
    group.add(new THREE.Mesh(trackGeo(seamReturnGeometry(THREE, edge, inner, y + 0.05, center)), slabNose));
    shell.add(group);
  }
  return shell;
}
