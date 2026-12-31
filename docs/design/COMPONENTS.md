> Current UI authority: [People Search UI specification](PEOPLE_SEARCH_UI.md), implemented in `src/app/brand.css`. Earlier visual proposals below are historical where they differ.

# Component behavior

Reuse src/components/ui primitives. Existing styles must be verified rather than assumed to meet this specification.

| Family | Anatomy and behavior |
| --- | --- |
| Search/signup form | Visible label, input, description, associated error and primary button; Enter submits once; preserve values on failure |
| Button/link | Descriptive accessible name; native keyboard semantics; distinguish navigation from actions; pointer/touch activation must match keyboard outcome |
| Result | Address, discovery method, independent checks, checked time, limitations and source links; inferred status visible without hover |
| Evidence | Descriptive source/domain link, timestamp; long URLs wrap; new-tab links announce context and use safe relationship attributes |
| Table | Semantic headers; sortable headers announce sort; horizontal scroll stays within named region; actions accessible without hover |
| Navigation | Visible current location and focus; disabled/unreleased routes absent; server still enforces policy |
| Dialog | Accessible title, focus containment, Escape dismissal where safe and focus return; preserve Base UI semantics |

Every applicable interactive component must specify default, hover, focus-visible, active, disabled, loading, error and success behavior. Hover must not reveal the only available action. Disabled controls must not submit. Loading must explain progress and prevent duplicate requests while permitting cancellation when supported. Errors must be associated with the field; success must be announced without gratuitous focus movement. Read-only result text has no active/disabled state; document that as not applicable.

Pointer/touch targets must meet the accessibility minimum and should be 44px in primary mobile forms. Use shared spacing/type tokens. Long addresses must wrap or scroll in a labeled local region; never clip the only readable value. Empty results must differ from an unsubmitted form and a failed request.
