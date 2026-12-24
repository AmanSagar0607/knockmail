# Release strategy

Intended default: waitlist with unfinished tools disabled. Runtime enforcement is not implemented. Implement [feature policy](FEATURE_FLAGS.md) before deploying signup/discovery endpoints.

Private beta requires identity and explicit admission. Public beta requires evidence-quality checks, network safeguards, privacy/removal handling and accessible failures. Public release should follow observed beta outcomes rather than feature count.

Every release must document active capabilities, migrations, backup needs and rollback steps. Rollback must preserve waitlist data. Maintenance must disable backend operations, not just replace the homepage.
