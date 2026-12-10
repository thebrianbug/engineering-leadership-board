/**
 * The board's choices: each control offers a short list of sensible options instead of free text. A choice fills in
 * the terms postings actually use, so "United States" picks up "US", "USA", and "North America" too.
 */
import { WORKPLACES, type FOCUSES, type LEVELS, type Profile, type STAGES } from '../../../src/profile.ts';

type Level = (typeof LEVELS)[number];
type Stage = (typeof STAGES)[number];

export interface Choice {
  label: string;
  /** Terms written into the filter list; matched as whole words against what the posting says. */
  terms: string[];
}

export const LOCATIONS: { id: string; label: string; countries: string[]; currency: string | null }[] = [
  { id: 'any', label: 'Anywhere', countries: [], currency: null },
  { id: 'us', label: 'United States', countries: ['United States', 'US', 'USA', 'U.S.', 'North America', 'Americas'], currency: 'USD' },
  { id: 'us-ca', label: 'US or Canada', countries: ['United States', 'US', 'USA', 'U.S.', 'Canada', 'North America', 'Americas'], currency: 'USD' },
  { id: 'ca', label: 'Canada', countries: ['Canada', 'North America', 'Americas'], currency: 'CAD' },
  { id: 'uk', label: 'United Kingdom', countries: ['United Kingdom', 'UK', 'U.K.', 'Great Britain', 'Britain', 'England', 'Europe', 'EMEA'], currency: 'GBP' },
];

/** Level chips: a chip turned off rules out its levels. "Other" (unclear level) is never ruled out here. */
export const LEVEL_GROUPS: { label: string; levels: Level[] }[] = [
  { label: 'Manager', levels: ['em', 'senior_em'] },
  { label: 'Director', levels: ['director', 'senior_director'] },
  { label: 'Head / VP', levels: ['head', 'vp'] },
  { label: 'SVP / CTO', levels: ['svp', 'cto'] },
];

export const LEADERSHIP_YEARS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9, 10, 12, 15, 20];
/** 100k to 300k in steps of 25k. */
export const PAY_STEPS = Array.from({ length: 9 }, (_, i) => 100_000 + i * 25_000);
export const WORKPLACE_OPTIONS: { value: (typeof WORKPLACES)[number]; label: string }[] = [
  { value: 'remote', label: 'Remote' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'onsite', label: 'On-site' },
];

/** Commute distances for hybrid and on-site roles, in miles. */
export const MILES = [10, 25, 50, 100];

export const TRAVEL: { value: number; label: string }[] = [
  { value: 0, label: 'None' },
  { value: 10, label: 'Up to 10%' },
  { value: 20, label: 'Up to 20%' },
  { value: 25, label: 'Up to 25%' },
  { value: 35, label: 'Up to 35%' },
  { value: 50, label: 'Up to 50%' },
  { value: 100, label: 'Any amount' },
];

/** Where Head, VP, and CTO roles fit. Each preset sets which company stages pass and which stretch; the rest fail. */
export const EXEC_STAGES: { id: string; label: string; pass: Stage[]; stretch: Stage[] }[] = [
  { id: 'any', label: 'Any company stage', pass: ['early', 'growth', 'late', 'public'], stretch: ['unknown'] },
  { id: 'private', label: 'Early, growth, or late private', pass: ['early', 'growth', 'late'], stretch: ['unknown'] },
  { id: 'early-growth', label: 'Early or growth stage', pass: ['early', 'growth'], stretch: ['late', 'unknown'] },
  { id: 'early', label: 'Early stage (growth as a stretch)', pass: ['early'], stretch: ['growth', 'unknown'] },
  { id: 'none', label: 'Rule them out', pass: [], stretch: [] },
];

export const FOCUS_LABELS: Record<(typeof FOCUSES)[number], string> = {
  people_and_delivery: 'People and delivery',
  agile_ceremony: 'Scrum and agile ceremony',
  flow_and_throughput: 'Flow and throughput',
  developer_productivity: 'Developer productivity',
  technical_architecture: 'Hands-on architecture',
  other: 'Other',
};

export const STACKS: Choice[] = [
  { label: 'TypeScript', terms: ['typescript'] },
  { label: 'JavaScript / Node', terms: ['javascript', 'node'] },
  { label: 'Python', terms: ['python'] },
  { label: 'Go', terms: ['go', 'golang'] },
  { label: 'Java', terms: ['java'] },
  { label: 'Kotlin', terms: ['kotlin'] },
  { label: 'C# / .NET', terms: ['c#', '.net', 'dotnet'] },
  { label: 'Ruby / Rails', terms: ['ruby', 'rails'] },
  { label: 'PHP', terms: ['php'] },
  { label: 'Rust', terms: ['rust'] },
  { label: 'Scala', terms: ['scala'] },
  { label: 'C / C++', terms: ['c++'] },
  { label: 'iOS / Swift', terms: ['ios', 'swift'] },
  { label: 'Android', terms: ['android'] },
  { label: 'React', terms: ['react'] },
  { label: 'Angular', terms: ['angular'] },
  { label: 'AWS', terms: ['aws', 'lambda'] },
  { label: 'Google Cloud', terms: ['gcp', 'google cloud'] },
  { label: 'Azure', terms: ['azure'] },
  { label: 'Kubernetes', terms: ['kubernetes', 'k8s'] },
  { label: 'SQL / Postgres', terms: ['sql', 'postgres', 'postgresql'] },
  { label: 'Spark / data', terms: ['spark', 'databricks', 'airflow'] },
  { label: 'ML / LLMs', terms: ['ml', 'machine learning', 'llm', 'llms', 'ai'] },
];

export const SPECIALTIES: Choice[] = [
  { label: 'Platform / infrastructure', terms: ['platform', 'infrastructure'] },
  { label: 'Data', terms: ['data'] },
  { label: 'Machine learning', terms: ['machine learning', 'ml', 'ai'] },
  { label: 'Security', terms: ['security'] },
  { label: 'Mobile', terms: ['mobile'] },
  { label: 'Distributed systems', terms: ['distributed systems', 'distributed databases'] },
  { label: 'Payments / trading', terms: ['payments', 'trading', 'fintech'] },
  { label: 'Performance', terms: ['performance', 'low-latency'] },
  { label: 'Embedded / hardware', terms: ['embedded', 'firmware', 'hardware'] },
  { label: 'Compilers', terms: ['compilers', 'compiler'] },
];

export const DOMAINS: Choice[] = [
  { label: 'Healthcare', terms: ['healthcare', 'health', 'medical', 'clinical'] },
  { label: 'Legal', terms: ['legal', 'law'] },
  { label: 'Finance', terms: ['finance', 'financial', 'fintech', 'banking'] },
  { label: 'Insurance', terms: ['insurance', 'insurtech'] },
  { label: 'Compliance', terms: ['compliance', 'regulatory', 'regtech'] },
  { label: 'Developer tools', terms: ['developer tools', 'devtools'] },
  { label: 'Security', terms: ['security', 'cybersecurity'] },
  { label: 'Education', terms: ['education', 'edtech'] },
  { label: 'Climate / energy', terms: ['climate', 'energy'] },
  { label: 'Logistics', terms: ['logistics', 'freight', 'supply chain'] },
  { label: 'Commerce', terms: ['e-commerce', 'ecommerce', 'retail'] },
  { label: 'Government', terms: ['government', 'public sector'] },
];

const sameSet = <T>(a: T[], b: T[]) => a.length === b.length && a.every((x) => b.includes(x));

/** The preset matching the current settings, or null when they were set some other way. */
export const locationOf = (p: Profile) => LOCATIONS.find((l) => sameSet(l.countries, p.countries))?.id ?? null;
export const execStagesOf = (p: Profile) =>
  EXEC_STAGES.find((s) => sameSet(s.pass, p.executiveStages.pass) && sameSet(s.stretch, p.executiveStages.stretch))?.id ?? null;

/** How many advanced filters differ from a first visit's, for the "More filters" button. */
export function advancedCount(p: Profile, d: Profile): number {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const keys: (keyof Profile)[] = [
    'softwareOnly',
    'rejectCertifications',
    'rejectClearances',
    'managesManagers',
    'knownStack',
    'knownSpecialties',
    'executiveStages',
    'maxTravelPercent',
    'rejectedFocus',
    'niches',
    'nicheAiOnly',
  ];
  return keys.filter((k) => !same(p[k], d[k])).length;
}

export function formatPay(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${amount.toLocaleString()} ${currency}`;
  }
}
