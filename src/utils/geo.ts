export interface GeoOrigin {
  id: string;
  labelEn: string;
  labelMr: string;
  lat: number;
  lng: number;
}

export const CLUSTER_ORIGINS: GeoOrigin[] = [
  {
    id: 'hingna-j',
    labelEn: 'Hingna MIDC Sector J (Default)',
    labelMr: 'हिंगणा MIDC सेक्टर J (मूळ)',
    lat: 21.1065,
    lng: 78.9852,
  },
  {
    id: 'hingna-t',
    labelEn: 'Hingna T-Point Market',
    labelMr: 'हिंगणा टी-पॉइंट मार्केट',
    lat: 21.1012,
    lng: 79.0024,
  },
  {
    id: 'mihan-sez',
    labelEn: 'MIHAN SEZ Main Gate',
    labelMr: 'मिहान SEZ मुख्य गेट',
    lat: 21.0532,
    lng: 79.0485,
  },
  {
    id: 'butibori',
    labelEn: 'Butibori Five Star MIDC',
    labelMr: 'बुटीबोरी फाइव्ह स्टार MIDC',
    lat: 20.9465,
    lng: 79.0125,
  },
];

const EARTH_RADIUS_KM = 6371;

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
}

export function estimateEtaMinutes(straightLineKm: number): number {
  // Approximate industrial road detour factor (1.32x) at ~28 km/h average + 5 min gate handover
  const roadKm = straightLineKm * 1.32;
  return Math.max(6, Math.round((roadKm / 28) * 60 + 5));
}
