# Faculty access setup

The public site remains account-free. The faculty teaching view at /faculty is a single Vercel Node.js function. Before the owner configures it, it returns 503 and serves no tutor content. The previous two tutor URLs are answer-free sign-in pointers. The public viva bank is unchanged: its previously published cases, references and approved guides remain public. This restricts access to the faculty interface, not previously published educational facts or saved/printed copies.

## Owner setup (one time; no secrets in Git or chat)

1. In the owner's Google Cloud project, enable a Google OAuth Web application client with the site origin and exact authorised redirect URI **https://www.orthosg.org/faculty/callback**. Request only `openid email`. Configure the consent screen appropriately for your approved faculty (Google-hosted accounts); if using testing mode, add those accounts as Google test users. Do not grant Gmail, Drive or institution access.
2. In the existing OrthoSG Vercel project, configure these **Production-only** environment variables privately:
   - `FACULTY_GOOGLE_CLIENT_ID` (OAuth client ID)
   - `FACULTY_GOOGLE_CLIENT_SECRET` (OAuth client secret)
   - `FACULTY_SESSION_SECRET` (random 32-byte base64url secret, e.g. generate locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`)
   - `FACULTY_EMAIL_ALLOWLIST` (exact, comma-separated approved Google-hosted email accounts; no wildcard/domain-only admission)
3. Do not copy values into files, issues, chats or previews. Approve the production deployment only after reviewing the authentication implementation. Test one approved account and one unapproved account; confirm unauthenticated direct routes, legacy URLs and API calls return no faculty content. Exercise sign-out and a member removal; Vercel environment changes take effect on new deployments. Rotate the session secret to revoke all sessions.
4. Share the direct faculty URL only with approved faculty. No public advertising, sitemap or search index entry. No faculty identity or token in application logs, analytics or stored learning data; browser receives only signed, short-lived HttpOnly cookies. Google receives the sign-in request and Vercel handles transient identity verification, so use only accounts authorised for this purpose.

Google verifies the signed ID token, issuer, audience, expiry, nonce and verified email. The server applies an exact allowlist and checks it again on every request. OAuth state and PKCE bind login to that browser. Login state expires after ten minutes; faculty sessions expire after four hours. Responses have no-store and noindex; no service-worker cache. Logout is a session-bound CSRF-protected POST and clears the browser cookies. The owner's approved allowlist is the sole admission source. No sign-in or membership changes occur from this repository alone.

References: [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), [Vercel Node.js Functions](https://vercel.com/docs/functions/runtimes/node-js), [jose verification](https://github.com/panva/jose/blob/main/docs/jwt/verify/functions/jwtVerify.md).
