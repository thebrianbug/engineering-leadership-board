import type { BoardItem } from '#lib/types.js';
import type postgres from 'postgres';

/** Every open posting with an extraction, newest first. Screening happens in the browser. */
export async function loadBoard(sql: postgres.Sql): Promise<{ items: BoardItem[]; today: string; checked: string | null }> {
  const [items, [day]] = await Promise.all([
    sql<BoardItem[]>`
      select p.id, p.title, c.name as company, p.location, p.comp, p.url, p.extraction,
        coalesce(p.verified_quotes, '[]'::jsonb) as verified,
        coalesce(p.offices, '[]'::jsonb) as offices,
        coalesce(p.location_countries, '[]'::jsonb) as "locationCountries",
        to_char(p.first_seen, 'YYYY-MM-DD') as "firstSeen",
        to_char(p.last_seen, 'YYYY-MM-DD') as "lastSeen",
        to_char(p.posted_at, 'YYYY-MM-DD') as "postedAt"
      from postings p join companies c on c.id = p.company_id
      where p.closed_on is null and p.skipped_reason is null and p.extraction is not null
      order by p.first_seen desc`,
    sql<{ today: string; checked: string | null }[]>`
      select to_char(current_date, 'YYYY-MM-DD') as today,
        to_char(max(last_seen), 'YYYY-MM-DD') as checked
      from postings`,
  ]);
  return { items: [...items], today: day.today, checked: day.checked };
}
