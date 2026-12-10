// No imports here: the board in web/ imports this file, so it must not pull in Bun-only or AI code.

export type Ats = 'greenhouse' | 'ashby' | 'lever';

export type Outcome = 'pass' | 'stretch' | 'fail';

/** One line of a screen verdict, with the quote it rests on. */
export interface Reason {
  rule: string;
  /** 'info' labels a role (e.g. "Contract") without affecting the verdict. */
  outcome: Outcome | 'info';
  note: string;
  quote: string | null;
  verified: boolean;
}

export interface Company {
  id: number;
  ats: Ats;
  slug: string;
  name: string;
}

/** One posting, normalized across ATS vendors. `text` is the plain text the AI reads and quotes from. */
export interface Posting {
  id: string; // `${ats}:${slug}:${vendorJobId}`
  companyId: number;
  companyName: string;
  title: string;
  location: string;
  /** Structured remote/hybrid/onsite flag when the ATS gives one (Ashby, Lever); null for Greenhouse. */
  workplace: string | null;
  url: string;
  /** Structured pay summary when the ATS gives one (Ashby). */
  comp: string | null;
  text: string;
  postedAt: string | null;
  /** The job board's department and team ("Product / Engineering"), when it gives one. Orders the model's queue. */
  department: string | null;
}
