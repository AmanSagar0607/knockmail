> Latest approved implementation direction: [Design audit and system](../../DESIGN.md). Warm neutral surfaces, ink typography, one blue interaction colour, a shared editorial grid and purposeful original characters supersede the earlier pink/mint scene and floating navigation. [Component guidance](PEOPLE_SEARCH_UI.md) remains the state/accessibility specification.

# KnockMail brand and interface specification

Status: implemented visual direction;human final approval pending. This is the canonical brand/design reference for the2026-12-31 refresh. Product scope remains in [PRD](../PRD.md);functional truth is the current release-controlled implementation and [agent handoff](../agents/HANDOFF.md). This document does not create a parallel product specification.

The user explicitly chose to adapt the supplied QuickCut handcrafted-character direction to KnockMail. A subsequent general studio brief expands the system requirements. QuickCut naming,film-editing capabilities,Rust/MCP claims and unprovided approved artwork were not imported as KnockMail facts.

## Purpose and positioning

Help job seekers and professionals research publicly listed work contacts before a thoughtful introduction. The brand promise is clarity about evidence,not a guaranteed email or response. The product is open source;optional external providers can have their own costs and limits. There is no paid subscription flow in this work.

Primary persona: a job seeker who has a person/company in mind and needs a source-backed candidate address. Secondary: a professional researching a public business contact. Both need understandable uncertainty,source choice,privacy defaults and an efficient first search. Our differentiation is the deliberate combination of public provenance,visible checks and user control;no competitive market-share or accuracy claim is made.

Personality: curious,helpful,observant,warm andplainspoken. Values: evidence over certainty,consent over hidden retention,accessibility over decoration,and human agency over automatic outreach. Emotional impression: a friendly research desk,not a surveillance database. Voice uses short factual sentences. “Published” must not silently become “verified.”

Tagline: **A little research. A better hello.** Primary action: **Open email finder**. Product and database IDs remain unchanged. Asset identifiers are role-based,not name-based,so a later rebrand need not alter stored accounts or jobs.

## Visual exploration and selected route

Three token/layout studies are delivered in `design/moodboards/directions.svg`:

1. **Field notes:** monochrome editorial,thin rules,document metaphor. Strength: restrained and evidence-focused. Limitation: little emotional distinction.
2. **Soft studio — selected:** warm ivory,ink,vermilion,original stitched companions. Strength: relates to mail andhuman introductions,with distinctive silhouettes. Limitation: must keep characters out of dense result content.
3. **Signal desk:** cool blue/white,compact technical utility. Strength: efficient developer reading. Limitation: less approachable for general job seekers.

The chosen route follows the user-selected handcrafted direction. These alternatives are exploratory studies,not three independently approved brands. The [initial board](../../packages/brand/marketing/brand-board.png) was shown before final delivery work.

## Identity and assets

The folded-K symbol is separate from the outlined geometric wordmark. Use supplied horizontal/stacked/symbol,black,inverted andembroidered variants. Minimum symbol16px;wordmark120px. Clear space≥one quarter symbol height. No stretching,arbitrary recolouring,poor contrast or character-as-status-badge. Construction/incorrect-use diagrams are in [brand kit](../../packages/brand/README.md).

All distributed master SVGs use real paths and logical groups;no raster-in-SVG substitution. Characters share256×256coordinates,fabric-pattern density,stitch weight,ivory eyes,ink pupils and top-left highlight language. Body,eyes,pupils,eyelids,seams,mouth andaccessories remain editable.

| Stable ID | Name | Purpose | Personality / movement |
| --- | --- | --- | --- |
| find | Pip | Published contacts | Curious envelope;small lift while actual search is working |
| scout | Dot | Company identity | Studious compass,round glasses;attentive glance |
| trace | Loop | Source evidence | Observant receipt;quiet reading posture |
| check | Rue | Routing checks | Calm magnifier;measured attention |
| queue | Flo | Saved jobs | Patient stack;gentle waiting posture |
| guide | Milo | Thoughtful next step | Approachable mailbox,bow tie;small greeting |

17expression studies per character cover idle,thinking,working,analyzing,searching,waiting,loading,processing,rendering,success,warning,error,confused,happy,surprised,sleeping,celebrating. Front/side/rear/three-quarter silhouette sheets are **draft vector studies**,not approved plush rigs or physically validated turnarounds. Simple vector fabric is intentional;no photorealistic render is claimed. Raster exports are rendered directly from vectors at target size,not upscaled from a small bitmap.

The six companions are visual aids,not operational AI specialists. Saved-job symbolism does not enable retention unless server policy and user consent allow it. No mascot asserts identity,employment or mailbox validity.

[KnockIcons](../../packages/icons/README.md) contains30original utility icons,individual SVGs,a sprite,a typed registry and React renderer. It covers the product’s common categories without inventing billing/developer features. Catalogue supports search and16/20/24px viewing. Existing BaseUI/Nova and Lucide remain the foundation where appropriate.

## Tokens, typography and composition

Geist Sans remains self-hosted through Next/font; Geist Mono is reserved for identifiers. Body type is14.5px/1.6; supporting text13–14px, technical metadata10–12px with measured normal-text contrast. Display headings use40–56px/1.08, section headings28–36px/1.2 and page headings28–40px/1.15. The wordmark is custom outlined geometry. User data and long domains must wrap.

Identity artwork retains ink#24231F,canvas#F7F3EB,vermilion#D84630,mustard#E8B533,cobalt#2858B8,forest#286344,plum#784497 andivory#E9DFCB. Application surfaces use warm canvas#F7F5EF,paper#FFFEFA,ink#24231F and one blue action#2455DF with white text. Dark mode uses warm near-black surfaces andpale blue#99B4FF with ink text. Character colours do not become competing interface accents. Runtime semantic tokens are in `src/app/brand.css`;portable interface values are in `packages/brand/tokens/interface.json`.

Use a1200pxmaximum canvas,32pxdesktop/18pxmobile gutters,a shared12-column grid and24pxcolumn gap. Spacing is4/8/12/16/24/32/48/64px;section rhythm64px reduces to48px on mobile. Controls use8pxradii,panels12px. No floating pill header,pink/mint scene,rotated evidence cards,gradients,glass effects or decorative shadows. The finder example is the hero’s main demonstration. Ordinary sections remain unboxed.

Primary actions retain readable labels and native keyboard behavior. Base UI/Nova supplies shared interaction primitives. [Current design audit](../../DESIGN.md) and [component guidance](PEOPLE_SEARCH_UI.md) define states,responsiveness andaccessibility acceptance.

## Information architecture and real flows

Public: `/` marketing,`/brand` catalogue,`/privacy`,gatedwaitlist/release states. Authentication: `/login`,`/signup`. Authenticated: `/email-finder`,`/email-verifier`,`/domain-search`,`/account`,`/discovery-history`. Admin remains protected. No new routes for native/mobile apps,billing orMCP were created.

Journey: homepage→finder→login ifneeded→name/domain→optional sources→search→candidate/source/limits→optional verifier→user’s own decision/outreach. Company suggestions require domain confirmation. Retention/background jobs stay separately consented. Fast mode budget andless coverage remain explicit. No provider is selected by a character click;no API keys appear in the browser.

The primary finder action appears after core fields,before preferences. All optional controls remain visible and keyboard reachable in a labelled group. Tool navigation uses compact original icons;large WebGL envelope navigation is no longer mounted. Authentication uses the same identity/art language. Existing release/auth/service/abuse controls are unchanged.

Native FAQ details,BaseUI menus/tabs/dialogs,andsemantic forms are retained. The brand explorer’s component examples are explicitly simulated interactions and never call contact providers. Character states in real finder reflect actual pending/error/idle states. No fake progress percentage is introduced.

## Motion and sound

150–220ms interaction transitions,quiet eight-second blink,small working breath only during an actual search. Reduced-motion media queries stop nonessential animation. No pointer tracking,continuous scroll spectacle orWebGL dependency is required for core pages. No sonic assets are added:quiet contact research does not benefit from unsolicited sounds. Rive/Lottie,complex rigging andadditional sound are future scope if a real need is established.

## Component and accessibility contracts

Preserve [component rules](COMPONENTS.md) and [accessibility criteria](ACCESSIBILITY.md). Primary/secondary buttons,inputs/selects,checkboxes,tabs,menus,dialogs,results,source cards,status notices andpagination use existing primitives. Applicable hover/focus/selected/disabled/loading/error/success states must remain readable. Decorative SVGs default aria-hidden;standalone meaningful icons require a title. Labels/status text carry meaning independently of colour. Existing forms keep input on failure andsupport cancellation.

Review light/dark at320,390,768,1440px;check keyboard,visible focus,long text,no horizontal overflow andreduced motion. Contrast pairs are measured in the validation report;this is not a complete WCAG audit or screen-reader certification. Physical-device andformal assistive-technology review remain pending.

## Governance, provenance and delivery status

New geometry is original procedural/vector artwork created for this repository. No supplied proprietary character sheet was available or traced. Project MIT terms accompany distribution;fonts/libraries retain their own licenses. No trademark-clearance guarantee or independent legal audit is claimed.

Canonical generator: `scripts/build-brand.mjs`;icons: `scripts/build-knock-icons.mjs`;supplemental delivery: `scripts/brand-delivery.mjs`. Exported masters are editable,with edits backported before regeneration. Keep public name/mark config in `src/lib/brand.ts`;do not rename stable service/database IDs for visual changes. Agent-specific instructions reference common AGENTS.md.

| Deliverable | Status / boundary |
| --- | --- |
| Logo family,outlined wordmark,micro/app icons | Implemented;file/render checks recorded separately |
| Six companions,expression library,raster exports | Implemented vector art;not photorealistic plush |
| Pose/reference sheets | Draft silhouette studies;human art approval pending |
| KnockIcons/live asset catalogue | Implemented;functional search anddownloads |
| Homepage,auth,tool surfaces | Implemented;existing service functionality retained |
| Offline HTML review,ZIP,marketing templates | Implemented delivery artifacts;not published campaigns |
| Product PRD/architecture/security/testing | Existing canonical documents linked;not copied into parallel specs |
| Native apps,billing,public MCP,manufacturing rigs,sound campaign | Not implemented or implied by the visual system |
| Final human brand approval,formal accessibility/trademark review | Pending;no100/100score asserted |

Screenshots,actual check results andoutstanding limits belong in [validation](BRAND_VALIDATION.md). Marketing examples use fictional reserved-domain data andverified product capabilities only. The ZIP excludes environment files,databases,contact searches andsession storage. A source file’s existence alone is not a production-readiness claim.
