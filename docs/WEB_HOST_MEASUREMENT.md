# PartyPlus web host baseline

Use [web-host-baseline.sql](../supabase/reporting/web-host-baseline.sql) to
measure the December 4 release before increasing promotion. Run it in the
existing PartyPlus Supabase project using authorized database access. First
run against staging to validate the deployed table and receipt shapes.
The script is read-only, has a statement timeout and returns one row of
aggregate counts. It needs no migration, endpoint, or new service.

The default window starts at the approved release, December 4 at 9:18 p.m.
Central. For repeat snapshots, set explicit start and end timestamps and
keep the same known test-account exclusions. Put only confirmed synthetic
or company test principals into the array. Treat unidentified test traffic
as a limitation, especially for invitation opens without a signed-in principal.
Do not export the input IDs, underlying operation payloads, or customer rows.

| Figure | How to read it |
| --- | --- |
| Newly verified accounts observed | Confirmation timestamps on the current Auth records. This misses accounts that were removed and can be affected by later changes to confirmation timestamps. It is not a count of visits or all signup attempts. |
| First save within 7 days | Matched accounts with a first verified-account creation grant within 7 days of verification. Divide by the accounts with a full 7 days of follow-up, if that denominator is greater than zero. |
| Parties saved | Distinct party creation grants in the window. Edits and retries do not create another grant. This includes confirmed saves through the shared contract, which does not record the client platform. A party can count even if the host later deleted it. |
| Prior hosts who saved again | Hosts who created a party in the window after a prior creation before the window. This measures repeat creation, not every repeat visit. |
| Link copies and device share API completions | Browser telemetry. Copies are distinct from calls to the device share API that resolved successfully. A host can do both, and either can happen more than once. These events do not establish delivery. Direct text, WhatsApp, and email link actions are not counted by these events. |
| New hosts with later copy or share event | First-time hosts who subsequently copied a link or completed a device share call in the window. The join is by account. The events have no party ID, so this does not tie the share to a specific party. |
| Invitation opens | Browser events include repeats and may be logged before a party successfully loads. Anonymous opens cannot be matched to a specific host share or RSVP. |
| RSVP and item claim operations | Committed server operations. RSVP edits count as saves. The distinct party/guest figure deduplicates multiple responses from one account to one party, and includes guests using anonymous sign-in. Claim operations exclude releases. |

Check page traffic separately with the existing hosting analytics if available.
HTTP requests include assets, test traffic and automated visits. They cannot
be divided into saved parties to report a visitor conversion rate. Keep
source attribution, invite delivery and install conversion unreported until
they can be measured directly.

After obtaining a baseline, review the count of verified accounts and the
seven-day first-save cohort. Check confirmed saves and subsequent copy/share
activity alongside family testing, then identify where to investigate before
choosing a code change or expanding promotion.
