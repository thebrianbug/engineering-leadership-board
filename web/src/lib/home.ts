/**
 * The reader's home point from a ZIP or a US city, looked up in the browser: the reader's location never leaves it.
 * ZIP data: the zipcodes package (BSD). It is several megabytes, so it loads only when the reader types a place.
 */
export interface Home {
  label: string;
  lat: number;
  lon: number;
}

export async function findHome(input: string): Promise<Home | { error: string }> {
  const zipcodes = (await import('zipcodes')).default;
  const text = input.trim();
  if (/^\d{5}$/.test(text)) {
    const z = zipcodes.lookup(text);
    if (!z || z.country !== 'US') return { error: 'ZIP not found' };
    return { label: `${z.city}, ${z.state} ${z.zip}`, lat: z.latitude, lon: z.longitude };
  }

  const [, cityPart, statePart] = text.match(/^(.+?)(?:,\s*([A-Za-z]{2}))?$/) ?? [];
  if (!cityPart) return { error: 'Type a ZIP, or a city like "Austin, TX"' };
  const city = cityPart.trim().toUpperCase();
  const state = statePart?.toUpperCase();
  const matches = Object.values(zipcodes.codes).filter((z) => z.country === 'US' && z.city.toUpperCase() === city && (!state || z.state === state));
  if (matches.length === 0) return { error: 'Not found. Try a ZIP, or a city like "Austin, TX"' };
  const states = [...new Set(matches.map((z) => z.state))];
  if (states.length > 1) return { error: `Which ${cityPart.trim()}? Add the state, e.g. "${cityPart.trim()}, ${states[0]}"` };
  // A city's ZIPs, averaged: close enough to its center for a commute radius.
  const lat = matches.reduce((s, z) => s + z.latitude, 0) / matches.length;
  const lon = matches.reduce((s, z) => s + z.longitude, 0) / matches.length;
  return { label: `${matches[0].city}, ${states[0]}`, lat, lon };
}
