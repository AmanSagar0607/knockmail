# Privacy requirements

Use public professional information only for bounded requests. Public availability does not establish a lawful processing basis; launch requires appropriate jurisdiction-specific review.

Waitlist fields must be limited to normalized email, timestamp, privacy-notice version, consent where applicable and optional referral source. The notice must explain purpose, retention, processors and removal contact. No preselected marketing consent or consent inferred from finder use.

Proposed retention for policy review: raw crawl buffers deleted when a job ends; result caches at most 24 hours; redacted operational events at most 7 days. Waitlist retention should end within 90 days after launch unless a person separately opts into updates. These are proposed limits, not implemented deletion behavior.

Before launch implement deletion, suppression, cache invalidation and backup-expiry handling. Removal must prevent inappropriate rediscovery without exposing suppressed addresses.

Agent exports must exclude credentials, personal records and raw searches by default. Sharing contact results externally requires explicit user intent, scoped access and a permitted purpose. Preserve provenance and minimize fields. Technical handoffs must contain decisions rather than customer data.
