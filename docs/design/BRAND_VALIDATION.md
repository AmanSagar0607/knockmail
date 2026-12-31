# Brand refresh validation

Status: implemented assets and shared UI changes; final human art approval and exhaustive accessibility/physical-device review remain pending. The user's latest instruction prioritizes the real search backend, not more UI iteration. See [current design decisions](../../DESIGN.md) and [backend evidence](../SEARCH_BACKEND.md).

## Observed checks

| Check | Outcome |
| --- | --- |
| Asset structure | 310 SVG files parsed; no embedded raster images/scripts/foreign objects or duplicate IDs; references constrained to local geometry. |
| Character delivery | Six companions, seventeen state masters each; transparent 4096px PNG and 2048px WebP dimensions/alpha checked. ICO/ICNS and package JSON validated. |
| Semantic colour pairs | Fourteen normal-text/action/input/focus pairs measured in both themes. Normal text/action at least6.1:1 for measured primary pairs; required boundaries/focus at least3.29:1. Exact values in validation.json. This is not a complete page audit. |
| Types/lint/build | Passed for the combined application/backend. Production build contains28 routes including the three new backend endpoints. |
| Unit/API regression | Final207 passed,2 optional skipped. |
| Existing browser suites | Finder13,domain search6,verifier5,auth4 passed after the shared UI consolidation. The later new-backend HTTP check is documented separately. |
| Homepage | Eight light/dark combinations at1440/768/390/320px captured without horizontal overflow after the grid fixes; keyboard FAQ/entry and catalogue interactions checked. |
| Wider page capture | An initial broader capture encountered transient duplicate streamed main elements in the review script. Its wait selector was refined; an exhaustive post-refinement run is not claimed. User redirected priority to backend. |
| Backend real data | First complete fresh-database live check passed on four Wikidata records; subsequent fresh ingestion hit maxlag twice and stopped safely. See backend doc; no misleading success or coverage claim. |
| Privacy | Delivery ZIP is built from an explicit asset/design-file allowlist; databases,environment files,session storage and raw contact searches are excluded. |

## Screenshots

- [Consolidated hero](../../design/screenshots/home-hero.png)
- [Homepage desktop light](../../design/screenshots/home-desktop-light.png)
- [Homepage mobile dark](../../design/screenshots/home-mobile-dark.png)
- [Finder desktop light](../../design/screenshots/finder-desktop-light.png)
- [Finder mobile dark](../../design/screenshots/finder-mobile-dark.png)
- [Rejected colourful composition](../../design/screenshots/before/colourful-home-desktop.png)

Finder screenshots use explicit reserved-domain test fixtures,not real contact searches. Earlier study screenshots/boards in the package document exploration rather than a final approval. The source/index backend was tested through HTTP and CLI,not a new people-search UI.

## Known limits

Pose sheets are draft vector silhouette studies,not photorealistic plush renders or manufacturing turnarounds. Complex rigs,eye tracking,sound,native apps,billing and public MCP are not delivered. No formal screen-reader audit,trademark clearance,WCAG conformance,100/100score or universal search-coverage claim is made. Before publication,finish the full page/state review and obtain human approval of the final visual direction.

Run `python scripts/validate-brand.py` for asset/contrast integrity and `python scripts/package-brand.py` to rebuild the asset ZIP. The offline catalogue at `packages/brand/review.html` embeds its own artwork. Source generators require the full repository and its existing dependencies.
