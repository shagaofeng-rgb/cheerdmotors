# Storefront operations release checks

## Production prerequisites

- Keep the canonical host `cheerdmotors.com` and the `cheerdmotors` Vercel project. Keep `/api/cron/google-search` at `0 9 * * 1` (Monday 17:00 Beijing time). Do not enable a News or Blog cron. The authenticated external Blog webhook remains available.
- Configure `RESEND_API_KEY` (sending scope) and `RESEND_FROM` (address on a verified sending domain) in the Vercel Production environment. The notification recipient stays `info@cheerdmotos.com`. Never put a provider credential in the repository, logs, a test fixture, or a report.
- A notification can be `skipped`, `failed`, or `accepted` by the provider independently of whether the inquiry or order was saved. Review **System Settings > Notification History** and use the provider's delivery status plus the receiving mailbox for the controlled smoke test. Do not bulk resend historical notifications.
- Checkout saves a manual order request; it does not collect payment or reserve inventory. Refunds and authorizations require a real payment integration and are not simulated. Admin orders preserve prior single-item records and show line items for new orders.

## Release and rollback

1. Record the current production deployment and commit and verify the encrypted KV backup. The new code uses additive lists and indexes; it does not require a destructive migration or data reset.
2. Run `pnpm build`, `pnpm audit --prod`, and the Playwright suite against a local production build using isolated storage and provider test doubles. Normal browser regression tests do not need production credentials. `tests/operations.spec.ts` only enables writes with an explicit `COWIN_WRITE_TESTS=1`, a loopback base URL, and an isolated data/evidence directory. The provider preload in `tests/fixtures/mock-providers.mjs` refuses non-isolated storage. Never run the write suite against production.
3. Before promoting, validate the configured sender with a single controlled mail test, verify the inbox and the provider result, and confirm the rollout source is the tested Git commit. A missing or unverified sender is a release blocker for notification work. A provider HTTP success alone is not proof of inbox delivery.
4. After promotion, verify the custom domain serves the intended deployment; recheck the unchanged home layout, all nine mobile product tab groups, order summary and protected admin routes. Check three sitemap endpoints and robots, real data cutoffs, and notification errors. Do not trigger Google indexing requests or manually rerun the weekly schedule for smoke testing.
5. Roll back the deployment to the previous Vercel production version if required. Do not automatically restore an older KV snapshot over newer submissions. The prior dashboard does not read the new inquiry list or display individual lines on a multi-item order. Preserve those records and reconcile writes since the snapshot before operational follow-up.
