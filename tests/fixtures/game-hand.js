// Synthetic anatomical fixtures, not real webcam accuracy data.
export const point = (x, y, z = 0) => ({ x, y, z });

export function hand(extended = []) {
  const points = Array.from({ length: 21 }, () => point(0, 0));
  points[0] = point(0, 0);

  if (extended.includes(0)) {
    points[1] = point(-0.18, 0.18);
    points[2] = point(-0.32, 0.22);
    points[3] = point(-0.46, 0.32);
    points[4] = point(-0.60, 0.42);
  } else {
    points[1] = point(-0.18, 0.18);
    points[2] = point(-0.22, 0.25);
    points[3] = point(-0.12, 0.32);
    points[4] = point(-0.04, 0.30);
  }

  [-0.12, -0.04, 0.04, 0.12].forEach((x, index) => {
    const [base, pip, dip, tip] = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]][index];
    points[base] = point(x, 0.38);
    if (extended.includes(index + 1)) {
      points[pip] = point(x, 0.55);
      points[dip] = point(x, 0.72);
      points[tip] = point(x, 0.89);
    } else {
      points[pip] = point(x, 0.55);
      points[dip] = point(x, 0.44);
      points[tip] = point(x, 0.37);
    }
  });
  return points;
}

export function gameHandResult(raised=[]) {
  const raw=hand(raised);
  return {landmarks:[raw.map(p=>({x:.55+p.x*.35,y:.9-p.y*.65,z:p.z*.35}))],worldLandmarks:[raw.map(p=>({x:p.x*.1,y:p.y*.1,z:p.z*.1}))],handedness:[[{categoryName:'Left',score:.98}]]};
}
