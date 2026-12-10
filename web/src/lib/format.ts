const MONTHS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-09" → "Dec 9". Works on the date string, so no time zone can shift the day. */
export const shortDate = (d: string) => `${MONTHS[Number(d.slice(5, 7))]} ${Number(d.slice(8, 10))}`;

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
