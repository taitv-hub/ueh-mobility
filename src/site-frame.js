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

