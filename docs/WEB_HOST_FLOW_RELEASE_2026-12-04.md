# PartyPlus web release — December 4, 2026

## 00 — Current Status & Next Actions

The host usability release went live on [partyplusapp.com](https://partyplusapp.com) at 9:18 PM Chicago time on December 4. [PR #3](https://github.com/clogheiv/partyplus-native/pull/3) merged from `eeedae45952ee0915912b09b34d277b5101461e5` as `d2cb46a7b236a09f68430a56009788f48613d464`. Netlify published and locked the approved deploy `6b137fedc6f2247e20ccb2a1`. Hosts can save before sharing, return through My Parties → Hosting, and edit later. The release also includes the Galaxy refinements to signed-out My Parties, mobile creation order, optional bring amounts and photo controls.

Staging verified saving, leaving without sharing, reopening under Hosting, editing and persistence after reload, plus opening and canceling the delete confirmation. After release, all 16 public files on the live domain matched the approved build. Nine live HTTPS route checks passed, including host and edit routes and the `/i/`, `/share`, `/_share`, and `/__share` invitation entry points. These checked routing and headers with a synthetic identifier. The production check did not sign in or modify customer data. Continue family-and-friends testing. Store apps, stock artwork and iPhone photo format work remain deferred.

## Clogher Labs — Company Operating Ledger

December 4, 2026 — Michael approved merging PartyPlus PR #3 at `eeedae45952ee0915912b09b34d277b5101461e5` and publishing and locking Netlify deploy `6b137fedc6f2247e20ccb2a1`. The merged tree matched the approved source. The deploy went live and was locked at 9:18 PM Chicago time (December 5 at 03:18:18 UTC). Post-publication checks matched 16 asset hashes and passed nine host and invitation route checks. No new spending, backend migration, or customer data changes. The prior deploy `6ae93dce850a924fd26f894d` is the recovery target.

## Recovery

Restore the [prior deploy](https://6ae93dce850a924fd26f894d--partyplus-invite.netlify.app) in the existing `partyplus-invite` Netlify project and lock it against automatic publication. Verify that the live domain matches its asset hashes and that the current and legacy invitation routes serve the app. Frontend recovery preserves data accepted by PartyPlus.

The connected Pages search did not expose the external operating pages. The two entries above are the exact repository copies for those records.

