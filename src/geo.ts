/**
 * Office locations to coordinates, so the board can measure distance from a reader's ZIP in the browser.
 * City data: all-the-cities (MIT), built from GeoNames (CC BY 4.0): cities of 1,000 people or more, worldwide.
 * Pipeline only: the board never loads this file (the data is several megabytes).
 */
import cities from 'all-the-cities';
import { normalizeForMatch } from './match.ts';

export interface Office {
  name: string;
  lat: number;
  lon: number;
  /** ISO country code, e.g. "US". */
  country: string;
}

interface City {
  name: string;
  country: string;
  adminCode: string;
  population: number;
  loc: { coordinates: [number, number] };
}

const key = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Names postings use that GeoNames spells differently. */
const ALIASES: Record<string, string> = {
  nyc: 'new york city',
  'new york': 'new york city',
  manhattan: 'new york city',
  sf: 'san francisco',
  'bay area': 'san francisco',
  'sf bay area': 'san francisco',
  'san francisco bay area': 'san francisco',
  'silicon valley': 'san jose',
  bangalore: 'bengaluru',
  'washington dc': 'washington d c',
  dc: 'washington d c',
};

const US_STATES = new Set(
  'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '),
);
/** Country names postings write, to ISO codes (a hint for picking among same-named cities). */
const COUNTRIES: Record<string, string> = {
  us: 'US', usa: 'US', 'united states': 'US', 'united states of america': 'US',
  uk: 'GB', 'united kingdom': 'GB', england: 'GB', scotland: 'GB', 'great britain': 'GB',
  canada: 'CA', india: 'IN', germany: 'DE', france: 'FR', ireland: 'IE', netherlands: 'NL', spain: 'ES',
  portugal: 'PT', poland: 'PL', israel: 'IL', australia: 'AU', singapore: 'SG', japan: 'JP', brazil: 'BR', mexico: 'MX',
};

let index: Map<string, City[]> | undefined;
function byName(): Map<string, City[]> {
  if (index) return index;
  index = new Map();
  for (const c of cities as City[]) {
    const k = key(c.name);
    const list = index.get(k);
    if (list) list.push(c);
    else index.set(k, [c]);
  }
  for (const list of index.values()) list.sort((a, b) => b.population - a.population);
  return index;
}

/** Words around a place name that aren't part of it ("Remote - US", "Hybrid (Austin)", "HQ"). */
const NOISE = /\b(remote|hybrid|on ?site|in office|office|offices|hq|headquarters|based|metro|area|greater|only|first|friendly)\b/g;

/**
 * One place from a phrase like "San Francisco, CA" or "London, UK". A city needs a state or country hint that fits,
 * or enough people that the name is unambiguous (100k): a bare "Columbia" shouldn't land in the wrong state.
 */
function place(phrase: string): Office | null {
  const parts = phrase.split(',').map((p) => key(p).replace(NOISE, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (parts.length === 0) return null;
  const [head, ...rest] = parts;
  const name = ALIASES[head] ?? head;
  const candidates = byName().get(name);
  if (!candidates) return null;

  const hints = rest.map((h) => h.toUpperCase());
  const state = hints.find((h) => US_STATES.has(h));
  const country = rest.map((h) => COUNTRIES[h]).find(Boolean) ?? (state ? 'US' : undefined);
  const fits = (c: City) => (!country || c.country === country) && (!state || c.adminCode === state);
  const best = candidates.find(fits);
  if (!best || (!country && best.population < 100_000)) return null;
  const [lon, lat] = best.loc.coordinates;
  return { name: best.name, lat, lon, country: best.country };
}

/**
 * Every office a location string names: "New York, NY; San Francisco, CA", "Austin or Remote (US)", "Bengaluru".
 * Places it can't find are left out; an empty result means "unknown", never "far away".
 */
export function placeOffices(location: string): Office[] {
  const found: Office[] = [];
  // GeoNames writes "Washington, D.C."; its comma would split the name, so spell it without one first.
  const text = location.replace(/washington,?\s*d\.?\s*c\.?/gi, 'Washington DC');
  const chunks = text.split(/[;|/•·()]|\s+-\s+|\bor\b|\band\b|&/i);
  for (const chunk of chunks) {
    // Try the chunk as "City, Region, Country"; failing that, each comma part as a city on its own.
    const whole = place(chunk);
    const each = whole ? [whole] : chunk.split(',').map((p) => place(p));
    for (const o of each) if (o && !found.some((f) => f.name === o.name)) found.push(o);
  }
  return found;
}

/** An ISO code from a code or a country name as postings write it ("US", "USA", "United Kingdom"); null if unknown. */
export function countryCode(name: string): string | null {
  const k = key(name);
  if (COUNTRIES[k]) return COUNTRIES[k];
  return /^[a-z]{2}$/.test(k) ? k.toUpperCase() : null;
}

/**
 * The countries a job board location names, from country words ("Remote (US-based)", "Remote, Poland") and the
 * cities it places ("SG - Singapore", "San Francisco, CA"). Empty means it doesn't say ("Remote", "EMEA").
 */
export function locationCountries(location: string): string[] {
  const found = new Set(placeOffices(location).map((o) => o.country));
  const words = key(location).split(' ');
  for (let n = 1; n <= 4; n++) {
    for (let i = 0; i + n <= words.length; i++) {
      const code = COUNTRIES[words.slice(i, i + n).join(' ')];
      if (code) found.add(code);
    }
  }
  return [...found];
}

/**
 * The offices of a posting: those in the job board's location field, plus the cities the model found in the posting,
 * kept only if the city's name really appears in the posting (the same check quotes get).
 */
export function postingOffices(location: string, modelCities: string[], postingText: string): Office[] {
  const haystack = normalizeForMatch(`${location}\n${postingText}`);
  const named = modelCities.filter((c) => haystack.includes(normalizeForMatch(c.split(',')[0])));
  const all = [...placeOffices(location), ...named.flatMap(placeOffices)];
  return all.filter((o, i) => all.findIndex((f) => f.name === o.name) === i);
}
