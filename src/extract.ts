import OpenAI from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod';
import { Extraction } from './extraction.ts';
import { postingHeader } from './match.ts';
import type { Posting } from './types.ts';

export { Extraction };

/**
 * Any provider with an OpenAI-compatible chat API works. The default is Gemini, whose free tier covers a daily run;
 * postings are public, so the free tier's use of prompts to improve Google's products exposes nothing about a reader.
 */
export const BASE_URL = process.env.EXTRACT_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai/';
export const MODEL = process.env.EXTRACT_MODEL || 'gemini-3.5-flash-lite';
export const API_KEY = process.env.EXTRACT_API_KEY || process.env.GEMINI_API_KEY || '';

/** The model answered but gave nothing usable (refusal, truncation, unparseable). Retrying the same text won't help. */
export class ExtractionRejected extends Error {}

/**
 * Whether a failed extraction would fail the same way on the same posting text: a rejection, or a request the API
 * refuses as invalid. Rate limits, overloads, network errors, and account problems are worth retrying next run.
 */
export function isPermanentFailure(err: unknown): boolean {
  if (err instanceof ExtractionRejected) return true;
  if (isAccountFailure(err)) return false;
  return err instanceof OpenAI.APIError && (err.status === 400 || err.status === 413 || err.status === 422);
}

/**
 * How long to wait after a per-minute rate limit (a 429 whose message says "per minute"), from the wait the provider
 * states ("Please retry in 18.1s"), else a minute. Null for anything else, including a daily quota. Gemini's free tier
 * counts requests its own way, so a run paced under its limit can still trip it now and then.
 */
export function perMinuteLimitWaitMs(err: unknown): number | null {
  if (!(err instanceof OpenAI.APIError) || err.status !== 429 || !/per minute|perminute/i.test(err.message)) return null;
  const stated = err.message.match(/retry in (\d+(?:\.\d+)?)s\b/i);
  return stated ? Math.ceil(Number(stated[1]) * 1000) : 60_000;
}

/**
 * A problem with the account, not the posting: a bad key, no access, no credit, or a quota used up (a 429 after the
 * SDK's own retries, unless it's only the per-minute limit). Some providers send a bad key or no credit as a 400.
 * Every other posting would fail the same way, so the run stops reading.
 */
export function isAccountFailure(err: unknown): boolean {
  if (!(err instanceof OpenAI.APIError)) return false;
  if (err.status === 429) return perMinuteLimitWaitMs(err) === null;
  if (err.status === 401 || err.status === 402 || err.status === 403) return true;
  return /api key|credit balance|billing/i.test(err.message);
}

const SYSTEM = `You read one job posting and extract the facts that decide whether an engineering leader qualifies. Report only what the posting says. Never infer a requirement it doesn't state.

Every *_quote field must be copied exactly, word for word, from the posting text: one sentence or bullet, no paraphrase, no ellipses. The header lines above the posting count, labels included (e.g. "Title: Director of IT", "Workplace (from the job board): On-site"). Use null only when nothing in the posting or its header addresses that fact. Code checks every quote against the posting and discards any that don't match.

Field guidance:
- is_software_engineering_leadership: true only for roles leading software engineers (not hardware, mechanical, civil, manufacturing, sales engineering, an individual contributor role, or a non-engineering role with a tech title). When false, function_quote is required: the sentence that shows it, or the "Title: ..." line when the title itself shows it.
- leadership_years: years of people management or engineering leadership asked for, not total experience. "8+ years of software engineering, 3+ managing teams" means min 3.
- manages_managers: whether leading managers, directors, or "leaders of leaders" is required, preferred, or not stated.
- required_certifications: only certifications, licenses, regulatory approvals, clearances, or background investigations listed as required. Leave out anything listed as a plus. kind: clearance for security clearances and government background investigations (e.g. Secret, Top Secret, Public Trust, a federal background investigation); certification for everything else (e.g. PMP, CISSP, a professional license, FDA, IEC 62304, ISO 13485).
- deliverable_centers_on_stack: true when the job's main deliverable is a specific technology effort (e.g. a Kubernetes migration, a Rails monolith, Rust performance work), not when a stack is merely mentioned.
- remote.type: judge from the text, not the location tag. remote.quote is required for hybrid and onsite: the sentence that says so, or the "Workplace (from the job board): ..." or "Location: ..." header line when the text says nothing. A posting tagged remote whose text requires office days is hybrid. Remote with occasional travel is remote_with_travel. countries: where the hire may live, if stated. office_cities: for hybrid or on-site roles, the cities of the offices the hire would work from, as written (e.g. "Austin, TX"); empty for remote roles.
- comp: base salary range if stated, in whole currency units per year.
- company_stage: early (seed to Series A, or under ~50 people), growth (Series B to D), late (late private), public. unknown if not stated.
- domain: the industry or field the product serves, in a few words (e.g. "developer tools", "online retail", "freight logistics"). null if unclear.
- ai_product: true when the product itself is built on AI or machine learning (not when AI is only used internally or mentioned in passing).
- employment_type: full_time unless the posting says contract, fractional, interim, or part-time.
- travel_percent.max: the most travel stated, as a percent (e.g. "up to 25% travel" is 25). null if not stated.
- org_size.engineers_led: how many engineers the role leads, directly or through managers, if stated (e.g. "an org of 60 engineers" is 60).
- org_size.bucket: the size of what the role leads, from the number or from how the posting describes the reporting structure. team = one team of up to ~15, leading engineers directly; multi_team = several teams (~16-50), often through tech leads or a few managers; org = ~51-150, managers of managers; large_org = 150+, or directors reporting in. unknown when the posting gives neither a number nor a structure.
- specialist_background: a deep specialist background the role requires beyond leading software teams (e.g. ML research, embedded systems, low-latency trading, deep performance engineering, mobile native, compilers, distributed databases). area null when none. When the posting accepts any of several backgrounds, area names every one as written (e.g. "platform, infrastructure, or developer productivity"), and the quote is the sentence that lists them.
- role_focus: what the job is mostly about. agile_ceremony = running Scrum/SAFe ceremonies, sprint planning, agile coaching; flow_and_throughput = cycle time, bottlenecks, flow metrics; developer_productivity = how engineers work, tooling, internal platforms, developer experience; technical_architecture = hands-on architecture is the main job; people_and_delivery = leading teams that ship product.`;

let client: OpenAI | undefined;

export async function extract(p: Posting): Promise<Extraction> {
  // Few SDK retries: each is a request the run's pacer doesn't see, so on a rate limit they make it worse. The run
  // itself waits out a per-minute limit (src/run.ts).
  client ??= new OpenAI({ baseURL: BASE_URL, apiKey: API_KEY, maxRetries: 2 });
  const response = await client.chat.completions.parse({
    model: MODEL,
    reasoning_effort: 'low',
    response_format: zodResponseFormat(Extraction, 'extraction'),
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: postingPrompt(p) },
    ],
  });
  const choice = response.choices[0];
  if (!choice) throw new ExtractionRejected(`no answer: ${p.id}`);
  if (choice.message.refusal) throw new ExtractionRejected(`refused: ${p.id}`);
  if (choice.finish_reason === 'length') throw new ExtractionRejected(`truncated: ${p.id}`);
  if (!choice.message.parsed) throw new ExtractionRejected(`unparsed: ${p.id}`);
  return choice.message.parsed;
}
export function postingPrompt(p: Posting): string {
  return [...postingHeader(p), '<posting>', p.text, '</posting>'].join('\n');
}
