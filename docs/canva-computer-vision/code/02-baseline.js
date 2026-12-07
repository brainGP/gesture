// Зөвхөн сургалтын baseline. Production-д ашиглаж байсан түүх гэж үзэхгүй.
// y доош өснө: зөвхөн босоо, камер руу харсан гарт ойлгомжтой.
export function baselineFingers(points) {
  return [[8,6],[12,10],[16,14],[20,18]].map(([tip,pip]) => points[tip].y < points[pip].y);
}
