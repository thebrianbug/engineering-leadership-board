/**
 * The screen: plain rules that judge one extraction against one reader's profile. No server-only imports, so the
 * board runs it in the browser and re-screens every role whenever the reader changes a setting.
 */
import { countryCode, countryName, regionsNamed } from './countries.ts';
import type { Extraction } from './extraction.ts';
import { wordMatch } from './match.ts';
import { ORG_SIZES, orgSizeFromCount, type OrgSize, type Profile } from './profile.ts';
import type { Outcome, Reason } from './types.ts';

export type { Outcome, Reason };

/** What the screen needs besides the extraction. The title is the quote for level rules. */
export interface ScreenRole {
  title: string;
  /** The location the job board lists. A fact from the job board, not the model, so it needs no quote check. */
  location: string;
  /** Office coordinates from the job board's location and cities the posting names (src/geo.ts). Empty = unknown. */
  offices: { name: string; lat: number; lon: number }[];
  /** ISO codes of the countries the job board's location names (src/geo.ts). Empty = it names none ("Remote"). */
  locationCountries: string[];
  postedAt: string | null;
}

/** Whether a quote really is in the posting. The server checks quotes against the full text (see match.ts). */
export type Verify = (quote: string | null) => boolean;

export interface Screen {
  verdict: Outcome;
  reasons: Reason[];
  /** Higher sorts first on the board. */
  score: number;
}

/**
 * How far past the reader's own leadership years a posting may ask. Postings routinely ask for more
 * than they need, so asking up to 1.5 years more still passes, and up to 3.5 more is a stretch.
 */
const LEADERSHIP_PASS_MARGIN = 1.5;
const LEADERSHIP_STRETCH_MARGIN = 3.5;

/** Posting countries that mean "hire from anywhere". */
const ANYWHERE = ['anywhere', 'worldwide', 'global'];

export function screen(e: Extraction, p: ScreenRole, profile: Profile, verify: Verify, now = new Date()): Screen {
  const reasons: Reason[] = [];

  /** A fail needs a quote that really is in the posting; otherwise it drops to stretch for a human check. */
  const add = (rule: string, outcome: Reason['outcome'], note: string, quote: string | null) => {
    const verified = verify(quote);
    if (outcome === 'fail' && !verified) {
      const why = quote === null ? 'no quote given' : 'quote not found in posting';
      reasons.push({ rule, outcome: 'stretch', note: `${note} (${why}; check by hand)`, quote, verified });
    } else {
      reasons.push({ rule, outcome, note, quote, verified });
    }
  };

  // The board's scope, not a filter: like the title prefilter, it decides what the board covers. Still shown under Fail
  // with its quote, so a wrong call by the model can be caught.
  if (!e.is_software_engineering_leadership) {
    add('function', 'fail', 'Not software engineering leadership', e.function_quote);
  }

  const ly = e.leadership_years;
  if (ly.min !== null && ly.requirement !== 'not_stated') {
    const required = ly.requirement === 'required';
    if (ly.min <= profile.leadershipYears + LEADERSHIP_PASS_MARGIN) {
      add('leadership years', 'pass', `${ly.min}+ years leading (${ly.requirement})`, ly.quote);
    } else if (ly.min <= profile.leadershipYears + LEADERSHIP_STRETCH_MARGIN || !required) {
      add('leadership years', 'stretch', `${ly.min}+ years leading (${ly.requirement})`, ly.quote);
    } else {
      add('leadership years', 'fail', `${ly.min}+ years leading, required`, ly.quote);
    }
  }

  if (!profile.managesManagers) {
    if (e.manages_managers.requirement === 'required') {
      add('managing managers', 'fail', 'Managing managers required', e.manages_managers.quote);
    } else if (e.manages_managers.requirement === 'preferred') {
      add('managing managers', 'pass', 'Managing managers only preferred', e.manages_managers.quote);
    }
  }

  for (const cert of e.required_certifications) {
    const reject = cert.kind === 'clearance' ? profile.rejectClearances : profile.rejectCertifications;
    add(cert.kind, reject ? 'fail' : 'info', `Requires ${cert.name}`, cert.quote);
  }

  // An empty list in the profile means "don't check" (stack, specialties, countries).
  if (e.deliverable_centers_on_stack && profile.knownStack.length > 0) {
    // Whole-word match: plain substring matching let "Ruby on Rails" match "ai" (r-ai-ls).
    const known = e.core_stack.some((s) => profile.knownStack.some((k) => wordMatch(s, k)));
    if (!known) {
      add('stack', 'fail', `Main deliverable centers on ${e.core_stack.join(', ') || 'an unfamiliar stack'}`, e.deliverable_quote);
    }
  }

  // Remote, hybrid, on-site: whichever the reader picked (none picked: don't check), offices near the places they list.
  const r = e.remote;
  const allows = (kind: (typeof profile.workplaces)[number]) => profile.workplaces.length === 0 || profile.workplaces.includes(kind);
  if (r.type === 'fully_remote' || r.type === 'remote_with_travel') {
    add('remote', allows('remote') ? 'pass' : 'fail', r.type === 'fully_remote' ? 'Fully remote' : 'Remote with travel', r.quote);
  } else if (r.type === 'unclear') {
    const anyKind = allows('remote') && allows('hybrid') && allows('onsite');
    add('remote', anyKind ? 'info' : 'stretch', 'Remote status unclear', r.quote);
  } else {
    const allowed = allows(r.type);
    add('remote', allowed ? 'info' : 'fail', r.type === 'hybrid' ? 'Hybrid' : 'On-site', r.quote);
    if (allowed && profile.home) {
      // Offices come from the job board's location and from cities the posting names, placed by code (src/geo.ts).
      const home = profile.home;
      const nearest = p.offices
        .map((o) => ({ ...o, miles: Math.round(milesBetween(home, o)) }))
        .sort((a, b) => a.miles - b.miles)[0];
      if (!nearest) {
        add('office', 'stretch', `Office location unknown (${p.location || 'not listed'}), check by hand`, null);
      } else if (nearest.miles <= profile.maxMiles) {
        reasons.push({ rule: 'office', outcome: 'pass', note: `Office in ${nearest.name}, ${nearest.miles} mi away`, quote: null, verified: true });
      } else {
        reasons.push({ rule: 'office', outcome: 'fail', note: `Office in ${nearest.name}, ${nearest.miles} mi away`, quote: null, verified: true });
      }
    } else if (allowed) {
      reasons.push({ rule: 'office', outcome: 'info', note: 'Office distance not checked: set your home under Work style', quote: null, verified: true });
    }
  }
  // Where the role hires: the countries the posting's text names decide when it names any. When it names none, the job
  // board's own location does: a company that posts one remote role once per country ("Thailand", "Vietnam") means
  // each copy hires there, and so does a region it names ("Remote - Europe"), if the region holds none of the reader's
  // countries. The job board's location also decides when the posting's countries rest on a quote that isn't in the
  // posting. Region words a reader picks ("Europe", "EMEA") match postings' words only.
  const hireable = [...profile.countries, ...ANYWHERE];
  /** Judges the job board's location: false when it names no country or region, or the reader picked none. */
  const judgedByBoard = (): boolean => {
    const picked = new Set(profile.countries.map(countryCode).filter((c) => c !== null));
    const regions = regionsNamed(p.location);
    if (picked.size === 0 || (p.locationCountries.length === 0 && regions.length === 0)) return false;
    const hires = p.locationCountries.some((c) => picked.has(c)) || regions.some((g) => [...picked].some((c) => g.codes.has(c)));
    if (!hires) {
      // The job board's field, quoted the way the posting text presents it to the model (src/match.ts).
      const names = [...p.locationCountries.map(countryName), ...regions.map((g) => g.label)].join(', ');
      reasons.push({
        rule: 'location',
        outcome: 'fail',
        note: `Posted for ${names}`,
        quote: `Location (from the job board): ${p.location}`,
        verified: true,
      });
    }
    return true;
  };
  if (profile.countries.length > 0 && r.countries.length > 0) {
    if (!r.countries.some((c) => hireable.some((k) => wordMatch(c, k)))) {
      if (verify(r.quote) || !judgedByBoard()) add('location', 'fail', `Limited to ${r.countries.join(', ')}`, r.quote);
    }
  } else if (profile.countries.length > 0) {
    judgedByBoard();
  }

  const executive = e.level === 'head' || e.level === 'vp' || e.level === 'svp' || e.level === 'cto';
  if (profile.rejectedLevels.includes(e.level)) {
    // The level comes from the title, so the title is the quote (a null quote would drop the fail to stretch).
    add('level × stage', 'fail', `Level: ${e.level}`, p.title);
  } else if (executive) {
    const stage = e.company_stage;
    const where = stage === 'unknown' ? 'a company of unknown stage' : `a ${stage}-stage company`;
    const outcome: Outcome = profile.executiveStages.pass.includes(stage)
      ? 'pass'
      : profile.executiveStages.stretch.includes(stage)
        ? 'stretch'
        : 'fail';
    add('level × stage', outcome, `${e.level} at ${where}`, e.stage_quote);
  } else if (e.level === 'other') {
    add('level × stage', 'info', 'Level unclear', null);
  }

  // Employment type and org size are labels, not filters: worth seeing, too often unclear or guessed to judge on.
  const emp = e.employment_type;
  if (emp.type !== 'full_time') {
    const label = { contract: 'Contract', fractional: 'Fractional', part_time: 'Part-time', unclear: 'Employment type unclear' }[emp.type];
    reasons.push({ rule: 'employment', outcome: 'info', note: label, quote: emp.quote, verified: verify(emp.quote) });
  }

  if (e.travel_percent.max !== null && e.travel_percent.max > profile.maxTravelPercent) {
    add('travel', 'fail', `Up to ${e.travel_percent.max}% travel`, e.travel_percent.quote);
  }

  // A stated number decides the size deterministically; otherwise use the AI's read of the structure.
  const led = e.org_size.engineers_led;
  const size: OrgSize | null = led !== null ? orgSizeFromCount(led) : e.org_size.bucket === 'unknown' ? null : e.org_size.bucket;
  if (size) {
    const note = `Leads ${ORG_SIZES[size].label}${led !== null ? `, ~${led} stated` : ''}`;
    reasons.push({ rule: 'org size', outcome: 'info', note, quote: e.org_size.quote, verified: verify(e.org_size.quote) });
  }

  // The area is the model's summary; a verified quote can name an alternative the summary dropped ("platform,
  // infrastructure, or developer productivity" summed up as "platform and infrastructure").
  const sb = e.specialist_background;
  const knownSpecialty = (k: string) => wordMatch(sb.area!, k) || (sb.quote !== null && verify(sb.quote) && wordMatch(sb.quote, k));
  if (sb.area && sb.requirement !== 'not_stated' && profile.knownSpecialties.length > 0 && !profile.knownSpecialties.some(knownSpecialty)) {
    add('specialty', sb.requirement === 'required' ? 'fail' : 'stretch', `${sb.requirement === 'required' ? 'Requires' : 'Prefers'} ${sb.area}`, sb.quote);
  }

  if (profile.rejectedFocus.includes(e.role_focus)) {
    add('role focus', 'fail', `Focus: ${e.role_focus.replace(/_/g, ' ')}`, e.focus_quote);
  }

  // Pay is compared only in the profile's currency; an unstated currency is assumed to match.
  const max = e.comp.max;
  const sameCurrency = e.comp.currency === null || e.comp.currency.toUpperCase() === profile.currency.toUpperCase();
  if (profile.minComp !== null && max !== null && sameCurrency && max < profile.minComp) {
    add('pay', 'stretch', `Posted max ${max.toLocaleString()} ${e.comp.currency ?? ''}`.trim(), e.comp.quote);
  }

  const verdict: Outcome = reasons.some((r) => r.outcome === 'fail')
    ? 'fail'
    : reasons.some((r) => r.outcome === 'stretch')
      ? 'stretch'
      : 'pass';

  let score = verdict === 'pass' ? 2 : verdict === 'stretch' ? 1 : 0;
  const niche = e.domain && profile.niches.find((n) => wordMatch(e.domain!, n));
  if (niche && (e.ai_product || !profile.nicheAiOnly)) {
    score += 1;
    const note = `${e.ai_product ? 'AI for ' : ''}${e.domain}`;
    reasons.push({ rule: 'niche', outcome: 'pass', note, quote: e.domain_quote, verified: verify(e.domain_quote) });
  }
  if (p.postedAt) {
    const days = (now.getTime() - new Date(p.postedAt).getTime()) / 86_400_000;
    if (days > 60) {
      score -= 0.5;
      reasons.push({ rule: 'age', outcome: 'info', note: `Posted ${Math.round(days)} days ago`, quote: null, verified: false });
    }
  }

  return { verdict, reasons, score };
}

/** Great-circle distance in miles (haversine). */
export function milesBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
