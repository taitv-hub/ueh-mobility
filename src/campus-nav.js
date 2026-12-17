// Đồ thị điều hướng trong nhà + đoạn đi bộ nối trạm/bãi cho cả Cơ sở E và Cơ sở A.
// Cùng một kết quả đồ thị cấp dữ liệu cho: (1) Mặt bằng 2D SVG, (2) Cảnh 3D, (3) Chỉ dẫn từng bước.

import { roomById, roomsForCampus, stations, parking } from './data.js';

// ============================================================================
// 1. PHÉP ĐỔI HỆ TỌA ĐỘ RÕ RÀNG (KHÔNG TRỘN LẪN)
// ============================================================================

// Campus E có 3 hệ tọa độ khác nhau trong dữ liệu gốc:
// (a) Plan local (floor-rooms / CampusEMap): x ∈ [0..14.1], z ∈ [0..9.0]
// (b) Tour world (campus-tour-scene): scale = 2.57 m/đơn vị, tâm (5.1, 3.6)
// (c) DAE viewer normalized [0..100] theo bounding box từng tầng
export const CAMPUS_E_TOUR_SCALE = 2.57;
export const CAMPUS_E_TOUR_CENTER = [5.1, 3.6];

export function campusELocalToMeters([x, z]) {
  return [(x - CAMPUS_E_TOUR_CENTER[0]) * CAMPUS_E_TOUR_SCALE, (z - CAMPUS_E_TOUR_CENTER[1]) * CAMPUS_E_TOUR_SCALE];
}

export function campusELocalToViewerNorm([x, z], floor = 1) {
  const maxX = floor === 0 ? 14.8 : 10.35;
  const maxZ = floor === 0 ? 9.0 : 7.4;
  return {
    x: Math.max(0, Math.min(100, (x / maxX) * 100)),
    y: Math.max(0, Math.min(100, (z / maxZ) * 100)),
  };
}

export function campusEViewerNormToDae([nx, ny], bounds) {
  const lx = bounds.min[0] + (bounds.max[0] - bounds.min[0]) * (nx / 100);
  const lz = bounds.max[2] + (bounds.min[2] - bounds.max[2]) * (ny / 100);
  return [lx, lz];
}

// Campus A: Hệ mét thật 1:1 (Z hướng lên) khớp trực tiếp với site_coordinates.json (không co giãn)
const CAMPUS_A_FRAME = {
  originLonLat: [106.695946425, 10.7826371875],
  kx: 109354.533,
  ky: 110574.0,
  matrix: [
    [-0.7072691516561028, -0.706944373423862],
    [0.706944373423862, -0.7072691516561027],
  ],
  originEN: [-108.31747492398245, 80.73275488368856],
};

export function campusALocalToLonLat([x, y]) {
  const [[m00, m01], [m10, m11]] = CAMPUS_A_FRAME.matrix;
  const E = x * m00 + y * m10 + CAMPUS_A_FRAME.originEN[0];
  const N = x * m01 + y * m11 + CAMPUS_A_FRAME.originEN[1];
  return [
    CAMPUS_A_FRAME.originLonLat[0] + E / CAMPUS_A_FRAME.kx,
    CAMPUS_A_FRAME.originLonLat[1] + N / CAMPUS_A_FRAME.ky,
  ];
}

export function campusALonLatToLocal([lon, lat]) {
  const dE = (lon - CAMPUS_A_FRAME.originLonLat[0]) * CAMPUS_A_FRAME.kx - CAMPUS_A_FRAME.originEN[0];
  const dN = (lat - CAMPUS_A_FRAME.originLonLat[1]) * CAMPUS_A_FRAME.ky - CAMPUS_A_FRAME.originEN[1];
  const [[m00, m01], [m10, m11]] = CAMPUS_A_FRAME.matrix;
  return [dE * m00 + dN * m01, dE * m10 + dN * m11];
}

// ============================================================================
// 2. CAMPUS E — ĐỒ THỊ TẦNG, QUY TẮC THANG & CỔNG 54 NGUYỄN VĂN THỦ
// ============================================================================

export const CAMPUS_E_RULES = {
  liftStops: [0, 4, 5, 6],
  cores: {
    CT1: { id: 'CT1', label: 'Cầu thang CT1', point: [6.55, 3.6], access: [6.55, 4.55], floors: [0, 1, 2, 3, 4, 5, 6, 7], kind: 'stairs' },
    CT2: { id: 'CT2', label: 'Cầu thang CT2', point: [1.5, 1.4], access: [1.5, 2.38], floors: [0, 1, 2, 3, 4, 5, 6], kind: 'stairs' },
    LIFT: { id: 'LIFT', label: 'Thang máy E', point: [6.5, 5.25], access: [5.72, 5.25], floors: [0, 4, 5, 6], kind: 'lift' },
  },
  gate: { id: 'E_GATE_NVT', label: 'Cổng 54 Nguyễn Văn Thủ', point: [14.1, 7.2], floor: 0 },
  outdoor: {
    flex: {
      id: 'E_FLEX_STOP',
      label: 'Trạm FLEX E (06 Phan Kế Bính)',
      localPath: [[14.1,7.2],[14.828,7.2],[14.828,22.059],[3.154,21.865],[1.505,21.767],[-14.308,21.588]],
      lonLatPath: [
        [106.69888, 10.7898],
        [106.699142, 10.790083],
        [106.699668, 10.789595],
      ],
      distanceM: 115,
      note: 'Đi bộ dọc vỉa hè Nguyễn Văn Thủ qua góc Phan Kế Bính tới điểm đón 06 Phan Kế Bính (~115 m, đoạn nối mô phỏng).',
    },
    ebike: {
      id: 'E_BIKE_BAY',
      label: 'Bãi xe đạp điện E-P1 (cổng 54 Nguyễn Văn Thủ)',
      localPath: [[14.1,7.2],[14.828,7.2],[14.828,6.6]],
      lonLatPath: [
        [106.69893, 10.78975],
        [106.69888, 10.7898],
      ],
      distanceM: 4,
      note: 'Bãi xe đạp điện E-P1 đặt sát cổng 54 Nguyễn Văn Thủ (vị trí bãi mô phỏng).',
    },
  },
  floorBoxesByFloor(floor) {
    if (floor === 0) {
      return [
        { id: 'E002', label: 'E002', box: [0.35, 2.62, 2.62, 6.95], door: [2.62, 4.0] },
        { id: 'E001', label: 'E001', box: [2.8, 5.1, 5.38, 7.0], door: [3.15, 5.1] },
      ];
    }
    const sets = {
      1: ['E103', 'E102', 'E104', 'E101'],
      2: ['E203', 'E202', 'E204', 'E201'],
      3: ['E303', 'E302', 'E304', 'E301'],
      4: ['E402+E403', 'E404', 'E401'],
      5: ['E503', 'E502', 'E504', 'E501'],
      6: ['E602+E603', 'E604', 'E601'],
      7: ['E702', 'E701'],
    }[floor] || [];
    const boxes4 = [[0.35, 2.62, 2.55, 6.95], [2.72, 2.62, 5.38, 6.95], [6.45, 0.25, 9.85, 2.18], [8.18, 2.62, 9.85, 6.95]];
    const doors4 = [[1.3, 2.62], [4.2, 2.62], [6.45, 1.42], [8.18, 4.6]];
    const boxes3 = [[0.35, 2.62, 5.38, 6.95], [6.45, 0.25, 9.85, 2.18], [8.18, 2.62, 9.85, 6.95]];
    const doors3 = [[4.2, 2.62], [6.45, 1.42], [8.18, 4.6]];
    const boxes2 = [[0.35, 2.62, 5.38, 6.95], [8.18, 2.62, 9.85, 6.95]];
    const doors2 = [[5.38, 4.6], [8.18, 4.6]];
    const boxes = sets.length === 4 ? boxes4 : floor === 7 ? boxes2 : boxes3;
    const doors = sets.length === 4 ? doors4 : floor === 7 ? doors2 : doors3;
    return sets.map((id, i) => ({ id, label: id, box: boxes[i], door: doors[i] }));
  },
};

const E_TOP_Z = 2.38;
const E_LEFT_X = 5.72;
const E_RIGHT_X = 7.82;
const E_CT1_FRONT_Z = 4.55;

const E_BASE_NODES = [
  [0.6, E_TOP_Z],
  [1.3, E_TOP_Z],
  [1.5, E_TOP_Z],
  [4.2, E_TOP_Z],
  [E_LEFT_X, E_TOP_Z],
  [E_LEFT_X, 1.42],
  [E_LEFT_X, E_CT1_FRONT_Z],
  [6.55, E_CT1_FRONT_Z],
  [E_RIGHT_X, E_CT1_FRONT_Z],
  [E_RIGHT_X, 4.6],
  [E_LEFT_X, 5.25],
  [E_RIGHT_X, 5.25],
  [E_LEFT_X, 6.15],
  [E_RIGHT_X, 6.15],
];

const near = (a, b, eps = 0.04) => Math.abs(a - b) < eps;
const between = (v, a, b, eps = 0.04) => v >= Math.min(a, b) - eps && v <= Math.max(a, b) + eps;
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function dedupePath(pts) {
  return pts.filter((p, i) => i === 0 || dist2(p, pts[i - 1]) > 0.03);
}

function polylineLength(pts, scale = 1) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += dist2(pts[i - 1], pts[i]) * scale;
  return total;
}

function eCorridorConnected(a, b) {
  if (near(a[1], E_TOP_Z) && near(b[1], E_TOP_Z) && between(a[0], 0.6, E_LEFT_X) && between(b[0], 0.6, E_LEFT_X)) return true;
  if (near(a[0], E_LEFT_X) && near(b[0], E_LEFT_X) && between(a[1], 1.42, 6.15) && between(b[1], 1.42, 6.15)) return true;
  if (near(a[1], E_CT1_FRONT_Z) && near(b[1], E_CT1_FRONT_Z) && between(a[0], E_LEFT_X, E_RIGHT_X) && between(b[0], E_LEFT_X, E_RIGHT_X)) return true;
  return near(a[0], E_RIGHT_X) && near(b[0], E_RIGHT_X) && between(a[1], E_CT1_FRONT_Z, 6.15) && between(b[1], E_CT1_FRONT_Z, 6.15);
}

function eApproach(p) {
  if (near(p[0], 6.45) && p[1] < 2.2) return [E_LEFT_X, p[1]];
  if (p[1] <= 2.65 && p[0] < E_LEFT_X) return [p[0], E_TOP_Z];
  if (p[0] >= 8.0) return [E_RIGHT_X, p[1]];
  if (near(p[1], E_CT1_FRONT_Z)) return [p[0], E_CT1_FRONT_Z];
  return [E_LEFT_X, p[1]];
}

function eFloorPath(from, to, floor) {
  if (floor === 0) {
    const gfHub = (pt) => {
      if (near(pt[0], 3.15) && near(pt[1], 5.1)) return [pt, [3.15, 4.55], [5.72, 4.55]];
      if (pt[0] > 10) return [pt, [9.1, 7.2], [9.1, 4.55], [6.55, 4.55], [5.72, 4.55]];
      if (near(pt[0], 6.55) && pt[1] < 4.55) return [pt, [6.55, 4.55], [5.72, 4.55]];
      if (near(pt[0], 1.5)) return [pt, [1.5, 2.38], [5.72, 2.38], [5.72, 4.55]];
      if (near(pt[0], 6.5) && near(pt[1], 5.25)) return [pt, [5.72, 5.25], [5.72, 4.55]];
      return [pt, [5.72, pt[1]], [5.72, 4.55]];
    };
    const left = gfHub(from);
    const right = gfHub(to).reverse();
    // Cắt phần tử lặp quanh nút [6.55, 4.55] -> [5.72, 4.55]
    const raw = dedupePath([...left, ...right]);
    // Rút gọn đoạn quay đầu dư nếu đi thẳng từ CT1 [6.55, 3.6] ra cổng [14.1, 7.2]
    const cleaned = [];
    for (const pt of raw) {
      while (cleaned.length >= 2 && dist2(cleaned[cleaned.length - 2], pt) < 0.04) {
        cleaned.pop();
      }
      cleaned.push(pt);
    }
    return dedupePath(cleaned);
  }
  const a = eApproach(from);
  const b = eApproach(to);
  const nodes = [...E_BASE_NODES, a, b];
  const startIdx = nodes.length - 2;
  const endIdx = nodes.length - 1;
  const idxPath = dijkstraIndices(nodes.length, startIdx, endIdx, (u, v) =>
    eCorridorConnected(nodes[u], nodes[v]) ? dist2(nodes[u], nodes[v]) : Infinity
  );
  return dedupePath([from, ...idxPath.map((i) => nodes[i]), to]);
}

// ============================================================================
// 3. CAMPUS A — ĐỒ THỊ TẦNG, THANG MÁY (x≈27.6, y≈21.8) & LÕI THANG STABLE ID
// ============================================================================
// Voids không bao giờ đi xuyên:
// - Sân thông tầng lớn: X ∈ [40.75..56.25], Y ∈ [7.95..24.00]
// - Giếng trời nhỏ:     X ∈ [26.20..34.05], Y ∈ [15.65..23.55]
// - Không gian hội trường tầng trên: X ∈ [-0.90..23.35], Y ∈ [7.85..43.65]

export const CAMPUS_A_ELEVATIONS = { 0: 0.3, 1: 4.1, 2: 8.1, 3: 12.32, 4: 16.54 };

export const CAMPUS_A_CORES = {
  A_LIFT: {
    id: 'A_LIFT',
    kind: 'lift',
    // North-facing landing, not the solid west jamb of the reconstructed shaft.
    point: [27.5, 24.05],
    access: [27.5, 25.1],
    floors: [0, 1, 2, 3],
    planLabels: { 0: 'Thang máy', 1: 'Thang máy', 2: 'Thang máy', 3: 'Thang máy' },
    label: 'Thang máy (phía Bắc giếng trời nhỏ)',
  },
  A_STAIR_SOUTH: {
    id: 'A_STAIR_SOUTH',
    kind: 'stairs',
    point: [36.5, 5.8],
    accessByFloor: { 0: [36.5, 6.8], 1: [36.5, 6.8], 2: [36.5, 6.8], 3: [36.5, 6.8] },
    floors: [0, 1, 2, 3],
    planLabels: { 0: 'CT4 (Sảnh 2)', 1: 'CT4', 2: 'CT4', 3: 'CT2 (Sảnh S1)' },
    label: 'Cầu thang trung tâm mặt NĐC',
  },
  A_STAIR_NW: {
    id: 'A_STAIR_NW',
    kind: 'stairs',
    point: [28.5, 38.2],
    accessByFloor: { 0: [24.8, 37.8], 1: [24.8, 37.8], 2: [24.8, 37.8], 3: [24.8, 37.8] },
    // The provided level-2 plan places this anchor inside A.203.
    // Do not route through that room until the stair landing is surveyed.
    floors: [0, 1, 3],
    planLabels: { 0: 'CT1', 1: 'CT1', 2: 'CT1', 3: 'CT1' },
    label: 'Cầu thang CT1 (phía Bắc)',
  },
  A_STAIR_NE: {
    id: 'A_STAIR_NE',
    kind: 'stairs',
    point: [56.6, 31.0],
    accessByFloor: { 0: [57.5, 29.5], 1: [57.5, 29.5], 2: [57.5, 29.5], 3: [57.5, 29.5] },
    floors: [0, 1, 2, 3],
    planLabels: { 0: 'CT2 (Sảnh 4)', 1: 'CT2 (Sảnh S4)', 2: 'CT2 (Sảnh S2)', 3: 'CT4' },
    label: 'Cầu thang cánh Đông Bắc',
  },
};

export const CAMPUS_A_VOIDS = {
  mainCourtyard: [40.75, 7.95, 56.25, 24.0],
  smallAtrium: [26.2, 15.65, 34.05, 23.55],
  auditoriumUpper: [0.0, 7.8, 23.4, 43.7],
};

function buildCampusAFloorNodes(floor) {
  // Mạng hành lang bao quanh 2 khoảng thông tầng và nối các sảnh/lõi thang
  const nodes = {
    W_S: [24.8, 6.2],
    W_MID: [24.8, 15.0],
    W_LIFT: [24.8, 21.8],
    W_N: [24.8, 25.1],
    W_CT1: [24.8, 37.8],
    N_LIFT: [27.5,25.1],
    CW_S: [39.72, 6.8],
    CW_DOOR201: [39.72, 11.2],
    CW_N: [39.72, 25.1],
    CS_W: [35.2, 6.8],
    CS_STAIR: [36.5, 6.8],
    CS_E: [57.5, 6.8],
    CN_203: [28.4, 25.1],
    CN_114: [36.5, 25.1],
    CN_E: [57.5, 25.1],
    CE_DOOR210: [57.5, 15.5],
    CE_N: [57.5, 29.5],
  };
  const edges = [
    ['W_S', 'W_MID'],
    ['W_MID', 'W_LIFT'],
    ['W_LIFT', 'W_N'],
    ['W_N', 'W_CT1'],
    ['W_N', 'N_LIFT'],
    ['N_LIFT', 'CN_203'],
    ['CN_203', 'CN_114'],
    ['CN_114', 'CW_N'],
    ['CW_N', 'CN_E'],
    ['CW_N', 'CW_DOOR201'],
    ['CW_DOOR201', 'CW_S'],
    ['CS_W', 'CS_STAIR'],
    ['CS_STAIR', 'CW_S'],
    ['CW_S', 'CS_E'],
    ['CS_E', 'CE_DOOR210'],
    ['CE_DOOR210', 'CN_E'],
    ['CN_E', 'CE_N'],
  ];

  if (floor === 0) {
    // Tầng trệt: Cổng 59C NĐC -> Sảnh 2 -> hành lang; Cổng 17 PNT / Bãi A-P1 -> Sảnh 1 / lối PNT
    nodes.GATE_NDC = [25.5, -2.5];
    nodes.LOBBY_S2 = [25.5, 3.8];
    nodes.LOBBY_TURN = [25.5,6.8];
    nodes.GATE_PNT = [-0.8, 37.8];
    nodes.BIKE_BAY_AP1 = [2.2, 37.8];
    edges.push(
      ['GATE_NDC', 'LOBBY_S2'],
      ['LOBBY_S2', 'W_S'],
      ['LOBBY_S2', 'LOBBY_TURN'],
      ['LOBBY_TURN', 'CS_W'],
      ['GATE_PNT', 'BIKE_BAY_AP1'],
      ['BIKE_BAY_AP1', 'W_CT1']
    );
  } else if (floor === 2) {
    // Lầu 2: hành lang mặt trước nối sang A.217
    nodes.F2_FRONT_E = [24.8, 5.8];
    nodes.F2_DOOR217 = [21.8, 5.8];
    edges.push(['W_S', 'F2_FRONT_E'], ['F2_FRONT_E', 'CS_W'], ['F2_FRONT_E', 'F2_DOOR217']);
  } else if (floor === 3) {
    // Lầu 3: hành lang hiên mặt Nguyễn Đình Chiểu (Y = -1.2) nối A.302, A.303 vào Sảnh S1 (CS_W)
    // Không băng qua Hội trường!
    nodes.F3_GALLERY_E = [34.8, -1.2];
    nodes.F3_GALLERY_303 = [26.2, -1.2];
    nodes.F3_GALLERY_302 = [22.0, -1.2];
    edges.push(
      ['CS_W', 'F3_GALLERY_E'],
      ['F3_GALLERY_E', 'F3_GALLERY_303'],
      ['F3_GALLERY_303', 'F3_GALLERY_302']
    );
  }
  return { nodes, edges };
}

function attachCampusAPoint(floor, graph, key, point) {
  let bestId = null;
  let bestDist = Infinity;
  for (const [id, coord] of Object.entries(graph.nodes)) {
    const d = dist2(point, coord);
    if (d < bestDist) {
      bestDist = d;
      bestId = id;
    }
  }
  graph.nodes[key] = point;
  if (bestId) graph.edges.push([key, bestId]);
}

function aFloorPath(from, to, floor) {
  const graph = buildCampusAFloorNodes(floor);
  attachCampusAPoint(floor, graph, '__START__', from);
  attachCampusAPoint(floor, graph, '__END__', to);
  const keys = Object.keys(graph.nodes);
  const adj = new Map(keys.map((k) => [k, []]));
  for (const [u, v] of graph.edges) {
    const w = dist2(graph.nodes[u], graph.nodes[v]);
    adj.get(u).push([v, w]);
    adj.get(v).push([u, w]);
  }
  const idxPath = dijkstraIndices(keys.length, keys.indexOf('__START__'), keys.indexOf('__END__'), (i, j) => {
    const found = adj.get(keys[i])?.find(([nbr]) => nbr === keys[j]);
    return found ? found[1] : Infinity;
  });
  return dedupePath(idxPath.map((i) => graph.nodes[keys[i]]));
}

// ============================================================================
// 4. THUẬT TOÁN DIJKSTRA & SINH HƯỚNG DẪN RẼ TRÁI / PHẢI / ĐI THẲNG
// ============================================================================

function dijkstraIndices(n, startIdx, endIdx, weightFn) {
  const dist = Array(n).fill(Infinity);
  const prev = Array(n).fill(-1);
  const used = Array(n).fill(false);
  dist[startIdx] = 0;
  for (let step = 0; step < n; step++) {
    let u = -1;
    for (let i = 0; i < n; i++) {
      if (!used[i] && (u < 0 || dist[i] < dist[u])) u = i;
    }
    if (u < 0 || !Number.isFinite(dist[u]) || u === endIdx) break;
    used[u] = true;
    for (let v = 0; v < n; v++) {
      if (u === v || used[v]) continue;
      const w = weightFn(u, v);
      if (!Number.isFinite(w)) continue;
      if (dist[u] + w < dist[v]) {
        dist[v] = dist[u] + w;
        prev[v] = u;
      }
    }
  }
  if (!Number.isFinite(dist[endIdx])) return [];
  const out = [];
  for (let cur = endIdx; cur >= 0; cur = prev[cur]) {
    out.push(cur);
    if (cur === startIdx) break;
  }
  return out.reverse();
}

function turnPhrase(p0, p1, p2, yUp = true) {
  const v1x = p1[0] - p0[0];
  const v1y = p1[1] - p0[1];
  const v2x = p2[0] - p1[0];
  const v2y = p2[1] - p1[1];
  const len1 = Math.hypot(v1x, v1y);
  const len2 = Math.hypot(v2x, v2y);
  if (len1 < 0.4 || len2 < 0.4) return null;
  const cross = (v1x * v2y - v1y * v2x) / (len1 * len2);
  const dot = (v1x * v2x + v1y * v2y) / (len1 * len2);
  if (dot > 0.78) return 'Đi thẳng';
  // Trong hệ Campus A (X sang phải, Y hướng lên): cross > 0 là rẽ trái, cross < 0 là rẽ phải.
  // Trong hệ Campus E (X sang phải, Z hướng xuống): cross < 0 là rẽ trái, cross > 0 là rẽ phải.
  const left = yUp ? cross > 0 : cross < 0;
  return left ? 'Rẽ trái' : 'Rẽ phải';
}

function summarizeFloorTurn(path, scaleMeters, yUp) {
  const distM = Math.max(3, Math.round(polylineLength(path, scaleMeters)));
  for (let i = 1; i < path.length - 1; i++) {
    const turn = turnPhrase(path[i - 1], path[i], path[i + 1], yUp);
    if (turn && turn !== 'Đi thẳng') {
      return `${turn.toLowerCase()} theo hành lang (~${distM} m)`;
    }
  }
  return `đi thẳng theo hành lang (~${distM} m)`;
}

// ============================================================================
// 5. HÀM TÌM ĐƯỜNG CHUNG CHO CẢ CHIỀU ĐI (PHÒNG → XE) VÀ CHIỀU ĐẾN (XE → PHÒNG)
// ============================================================================

export function planCampusRoute({
  roomId,
  direction = 'to_room', // 'from_room' (ra điểm đón) | 'to_room' (vào phòng đích)
  transportMode = 'flex', // 'flex' | 'ebike' | 'scooter'
  accessPreference = 'auto', // 'auto' | 'lift' | 'stairs'
}) {
  const room = typeof roomId === 'string' ? roomById(roomId) : roomId;
  if (!room) return { ok: false, reason: 'Không tìm thấy phòng trong danh mục.' };
  const isFlex = transportMode === 'flex';
  const forceLift = accessPreference === 'lift' || accessPreference === 'Thang máy';
  const forceStairs = accessPreference === 'stairs' || accessPreference === 'Cầu thang';
  const preferLift = forceLift || accessPreference === 'auto';

  if (room.campus === 'E') {
    return planCampusERoute(room, direction, isFlex, preferLift && !forceStairs, forceStairs, forceLift);
  }
  return planCampusARoute(room, direction, isFlex, preferLift && !forceStairs, forceStairs, forceLift);
}

function planCampusERoute(room, direction, isFlex, wantLift, forceStairs, forceLift = false) {
  const gate = CAMPUS_E_RULES.gate;
  const outdoor = isFlex ? CAMPUS_E_RULES.outdoor.flex : CAMPUS_E_RULES.outdoor.ebike;
  const startFloor = direction === 'from_room' ? room.floor : 0;
  const endFloor = direction === 'from_room' ? 0 : room.floor;

  const liftAvailable =
    CAMPUS_E_RULES.liftStops.includes(room.floor) && CAMPUS_E_RULES.liftStops.includes(0);
  let fallbackReason = '';
  if (wantLift && !liftAvailable && room.floor !== 0) {
    fallbackReason =
      room.floor === 7
        ? 'Tầng 7 chỉ có cầu thang bộ CT1 phục vụ.'
        : `Thang máy Cơ sở E chỉ dừng tại tầng 0, 4, 5, 6 (không dừng tầng ${room.floor}); hệ thống tự chọn cầu thang bộ hợp lệ.`;
  }

  // Xét tất cả lõi hợp lệ (nếu người dùng chọn rõ Thang máy và tầng có thang máy thì ưu tiên đúng Thang máy)
  const validCoreIds = forceLift && liftAvailable ? ['LIFT'] : ['CT1'];
  if (!(forceLift && liftAvailable)) {
    if (room.floor < 7) validCoreIds.push('CT2');
    if (liftAvailable && !forceStairs) validCoreIds.push('LIFT');
  }

  const doors = room.doorsXZ || [room.doorXZ];
  let best = null;

  if (room.floor === 0) {
    const p = direction === 'from_room'
      ? eFloorPath(doors[0], gate.point, 0)
      : eFloorPath(gate.point, doors[0], 0);
    best = {
      core: null,
      door: doors[0],
      pathsByFloor: { 0: p },
      floors: [0],
    };
  } else {
    for (const coreId of validCoreIds) {
      const core = CAMPUS_E_RULES.cores[coreId];
      for (const door of doors) {
        const roomToCore = dedupePath([...eFloorPath(door, core.access, room.floor), core.point]);
        const coreToGate = dedupePath([core.point, ...eFloorPath(core.access, gate.point, 0)]);
        const walkCost =
          (polylineLength(roomToCore) + polylineLength(coreToGate)) * CAMPUS_E_TOUR_SCALE;
        const verticalPenalty =
          coreId === 'LIFT'
            ? wantLift
              ? 4
              : 18
            : forceStairs
              ? 6
              : Math.abs(room.floor) * 4.2;
        const score = walkCost + verticalPenalty;
        if (!best || score < best.score) {
          best = {
            score,
            core,
            door,
            roomToCore,
            coreToGate,
          };
        }
      }
    }
  }

  const pathsByFloor = {};
  const floors = room.floor === 0 ? [0] : direction === 'from_room' ? [room.floor, 0] : [0, room.floor];
  if (room.floor === 0) {
    pathsByFloor[0] = best.pathsByFloor[0];
  } else if (direction === 'from_room') {
    pathsByFloor[room.floor] = best.roomToCore;
    pathsByFloor[0] = best.coreToGate;
  } else {
    pathsByFloor[0] = [...best.coreToGate].reverse();
    pathsByFloor[room.floor] = [...best.roomToCore].reverse();
  }

  // Dựng chuỗi tọa độ 3D liên tục (đơn vị local x, y_height, z)
  // Lưu ý: LIFT đi thẳng đứng theo trục Y, KHÔNG zigzag như cầu thang bộ!
  const floorH = 2.4;
  const waypoints3D = [];
  if (direction === 'from_room') {
    for (const [x, z] of pathsByFloor[room.floor]) waypoints3D.push([x, room.floor * floorH, z]);
    if (best.core) {
      if (best.core.kind === 'lift') {
        waypoints3D.push([best.core.point[0], (room.floor * floorH) / 2, best.core.point[1]]);
        waypoints3D.push([best.core.point[0], 0, best.core.point[1]]);
      } else {
        for (let f = room.floor - 1; f >= 0; f--) {
          waypoints3D.push([best.core.point[0] - 0.35, (f + 0.5) * floorH, best.core.point[1] - 0.3]);
          waypoints3D.push([best.core.point[0], f * floorH, best.core.point[1]]);
        }
      }
      for (const [x, z] of pathsByFloor[0].slice(1)) waypoints3D.push([x, 0, z]);
    }
    for (const [x, z] of outdoor.localPath.slice(1)) waypoints3D.push([x, 0, z]);
  } else {
    for (const [x, z] of [...outdoor.localPath].reverse()) waypoints3D.push([x, 0, z]);
    for (const [x, z] of pathsByFloor[0].slice(1)) waypoints3D.push([x, 0, z]);
    if (best.core) {
      if (best.core.kind === 'lift') {
        waypoints3D.push([best.core.point[0], (room.floor * floorH) / 2, best.core.point[1]]);
        waypoints3D.push([best.core.point[0], room.floor * floorH, best.core.point[1]]);
      } else {
        for (let f = 1; f <= room.floor; f++) {
          waypoints3D.push([best.core.point[0] - 0.35, (f - 0.5) * floorH, best.core.point[1] - 0.3]);
          waypoints3D.push([best.core.point[0], f * floorH, best.core.point[1]]);
        }
      }
      for (const [x, z] of pathsByFloor[room.floor].slice(1)) waypoints3D.push([x, room.floor * floorH, z]);
    }
  }

  const coreName = best.core ? best.core.label : 'Sảnh trệt';
  const steps =
    direction === 'from_room'
      ? [
          `Từ ${room.door} (${room.floorLabel}), ${summarizeFloorTurn(pathsByFloor[room.floor], CAMPUS_E_TOUR_SCALE, false)} tới ${coreName}.`,
          ...(best.core
            ? [
                best.core.kind === 'lift'
                  ? `Đi ${coreName} xuống Tầng trệt (Sảnh công nghệ tương tác).`
                  : `Xuống ${coreName} theo vế thang về Tầng trệt (Sảnh công nghệ tương tác).`,
                `Từ ${coreName}, đi qua sảnh trệt ra ${gate.label} (~${Math.round(polylineLength(pathsByFloor[0], CAMPUS_E_TOUR_SCALE))} m).`,
              ]
            : [`Đi qua sảnh trệt ra ${gate.label}.`]),
          isFlex
            ? `Ra khỏi cổng 54 Nguyễn Văn Thủ, đi bộ theo vỉa hè sang ${outdoor.label} (~${outdoor.distanceM} m, đoạn nối mô phỏng).`
            : `Ra cổng 54 Nguyễn Văn Thủ tới ngay ${outdoor.label} để nhận xe đạp điện.`,
        ]
      : [
          isFlex
            ? `Từ ${outdoor.label}, đi bộ theo vỉa hè về ${gate.label} (~${outdoor.distanceM} m, đoạn nối mô phỏng).`
            : `Sau khi trả xe tại ${outdoor.label}, đi qua ${gate.label} vào Sảnh công nghệ tương tác.`,
          ...(best.core
            ? [
                `Qua sảnh trệt Cơ sở E tới ${coreName} (~${Math.round(polylineLength(pathsByFloor[0], CAMPUS_E_TOUR_SCALE))} m).`,
                best.core.kind === 'lift'
                  ? `Đi ${coreName} lên ${room.floorLabel}.`
                  : `Đi bộ theo ${coreName} lên ${room.floorLabel}.`,
              ]
            : []),
          `Tại ${room.floorLabel}, ${summarizeFloorTurn(pathsByFloor[room.floor], CAMPUS_E_TOUR_SCALE, false)} đến đúng ${room.door} (${room.purpose}).`,
        ];

  return {
    ok: true,
    campus: 'E',
    room,
    direction,
    transportMode: isFlex ? 'flex' : 'ebike',
    coreId: best.core?.id || 'WALK',
    coreLabel: coreName,
    usedLift: best.core?.kind === 'lift',
    liftAvailable,
    fallbackReason,
    gateLabel: gate.label,
    endpointLabel: outdoor.label,
    floors,
    startFloor,
    endFloor,
    pathsByFloor,
    waypoints3D,
    outdoorWalkLonLat: direction === 'from_room' ? outdoor.lonLatPath : [...outdoor.lonLatPath].reverse(),
    steps,
    provenanceNote:
      'Phòng, cửa, hành lang và quy tắc thang máy E (0,4,5,6) theo dữ liệu wayfinding TCH; đoạn vỉa hè nối 54 Nguyễn Văn Thủ ↔ 06 Phan Kế Bính là mô phỏng.',
  };
}

function planCampusARoute(room, direction, isFlex, wantLift, forceStairs, forceLift = false) {
  // FLEX đón/trả tại Trạm A (đối diện 138B NĐC) -> vào Cổng 59C Nguyễn Đình Chiểu.
  // Xe đạp điện nhận/trả tại Bãi A-P1 -> vào Cổng 17 Phạm Ngọc Thạch.
  const entryPoint = isFlex ? [25.5, -2.5] : [2.2, 37.8];
  const entryLabel = isFlex
    ? 'Cổng 59C Nguyễn Đình Chiểu (Sảnh 2)'
    : 'Cổng 17 Phạm Ngọc Thạch (Bãi A-P1)';
  const endpointLabel = isFlex
    ? `${stations.A.name} (Đối diện 138B Nguyễn Đình Chiểu)`
    : `${parking.A.name} (17 Phạm Ngọc Thạch)`;
  const outdoorLonLat = isFlex
    ? [
        campusALocalToLonLat([25.5, -2.5]),
        stations.A.lonLat,
      ]
    : [
        campusALocalToLonLat([2.2, 37.8]),
        // The street pin is approximate; do not connect it diagonally through OCB.
        campusALocalToLonLat([-0.8,37.8]),
      ];

  const candidateCoreIds = forceLift
    ? ['A_LIFT']
    : forceStairs
      ? ['A_STAIR_SOUTH', 'A_STAIR_NW', 'A_STAIR_NE']
      : ['A_LIFT', 'A_STAIR_SOUTH', 'A_STAIR_NW', 'A_STAIR_NE'];

  let best = null;
  for (const coreId of candidateCoreIds) {
    const core = CAMPUS_A_CORES[coreId];
    if (!core.floors.includes(room.floor)) continue;
    const access0 = core.accessByFloor ? core.accessByFloor[0] : core.access;
    const accessF = core.accessByFloor ? core.accessByFloor[room.floor] : core.access;
    const groundSeg = dedupePath([...aFloorPath(entryPoint, access0, 0), core.point]);
    const upperSeg = dedupePath([core.point, ...aFloorPath(accessF, room.doorXY, room.floor)]);
    const distMeters = polylineLength(groundSeg, 1) + polylineLength(upperSeg, 1);
    const verticalCost =
      core.kind === 'lift'
        ? wantLift
          ? 5
          : 28
        : forceStairs
          ? 6
          : room.floor * 8;
    const score = distMeters + verticalCost;
    if (!best || score < best.score) {
      best = { score, core, groundSeg, upperSeg };
    }
  }

  const floors = direction === 'from_room' ? [room.floor, 0] : [0, room.floor];
  const pathsByFloor = {};
  if (direction === 'from_room') {
    pathsByFloor[room.floor] = [...best.upperSeg].reverse();
    pathsByFloor[0] = [...best.groundSeg].reverse();
  } else {
    pathsByFloor[0] = best.groundSeg;
    pathsByFloor[room.floor] = best.upperSeg;
  }

  // Dựng tọa độ 3D theo hệ mét Campus A (X, Y, Z_up)
  const z0 = CAMPUS_A_ELEVATIONS[0];
  const zF = CAMPUS_A_ELEVATIONS[room.floor];
  // Build the ascending route once so the return follows exactly the same landings.
  const ascending=best.groundSeg.map(([x,y])=>[x,y,z0]);
  for(let f=1;f<=room.floor;f++) {
    const zPrev=CAMPUS_A_ELEVATIONS[f-1],zNext=CAMPUS_A_ELEVATIONS[f];
    if(best.core.id==='A_STAIR_SOUTH') {
      const mid=(zPrev+zNext)/2;
      ascending.push([35.45,5.8,zPrev],[35.45,2.95,mid],[37.65,2.95,mid],
        [37.65,5.8,zNext],[36.5,5.8,zNext]);
    } else ascending.push([best.core.point[0],best.core.point[1],zNext]);
  }
  ascending.push(...best.upperSeg.slice(1).map(([x,y])=>[x,y,zF]));
  const waypoints3D=direction==='from_room'?ascending.reverse():ascending;

  const floorCoreTag = best.core.planLabels[room.floor] || best.core.label;
  const gfCoreTag = best.core.planLabels[0] || best.core.label;
  const coreDisplay =
    best.core.kind === 'lift'
      ? 'Thang máy (phía Bắc giếng trời nhỏ)'
      : `${best.core.label} (${gfCoreTag === floorCoreTag ? floorCoreTag : direction==='from_room'?`${floorCoreTag} → ${gfCoreTag}`:`${gfCoreTag} → ${floorCoreTag}`})`;

  const steps =
    direction === 'from_room'
      ? [
          `Rời ${room.door} (${room.purpose} · ${room.floorLabel}), ${summarizeFloorTurn(pathsByFloor[room.floor], 1, true)} tới ${coreDisplay}.`,
          best.core.kind === 'lift'
            ? `Đi thang máy từ ${room.floorLabel} (+${zF.toFixed(2)} m) xuống Tầng trệt (+0.30 m).`
            : `Theo cầu thang bộ xuống Tầng trệt (+0.30 m).`,
          `Tại Tầng trệt, ${summarizeFloorTurn(pathsByFloor[0], 1, true)} ra ${entryLabel}.`,
          isFlex
            ? `Từ cổng 59C Nguyễn Đình Chiểu, đi bộ sang ${endpointLabel} (~45 m).`
            : `Nhận xe đạp điện tại ${endpointLabel}.`,
        ]
      : [
          isFlex
            ? `Xuống xe tại ${endpointLabel}, đi bộ dọc vỉa hè vào ${entryLabel} (~45 m).`
            : `Trả xe đúng tại ${endpointLabel}, theo lối đi bộ hiên Phạm Ngọc Thạch vào khu trệt Cơ sở A.`,
          `Qua sảnh Tầng trệt (+0.30 m), ${summarizeFloorTurn(pathsByFloor[0], 1, true)} tới ${coreDisplay}.`,
          best.core.kind === 'lift'
            ? `Đi thang máy lên ${room.floorLabel} (+${zF.toFixed(2)} m).`
            : `Theo cầu thang bộ lên ${room.floorLabel} (+${zF.toFixed(2)} m).`,
          `Ra sảnh ${room.floorLabel}, ${summarizeFloorTurn(pathsByFloor[room.floor], 1, true)} vòng theo hành lang sân thông tầng tới đúng ${room.door} (${room.purpose}).`,
        ];

  return {
    ok: true,
    campus: 'A',
    room,
    direction,
    transportMode: isFlex ? 'flex' : 'ebike',
    coreId: best.core.id,
    coreLabel: coreDisplay,
    usedLift: best.core.kind === 'lift',
    liftAvailable: true,
    entranceHasSteps:isFlex,
    accessibilityNote:isFlex?'Cổng 59C có bậc. Lối 17 Phạm Ngọc Thạch có dốc; chưa xác minh toàn tuyến không bậc.':'Lối 17 Phạm Ngọc Thạch có dốc; chưa xác minh toàn tuyến không bậc.',
    fallbackReason: '',
    gateLabel: entryLabel,
    endpointLabel,
    floors,
    startFloor: direction === 'from_room' ? room.floor : 0,
    endFloor: direction === 'from_room' ? 0 : room.floor,
    pathsByFloor,
    waypoints3D,
    outdoorWalkLonLat: direction === 'from_room' ? outdoorLonLat : [...outdoorLonLat].reverse(),
    steps,
    provenanceNote: `Mặt bằng & cửa phòng đối chiếu ${room.sourcePng} và mô hình Campus A V3 (1:1 m); đồ thị hành lang giữ nguyên hai khoảng thông tầng, chưa có định vị trong nhà.`,
  };
}

export function campusRoomsSummary(campus) {
  return roomsForCampus(campus);
}
