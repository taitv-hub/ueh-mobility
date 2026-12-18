// Dựng cảnh 3D cho cả chặng đi bộ trong tòa (Cơ sở E & Cơ sở A, có cắt tầng, lõi thang, sân thông tầng,
// vỉa hè & xe minh họa ngoài phố) và chặng xe chạy ngoài phố (Xe FLEX & Xe đạp điện).
// Hoạt động trên cả trình duyệt có WebGL lẫn fallback Canvas 2D phối cảnh Three.js, tự hủy animation khi đổi màn hình.

import {
  CAMPUS_A_CORES,
  CAMPUS_A_ELEVATIONS,
  CAMPUS_A_VOIDS,
  CAMPUS_E_RULES,
  planCampusRoute,
} from './campus-nav.js?v=20261217-campus-link';
import { roomsForCampus } from './data.js';
import { mountWebGLScene } from './scene-webgl.js?v=20261217-campus-link';

const v = (x, y, z) => new THREE.Vector3(x, y, z);

export function indoorWorld(room, mode = 'flex', direction = 'from_room', access = 'auto') {
  const nav = planCampusRoute({
    roomId: room,
    direction,
    transportMode: mode,
    accessPreference: access === 'Cầu thang' ? 'stairs' : access === 'Thang máy' ? 'lift' : 'auto',
  });

  if (room.campus === 'A') {
    return buildCampusAWorld(room, nav, mode, direction);
  }
  return buildCampusEWorld(room, nav, mode, direction);
}

function buildCampusEWorld(room, nav, mode, direction) {
  const points = nav.waypoints3D.map(([x, y, z]) => v(x, y, z));
  const boxes = [];
  const box = (...args) => boxes.push(args);
  const floorH = 2.4;

  for (const f of [0, room.floor]) {
    const y = f * floorH;
    box(5.4, y - 0.12, 3.8, 11.2, 0.16, 8.0, '#c6dad1');
    const fBoxes = CAMPUS_E_RULES.floorBoxesByFloor(f);
    for (const rb of fBoxes) {
      const [x1, z1, x2, z2] = rb.box;
      const isTarget = rb.id === room.id;
      box(
        (x1 + x2) / 2,
        y,
        (z1 + z2) / 2,
        x2 - x1 - 0.08,
        isTarget ? 0.62 : 0.36,
        z2 - z1 - 0.08,
        isTarget ? '#df7f4e' : '#9bb4ad'
      );
      // Đánh dấu cửa phòng
      const selectedPath=nav.pathsByFloor[f];
      const door=isTarget&&selectedPath?(direction==='from_room'?selectedPath[0]:selectedPath.at(-1)):rb.door;
      box(door[0], y + 0.02, door[1], 0.34, 0.72, 0.16, isTarget ? '#165f4a' : '#4a7a6c');
    }
  }
  for (let f = 0; f <= room.floor; f++) {
    box(6.55, f * floorH - 0.08, 3.6, 1.35, 0.18, 1.35, '#72948b'); // CT1
    if (f < 7) box(1.5, f * floorH - 0.08, 1.4, 1.25, 0.16, 1.1, '#849f96'); // CT2
    if ([0, 4, 5, 6].includes(f)) box(6.5, f * floorH, 5.25, 0.85, 0.9, 0.85, '#7a74b8'); // Thang máy
  }
  // Cổng 54 Nguyễn Văn Thủ + vỉa hè + lòng đường + cây xanh + khối nhà lân cận
  box(14.1, 0, 6.65, 0.22, 1.4, 0.22, '#2e5c4d');
  box(14.1, 0, 7.75, 0.22, 1.4, 0.22, '#2e5c4d');
  box(14.1, 1.4, 7.2, 0.24, 0.2, 1.4, '#2e5c4d');
  box(14.8, -0.1, 6.5, 1.4, 0.12, 14.0, '#d8ddd6'); // Vỉa hè NVT
  box(16.6, -0.14, 6.5, 2.4, 0.1, 14.0, '#7d8a86'); // Đường Nguyễn Văn Thủ
  for (const tz of [1.5, 4.5, 9.2, 11.8]) {
    box(14.6, 0, tz, 0.18, 0.9, 0.18, '#6c4d38');
    box(14.6, 0.9, tz, 0.85, 0.85, 0.85, '#4d7c5b');
  }
  box(20.2, 0, 4.0, 2.8, 3.2, 4.2, '#b9c4be');
  box(20.2, 0, 9.5, 2.8, 2.6, 3.8, '#c5cec8');

  const isFlex = mode === 'flex';
  const labels =
    direction === 'from_room'
      ? [room.id, nav.coreLabel, 'Sảnh trệt E', 'Cổng 54 Nguyễn Văn Thủ', isFlex ? 'Trạm FLEX E (06 PKB)' : 'Bãi xe đạp điện E-P1']
      : [isFlex ? 'Trạm FLEX E (06 PKB)' : 'Bãi xe đạp điện E-P1', 'Cổng 54 Nguyễn Văn Thủ', 'Sảnh trệt E', nav.coreLabel, room.door];

  const nearest=target=>points.reduce((best,p,i)=>p.distanceTo(target)<points[best].distanceTo(target)?i:best,0);
  const core=CAMPUS_E_RULES.cores[nav.coreId];
  const anchors=[0,core?nearest(v(core.point[0],room.floor*floorH,core.point[1])):0,
    nearest(v(9.1,0,4.55)),nearest(v(14.1,0,7.2)),points.length-1];
  const indices=direction==='from_room'?anchors:[0,anchors[3],anchors[2],anchors[1],points.length-1];

  return {
    points,
    boxes,
    labels,
    indices,
    kind: 'walk',
    campus: 'E',
    room,
    nav,
    ambientCars: [
      { x: 16.2, zMin: 0.5, zMax: 12.5, speed: 2.2, dir: 1, color: '#d97742' },
      { x: 17.1, zMin: 0.5, zMax: 12.5, speed: 1.9, dir: -1, color: '#476b7c' },
    ],
  };
}

function buildCampusAWorld(room, nav, mode, direction) {
  // Đổi sang tỉ lệ hiển thị gọn trong khung camera (1 đơn vị = 3.2 m, giữ đúng tỷ lệ 1:1 theo 3 trục, Y_plan -> -Z_3d)
  const S = 1 / 3.2;
  const to3 = ([x, y, z]) => v((x - 35) * S, z * S, (20 - y) * S);
  const points = nav.waypoints3D.map(to3);
  const boxes = [];
  const addA = (x1, y1, x2, y2, zBase, h, color) => {
    const cx = ((x1 + x2) / 2 - 35) * S;
    const cz = (20 - (y1 + y2) / 2) * S;
    boxes.push([cx, zBase * S, cz, Math.abs(x2 - x1) * S, h * S, Math.abs(y2 - y1) * S, color]);
  };

  // Vẽ sàn tầng trệt và tầng đích, CHỪA RỖNG 2 KHOẢNG THÔNG TẦNG (không lấp sân thông tầng!)
  const [mcX1, mcY1, mcX2, mcY2] = CAMPUS_A_VOIDS.mainCourtyard;
  for (const f of [0, room.floor]) {
    const z = CAMPUS_A_ELEVATIONS[f];
    // 4 dải sàn bao quanh sân thông tầng lớn [40.75..56.25, 7.95..24.0]
    addA(0, -2.2, 40.75, 41.0, z - 0.25, 0.25, '#cbd8cf'); // Khối Tây & Trung tâm
    addA(56.25, 0, 71.5, 41.0, z - 0.25, 0.25, '#cbd8cf'); // Cánh Đông
    addA(40.75, 0, 56.25, 7.95, z - 0.25, 0.25, '#cbd8cf'); // Hành lang Nam sân
    addA(40.75, 24.0, 56.25, 41.0, z - 0.25, 0.25, '#cbd8cf'); // Hành lang Bắc sân

    for (const r of roomsForCampus('A').filter((item) => item.floor === f)) {
      const [x1, y1, x2, y2] = r.box;
      const isTarget = r.id === room.id;
      addA(x1 + 0.15, y1 + 0.15, x2 - 0.15, y2 - 0.15, z, isTarget ? 1.8 : 1.0, isTarget ? '#df7f4e' : '#9ab3aa');
      addA(r.doorXY[0] - 0.45, r.doorXY[1] - 0.45, r.doorXY[0] + 0.45, r.doorXY[1] + 0.45, z, 2.1, isTarget ? '#165f4a' : '#3d6e5d');
    }
  }

  // Lõi Thang máy & Cầu thang
  for (const core of Object.values(CAMPUS_A_CORES)) {
    const [cx, cy] = core.point;
    addA(cx - 1.2, cy - 1.2, cx + 1.2, cy + 1.2, 0.3, CAMPUS_A_ELEVATIONS[room.floor] + 1.2, core.kind === 'lift' ? '#7b74bc' : '#73958c');
  }

  // Cổng 59C Nguyễn Đình Chiểu (mảng đỏ đặc trưng) + Đường Nguyễn Đình Chiểu & Phạm Ngọc Thạch + Cây xanh
  addA(20.5, -2.8, 23.2, -2.3, 0, 3.2, '#c22535');
  addA(28.0, -2.8, 30.5, -2.3, 0, 3.2, '#c22535');
  addA(-8.0, -10.5, 76.0, -4.5, -0.4, 0.2, '#808d89'); // Đường Nguyễn Đình Chiểu
  addA(-9.5, -10.5, -3.2, 46.0, -0.4, 0.2, '#86928e'); // Đường Phạm Ngọc Thạch
  for (const tx of [6, 16, 36, 50, 64]) {
    addA(tx - 0.3, -3.8, tx + 0.3, -3.2, -0.2, 1.8, '#6a4b36');
    addA(tx - 1.3, -4.6, tx + 1.3, -2.4, 1.6, 2.0, '#4c7b59');
  }

  const isFlex = mode === 'flex';
  const entryName = isFlex ? 'Cổng 59C NĐC' : 'Bãi A-P1 · 3 Công trường Quốc Tế';
  const labels =
    direction === 'to_room'
      ? [entryName, 'Sảnh trệt A', nav.coreLabel, `Hành lang ${room.floorLabel}`, room.door]
      : [room.door, `Hành lang ${room.floorLabel}`, nav.coreLabel, 'Sảnh trệt A', entryName];

  const stepIdx = Math.max(1, Math.floor((points.length - 1) / (labels.length - 1)));
  const indices = labels.map((_, k) => (k === labels.length - 1 ? points.length - 1 : Math.min(points.length - 1, k * stepIdx)));

  return {
    points,
    boxes,
    labels,
    indices,
    kind: 'walk',
    campus: 'A',
    room,
    nav,
    ambientCars: [
      { axis: 'x', zFixed: (20 - -7.2) * S, min: (-4 - 35) * S, max: (72 - 35) * S, speed: 2.8, dir: 1, color: '#176c56' },
      { axis: 'x', zFixed: (20 - -9.0) * S, min: (-4 - 35) * S, max: (72 - 35) * S, speed: 2.3, dir: -1, color: '#d87b48' },
    ],
  };
}

export function roadWorld(mode, sample, first, last) {
  const coords = sample.geometry.coordinates;
  const [lon, lat] = coords[0];
  const points = coords.map(([x, y]) => v((x - lon) * 109300, 0, (lat - y) * 111200));

  // Dựng bối cảnh phố 3D: các khối nhà, cây xanh hai bên tuyến để không chỉ là 1 vạch trơ
  const boxes = [];
  const step = Math.max(2, Math.floor(points.length / 14));
  for (let i = 1; i < points.length - 1; i += step) {
    const p = points[i];
    const prev = points[i - 1];
    const dir = p.clone().sub(prev);
    if (dir.length() < 1) continue;
    dir.normalize();
    const nx = -dir.z;
    const nz = dir.x;
    for (const side of [-1, 1]) {
      const treeX = p.x + nx * side * 11;
      const treeZ = p.z + nz * side * 11;
      boxes.push([treeX, 0, treeZ, 0.7, 2.4, 0.7, '#6b4c37']);
      boxes.push([treeX, 2.4, treeZ, 3.2, 2.8, 3.2, '#4e7d5c']);
      const bldgX = p.x + nx * side * 22;
      const bldgZ = p.z + nz * side * 22;
      const h = 8 + ((i * 7 + (side > 0 ? 3 : 1)) % 11);
      boxes.push([bldgX, 0, bldgZ, 11, h, 11, side > 0 ? '#cdd7d0' : '#c2cec7']);
    }
  }

  return {
    points,
    boxes,
    labels: [first, last],
    indices: [0, points.length - 1],
    kind: mode === 'flex' ? 'flex' : 'ebike',
    coords,
  };
}

export function playScene(host, world, onFinish = () => {}, onPosition) {
  if (!host) return () => {};
  // Visible frames reserve space and show a real-model preview before creating a GPU context.
  if (!host.querySelector('details')) return lazyScene(host, world, onFinish, onPosition);
  const details = host.querySelector('details');
  if (!details) return playSceneNow(host, world, onFinish, onPosition);
  const startButton = host.querySelector('[data-play]');
  const startLabel = startButton?.textContent;
  let release = null;
  const sync = () => {
    if (details.open && !release) {
      if (startButton) startButton.textContent = startLabel;
      release = playSceneNow(host, world, onFinish, onPosition);
    } else if (!details.open && release) {
      release();
      release = null;
    }
  };
  details.addEventListener('toggle', sync);
  sync();
  return () => {
    details.removeEventListener('toggle', sync);
    release?.();
  };
}

function lazyScene(host, world, onFinish, onPosition) {
  let release = null;
  let visible = !('IntersectionObserver' in window);
  let mode = host.closest('[data-scene-view]')?.dataset.sceneView || '3d';
  let disposed = false;
  const preview = host.querySelector('[data-scene-preview], .scene-preview');
  const sync = () => {
    if (disposed) return;
    const enabled = mode === '3d' && visible;
    if (enabled && !release) {
      host.dataset.sceneReady = 'false';
      release = playSceneNow(host, world, onFinish, onPosition);
    }
    if (mode === '2d' && release) { release(); release = null; }
    host.dataset.sceneMode = mode;
    host.querySelector('.canvas-stage canvas')?.toggleAttribute('hidden', mode === '2d');
    if (preview) preview.hidden = mode === '3d' && host.dataset.sceneReady === 'true';
  };
  const ready = new MutationObserver(() => {
    if (preview) preview.hidden = mode === '3d' && host.dataset.sceneReady === 'true';
  });
  ready.observe(host, {attributes:true, attributeFilter:['data-scene-ready']});
  const buttons = [...host.querySelectorAll('[data-scene-mode]')];
  const onMode = event => { mode = event.currentTarget.dataset.sceneMode; sync(); };
  const onExternalMode = event => { mode = event.detail === '2d' ? '2d' : '3d'; sync(); };
  buttons.forEach(button => button.addEventListener('click', onMode));
  host.addEventListener('scene-mode', onExternalMode);
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    visible = entries[0]?.isIntersecting ?? false;
    sync();
  }, {rootMargin:'0px', threshold:0.05}) : null;
  observer?.observe(host);
  sync();
  return () => { disposed = true; observer?.disconnect(); ready.disconnect(); release?.(); host.removeEventListener('scene-mode',onExternalMode); buttons.forEach(button => button.removeEventListener('click',onMode)); };
}

function playSceneNow(host, world, onFinish, onPosition) {
  // Ưu tiên WebGL 3D thực (load mesh Campus A V3 + bối cảnh M01 / Campus E DAE + OrbitControls);
  // tự động fallback sang Canvas 2D phối cảnh nếu thiếu WebGL.
  const webglRelease = mountWebGLScene(host, world, onFinish, onPosition);
  if (webglRelease) return webglRelease;

  const canvas = host.querySelector('canvas');
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  const button = host.querySelector('[data-play]');
  const seek = host.querySelector('[data-seek]');
  const caption = host.querySelector('output');
  const { points, boxes, indices, labels, kind } = world;
  const walking = kind === 'walk';

  const distances = [0];
  points.slice(1).forEach((p, i) => distances.push(distances[i] + p.distanceTo(points[i])));
  const total = Math.max(0.01, distances[distances.length - 1]);
  const duration = walking ? 14500 : 16500;
  let progress = 0;
  let running = false;
  let last = 0;
  let frame = 0;
  let finished = false;
  let camAngleOffset = 0;
  let camViewMode = 'follow'; // 'follow' | 'overview'

  // Bổ sung nút đổi góc nhìn Ngay trên khung 3D (Theo bước / Toàn cảnh / Xoay góc)
  let viewBar = host.querySelector('.scene-view-bar');
  if (!viewBar) {
    viewBar = document.createElement('div');
    viewBar.className = 'scene-view-bar';
    viewBar.innerHTML = `
      <button type="button" data-cam="follow" class="is-active">Theo chân</button>
      <button type="button" data-cam="overview">Toàn cảnh</button>
      <button type="button" data-cam="rotate">↻ Xoay góc</button>`;
    canvas.parentElement.insertBefore(viewBar, canvas);
  }
  viewBar.querySelectorAll('[data-cam]').forEach((btn) => {
    btn.onclick = (ev) => {
      ev.preventDefault();
      const modeCmd = btn.dataset.cam;
      if (modeCmd === 'rotate') {
        camAngleOffset += Math.PI / 3;
      } else {
        camViewMode = modeCmd;
        viewBar.querySelectorAll('[data-cam]').forEach((b) => b.classList.toggle('is-active', b.dataset.cam === camViewMode));
      }
      draw(performance.now());
    };
  });

  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 5000);

  function draw(nowMs = 0) {
    const width = canvas.clientWidth || 360;
    const height = canvas.clientHeight || 265;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const distance = total * progress;
    let i = 1;
    while (i < points.length - 1 && distances[i] < distance) i++;
    const portion = (distance - distances[i - 1]) / (distances[i] - distances[i - 1] || 1);
    const pos = points[i - 1].clone().lerp(points[i], portion);
    const direction = points[i].clone().sub(points[i - 1]);

    camera.aspect = width / height;
    const zoom = walking ? Math.max(1, 1.45 / camera.aspect) : 1;
    const baseDist = camViewMode === 'overview' ? (walking ? 21 : 190) : walking ? 11.5 * zoom : 115;
    const baseHeight = camViewMode === 'overview' ? (walking ? 17 : 155) : walking ? 8.2 * zoom : 82;
    const theta = (walking ? 0.58 : 0.42) + camAngleOffset;
    camera.position.set(
      pos.x + Math.sin(theta) * baseDist,
      pos.y + baseHeight,
      pos.z + Math.cos(theta) * baseDist
    );
    camera.lookAt(pos);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const project = (p) => {
      const q = p.clone().project(camera);
      return [(q.x + 1) * (width / 2), (1 - q.y) * (height / 2), q.z];
    };

    ctx.fillStyle = '#eef3ec';
    ctx.fillRect(0, 0, width, height);

    function stroke(path, color, weight) {
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let j = 1; j < path.length; j++) {
        const a = project(path[j - 1]);
        const b = project(path[j]);
        if (a[2] >= 1 || b[2] >= 1 || a[2] < -1 || b[2] < -1) continue;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
    }

    function cuboid([x, y, z, w, h, d, color], angle = 0) {
      const corners = [];
      for (const dy of [0, h]) {
        for (const dz of [-d / 2, d / 2]) {
          for (const dx of [-w / 2, w / 2]) {
            corners.push(
              v(
                x + dx * Math.cos(angle) + dz * Math.sin(angle),
                y + dy,
                z - dx * Math.sin(angle) + dz * Math.cos(angle)
              )
            );
          }
        }
      }
      const faces = [
        [0, 1, 5, 4],
        [2, 3, 7, 6],
        [0, 2, 6, 4],
        [1, 3, 7, 5],
        [4, 5, 7, 6],
      ].map((ids, n) => ({ q: ids.map((k) => project(corners[k])), shade: [0.74, 0.84, 0.68, 0.8, 1][n] }));
      faces.sort((a, b) => b.q.reduce((s, p) => s + p[2], 0) - a.q.reduce((s, p) => s + p[2], 0));
      for (const { q, shade } of faces) {
        if (q.some((p) => p[2] > 1 || p[2] < -1)) continue;
        ctx.fillStyle = new THREE.Color(color).multiplyScalar(shade).getStyle();
        ctx.beginPath();
        q.forEach(([a, b], k) => (k ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
        ctx.closePath();
        ctx.fill();
      }
    }

    // Cắt tầng thông minh khi đang ở tầng dưới (ẩn sàn/khối cao hơn mặt nhân vật để nhìn rõ hành lang & cửa)
    const cutY = camViewMode === 'overview' ? Infinity : pos.y + 0.85;
    const visible = boxes.filter((b) => b[1] <= cutY);

    // Thêm xe minh họa chạy trên đường xung quanh tòa nhà
    const tSec = (nowMs || 0) / 1000;
    const dynamicBoxes = [...visible];
    for (const car of world.ambientCars || []) {
      if (car.axis === 'x') {
        const span = car.max - car.min;
        const offset = ((tSec * car.speed) % span + span) % span;
        const cx = car.dir > 0 ? car.min + offset : car.max - offset;
        dynamicBoxes.push([cx, 0, car.zFixed, 1.2, 0.45, 0.62, car.color]);
      } else {
        const span = car.zMax - car.zMin;
        const offset = ((tSec * car.speed) % span + span) % span;
        const cz = car.dir > 0 ? car.zMin + offset : car.zMax - offset;
        dynamicBoxes.push([car.x, 0, cz, 0.65, 0.42, 1.3, car.color]);
      }
    }

    dynamicBoxes.sort(
      (a, b) =>
        camera.position.distanceToSquared(v(b[0], b[1], b[2])) -
        camera.position.distanceToSquared(v(a[0], a[1], a[2]))
    );
    dynamicBoxes.forEach((b) => cuboid(b));

    if (!walking) {
      stroke(points, '#cbd5ce', 20); // Vỉa hè
      stroke(points, '#8d9c95', 14); // Mặt đường nhựa
    }
    stroke(points, '#1f7a5e', walking ? 3.5 : 5);

    // Mũi tên chỉ hướng trên tuyến đi bộ / đường phố
    for (let j = 1; j < points.length; j++) {
      const mid = points[j - 1].clone().lerp(points[j], 0.55);
      const pm = project(mid);
      if (pm[2] < 1 && pm[2] > -1) {
        ctx.fillStyle = '#ff9248';
        ctx.beginPath();
        ctx.arc(pm[0], pm[1], walking ? 3 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const [x, y, z] = pos.toArray();
    const angle = Math.atan2(direction.x, direction.z);
    if (walking) {
      const swing = Math.sin(distance * 12) * 0.12;
      for (const side of [-1, 1]) {
        const dx = side * 0.1;
        const dz = side * swing;
        cuboid(
          [
            x + dx * Math.cos(angle) + dz * Math.sin(angle),
            y,
            z - dx * Math.sin(angle) + dz * Math.cos(angle),
            0.13,
            0.32,
            0.16,
            '#243b44',
          ],
          angle
        );
      }
      cuboid([x, y + 0.3, z, 0.36, 0.42, 0.23, '#0b7862'], angle);
      cuboid([x, y + 0.74, z, 0.24, 0.24, 0.23, '#cf9769'], angle);
    } else {
      const isBus = kind === 'flex';
      const part = (offset, base, w, h, d, c) =>
        cuboid([x + offset * Math.sin(angle), base, z + offset * Math.cos(angle), w, h, d, c], angle);
      if (isBus) {
        part(0, 0.3, 4.0, 3.4, 10.8, '#0c7561');
        part(0, 1.95, 4.1, 1.5, 8.8, '#9dcad2');
        part(0, 3.55, 4.12, 0.42, 10.6, '#f0cf8e');
      } else {
        // Mô hình 3D XE ĐẠP ĐIỆN (2 bánh mảnh, khung sườn nghiêng, yên, ghi-đông, pin khung)
        part(-1.85, 0, 0.36, 1.55, 1.55, '#1f312e'); // Bánh sau
        part(1.85, 0, 0.36, 1.55, 1.55, '#1f312e');  // Bánh trước
        part(0, 0.85, 0.45, 0.55, 2.8, '#208064');   // Khung sườn & pin điện xanh UEH
        part(-0.85, 1.45, 0.65, 0.24, 0.85, '#2b3a37'); // Yên xe đạp
        part(1.55, 1.35, 0.28, 1.15, 0.28, '#4a625c');  // Cổ lái
        part(1.55, 2.45, 1.95, 0.22, 0.26, '#2b3a37');  // Ghi-đông ngang
      }
      if (world.coords?.[i - 1] && world.coords?.[i]) {
        const ca = world.coords[i - 1];
        const cb = world.coords[i];
        onPosition?.([ca[1] + (cb[1] - ca[1]) * portion, ca[0] + (cb[0] - ca[0]) * portion]);
      }
    }

    let current = 0;
    for (let k = 1; k < indices.length; k++) {
      if (distance + 0.001 >= distances[indices[k]]) current = k;
    }
    const next = Math.min(current + 1, labels.length - 1);
    if (caption) {
      caption.textContent = current === next ? labels[current] : `${labels[current]} → ${labels[next]}`;
    }

    const [px, py] = project(pos);
    ctx.font = 'bold 13px system-ui';
    const tag = walking ? labels[current] : kind === 'flex' ? 'Xe FLEX (Mô phỏng)' : 'Xe đạp điện';
    const tagWidth = ctx.measureText(tag).width + 16;
    ctx.fillStyle = '#153c33';
    ctx.fillRect(px - tagWidth / 2, py - 46, tagWidth, 22);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(tag, px, py - 31);
    ctx.textAlign = 'left';
    if (seek) seek.value = String(Math.round(progress * 1000));
  }

  function complete() {
    if (finished) return;
    finished = true;
    running = false;
    if (button) button.textContent = 'Chạy lại';
    onFinish();
  }

  function tick(now) {
    if (!host.isConnected) return;
    if (running) {
      progress = Math.min(1, progress + (last ? Math.min(now - last, 100) : 0) / duration);
      last = now;
      draw(now);
      if (progress >= 1) {
        complete();
        return;
      }
      frame = requestAnimationFrame(tick);
    }
  }

  if (button) {
    button.onclick = () => {
      if (progress >= 1) {
        progress = 0;
        finished = false;
      }
      running = !running;
      last = 0;
      button.textContent = running ? 'Tạm dừng' : 'Tiếp tục';
      cancelAnimationFrame(frame);
      if (running) frame = requestAnimationFrame(tick);
    };
  }
  if (seek) {
    seek.oninput = () => {
      progress = Number(seek.value) / 1000;
      draw(performance.now());
    };
    seek.onchange = () => {
      if (progress >= 1) complete();
    };
  }

  const observer = new ResizeObserver(() => draw(performance.now()));
  observer.observe(canvas);
  draw(performance.now());
  host.dataset.sceneReady = 'true';

  return () => {
    running = false;
    cancelAnimationFrame(frame);
    observer.disconnect();
  };
}
