# Phase 02: email intelligence

The user subsequently authorized standalone email verification as the next main-application feature. It is implemented with its own release gate, identity checks, independent findings, retention policy and quotas. Optional bounded SMTP probing remains off by default. See [verification](../VERIFICATION.md) for the implemented scope and test limits.

The user subsequently authorized domain search. It is implemented with bounded public-site traversal, evidence, role/unclassified labels, filtering, pagination and optional inline verification. See [domain search](../DOMAIN_SEARCH.md). Company search, pattern exploration, history and controlled CSV workflows remain proposed.
