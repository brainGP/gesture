// Classify provider failures without revealing the Resend account owner's address.
export function resendFailure(status, payload = {}) {
  const message = typeof payload?.message === 'string' ? payload.message : '';
  if (status === 403 && /only send.*(?:own|your)|testing emails|resend\.dev.*test/i.test(message)) {
    return { code: 'RESEND_TEST_RECIPIENT', error: 'Resend testing mode only sends to the email address associated with your Resend account. Use that email for signup, or verify your own sending domain to email other users.' };
  }
  if (status === 401 || /api.?key.*(?:invalid|not found|restricted)|permission|access.*restricted/i.test(message)) {
    return { code: 'RESEND_KEY_ACCESS', error: 'Resend rejected the API key or its permissions. Check that the key can send from the configured sender domain.' };
  }
  if (status === 403 && /domain.*(?:not verified|verify|unverified)|verify.*domain/i.test(message)) {
    return { code: 'RESEND_DOMAIN', error: 'Resend has not verified this sender domain. Use onboarding@resend.dev to test with your own Resend account email, or verify a domain you own.' };
  }
  if (status === 429) return { code: 'RESEND_RATE_LIMIT', error: 'Resend rate limit reached. Wait a few minutes and try again.' };
  if (status === 422 || status === 400) return { code: 'RESEND_VALIDATION', error: 'Resend rejected the email request. Check sender and recipient formats in Resend Dashboard → Logs.' };
  return { code: 'RESEND_REJECTED', error: `Resend rejected this email (HTTP ${status}). Open Resend Dashboard → Logs to see the exact reason.` };
}
