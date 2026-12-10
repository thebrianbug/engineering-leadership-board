import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { LEVELS, STAGES } from './profile.ts';
import { normalizeForMatch } from './text.ts';
import type { Posting } from './types.ts';

export const MODEL = process.env.EXTRACT_MODEL ?? 'claude-opus-5-5';

/** The model answered but gave nothing usable (refusal, truncation, unparseable). Retrying the same text won't help. */
export class ExtractionRejected extends Error {}

/**
 * Whether a failed extraction would fail the same way on the same posting text: a rejection, or a request the API
 * refuses as invalid. Rate limits, overloads, network errors, and credential problems are worth retrying next run.
 */
export function isPermanentFailure(err: unknown): boolean {
  if (err instanceof ExtractionRejected) return true;
  return err instanceof Anthropic.APIError && (err.status === 400 || err.status === 413 || err.status === 422);
}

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
  total_years: z.object({ min: z.number().nullable(), quote: Quote }),
  manages_managers: z.object({ requirement: Requirement, quote: Quote }),
  required_certifications: z.array(z.object({ name: z.string(), quote: z.string() })),
  core_stack: z.array(z.string()),
  deliverable_centers_on_stack: z.boolean(),
  deliverable_quote: Quote,
  remote: z.object({
    type: z.enum(['fully_remote', 'remote_with_travel', 'hybrid', 'onsite', 'unclear']),
    countries: z.array(z.string()),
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
  role_focus: z.enum([
    'people_and_delivery',
    'agile_ceremony',
    'flow_and_throughput',
    'developer_productivity',
    'technical_architecture',
    'other',
  ]),
  focus_quote: Quote,
  languages_plus: z.array(z.object({ language: z.string(), quote: z.string() })),
});
export type Extraction = z.infer<typeof Extraction>;

const SYSTEM = `You read one job posting and extract the facts that decide whether an engineering leader qualifies. Report only what the posting says. Never infer a requirement it doesn't state.

Every *_quote field must be copied exactly, word for word, from the posting text: one sentence or bullet, no paraphrase, no ellipses. Use null when the posting doesn't address that fact. Code checks every quote against the posting and discards any that don't match.

Field guidance:
- is_software_engineering_leadership: true only for roles leading software engineers (not hardware, mechanical, civil, manufacturing, sales engineering, or a non-engineering role with a tech title).
- leadership_years: years of people management or engineering leadership asked for, not total experience. "8+ years of software engineering, 3+ managing teams" means leadership min 3, total min 8.
- manages_managers: whether leading managers, directors, or "leaders of leaders" is required, preferred, or not stated.
- required_certifications: only certifications, regulatory approvals, or clearances listed as required (e.g. FDA, IEC 62304, ISO 13485, security clearance). Leave out anything listed as a plus.
- deliverable_centers_on_stack: true when the job's main deliverable is a specific technology effort (e.g. a Kubernetes migration, a Rails monolith, Rust performance work), not when a stack is merely mentioned.
- remote.type: judge from the text, not the location tag. A posting tagged remote whose text requires office days is hybrid. Remote with occasional travel is remote_with_travel. countries: where the hire may live, if stated.
- comp: base salary range if stated, in whole currency units per year.
- company_stage: early (seed to Series A, or under ~50 people), growth (Series B to D), late (late private), public. unknown if not stated.
- domain: the industry or field the product serves, in a few words (e.g. "commercial insurance underwriting", "legal research", "developer tools"). null if unclear.
- ai_product: true when the product itself is built on AI or machine learning (not when AI is only used internally or mentioned in passing).
- employment_type: full_time unless the posting says contract, fractional, interim, or part-time.
- travel_percent.max: the most travel stated, as a percent (e.g. "up to 25% travel" is 25). null if not stated.
- org_size.engineers_led: how many engineers the role leads, directly or through managers, if stated (e.g. "an org of 60 engineers" is 60).
- org_size.bucket: the size of what the role leads, from the number or from how the posting describes the reporting structure. team = one team of up to ~15, leading engineers directly; multi_team = several teams (~16-50), often through tech leads or a few managers; org = ~51-150, managers of managers; large_org = 150+, or directors reporting in. unknown when the posting gives neither a number nor a structure.
- specialist_background: a deep specialist background the role requires beyond leading software teams (e.g. ML research, embedded systems, low-latency trading, deep performance engineering, mobile native, compilers, distributed databases). area null when none.
- role_focus: what the job is mostly about. agile_ceremony = running Scrum/SAFe ceremonies, sprint planning, agile coaching; flow_and_throughput = cycle time, bottlenecks, flow metrics; developer_productivity = how engineers work, tooling, internal platforms, developer experience; technical_architecture = hands-on architecture is the main job; people_and_delivery = leading teams that ship product.
- languages_plus: spoken languages listed as required or a plus (e.g. Spanish), with the quote.`;

let client: Anthropic | undefined;

export async function extract(p: Posting): Promise<Extraction> {
  client ??= new Anthropic();
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: betaZodOutputFormat(Extraction) },
    system: SYSTEM,
    messages: [{ role: 'user', content: postingPrompt(p) }],
  });
  if (response.stop_reason === 'refusal') throw new ExtractionRejected(`refused: ${p.id}`);
  if (response.stop_reason === 'max_tokens') throw new ExtractionRejected(`truncated: ${p.id}`);
  if (!response.parsed_output) throw new ExtractionRejected(`unparsed: ${p.id}`);
  return response.parsed_output;
}

export function postingPrompt(p: Posting): string {
  return [
    `Company: ${p.companyName}`,
    `Title: ${p.title}`,
    `Location: ${p.location}`,
    p.workplace ? `Workplace (from the job board): ${p.workplace}` : '',
    p.comp ? `Compensation (from the job board): ${p.comp}` : '',
    '',
    '<posting>',
    p.text,
    '</posting>',
  ]
    .filter((line) => line !== '')
    .join('\n');
}

/** A quote counts only if it appears in the posting (or its header fields) after whitespace/punctuation normalization. */
export function quoteVerified(quote: string | null, p: Posting): boolean {
  if (!quote) return false;
  const haystack = normalizeForMatch([p.title, p.location, p.workplace, p.comp, p.text].join('\n'));
  return haystack.includes(normalizeForMatch(quote));
}
