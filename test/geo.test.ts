import { describe, expect, test } from 'bun:test';
import { countryCode } from '../src/countries.ts';
import { locationCountries, placeOffices, postingOffices } from '../src/geo.ts';

const names = (location: string) => placeOffices(location).map((o) => o.name);

describe('placeOffices', () => {
  // Real job board location strings (Ashby and Greenhouse, 2026-12-10).
  test.each([
    ['San Francisco', ['San Francisco']],
    ['New York', ['New York City']],
    ['Bengaluru', ['Bengaluru']],
    ['US or Canada', []],
    ['Remote', []],
    ['Toronto', ['Toronto']],
    ['Washington DC area', ['Washington, D.C.']],
  ])('%p', (location, expected) => expect(names(location)).toEqual(expected));

  test('a state or country picks the right city of a shared name', () => {
    expect(names('San Francisco, CA')).toEqual(['San Francisco']);
    const [sf] = placeOffices('San Francisco, CA');
    expect(sf.lat).toBeCloseTo(37.77, 1); // not San Francisco, Argentina
    expect(names('Portland, ME')).toEqual(['Portland']);
    expect(placeOffices('Portland, ME')[0].lon).toBeCloseTo(-70.26, 1); // not Portland, Oregon
  });

  test('several offices, aliases, and words around the place', () => {
    expect(names('New York, NY; San Francisco, CA')).toEqual(['New York City', 'San Francisco']);
    expect(names('Hybrid (NYC)')).toEqual(['New York City']);
    expect(names('London, UK or Remote')).toEqual(['London']);
    expect(names('Bangalore, India')).toEqual(['Bengaluru']);
    expect(names('Washington, D.C.')).toEqual(['Washington, D.C.']);
  });

  test('a small town without a state or country is left out, not guessed', () => {
    expect(names('Springfield')).toEqual(['Springfield']); // big enough (Springfield, MO and others) to be read as itself
    expect(names('Lehi')).toEqual([]);
    expect(names('Lehi, UT')).toEqual(['Lehi']);
  });
});

test('postingOffices keeps model cities only when the posting names them', () => {
  const text = 'This role is based in our Austin office three days a week.';
  expect(postingOffices('Remote', ['Austin, TX'], text).map((o) => o.name)).toEqual(['Austin']);
  expect(postingOffices('Remote', ['Denver, CO'], text)).toEqual([]);
});

describe('locationCountries', () => {
  // Real job board locations from the first directory batches, 2026-12-10.
  test.each([
    ['Remote (United States | Canada)', ['US', 'CA']],
    ['Remote (US-based)', ['US']],
    ['US Remote', ['US']],
    ['US - San Francisco', ['US']],
    ['SG - Singapore', ['SG']],
    ['UK - London', ['GB']],
    ['Remote, Poland; Remote, United Kingdom', ['PL', 'GB']],
    ['Paris, France', ['FR']],
    ['Bengaluru', ['IN']],
    ['NYC', ['US']],
    ['Washington DC Metro Area', ['US']],
    ['San Francisco, California', ['US']],
    ['Remote', []],
    ['EMEA - Remote', []],
    ['LatAm', []],
  ])('%p', (location, expected) => expect(locationCountries(location).sort()).toEqual([...expected].sort()));

  test('countryCode reads codes and names', () => {
    expect(countryCode('US')).toBe('US');
    expect(countryCode('United States')).toBe('US');
    expect(countryCode('Canada')).toBe('CA');
    expect(countryCode('North America')).toBeNull();
  });
});
