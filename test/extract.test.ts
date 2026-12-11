import { expect, test } from 'bun:test';
import OpenAI from 'openai';
import { ExtractionRejected, isAccountFailure, isPermanentFailure, perMinuteLimitWaitMs } from '../src/extract.ts';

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

// Real case (2026-12-11): a backlog read hit Gemini's free tier per-minute limit after about 40 reads and the run
// stopped as if the account were broken. A per-minute limit clears in seconds: wait and go on.
const perMinute = apiError(
  429,
  '429 You exceeded your current quota, please check your plan and billing details. * Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 15, model: gemini-3.5-flash-lite, description: Generate content requests per minute limit exceeded on Free Tier. Please retry in 18.104188076s.',
);
const perDay = apiError(
  429,
  '429 You exceeded your current quota. * Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 500, model: gemini-3.5-flash-lite, description: Generate content requests per day limit exceeded on Free Tier. Please retry in 3h12m.',
);

test('a per-minute rate limit is a wait, not an account problem', () => {
  expect(perMinuteLimitWaitMs(perMinute)).toBe(18_105);
  expect(isAccountFailure(perMinute)).toBe(false);
  expect(isPermanentFailure(perMinute)).toBe(false);
});

test('a per-minute limit with no stated wait waits a minute', () => {
  expect(perMinuteLimitWaitMs(apiError(429, 'Requests per minute limit exceeded.'))).toBe(60_000);
});

test('a daily quota, or a 429 that says neither, still stops the run', () => {
  for (const err of [perDay, apiError(429)]) {
    expect(perMinuteLimitWaitMs(err)).toBeNull();
    expect(isAccountFailure(err)).toBe(true);
  }
  expect(perMinuteLimitWaitMs(apiError(500, 'requests per minute'))).toBeNull();
});
