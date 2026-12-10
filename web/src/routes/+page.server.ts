import { loadBoard } from '#lib/server/board.js';
import { db } from '#lib/server/db.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  const sql = db();
  if (!sql) return { configured: false as const };
  return { configured: true as const, ...(await loadBoard(sql)) };
};
