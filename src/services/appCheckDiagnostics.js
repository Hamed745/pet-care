// App Check errors are raised in the user's browser, not in Vercel functions.
// Never display provider error messages, site keys, tokens or raw request URLs.
// Show only a validated Firebase SDK error code and a useful remediation.
export function getSafeAppCheckDiagnostic(error) {
  const original = error?.cause || error;
  const raw = String(original?.code || "");
  const code = /^[a-zA-Z0-9/_-]{3,80}$/.test(raw) ? raw : "unknown";
  const message = String(original?.message || "");

  if (message.includes("Missing Firebase App Check configuration")) {
    return "Secure AI verification failed (missing site key). Add VITE_RECAPTCHA_ENTERPRISE_SITE_KEY to the Vercel frontend environment and create a new deployment.";
  }
  if (/recaptcha-error|invalid.*site.*key/i.test(code)) {
    return `Secure AI verification failed (Firebase code: ${code}). Check the reCAPTCHA Enterprise Website score key and allowed domains for the exact URL you're visiting.`;
  }
  if (/fetch-status-error|exchange.*token|permission-denied/i.test(code)) {
    return `Secure AI verification failed (Firebase code: ${code}). Verify that this web app is registered in Firebase App Check using the same reCAPTCHA Enterprise site key and Firebase project.`;
  }
  if (/throttled|quota|resource-exhausted/i.test(code)) {
    return `Secure AI verification failed (Firebase code: ${code}). Check your Firebase App Check quota and recent failed verifications; retry after correcting the underlying issue.`;
  }
  return `Secure AI verification failed (Firebase code: ${code}). Open Chrome DevTools > Network, retry the chat, and inspect requests containing recaptcha or exchangeRecaptchaEnterpriseToken. Do not share tokens.`;
}
