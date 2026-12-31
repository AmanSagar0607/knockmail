> Latest UI direction: warm neutral surfaces, ink typography, blue actions and one shared grid. See `tokens/interface.json` and [design audit](../../DESIGN.md). The character/logo palette remains the identity asset palette.

# KnockMail brand kit

Original geometric logo, outlined wordmark and stitched vector companions for KnockMail. Canonical strategy and UI contracts: [Brand specification](../../docs/design/BRAND.md). Live catalogue: `/brand`. Offline catalogue: [review.html](review.html).

## Rebuild

Run `node scripts/build-brand.mjs`, `node scripts/build-knock-icons.mjs`, then `node scripts/brand-delivery.mjs` from the repository root. The generator uses the existing Next.js Sharp installation; no new dependency is required. Rebuild the delivery ZIP with `python scripts/package-brand.py` after screenshots and documentation are finalized. Validate with `python scripts/validate-brand.py`.

## Inventory

- `tokens/`: colour, typography and motion JSON; semantic app roles live in `src/app/brand.css`.
- `logos/masters/` and `logos/svg/`: horizontal, stacked, symbol, monochrome, inverted and stitched variations. Wordmark lettering is original path geometry, not embedded font text.
- `logos/raster/`: transparent4096px PNG/2048px WebP logo canvases.
- `characters/<id>/masters/` and `svg/`: editable vectors in17states, plus dark and monochrome idle variants.
- `characters/<id>/raster/`: native vector-to-raster exports at4096px PNG,2048px WebP and16–1024px PNG. No low-resolution raster was upscaled.
- `characters/<id>/reference-sheet.svg`: draft vector silhouette/pose studies. These are not approved3D plush manufacturing turnarounds.
- `icons/application/`: PNG,WindowsICO andmacOSICNS. Browser/favicon uses the same symbol.
- `marketing/`: brand board and reusable social/open-graph templates.
- `animations/characters.css`: quiet hover/breathing patterns; SVG idle eye blink respects reduced motion.
- `../../packages/icons/`:30original KnockIcons,individual SVGs,sprite and typed React integration.

Pip/find,Dot/scout,Loop/trace,Rue/check,Flo/queue,Milo/guide share256×256coordinates,eye construction,rounded contours,stitch and fabric-density rules. Stable IDs are independent of the public product name. Generator source is canonical;backport hand edits to exported masters before regenerating.

The artwork deliberately uses simplified vector fabric texture. It is not photorealistic plush imagery. State studies are illustrative;only actual product work may use working/success/error states. No autonomous agent,private data access or verified mailbox is implied by a mascot. Complex rigging,Rive/Lottie and sound are not required for this quiet research workflow;no sound assets are included.

Use the symbol at16px or larger,the wordmark at120px or larger. Keep clear space of one quarter of the symbol height. Do not stretch,recolour individual strokes,place over busy images,or use a decorative character as a verification badge. Use supplied light/dark/monochrome variants. See construction and usage sheets in `logos/`.

All new paths/characters were created for this repository;no third-party character artwork or logos were traced. This package follows the repository [MIT license](../../LICENSE). No trademark clearance or human final art approval is claimed. Existing third-party fonts and UI libraries retain their own licenses. Verified export integrity and UI checks are recorded in the canonical specification,not inferred from file existence.
