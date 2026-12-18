# Staff access (admin screens)

Who may open `/admin/*`: a signed-in user with a verified email whose id is in the table `staff_members` (migration 0019) and who is not disabled. Nothing else counts. A URL parameter, a cookie or a header cannot make anyone staff. The web app login (`app_user`) cannot read, add, change or remove rows in that table. Adding staff is a manual step by the database owner, so a bug inside the web app cannot create staff.

## Add a staff member

Run as the migration login (the one that can `SET ROLE app_owner`), never from the web app. The person must already have an account with a verified email.

```sql
set role app_owner;
insert into staff_members (user_id, note)
select id, 'who and why, one line'
from users
where email = 'person@example.com' and email_verified_at is not null;
```

Check that exactly one row was inserted. The note is required (1 to 200 characters). Use the real address only in your own terminal, not in a ticket or a chat.

## Remove a staff member

```sql
set role app_owner;
delete from staff_members where user_id = (select id from users where email = 'person@example.com');
```

This is a deliberate change to data. If approved, do it by hand and write down why. Disabling the user (`users.is_disabled`) also removes staff access at once, without touching this table.

## Check

As `app_user`: `select auth_is_staff('<user id>')` returns true or false. It answers for one id and returns no list.

## Current page and permission limits

- No admin screen edits staff. Migration 0020 audits changes to staff membership; this is not an operator-facing audit explorer or an audit of every staff read.
- Staff membership is a boolean gate, not a fine-grained role assignment. The staff MFA and short-session gates are not built. Do not infer a role from membership or mount new privileged reads on that basis.
- `/admin/jobs` reads aggregate counts only. `/admin/workspaces` reads only memberships of the verified staff user. `/admin/flags` remains a heading and does not serve the offline defaults contract. `/admin/users` has no wired account action; `/admin/audit` has no log explorer.

## Audit trail (G2)

Every grant, update and revoke on `staff_members` now writes an audit row (`staff.grant`, `staff.update`, `staff.revoke`, `staff.truncate`), also for manual SQL. Read them as the database owner:

```sql
select created_at, action, target_id, meta from audit_log where action like 'staff.%' order by id desc;
```

`meta.db_login` is the database login that made the change. The note is not copied into the row.
