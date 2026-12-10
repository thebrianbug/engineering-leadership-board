import { expect, test } from 'bun:test';
import { htmlToText } from '../src/text.ts';

test('decodes Greenhouse-style escaped HTML, including entities beyond the common few', () => {
  const escaped = '&lt;p&gt;Caf&amp;eacute; &amp;amp; Co&amp;reg; builds AI&amp;trade; tools.&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Lead 8&amp;ndash;12 engineers&lt;/li&gt;&lt;/ul&gt;';
  expect(htmlToText(escaped)).toBe('Café & Co® builds AI™ tools.\n\n- Lead 8–12 engineers');
});
