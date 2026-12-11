// The pipeline's own types, so the board and the pipeline can't drift apart.
import type { Extraction } from '../../../src/extraction.ts';
import type { Screen } from '../../../src/screen.ts';
import type { Outcome, Reason } from '../../../src/types.ts';

export type { Extraction, Outcome, Reason };

/** One open, extracted posting, as the server sends it. The browser screens it. */
export interface BoardItem {
  id: string;
  title: string;
  company: string;
  location: string;
  comp: string | null;
  url: string;
  firstSeen: string; // YYYY-MM-DD
  lastSeen: string; // YYYY-MM-DD
  postedAt: string | null; // YYYY-MM-DD
  extraction: Extraction;
  /** The extraction's quotes that the pipeline found in the posting text. */
  verified: string[];
  /** Office coordinates placed by the pipeline (src/geo.ts). */
  offices: { name: string; lat: number; lon: number; country?: string }[];
  /** ISO codes of the countries the job board's location names, from the pipeline (src/geo.ts). */
  locationCountries: string[];
}

export type ScreenedItem = BoardItem & Screen;
