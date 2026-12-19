function calcSunTimes(date      , lat        , lng        )                                      {
  const D2R = Math.PI / 180;
  const R2D = 180 / Math.PI;
  const jd = date.getTime() / 86400000 + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const L0 = (280.46646 + 36000.76983 * T) % 360;
  const M = (357.52911 + 35999.05029 * T) * D2R;
  const e = 0.016708634 - 0.000042037 * T;
  const C = (1.914602 - 0.004817 * T) * Math.sin(M) + 0.019993 * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M);
  const sunLon = L0 + C;
  const omega = 125.04 - 1934.136 * T;
  const lambda = sunLon - 0.00569 - 0.00478 * Math.sin(omega * D2R);
  const eps = (23.439291 - 0.013004 * T) * D2R;
  const decl = Math.asin(Math.sin(eps) * Math.sin(lambda * D2R));
  const cosH = (Math.cos(90.833 * D2R) - Math.sin(lat * D2R) * Math.sin(decl)) / (Math.cos(lat * D2R) * Math.cos(decl));
  if (cosH > 1 || cosH < -1) return { sunrise: '--:--', sunset: '--:--' };
  const H = Math.acos(cosH) * R2D;
  const n = Math.round(jd - 2451545.0 - 0.0009 - lng / 360);
  const Jstar = 2451545.0 + 0.0009 + (-lng / 360) + n;
  const Jtransit = Jstar + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * lambda * D2R);
  const toKST = (j        ) => {
    const d = new Date((j - 2440587.5) * 86400000 + 9 * 3600000);
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  };
  return { sunrise: toKST(Jtransit - H / 360), sunset: toKST(Jtransit + H / 360) };
}