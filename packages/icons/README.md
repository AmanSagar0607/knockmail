# KnockIcons

30original utility icons on a24-unit grid,1.8-unit rounded strokes,currentColor. Source: `registry.json`. Run `node scripts/build-knock-icons.mjs` to export individual SVGs and `sprite.svg`.

Use `<KnockIcon name="search" />` from `src/components/knock-icon.tsx`;names are typed by `KnockIconName`. Decorative is the default. For meaningful standalone art,supply a descriptive `title`;controls still need their own accessible names. Do not convey a status using an icon/colour alone. Use16,20or24px;do not force tiny embedded text. The searchable live catalogue is at `/brand`.

Navigation,contacts,evidence,actions,files,account/security,settings,status,communication,integration,billing,analytics anddeveloper categories are represented. An unused icon does not indicate a product feature exists. Existing Lucide/BaseUI icons are retained where appropriate;this is not a wholesale dependency replacement.

The SVG sprite uses `knock-<name>` symbol IDs. Paths are original basic geometry. Covered by the root MIT license.
