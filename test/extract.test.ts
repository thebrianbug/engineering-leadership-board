import Anthropic from '@anthropic-ai/sdk';
import { expect, test } from 'bun:test';
import { ExtractionRejected, isPermanentFailure } from '../src/extract.ts';

const apiError = (status: number) => Anthropic.APIError.generate(status, undefined, `status ${status}`, new Headers());

test('rejections and invalid requests are permanent: the same text would fail again', () => {
  expect(isPermanentFailure(new ExtractionRejected('refused: x'))).toBe(true);
  expect(isPermanentFailure(apiError(400))).toBe(true);
});

test('rate limits, overloads, credentials, and network errors are retried next run', () => {
  for (const status of [401, 403, 429, 500, 529]) expect(isPermanentFailure(apiError(status))).toBe(false);
  expect(isPermanentFailure(new Anthropic.APIConnectionError({ message: 'socket hang up' }))).toBe(false);
  expect(isPermanentFailure(new Error('database down'))).toBe(false);
});
