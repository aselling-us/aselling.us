export interface MapPlace {
  slug: string;
  mapCoords?: [number, number];
  location?: string;
}

// Group exact coordinates or the same named location; don't merge nearby
// destinations merely because they overlap at a low zoom level.
export function groupMapPlaces<T extends MapPlace>(places: T[]): T[][] {
  const groups: T[][] = [];
  const locationKey = (place: T) => place.location?.trim().toLocaleLowerCase().replace(/\s+/g, " ");

  for (const place of places) {
    if (!place.mapCoords) continue;
    const matches = groups.filter((group) => group.some((other) => {
      const sameCoordinates = other.mapCoords?.[0] === place.mapCoords?.[0]
        && other.mapCoords?.[1] === place.mapCoords?.[1];
      const location = locationKey(place);
      return sameCoordinates || Boolean(location && location === locationKey(other));
    }));
    if (matches.length === 0) {
      groups.push([place]);
    } else {
      matches[0].push(place);
      for (const group of matches.slice(1)) {
        matches[0].push(...group);
        groups.splice(groups.indexOf(group), 1);
      }
    }
  }

  for (const group of groups) group.sort((a, b) => a.slug.localeCompare(b.slug));
  return groups;
}

export function ringOffset(index: number, count: number): [number, number] {
  if (count <= 1) return [0, 0];
  // Keep a minimum gap between 12px markers, including for larger groups.
  const radius = Math.max(20, 16 / (2 * Math.sin(Math.PI / count)));
  const angle = (2 * Math.PI * index) / count - Math.PI / 2;
  return [radius * Math.cos(angle), radius * Math.sin(angle)];
}
