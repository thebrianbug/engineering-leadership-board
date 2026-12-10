import { describe, expect, test } from 'bun:test';
import { isLeadershipTitle, obviouslyNotRemote, titleLevel } from '../src/titles.ts';

describe('isLeadershipTitle', () => {
  // Real titles from the 2026-12-09 sample of 300 boards
  test.each([
    'Director of Engineering - Underwriting Platform',
    'Director of Engineering, Database Excellence',
    'Senior Director of Engineering - Women\'s Health',
    'VP of Engineering',
    'Vice President, Software Engineering',
    'Head of Software',
    'Engineering Manager, Platform',
    'Director of Platform Engineering',
    'CTO',
    // Role families that don't read as classic leadership titles
    'Director, Developer Productivity',
    'Senior Manager, Developer Experience',
    'Flow Engineer',
    'Director of Agile',
    'Head of AI Enablement Engineering',
  ])('keeps %p', (title) => expect(isLeadershipTitle(title)).toBe(true));

  test.each([
    'Director, HR Business Partner - Technology',
    'Director, Product Management - Campaign Platform',
    'Director, Engineering Program Management',
    'Director, Supply Chain Engineering',
    'Head of People Technology',
    'Senior Backend Software Engineer - IT Platform',
    'Strategic Accounts Director (ET/CT US)',
    'Head of Technical Recruiting',
    // False hits from the first live run, 2026-12-09
    'Executive Assistant, Office of the CTO',
    'Corporate Development Director',
    'Director, Professional Services Technical Architects',
    'Strategic Sourcing Manager, Engineering Technology & Software',
    'Director, GTM Engineering',
  ])('drops %p', (title) => expect(isLeadershipTitle(title)).toBe(false));
});

describe('titleLevel', () => {
  test('levels', () => {
    expect(titleLevel('VP, Software Engineering')).toBe('vp');
    expect(titleLevel('Head of Engineering')).toBe('head');
    expect(titleLevel('Sr. Director of Engineering, Growth')).toBe('director');
    expect(titleLevel('Engineering Manager, Payments')).toBe('em');
    expect(titleLevel('Chief Technology Officer')).toBe('cto');
  });
});

describe('obviouslyNotRemote', () => {
  test('uses structured fields only', () => {
    expect(obviouslyNotRemote('OnSite')).toBe(true);
    expect(obviouslyNotRemote('Hybrid')).toBe(true);
    expect(obviouslyNotRemote('Remote')).toBe(false);
    expect(obviouslyNotRemote(null)).toBe(false);
  });
});
