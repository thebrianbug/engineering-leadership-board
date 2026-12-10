/**
 * The extraction schema: what the model records about a posting. Imports only zod, so the board can use it in the
 * browser. The API call lives in extract.ts.
 */
import { z } from 'zod';

export const STAGES = ['early', 'growth', 'late', 'public', 'unknown'] as const;
export const LEVELS = ['em', 'senior_em', 'director', 'senior_director', 'head', 'vp', 'svp', 'cto', 'other'] as const;
export const FOCUSES = [
  'people_and_delivery',
  'agile_ceremony',
  'flow_and_throughput',
  'developer_productivity',
  'technical_architecture',
  'other',
] as const;

/**
 * Facts that decide fit, each with the exact sentence it came from. Profile-independent,
 * so the same extraction serves any reader's filter. `quote` is null when the posting is silent.
 */
const Quote = z.string().nullable();
const Requirement = z.enum(['required', 'preferred', 'not_stated']);

export const Extraction = z.object({
  is_software_engineering_leadership: z.boolean(),
  function_quote: Quote,
  level: z.enum(LEVELS),
  leadership_years: z.object({ min: z.number().nullable(), requirement: Requirement, quote: Quote }),
  manages_managers: z.object({ requirement: Requirement, quote: Quote }),
  required_certifications: z.array(z.object({ name: z.string(), kind: z.enum(['certification', 'clearance']), quote: z.string() })),
  core_stack: z.array(z.string()),
  deliverable_centers_on_stack: z.boolean(),
  deliverable_quote: Quote,
  remote: z.object({
    type: z.enum(['fully_remote', 'remote_with_travel', 'hybrid', 'onsite', 'unclear']),
    countries: z.array(z.string()),
    /** Cities of the offices the hire would work from, as the posting writes them (code checks each is named there). */
    office_cities: z.array(z.string()),
    quote: Quote,
  }),
  comp: z.object({
    min: z.number().nullable(),
    max: z.number().nullable(),
    currency: z.string().nullable(),
    quote: Quote,
  }),
  company_stage: z.enum(STAGES),
  stage_quote: Quote,
  domain: z.string().nullable(),
  ai_product: z.boolean(),
  domain_quote: Quote,
  employment_type: z.object({
    type: z.enum(['full_time', 'contract', 'fractional', 'part_time', 'unclear']),
    quote: Quote,
  }),
  travel_percent: z.object({ max: z.number().nullable(), quote: Quote }),
  org_size: z.object({
    engineers_led: z.number().nullable(),
    bucket: z.enum(['team', 'multi_team', 'org', 'large_org', 'unknown']),
    quote: Quote,
  }),
  specialist_background: z.object({
    area: z.string().nullable(),
    requirement: Requirement,
    quote: Quote,
  }),
  role_focus: z.enum(FOCUSES),
  focus_quote: Quote,
});
export type Extraction = z.infer<typeof Extraction>;
