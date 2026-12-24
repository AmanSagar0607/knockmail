# Release strategy

Implemented default: waitlist with unfinished tools disabled. [Feature policy](FEATURE_FLAGS.md) controls homepage and signup handler. Missing tool pages/handlers return 404; flags cannot launch them. Production collection needs HTTPS origin and privacy contact. Admin export/removal need independent bearer authorization and are denied during maintenance.

Private beta requires identity and explicit admission. Public beta requires evidence-quality checks, network safeguards, privacy/removal handling and accessible failures. Public release should follow observed beta outcomes rather than feature count.

Every release must document active capabilities, migrations, backup needs and rollback steps. Rollback must preserve waitlist data. Maintenance must disable backend operations, not just replace the homepage.
