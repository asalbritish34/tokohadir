export function calculateHaversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.asin(Math.sqrt(a));
  return Math.round(R * c);
}

export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "server";
  const key = "tokohadir_device_id";
  let existing = window.localStorage.getItem(key);
  if (!existing) {
    existing = `WEB-${crypto.randomUUID()}`;
    window.localStorage.setItem(key, existing);
  }
  return existing;
}
