# Implementation order

The user approved milestones 1–3 as Phase 00 work and requested a GitHub main push. Application implementation is complete; owner decisions, Docker execution, backup/restore rehearsal and public-launch review remain pending. Later milestones remain proposed.

1. Fix the two observed lint errors without global suppression. Establish type/build checks and meaningful test scripts. Select project license and hosting/storage target.
2. Implement validated server-side release configuration. Test direct-route and backend denial for every mode/flag combination.
3. Implement Phase 00 persistent waitlist, atomic deduplication, shared rate limits, privacy notice, restricted export and accessible states. Package self-hosting and verify backup/restore.
4. Validate Phase 01 on a small authorized evidence corpus. Review a pinned engine revision, dependencies, notices and network boundaries before adoption.
5. Implement bounded discovery, explicit uncertainty, removal and retention. Launch finder beta after security and evidence tests pass.
6. Evaluate demand for Phase 02. Build Phase 03 REST/MCP adapters over shared services, not separate engines.
7. Consider workspaces and outreach only after separate approval.

Repository handoff files are usable now. A read-only context MCP server could be separately prioritized before Phase 03 without enabling contact discovery.

Open decisions: project license, GitHub URL, deployment/storage, beta identity, admin identity, retention periods and whether context MCP should precede product MCP.
