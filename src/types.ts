export type Ats = 'greenhouse' | 'ashby' | 'lever';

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
}
