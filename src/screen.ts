import { quoteVerified, type Extraction } from './extract.ts';
import { ORG_SIZES, orgSizeFromCount, type OrgSize, type Profile } from './profile.ts';
import { wordMatch } from './text.ts';
import type { Posting } from './types.ts';

export type Outcome = 'pass' | 'stretch' | 'fail';

export interface Reason {
  rule: string;
  /** 'info' labels a role (e.g. "Contract") without affecting the verdict. */
  outcome: Outcome | 'info';
  note: string;
  quote: string | null;
  verified: boolean;
}

export interface Screen {
  verdict: Outcome;
  reasons: Reason[];
  /** Higher sorts first in the digest. */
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

export function screen(e: Extraction, p: Posting, profile: Profile, now = new Date()): Screen {
  const reasons: Reason[] = [];

  /** A fail needs a quote that really is in the posting; otherwise it drops to stretch for a human check. */
  const add = (rule: string, outcome: Outcome, note: string, quote: string | null) => {
    const verified = quoteVerified(quote, p);
    if (outcome === 'fail' && !verified) {
      reasons.push({ rule, outcome: 'stretch', note: `${note} (quote not found in posting; check by hand)`, quote, verified });
    } else {
      reasons.push({ rule, outcome, note, quote, verified });
    }
  };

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

  if (e.total_years.min !== null && e.total_years.min > profile.totalYears + 2) {
    add('total years', 'stretch', `${e.total_years.min}+ years total`, e.total_years.quote);
  }

  if (!profile.managesManagers) {
    if (e.manages_managers.requirement === 'required') {
      add('managing managers', 'fail', 'Managing managers required', e.manages_managers.quote);
    } else if (e.manages_managers.requirement === 'preferred') {
      add('managing managers', 'pass', 'Managing managers only preferred', e.manages_managers.quote);
    }
  }

  for (const cert of e.required_certifications) {
    add('certification', 'fail', `Requires ${cert.name}`, cert.quote);
  }

  if (e.deliverable_centers_on_stack) {
    // Whole-word match: plain substring matching let "Ruby on Rails" match "ai" (r-ai-ls).
    const known = e.core_stack.some((s) => profile.knownStack.some((k) => wordMatch(s, k)));
    if (!known) {
      add('stack', 'fail', `Main deliverable centers on ${e.core_stack.join(', ') || 'an unfamiliar stack'}`, e.deliverable_quote);
    }
  }

  // The board covers remote roles only (see src/profile.ts).
  const r = e.remote;
  if (r.type === 'hybrid' || r.type === 'onsite') {
    add('remote', 'fail', r.type === 'hybrid' ? 'Hybrid' : 'On-site', r.quote);
  } else if (r.type === 'unclear') {
    add('remote', 'stretch', 'Remote status unclear', r.quote);
  } else {
    add('remote', 'pass', r.type === 'fully_remote' ? 'Fully remote' : 'Remote with travel', r.quote);
  }
  const hireable = [...profile.countries, ...ANYWHERE];
  if (r.countries.length > 0 && !r.countries.some((c) => hireable.some((k) => wordMatch(c, k)))) {
    add('location', 'fail', `Limited to ${r.countries.join(', ')}`, r.quote);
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
    add('level × stage', 'stretch', 'Level unclear', null);
  }

  const emp = e.employment_type;
  if (emp.type !== 'full_time') {
    const label = { contract: 'Contract', fractional: 'Fractional', part_time: 'Part-time', unclear: 'Employment type unclear' }[emp.type];
    if (profile.fullTimeOnly && emp.type !== 'unclear') add('employment', 'fail', label, emp.quote);
    else reasons.push({ rule: 'employment', outcome: 'info', note: label, quote: emp.quote, verified: quoteVerified(emp.quote, p) });
  }

  if (e.travel_percent.max !== null && e.travel_percent.max > profile.maxTravelPercent) {
    add('travel', 'fail', `Up to ${e.travel_percent.max}% travel`, e.travel_percent.quote);
  }

  // A stated number decides the size deterministically; otherwise use the AI's read of the structure.
  const led = e.org_size.engineers_led;
  const size: OrgSize | null = led !== null ? orgSizeFromCount(led) : e.org_size.bucket === 'unknown' ? null : e.org_size.bucket;
  if (size) {
    const note = `Leads ${ORG_SIZES[size].label}${led !== null ? `, ~${led} stated` : ''}`;
    const order = Object.keys(ORG_SIZES) as OrgSize[];
    if (profile.orgSizeMax !== null && order.indexOf(size) > order.indexOf(profile.orgSizeMax)) {
      add('org size', 'stretch', note, e.org_size.quote);
    } else {
      reasons.push({ rule: 'org size', outcome: 'info', note, quote: e.org_size.quote, verified: quoteVerified(e.org_size.quote, p) });
    }
  }

  const sb = e.specialist_background;
  if (sb.area && sb.requirement !== 'not_stated' && !profile.knownSpecialties.some((k) => wordMatch(sb.area!, k))) {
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
    reasons.push({ rule: 'niche', outcome: 'pass', note, quote: e.domain_quote, verified: quoteVerified(e.domain_quote, p) });
  }
  if (max !== null && sameCurrency && max >= profile.targetComp) score += 0.5;
  const language = e.languages_plus.find((l) => profile.languages.some((k) => wordMatch(l.language, k)));
  if (language) {
    score += 0.5;
    reasons.push({ rule: 'language', outcome: 'pass', note: `${language.language} wanted`, quote: language.quote, verified: quoteVerified(language.quote, p) });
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
