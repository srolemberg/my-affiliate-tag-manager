# Agent Instructions

This root-level file is the single source of repository instructions for all coding agents. Keep shared project guidance here rather than adding tool-specific instruction files.

## Project context

- Chrome extension using Manifest V3, implemented with native JavaScript and HTML, without a framework.
- Detects the `tag` parameter in URLs on `amazon.com` and its domain variants, stores tag keys, original URLs, and descriptions in `chrome.storage.local`, and keeps a single global most-recent access record for the popup.
- `manifest.json` registers `background.js` as the service worker and the popup/options pages as extension interfaces.
- `background.js` monitors tab activation and URL changes, records discovered tags, updates the action badge, and handles tag mutations.
- `popup.html`/`popup.js` show the global last-access time and open a saved URL in the current or a new tab on every page.
- `options.html`/`options.js` implement tag/URL management, batch edits, deletion, and JSON import/export.
- `tag-utils.js` provides shared normalization, merging, Amazon URL parsing, and tag validation. Its static supported-store allowlist is checked against `amazon_store_domains.json` by unit tests; the source service worker loads it using `importScripts()`, and the popup/options pages load it using script tags.
- `i18n.js` applies localized text and aria labels to marked HTML elements and formats thrown values for UI errors.
- Messages are stored in `_locales/pt_BR/messages.json` and `_locales/en/messages.json`. The default language is set by `default_locale` in `manifest.json`.
- Tests use Node.js's built-in test runner and are located in `tests/`. Use `frontend-test-conventions.md` as the project reference for test observability: name and structure tests around user-visible outcomes and feedback, their triggers and preconditions, state changes, and relevant asynchronous or error behavior. Adapt its guidance to the existing `node:test` suite rather than introducing framework-specific APIs.

## Policy compliance reference

- Consult `troubleshooting.md` before changing permissions, user-data handling, metadata, manifest resources, affiliate functionality, or privacy disclosures.
- Use that document to identify relevant rejection categories and verify the corresponding implementation and in-product disclosure.
- Keep the project changes consistent with the narrowest required permissions and the documented local-only data flow.

## Commands

- Run all tests: `npm test`
- Run the Puppeteer extension smoke test: `npm run test:extension`
- Create the release ZIP on Windows: `npm run package:extension`
- Create the same release ZIP on POSIX systems with `sh`, `node`, and `zip`: `npm run package:extension:sh`
- Validate the release allowlist against manifest/HTML dependencies: `npm run package:validate`
- Run the utility tests: `node --test tests/tag-utils.test.js`
- Run the service-worker tests: `node --test tests/background.test.js`
- Run a named test: `node --test --test-name-pattern="test name"`
- Check a modified JavaScript file: `node --check path/to/file.js`
- There is no build or lint script. `npm install` installs Chrome API type definitions and Puppeteer; Puppeteer downloads its compatible browser for the extension smoke test.
- To load the extension manually, open `chrome://extensions`, enable Developer mode, select **Load unpacked**, and choose the repository root.

## Data and message flow

- The canonical list key is `savedTags` in `chrome.storage.local`. Records use `{ tag: string, description: string, url: string }`; `tag` is derived from the single distinct `tag` query value in the HTTP(S) URL. The single global `{ tag, lastAccessed }` access record is stored separately as `lastAccessedTag`. Legacy per-record timestamps are consolidated during migration.
- The options page sends `{ type: 'tags:mutate', operation }` messages to the service worker and expects either `{ tags }` or `{ error }`.
- `background.js` serializes mutations through `tagMutationQueue`; route tag-list writes through this queue rather than writing directly from the options page.
- Merge operations retain existing descriptions when incoming entries have none. `webNavigation.onCompleted` for the main frame on a supported URL preserves an existing URL and captures the full URL for a new tag. Completed navigation and popup opens update the global key and timestamp. Tab focus and `tabs.onUpdated` do not change access timestamps.
- The badge shows a green check for an explicit valid saved URL whose key matches the global last-access key, a yellow exclamation mark for an explicit valid saved URL whose key differs, and a red x for an invalid or unsaved URL. On a supported Amazon URL with no `tag` parameter, the global last-access key can identify the saved URL only when that key exists in the saved records and its original URL is valid; this inferred state is yellow until its access timestamp reaches 24 hours, then red. An alarm refreshes the badge at expiry.
- `TAG_ACCESS_VALIDITY_MS` in `tag-utils.js` is the shared 24-hour duration for inferred badge status and the service-worker alarm.
- `getBadgeStatus()` in `tag-utils.js` is the single source of notification-state evaluation used by the service worker to update the toolbar badge. The popup does not display a separate notification-status field.
- Badge validation rules for future changes:
  1. Parse the active URL once; hide the badge when parsing fails or its hostname is not a supported Amazon hostname.
  2. Only HTTP(S) URLs can provide/infer a key. An explicit `tag` parameter must contain one non-empty distinct value; repeated identical values are accepted, while empty or conflicting values are invalid and must not fall back to the last-access key.
  3. If there is no `tag` parameter, infer the key from `lastAccessedTag` only for a supported HTTP(S) URL. The inferred key must match a saved record whose original URL validates for that key.
  4. For an explicit saved key, show green when it matches `lastAccessedTag.tag`, otherwise yellow. For an inferred saved key, show yellow while its valid `lastAccessed` timestamp is less than 24 hours old, otherwise red. Missing/invalid saved records and invalid explicit values are red.
  5. Keep the badge decision in one validation flow and read/normalize saved records once; keep the expiration alarm synchronized with access-record writes.
  6. Preserve the badge symbols as exactly one Unicode code point: success U+2713, alert U+0021, and error U+2717. Unit tests must validate the exact code points emitted by the service worker and rendered by the popup legend.
- Keep tag normalization/merging and Amazon tag URL parsing in `tag-utils.js`; do not recreate equivalent implementations in page scripts or the service worker.
- Treat storage values, message payloads, and DOM lookups as potentially absent or malformed. Validate required page controls before registering handlers, guard selector results before use, and surface operation failures instead of relying on `TypeError` behavior.
- Tag keys and descriptions are trimmed, and tag keys remain unique. `getTagFromAmazonUrl()` derives the key only from valid HTTP(S) URLs on the static supported-store allowlist in `tag-utils.js` (or their subdomains), with exactly one distinct non-empty `tag` value; reject ambiguous URLs. Keep this allowlist synchronized with `amazon_store_domains.json`'s `stores` array; unit tests verify the match. Do not treat `additional_domains` as store domains. The options page shows keys as read-only, and editing a URL changes the derived key.
- JSON export uses `{ "version": 1, "tags": [...] }` with `tag`, `description`, and `url`; the global access record is not exported. Imports also accept older arrays and records without URLs, ignore any imported `lastAccessed`, merge with stored tags, and remove duplicates.

## Maintenance guidelines

1. Read the files related to the request and follow existing patterns. Do not change files or behavior outside the scope.
2. Make surgical changes and preserve compatibility with stored data and JSON import/export formats.
3. Do only the actions and run only the commands requested by the user or directly required to complete and verify the requested change. Do not infer additional deliverables or workflows from context or prior requests. In particular, do not create release archives, builds, screenshots, reports, or other generated artifacts unless explicitly requested or necessary to produce the requested deliverable. If a command has side effects beyond the requested scope, inspect those effects and avoid running it unless they are required.
4. Keep extension permissions to the minimum necessary. `webNavigation` distinguishes completed main-frame navigations from tab activation for last-access timestamps; `alarms` refreshes the inferred-key badge state at 24 hours. Document permission changes in README.
5. Localize every text value presented to users in the UI in every locale catalog, including visible labels, descriptions, help and error messages, tooltips, accessible names, and confirmation text. Do not add user-facing copy directly to HTML or hardcode it in JavaScript; use `data-i18n`/`data-i18n-aria-label` in HTML and `chrome.i18n.getMessage()` in JavaScript, with catalog-backed fallback text where the existing markup requires it. This rule does not apply to user-provided content, data-driven values such as saved tag keys/descriptions, proper names, protocol-defined symbols, or developer-only text that is not shown in the UI. Keep message identifiers and placeholders consistent across all locales. HTML scripts load `i18n.js` and `tag-utils.js` before the page-specific script.
6. Tests that assert localized UI text, tooltips, or accessibility labels must run the same assertions for every locale directory under `_locales`. Set the browser language explicitly (for example, Puppeteer `--lang`) and verify the active UI locale. Derive expected strings from `chrome.i18n.getMessage()` or the matching locale catalog rather than hardcoding one language. Keep the test list derived from catalogs so adding a locale automatically adds test coverage.
7. When changing logic, add or update tests in `tests/`. Cover valid results, invalid input, and relevant failures.
8. For every added or changed event, behavior, component, or user flow, trace the path through its trigger, preconditions, state changes, asynchronous work, and observable feedback. Before finishing, make a scenario matrix of the distinct outcomes and meaningful branches. Evaluate success, empty or missing data, invalid or conflicting input, API/storage rejection, malformed responses, cancellation, and recovery when each applies. Also evaluate boundaries, repeated events, stale async results or races, and updates from other extension pages when they can change the outcome. Exercise every applicable branch and distinct user-visible result; do not stop at the happy path or infer coverage from nearby tests. This is systematic branch coverage, not a requirement to test every possible input combination: prioritize equivalence classes and interactions that can produce different behavior.
9. Put each scenario in the test layer that can observe its contract: shared pure rules in unit tests, message/storage/event integration in service-worker or UI-script tests, and user-visible rendering and interaction in the Puppeteer extension test. Use the smallest layer that proves the behavior, and add an end-to-end case when separate unit assertions cannot establish the full flow. For error scenarios, assert the resulting state and user-visible/localized feedback; assert logging when it is part of the contract. Do not fabricate states that violate real DOM/API contracts. For each scenario-matrix case that is not tested, record why it is inapplicable, impossible through supported inputs, or already covered by a directly relevant test.
10. Update `README.md` when a change affects documented installation, user-visible behavior, permissions, import/export, localization, or test/package commands and workflows. A test-only refactor or added assertion does not by itself require a README change.
11. Avoid unnecessary dependencies. Prefer native Chrome and Node.js APIs already used by the project.
12. Use the shared `getTagFromAmazonUrl()` and `isValidAmazonTagUrl()` helpers for Amazon tag URL validation. Follow the supported-domain, subdomain, and ambiguity rules defined in **Data and message flow** above; do not add parallel parsing or validation logic.
13. Do not disguise errors with success-shaped values or silent failures; preserve localized UI error messages and useful service-worker logging.
14. Update JSDoc when changing shared helpers or UI/service-worker behavior. Keep the documentation aligned with the actual DOM and event flows.
15. Do not include credentials, personal data, or secrets. Do not make destructive changes or discard pre-existing work.
16. During release or package preparation, do not include `screen001.png` or GIMP source files such as `store001.xcf` in the repository package or distribution.
17. Both extension packaging scripts read the shared `scripts/extension-package.json` allowlist, include `_locales/`, exclude tests/development files/source artwork, and inline `tag-utils.js` into the packaged `background.js` so the ZIP's service worker has no script-loading instruction. The archive path is `release/my-affiliate-tag-manager-v<manifest version>.zip`; keep the PowerShell and POSIX scripts behavior aligned.
18. Before generating any release version, inspect the current project changes and runtime file references from `manifest.json`, extension HTML, stylesheets, and packaging transforms. Update the shared allowlist, both packagers, validation logic, and tests for newly required/removed assets before running the packaging command. Never generate first and defer packaging-script updates; `npm run package:validate` must pass before producing the archive. The validator rejects missing or unrelated files, missing source resources, wildcard manifest resources that it cannot resolve, and non-local HTML script sources; update it explicitly if the project adopts a new resource-loading pattern.
19. When updating `CHANGELOG.md` for a release, base the entry on Git tag-to-tag changes, not just commit titles or an existing summary. Identify the latest prior release tag (prefer the version tag, such as `0.1.0`, rather than a revision tag such as `0.1.0-rev-1`) and compare it with the candidate release tag using `git diff <previous-release-tag>..<candidate-release-tag>`; review `git log <previous-release-tag>..<candidate-release-tag>` for context. If the candidate has not been tagged yet, compare the previous release tag to `HEAD` and include staged, unstaged, and untracked release-candidate changes separately. Review behavior, features, tests, documentation, localization, and `manifest.json`; explicitly check permission additions/removals and describe relevant changes such as removing an unnecessary permission. Ensure every user- or maintainer-visible evolution is represented under the appropriate changelog heading, the changelog version matches `manifest.json`, and the entry does not claim changes absent from the compared changes.
20. Preserve the Material 3 visual hierarchy in all UI work. Before changing a component, inspect the existing Material 3 styles, semantic color tokens, typography, spacing, and component patterns; reuse them to maintain clear surface and control hierarchy across themes. Do not introduce arbitrary one-off styles or overrides that conflict with those definitions or weaken their intended contrast and hierarchy.
21. Material 3 token references for this project:
    - `M3/tokens/M3-tokens-reference.md` explains the design-token model, including reference, system, and component tokens, token naming, contextual values, and how roles and values should be applied in Material 3.
    - `M3/tokens/tokens.md` provides the project token overview and relationships between reference palettes and Material 3 system color roles, including light/dark mappings for primary, secondary, tertiary, error, surface, outline, shadow, and inverse roles.

## Verification

- Run `npm test` after changes to behavior or tests.
- Run `node --check` on modified JavaScript files.
- Validate any modified JSON files, including `manifest.json` and locale catalogs.
- When changing localization, verify that identifiers and placeholders remain consistent across languages and that HTML contains no `__MSG_...__` tokens (these are reserved for the manifest).
- Clearly report any verification that could not be run, and do not claim the extension was tested in Chrome unless it was.

## Delivery

Implement the request directly when its scope is clear. When finished, summarize what changed and report the tests run and their results, without mentioning unrelated changes.

## Publication information

Never include information about the Chrome Web Store publication process anywhere in the repository or in documentation, including README.md, AGENTS.md, comments, messages, guides, or other files. This restriction also applies to release, submission, listing, screenshots, privacy-practice, dashboard, and store-package instructions. Do not add such information unless explicitly requested by the maintainer.