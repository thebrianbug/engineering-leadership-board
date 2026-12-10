import { describe, expect, test } from 'bun:test';
import { isLeadershipTitle, roleFunction } from '../src/titles.ts';

describe('isLeadershipTitle', () => {
  // Real titles from the 2026-12-09 sample of 300 boards
  test.each([
    'Director of Engineering - Payments Platform',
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
    'Director, Engineering Effectiveness',
    'Head of Developer Platform Engineering',
    // From the fixture capture, 2026-12-09: "Design Systems" is an engineering team, not product design
    'Manager, Software Engineering - AI Design Systems',
  ])('keeps %p', (title) => expect(isLeadershipTitle(title)).toBe(true));

  test("a reader's extra title families are kept, but never individual-contributor engineer titles", () => {
    const extras = ['Reliability Manager', 'Head of Quality'];
    expect(isLeadershipTitle('Reliability Manager')).toBe(false);
    expect(isLeadershipTitle('Reliability Manager', extras)).toBe(true);
    expect(isLeadershipTitle('Head of Quality', extras)).toBe(true);
    expect(isLeadershipTitle('Senior Software Engineer, Reliability Tooling', ['Reliability Tooling'])).toBe(false);
  });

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
    // False hits from the fixture capture, 2026-12-09
    'Director, Product Design - AI & Context',
    'Director, Product Design - Systems & Infrastructure',
    'Software Engineer - Developer Productivity',
    'Software Engineer - Frontend Developer Productivity',
  ])('drops %p', (title) => expect(isLeadershipTitle(title)).toBe(false));
});

describe('roleFunction (orders which postings the model reads first; never filters)', () => {
  // Real titles and departments from the saved vendor responses (2026-12-09).
  test.each<[string, string | null, ReturnType<typeof roleFunction>]>([
    ['Engineering Manager, Platform Security', 'Security Engineering', 'engineering'],
    ['Senior / Staff Fullstack Engineer', 'Product / Engineering', 'engineering'], // Ashby: department, then team
    ['Software Engineer - Developer Productivity', 'Dev', 'engineering'], // Lever team
    ['Director, Data Science', 'Engineering', 'other'], // the title outranks an Engineering department
    ['Technical Support Engineer', 'Support Engineering', 'other'],
    ['Account Executive, Enterprise', 'Sales', 'other'],
    ['Director, Product Design - AI & Context', 'Design', 'other'],
    ['Technical Customer Success Manager - EMEA', 'Sales & Customer Success / Customer Success', 'other'],
    // Real case (2026-12-10 run): product management, though "Platform" is in the title and "Product" is the department.
    ['Product Director, Financial Markets (FX) & Financial Platform', 'Product / Financial Markets', 'other'],
    ['Head of Product, Developer Platform', null, 'other'],
    // Real case (2026-12-10 run): "Customer" names the product area, not the function.
    ['Director of Engineering - Customer Workflows', 'Engineering', 'engineering'],
    ['Director, Analytics Engineering', 'Data', 'other'],
    ['Engineering Director, Payments Platform', 'Engineering / Payments Platform', 'engineering'],
    ['Director of Engineering', null, 'engineering'], // no department: the title decides
    ['Head of Operations', null, 'unknown'],
  ])('%p in %p is %p', (title, department, expected) => expect(roleFunction(title, department)).toBe(expected));
});
