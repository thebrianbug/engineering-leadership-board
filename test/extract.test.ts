import { expect, test } from 'bun:test';
import OpenAI from 'openai';
import { ExtractionRejected, isAccountFailure, isPermanentFailure } from '../src/extract.ts';

const apiError = (status: number, message = `status ${status}`) =>
  OpenAI.APIError.generate(status, { error: { message } }, message, new Headers());

test('rejections and invalid requests are permanent: the same text would fail again', () => {
  expect(isPermanentFailure(new ExtractionRejected('refused: x'))).toBe(true);
  expect(isPermanentFailure(apiError(400))).toBe(true);
});

test('overloads and network errors are retried next run', () => {
  for (const status of [500, 503]) expect(isPermanentFailure(apiError(status))).toBe(false);
  expect(isPermanentFailure(new OpenAI.APIConnectionError({ message: 'socket hang up' }))).toBe(false);
  expect(isPermanentFailure(new Error('database down'))).toBe(false);
});

test('account problems stop the run and are retried next run, even when sent as a 400', () => {
  // Real case: the first run on an account with no credit got a 400 for every posting and marked them all attempted.
  const noCredit = apiError(400, 'Your credit balance is too low to access the API.');
  const badKey = apiError(400, 'API key not valid. Please pass a valid API key.');
  for (const err of [noCredit, badKey, apiError(401), apiError(403), apiError(429)]) {
    expect(isAccountFailure(err)).toBe(true);
    expect(isPermanentFailure(err)).toBe(false);
  }
  expect(isAccountFailure(apiError(500))).toBe(false);
  expect(isAccountFailure(apiError(400))).toBe(false);
});
