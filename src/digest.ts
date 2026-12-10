import type { Reason } from './screen.ts';

export interface DigestItem {
  title: string;
  company: string;
  location: string;
  comp: string | null;
  url: string;
  verdict: 'pass' | 'stretch';
  reasons: Reason[];
  score: number;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function item(i: DigestItem): string {
  const reasons = i.reasons
    .map((r) => {
      const mark = { pass: '✓', stretch: '~', fail: '✗', info: '•' }[r.outcome];
      const quote = r.quote
        ? `<br><span style="color:#666">“${esc(r.quote)}”${r.verified ? '' : ' <b>(unverified)</b>'}</span>`
        : '';
      return `<li>${mark} <b>${esc(r.rule)}</b>: ${esc(r.note)}${quote}</li>`;
    })
    .join('');
  const meta = [i.company, i.location, i.comp].filter(Boolean).map((s) => esc(s!)).join(' · ');
  return `<div style="margin:0 0 20px"><a href="${esc(i.url)}" style="font-size:16px;font-weight:bold">${esc(i.title)}</a><br>${meta}<ul style="margin:6px 0;padding-left:18px">${reasons}</ul></div>`;
}

export function renderDigest(items: DigestItem[], date: string): { subject: string; html: string } {
  const pass = items.filter((i) => i.verdict === 'pass');
  const stretch = items.filter((i) => i.verdict === 'stretch');
  const section = (name: string, list: DigestItem[]) =>
    list.length ? `<h2>${name} (${list.length})</h2>${list.map(item).join('')}` : '';
  return {
    subject: `Engineering Leadership Board ${date}: ${pass.length} pass, ${stretch.length} stretch`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:680px">${section('Pass', pass)}${section('Stretch', stretch)}<p style="color:#888;font-size:12px">Every listing links to the employer's own site. Confirm details there before applying. Company list includes the LastRound AI ATS directory (CC BY 4.0).</p></div>`,
  };
}

/** Sends via Resend's REST API. Returns false (and the caller saves the HTML locally) when not configured. */
export async function sendDigest(subject: string, html: string): Promise<boolean> {
  const { RESEND_API_KEY, DIGEST_TO, DIGEST_FROM } = process.env;
  if (!RESEND_API_KEY || !DIGEST_TO || !DIGEST_FROM) return false;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: DIGEST_FROM, to: DIGEST_TO, subject, html }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
  return true;
}
