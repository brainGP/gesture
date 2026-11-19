import test from 'node:test';
import assert from 'node:assert/strict';
import { resendFailure } from '../lib/resend-errors.js';

test('Resend testing-recipient failures are distinct from domain failures without leaking email', () => {
  const failure = resendFailure(403, { message: 'You can only send testing emails to your own email address (owner@example.test). To send emails to other recipients, please verify a domain.' });
  assert.equal(failure.code, 'RESEND_TEST_RECIPIENT');
  assert.ok(!failure.error.includes('owner@example.test'));
  assert.equal(resendFailure(403, { message: 'The example.test domain is not verified. Please verify your domain.' }).code, 'RESEND_DOMAIN');
});

test('Resend unknown 403 errors do not falsely accuse the sender', () => {
  assert.equal(resendFailure(403, { message: 'Account suspended' }).code, 'RESEND_REJECTED');
  assert.equal(resendFailure(401).code, 'RESEND_KEY_ACCESS');
  assert.equal(resendFailure(403, { message: 'This API key is restricted' }).code, 'RESEND_KEY_ACCESS');
  assert.equal(resendFailure(429).code, 'RESEND_RATE_LIMIT');
  assert.equal(resendFailure(422).code, 'RESEND_VALIDATION');
  assert.equal(resendFailure(502, null).code, 'RESEND_REJECTED');
});
