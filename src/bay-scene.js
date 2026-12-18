// Standalone 3D dock & parked e-bike renderer fed exclusively by canonical bay snapshots.
// Does not import Codex bike-bay inventory/coordinate modules or invent fleet counts.

function makeSlotBike(THREE, state, trackGeo, trackMat, wheelGeo, barGeo, postGeo) {
  const bike = new THREE.Group();
  const isCharging = state === 'charging';
  const isFault = state === 'fault';
  const isOccupiedGeneric = state === 'occupied';
  const bodyColor = isFault ? 0x6c7a7e : isOccupiedGeneric ? 0x4c6970 : isCharging ? 0x0b6c75 : 0x0f6772;
  const accentColor = isFault ? 0xb43b2a : isCharging ? 0xe09624 : isOccupiedGeneric ? 0x73888e : 0xf26f33;

  const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d2528, roughness: 0.85 }));
  const frameMat = trackMat(new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.45 }));
  const accentMat = trackMat(new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.45 }));
  const darkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x263235, roughness: 0.7 }));

  for (const wz of [-0.46, 0.46]) {
    const wheel = new THREE.Mesh(wheelGeo, tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0, 0.28, wz);
    bike.add(wheel);
  }

  // Step-through spine, seat tube, and fork
  const downtube = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.08, 0.74)), frameMat);
  downtube.position.set(0, 0.48, 0.06);
  downtube.rotation.x = -0.45;
  const seatTube = new THREE.Mesh(postGeo, frameMat);
  seatTube.position.set(0, 0.54, -0.22);
  seatTube.rotation.x = 0.22;
  const fork = new THREE.Mesh(postGeo, frameMat);
  fork.position.set(0, 0.62, 0.34);
  fork.rotation.x = -0.24;

  // Frame battery & saddle
  const battery = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.09, 0.10, 0.32)), accentMat);
  battery.position.set(0, 0.52, 0.10);
  battery.rotation.x = -0.45;
  const saddle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.05, 0.20)), darkMat);
  saddle.position.set(0, 0.80, -0.28);

  // Swept handlebars + mini phone dock accent
  const bar = new THREE.Mesh(barGeo, darkMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.90, 0.26);
  const cradle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.11, 0.03)), darkMat);
  cradle.position.set(0, 0.93, 0.25);
  cradle.rotation.x = -0.6;

  bike.add(downtube, seatTube, fork, battery, saddle, bar, cradle);

  if (isFault) {
    const marker = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.08, 0)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xc24934 }))
    );
    marker.position.set(0, 1.12, 0);
    bike.add(marker);
  }
  return bike;
}

export function addBikeBay(THREE, group, snapshot, options = {}) {
  const {
    toWorld,
    heading,
    trackGeo = (g) => g,
    trackMat = (m) => m,
  } = options;

  if (!THREE || !group || !snapshot || !Array.isArray(snapshot.slots) || typeof toWorld !== 'function') {
    return { group: null, slotCount: 0, occupiedCount: 0, freeCount: 0, unknownCount: 0, dispose() {} };
  }

  const bayGroup = new THREE.Group();
  bayGroup.name = `BikeBay_${snapshot.id || snapshot.campus || 'bay'}`;

  const localGeos = [];
  const localMats = [];
  const useGeo = (g) => {
    localGeos.push(g);
    return trackGeo(g);
  };
  const useMat = (m) => {
    localMats.push(m);
    return trackMat(m);
  };

  const padGeo = useGeo(new THREE.BoxGeometry(0.62, 0.028, 1.48));
  const rimGeo = useGeo(new THREE.BoxGeometry(0.54, 0.032, 1.38));
  const rackPostGeo = useGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.42, 8));
  const rackTopGeo = useGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.34, 8));
  const wheelGeo = useGeo(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 14));
  const barGeo = useGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.46, 8));
  const postGeo = useGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 8));

  const rackMat = useMat(new THREE.MeshStandardMaterial({ color: 0xb0c2c5, roughness: 0.45, metalness: 0.5 }));
  const padMatOpts = { roughness: 0.86, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 };
  const freePadMat = useMat(new THREE.MeshStandardMaterial({ color: 0xdcf0eb, ...padMatOpts }));
  const busyPadMat = useMat(new THREE.MeshStandardMaterial({ color: 0xe6ecec, ...padMatOpts }));
  const unknownPadMat = useMat(new THREE.MeshStandardMaterial({ color: 0xdfe5e6, ...padMatOpts }));

  const borderOpts = { roughness: 0.68, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 };
  const freeBorderMat = useMat(new THREE.MeshStandardMaterial({ color: 0x0b7b82, ...borderOpts }));
  const occupiedBorderMat = useMat(new THREE.MeshStandardMaterial({ color: 0x62777d, ...borderOpts }));
  const chargeGlowMat = useMat(new THREE.MeshStandardMaterial({ color: 0xe09624, ...borderOpts }));
  const faultBorderMat = useMat(new THREE.MeshStandardMaterial({ color: 0xc24934, ...borderOpts }));
  const unknownBorderMat = useMat(new THREE.MeshStandardMaterial({ color: 0x95a5a8, ...borderOpts }));

  // Preserve ground height through toWorld slightly above yard/courtyard surface so marks never bury
  const worldPositions = snapshot.slots.map((s) => toWorld(s.local, 0.015));
  let fallbackYaw = Number.isFinite(heading) ? heading : 0;
  if (!Number.isFinite(heading) && worldPositions.length >= 2) {
    const dx = worldPositions[1].x - worldPositions[0].x;
    const dz = worldPositions[1].z - worldPositions[0].z;
    if (Math.hypot(dx, dz) > 0.01) {
      // Face bikes perpendicular to row axis so entry/exit points clear walkways
      fallbackYaw = Math.atan2(dx, dz) + Math.PI / 2;
    }
  }

  let occupiedCount = 0;
  let freeCount = 0;
  let unknownCount = 0;

  snapshot.slots.forEach((slot, idx) => {
    const pos = worldPositions[idx];
    const slotGroup = new THREE.Group();
    slotGroup.name = `BikeSlot_${slot.id || idx + 1}`;
    slotGroup.position.copy(pos);
    slotGroup.rotation.y = Number.isFinite(slot.heading) ? slot.heading : fallbackYaw;

    const isUnknown = slot.state === 'unknown' || slot.occupied === null;
    const state = isUnknown ? 'unknown' : slot.state || (slot.occupied ? 'occupied' : 'empty');
    const isOccupied = !isUnknown && Boolean(slot.occupied) && state !== 'empty';

    if (isUnknown) unknownCount += 1;
    else if (isOccupied) occupiedCount += 1;
    else freeCount += 1;

    const borderMat =
      state === 'unknown'
        ? unknownBorderMat
        : state === 'fault'
          ? faultBorderMat
          : state === 'charging'
            ? chargeGlowMat
            : state === 'occupied'
              ? occupiedBorderMat
              : freeBorderMat;
    const innerMat = isUnknown ? unknownPadMat : isOccupied ? busyPadMat : freePadMat;

    const border = new THREE.Mesh(padGeo, borderMat);
    border.position.y = 0.008;
    const innerPad = new THREE.Mesh(rimGeo, innerMat);
    innerPad.position.y = 0.012;
    slotGroup.add(border, innerPad);

    // Metallic U-rack staple at wheel dock end (+Z)
    for (const sx of [-0.15, 0.15]) {
      const leg = new THREE.Mesh(rackPostGeo, rackMat);
      leg.position.set(sx, 0.21, 0.56);
      slotGroup.add(leg);
    }
    const crossbar = new THREE.Mesh(rackTopGeo, rackMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, 0.41, 0.56);
    slotGroup.add(crossbar);

    if (isOccupied) {
      const parkedBike = makeSlotBike(THREE, state, useGeo, useMat, wheelGeo, barGeo, postGeo);
      slotGroup.add(parkedBike);
    }

    bayGroup.add(slotGroup);
  });

  group.add(bayGroup);

  return {
    group: bayGroup,
    slotCount: snapshot.slots.length,
    occupiedCount,
    freeCount,
    unknownCount,
    dispose() {
      bayGroup.removeFromParent();
      for (const g of localGeos) g.dispose?.();
      for (const m of localMats) m.dispose?.();
    },
  };
}
