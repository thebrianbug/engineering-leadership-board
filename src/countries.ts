/**
 * Country names to ISO codes, for every country: the names come from the runtime's own region names
 * (Intl.DisplayNames), so there is no data file, plus the spellings postings use. Pure; the board imports it to read
 * a reader's country picks the same way the pipeline reads job board locations.
 */

/** Lowercase, accents and punctuation gone, single spaces: "Côte d’Ivoire" → "cote d ivoire". */
export const countryKey = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Region codes the runtime names that aren't countries today: groupings, retired codes, test codes. */
const SKIP = new Set('EU EZ UN QO UM XA XB ZZ AN BU CS DD DY FX HV NH RH SU TP UK VD YD YU ZR'.split(' '));

/**
 * Spellings postings use beyond the runtime's names. US states that share a word with a country are claimed for the
 * US, and matching takes the longest phrase first, so "Atlanta, Georgia" and "New Mexico" don't read as countries.
 */
const EXTRA: Record<string, string> = {
  us: 'US', usa: 'US', 'u s': 'US', 'u s a': 'US', 'united states of america': 'US',
  georgia: 'US', 'new mexico': 'US', 'new jersey': 'US',
  uk: 'GB', 'great britain': 'GB', britain: 'GB', england: 'GB', scotland: 'GB', wales: 'GB', 'northern ireland': 'GB',
  'new south wales': 'AU',
  uae: 'AE', emirates: 'AE', dubai: 'AE',
  korea: 'KR', 'republic of korea': 'KR', 'hong kong': 'HK', macau: 'MO', macao: 'MO',
  'czech republic': 'CZ', turkey: 'TR', 'ivory coast': 'CI', burma: 'MM', holland: 'NL', 'the netherlands': 'NL',
  'viet nam': 'VN', 'mainland china': 'CN', prc: 'CN', ksa: 'SA',
};

function build(): Map<string, string> {
  const names = new Map<string, string>();
  const regions = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
  for (let a = 65; a <= 90; a++) {
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      const name = SKIP.has(code) ? undefined : regions.of(code);
      if (!name || name === code) continue;
      // "Myanmar (Burma)" → myanmar and burma; "Hong Kong SAR China" → hong kong (EXTRA); "Bosnia & Herzegovina" as is.
      const variants = [name, name.replace(/\s*\(.*\)/, ''), ...(name.match(/\(([^)]+)\)/)?.slice(1) ?? [])];
      for (const v of variants) {
        const k = countryKey(v.replace(/&/g, 'and'));
        if (k && !names.has(k)) names.set(k, code);
      }
    }
  }
  for (const [k, code] of Object.entries(EXTRA)) names.set(k, code);
  return names;
}

let names: Map<string, string> | undefined;
/** Every known spelling, normalized, to its ISO code. */
export function countryNames(): Map<string, string> {
  return (names ??= build());
}

/** An ISO code from a country name or a code ("United States", "USA", "us"); null for anything else ("EMEA"). */
export function countryCode(name: string): string | null {
  const k = countryKey(name);
  const known = countryNames().get(k);
  if (known) return known;
  return /^[a-z]{2}$/.test(k) && new Set(countryNames().values()).has(k.toUpperCase()) ? k.toUpperCase() : null;
}

/**
 * The countries a piece of text names, by country name only (never a bare two-letter code, which in a location is
 * usually a US state: "San Francisco, CA"). Longest phrase first, and a matched phrase is used up.
 */
export function countriesNamed(text: string): string[] {
  const words = countryKey(text).split(' ').filter(Boolean);
  const all = countryNames();
  const found: string[] = [];
  for (let i = 0; i < words.length; ) {
    let matched = 0;
    for (let n = Math.min(5, words.length - i); n >= 1 && !matched; n--) {
      const code = all.get(words.slice(i, i + n).join(' '));
      // Two-letter keys only when they are spellings postings use (us, uk), not any ISO code.
      if (code && (n > 1 || words[i].length > 2 || words[i] in EXTRA)) {
        if (!found.includes(code)) found.push(code);
        matched = n;
      }
    }
    i += matched || 1;
  }
  return found;
}

let display: Intl.DisplayNames | undefined;
/** The English name for an ISO code ("TH" → "Thailand"); the code itself if unknown. */
export function countryName(code: string): string {
  display ??= new Intl.DisplayNames(['en'], { type: 'region', fallback: 'code' });
  return display.of(code) ?? code;
}

const codes = (list: string) => new Set(list.split(' '));
const EU = codes('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE');
const EEA = new Set([...EU, 'IS', 'LI', 'NO']);
const EUROPE = new Set([...EEA, ...codes('GB CH AL AD BA BY XK MD MC ME MK RU SM RS UA VA GI FO IM JE GG AX')]);
const NORTH_AMERICA = codes('US CA MX');
const LATIN_AMERICA = codes('MX GT BZ HN SV NI CR PA CU DO HT PR JM TT BB BS CO VE EC PE BO CL AR UY PY BR GY SR');
const AMERICAS = new Set([...NORTH_AMERICA, ...LATIN_AMERICA, ...codes('AG DM GD KN LC VC AW CW BM KY TC VG VI GF GP MQ')]);
const APAC = codes(
  'CN HK MO TW JP KR KP MN SG MY ID TH VN PH KH LA MM BN TL IN PK BD LK NP BT MV AU NZ PG FJ SB VU WS TO KI NR TV FM MH PW NC PF GU MP',
);

let regions: [string, { label: string; codes: Set<string> }][] | undefined;
/** Region words job boards use, normalized, to the countries in them. EMEA is every country outside the Americas and APAC. */
function regionTable() {
  if (regions) return regions;
  const all = new Set(countryNames().values());
  const emea = new Set([...all].filter((c) => !AMERICAS.has(c) && !APAC.has(c)));
  const region = (label: string, set: Set<string>) => ({ label, codes: set });
  const eu = region('European Union', EU);
  const latam = region('Latin America', LATIN_AMERICA);
  const apac = region('APAC', APAC);
  return (regions = [
    ['european union', eu], ['eu', eu], ['eea', region('EEA', EEA)], ['europe', region('Europe', EUROPE)],
    ['emea', region('EMEA', emea)], ['apac', apac], ['asia pacific', apac], ['asia', region('Asia', APAC)],
    ['latam', latam], ['latin america', latam], ['south america', latam], ['central america', latam],
    ['north america', region('North America', NORTH_AMERICA)], ['americas', region('Americas', AMERICAS)],
  ]);
}

/**
 * The regions a job board location names ("Remote - Europe", "EMEA", "LatAm"), each with the countries in it, longest
 * phrase first. Approximate at the edges (is Turkey in "Europe"?), which is why a role is only failed on a region
 * that contains none of the reader's countries.
 */
export function regionsNamed(text: string): { label: string; codes: Set<string> }[] {
  const words = countryKey(text).split(' ').filter(Boolean);
  const table = new Map(regionTable());
  const found: { label: string; codes: Set<string> }[] = [];
  for (let i = 0; i < words.length; ) {
    let matched = 0;
    for (let n = Math.min(2, words.length - i); n >= 1 && !matched; n--) {
      const r = table.get(words.slice(i, i + n).join(' '));
      if (r) {
        if (!found.includes(r)) found.push(r);
        matched = n;
      }
    }
    i += matched || 1;
  }
  return found;
}
