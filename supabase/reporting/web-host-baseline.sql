-- Run as an authorized database operator in the PartyPlus project.
-- Change reporting_start and test exclusions in the settings CTE.
begin read only;
set local statement_timeout = '15s';

with
settings as (
  select
    '2026-12-05T03:18:18.244Z'::timestamptz as reporting_start,
    now() as reporting_end,
    array[]::uuid[] as excluded_test_principals
),
confirmed_saves as (
  select distinct h.party_id, h.principal_id, h.granted_at as saved_at
  from partyplus_private.host_access h
  cross join settings s
  where h.evidence_reference = 'verified-account-create'
    and h.granted_at < s.reporting_end
    and h.principal_id <> all(s.excluded_test_principals)
),
first_saves as (
  select principal_id, min(saved_at) as first_saved_at
  from confirmed_saves
  group by principal_id
),
verified_accounts as (
  select u.id as principal_id,
    least(u.email_confirmed_at, u.phone_confirmed_at) as verified_at
  from auth.users u
  cross join settings s
  where not u.is_anonymous
    and least(u.email_confirmed_at, u.phone_confirmed_at) >= s.reporting_start
    and least(u.email_confirmed_at, u.phone_confirmed_at) < s.reporting_end
    and u.id <> all(s.excluded_test_principals)
),
mature_accounts as (
  select v.*
  from verified_accounts v
  cross join settings s
  where v.verified_at + interval '168 hours' <= s.reporting_end
),
window_saves as (
  select c.*
  from confirmed_saves c
  cross join settings s
  where c.saved_at >= s.reporting_start
),
window_events as (
  select e.kind, e.principal_id, e.created_at
  from partyplus_private.web_events e
  cross join settings s
  where e.created_at >= s.reporting_start
    and e.created_at < s.reporting_end
    and (e.principal_id is null or e.principal_id <> all(s.excluded_test_principals))
),
window_operations as (
  select o.request->>'kind' as kind, o.principal_id, o.request->>'party' as party_id
  from partyplus_private.operations o
  cross join settings s
  where o.created_at >= s.reporting_start
    and o.created_at < s.reporting_end
    and o.principal_id <> all(s.excluded_test_principals)
    and o.receipt->'committed' = 'true'::jsonb
    and o.request->>'kind' in ('rsvp', 'claim')
    and (o.request->>'kind' = 'rsvp' or o.request->'claim' = 'true'::jsonb)
)
select
  s.reporting_start,
  s.reporting_end,
  cardinality(s.excluded_test_principals) as test_principals_excluded,
  (select count(*) from verified_accounts) as newly_verified_accounts_observed,
  (select count(*) from mature_accounts) as verified_accounts_with_7_days_followup,
  (select count(*) from mature_accounts m join first_saves f using (principal_id)
    where f.first_saved_at >= m.verified_at
      and f.first_saved_at < m.verified_at + interval '168 hours') as matched_first_saves_within_7_days,
  (select count(distinct party_id) from window_saves) as parties_saved,
  (select count(*) from first_saves f where f.first_saved_at >= s.reporting_start) as first_time_saving_hosts,
  (select count(distinct w.principal_id) from window_saves w join first_saves f using (principal_id)
    where f.first_saved_at < s.reporting_start) as prior_hosts_who_saved_again,
  (select count(*) from window_events where kind = 'invitation_link_copied') as invitation_link_copies,
  (select count(*) from window_events where kind = 'invitation_share_sheet_opened') as device_share_api_completions,
  (select count(distinct f.principal_id) from first_saves f join window_events e using (principal_id)
    where f.first_saved_at >= s.reporting_start
      and e.created_at >= f.first_saved_at
      and e.kind in ('invitation_link_copied', 'invitation_share_sheet_opened')) as new_hosts_with_later_copy_or_share_event,
  (select count(*) from window_events where kind = 'invitation_opened') as recorded_invitation_open_events,
  (select count(*) from window_operations where kind = 'rsvp') as committed_rsvp_operations,
  (select count(distinct (party_id, principal_id)) from window_operations
    where kind = 'rsvp' and party_id is not null) as distinct_party_guest_pairs_with_rsvp,
  (select count(*) from window_operations where kind = 'claim') as committed_item_claim_operations
from settings s;

commit;
