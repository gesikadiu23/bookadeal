import type { PropertyType } from "./types";

const unsplash = (id: string, w = 1400) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;

/** Resize a stored photo URL for where it is shown. Uploaded photos are served as they are. */
export function sized(url: string | null | undefined, width: number): string | undefined {
  if (!url) return undefined;
  if (url.includes("images.unsplash.com")) return url.replace(/w=\d+/, `w=${width}`);
  return url;
}

export const heroImages = {
  main: unsplash("1584132967334-10e028bd69f7", 1600),
  left: unsplash("1542314831-068cd1dbfeeb", 800),
  right: unsplash("1507525428034-b723cf961d3e", 800),
};

/** Scenery per destination (generic Mediterranean and mountain shots); falls back to the best-rated listing's photo. */
const destinationScenery: Record<string, string> = {
  Tirana: unsplash("1445019980597-93fa8acb246c", 900),
  Durrës: unsplash("1507525428034-b723cf961d3e", 900),
  Vlorë: unsplash("1469796466635-455ede028aca", 900),
  Sarandë: unsplash("1533105079780-92b9be482077", 900),
  Ksamil: unsplash("1571003123894-1f0594d2b5d9", 900),
  Himarë: unsplash("1584132967334-10e028bd69f7", 900),
  Theth: unsplash("1464822759023-fed622ff2c3b", 900),
  Shkodër: unsplash("1476514525535-07fb3b4ae5f1", 900),
  Berat: unsplash("1501785888041-af3ef285b470", 900),
  Gjirokastër: unsplash("1506905925346-21bda4d32df4", 900),
};

export function destinationImage(city: string, fallback?: string | null): string | undefined {
  return destinationScenery[city] ?? sized(fallback, 900);
}

/**
 * Special deals are anonymous, so they never use the listing's own photos.
 * These generic shots, blurred, stand in for each property type.
 */
const anonymousByType: Record<PropertyType, string> = {
  Hotel: unsplash("1631049307264-da0ec9d70304", 500),
  Apartment: unsplash("1522708323590-d24dbb6b0267", 500),
  Villa: unsplash("1613490493576-7fde63acd811", 500),
  GuestHouse: unsplash("1505693416388-ac5ce068fe85", 500),
  Hostel: unsplash("1540518614846-7eded433c457", 500),
  Resort: unsplash("1571896349842-33c89424de2d", 500),
};

export function anonymousImage(type: PropertyType): string {
  return anonymousByType[type] ?? anonymousByType.Hotel;
}
