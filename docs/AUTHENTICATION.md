# SEAAS — Authentication, RBAC and provisioning (Build 02)

## Authentication flow

- Supabase Auth is the only identity provider.
- Email/password sign-in uses a server action and the Supabase SSR server client.
- Public registration is not implemented. Disable **Allow new users to sign up** in Supabase Authentication settings before deployment.
- Email confirmation must be enabled. Configure the application origin and callback URLs in Supabase Auth URL settings.
New invitations use a token-hash fragment and an explicit confirmation step at `/auth/invite/callback`. The email link loads the SEAAS page without consuming the one-time token; the page calls `auth.verifyOtp({ token_hash, type: 'invite' })` only after the recipient presses **Verify invitation and continue**. The token remains in the URL fragment until that click, so it is not sent in the HTTP request or ordinary server access logs. The page also retains a compatibility path for older default `{{ .ConfirmationURL }}` invitations that return implicit-flow access/refresh tokens; those older links remain susceptible to automated link prefetch.
- The Invite user email template must be configured from `supabase/templates/invite.html`. It uses `{{ .RedirectTo }}` and `{{ .TokenHash }}`. The invitation issuer sets `redirectTo` to the exact `/auth/invite/callback` URL. Do not restore `{{ .ConfirmationURL }}` for new invitations if protection against link scanners is required.
- Explicit token-hash recovery templates are handled by `/auth/confirm` using `auth.verifyOtp()`. The route accepts only known OTP types and fixed destinations; it never trusts a redirect URL supplied by the email query string. Recovery requests use `resetPasswordForEmail` and return the same response whether an address exists or not. The Reset Password template must pass `{{ .TokenHash }}` to `/auth/confirm` with `type=recovery`.
- `/auth/callback` remains available for PKCE code-based redirects and exchanges codes server-side. External redirect targets are rejected. Supabase logs for the previously observed invitation recorded `login_method=implicit`, which is why the older callback remains supported while new invitations move to explicit token-hash verification.
- Password updates require a verified recovery session.
- Sign-out uses local scope to terminate the current browser session.
- `src/proxy.ts` is the Next.js 16 Proxy entry point. It calls `getClaims()` to verify/refresh cookies and propagates cache-control headers. Protected server operations use `getUser()` to validate the current Auth user and detect revoked sessions.

Never use `getSession()` as proof of identity in server code. Do not store tokens in localStorage or log credentials/tokens.

## Active application membership

A user is not an active SEAAS member merely because they have a Supabase Auth account.

The server requires all of the following:

1. A valid Supabase Auth user.
2. A confirmed email address.
3. A `profiles.account_status = 'active'` row.
4. At least one `user_memberships.membership_status = 'active'` row.

Missing, pending, suspended, or unverifiable membership fails closed. The profile trigger creates a pending profile when an Auth user is created; it never creates a role or membership.

## Roles

| Role code | Scope | Responsibility |
| --- | --- | --- |
| `platform_admin` | Platform | Platform configuration, institution directory and institution-admin provisioning. No implicit access to academic records. |
| `institution_admin` | One institution | Institution settings, department management and departmental administrator provisioning. |
| `department_admin` | One department | Department configuration, lecturer assignments, examination oversight, exceptions and reports. |
| `course_coordinator` | Department now; course assignment later | Course assessment configuration, lecturer assignment, progress, moderation and approval permissions. Course-level assignment enforcement waits for the course domain. |
| `lecturer` | One department now; assigned courses/exams later | Examination identity verification, attendance, script tracking and assigned score entry. No department administration. |
| `student` | Reserved | Student-facing functionality is not enabled in Build 02. |

Users may hold multiple distinct memberships. Active duplicates for the same user, role and scope are prevented by a unique index.

## Permission model

Permissions are stored separately from roles in `permissions`; `role_permissions` maps permissions to roles. The TypeScript permission catalogue is in `src/lib/auth/permissions.ts`. Database rows and RLS are authoritative; UI visibility is not an authorization control.

Server authorization is centralised in `src/lib/auth/server.ts`:

- `getAppIdentity()`
- `authorizePermission(permission, scope)`
- `requireAppIdentity()`
- `requirePermission(permission, scope)`

Pass institution and department IDs from the server-validated resource being accessed, never from an untrusted client value alone. Department permissions require both IDs. The server evaluator deliberately denies `course.*`, `examination.*`, `assessment.*` and `student.*` permissions until their resource-assignment models exist; seeded role mappings are reserved, not active grants to arbitrary resources. Every future Server Action and Route Handler that reads or mutates protected resources must independently call the relevant authorization check. Database RLS remains mandatory even after server checks.

## Database structure and RLS

Migration files are under `supabase/migrations/`.

- `profiles`: Auth-linked profile, status and display attributes.
- `institutions`: institution identity and status.
- `departments`: department identity constrained to an institution.
- `roles`, `permissions`, `role_permissions`: permission catalogue and mappings.
- `user_memberships`: user, role and institution/department scope.

All seven public application tables have RLS enabled. Authenticated users can read only their own profile and memberships. Read-only catalogue and institution/department policies are scoped. There are no authenticated insert/delete grants for memberships or role/permission tables. Profile updates are limited by column grants to `full_name` and `avatar_url`; status, email and identity cannot be changed by the user.

The `private` schema contains SECURITY DEFINER helpers used by RLS. It must remain outside PostgREST's exposed schemas. Helpers use an empty search path and fully qualified object references; execution is restricted to authenticated users where needed. The Auth profile trigger is also SECURITY DEFINER with a fixed empty search path and no client EXECUTE grant.

## Trusted account provisioning procedure

There is deliberately no public sign-up route and no public privileged invitation endpoint.

1. In Supabase Dashboard → Authentication → Providers, disable new user sign-ups and enable email confirmations.
2. Verify the actual Production domain in Vercel → project → Settings → Domains and inspect the active Production deployment. Set `APP_URL` in Vercel's Production environment to that exact HTTPS origin. Set Supabase Authentication → URL Configuration → Site URL to the same origin and add only the exact required callback URLs: `/auth/invite/callback`, `/auth/confirm`, and `/auth/callback`. Add localhost URLs only to non-production environments. Do not use arbitrary Host/Origin values or production wildcards. On 2027-01-01, Supabase Auth logs showed requests originating from `https://seaas-evergreen26.vercel.app`, while older repository configuration hardcoded `https://seaas.vercel.app`. The log hostname is evidence of the origin used by those requests, but the Vercel Domains page must be treated as authoritative before changing production settings.
3. Configure Supabase Authentication → Email Templates → Invite user with the HTML in `supabase/templates/invite.html`. The exact link format is `{{ .RedirectTo }}#token_hash={{ .TokenHash }}&type=invite`. The invitation issuer sets `redirectTo` to the canonical `/auth/invite/callback` URL. The page does not consume the token on GET; the recipient must explicitly press **Verify invitation and continue**. Keep the existing `/auth/confirm` token-hash route for recovery and other configured OTP templates. Do not use the default `{{ .ConfirmationURL }}` for newly issued invitations if link-scanner resistance is required. Supabase currently restricts editing email templates for Free-plan projects created on or after 2026-06-03 when using the built-in email sender; if the dashboard blocks the change, configure custom SMTP, an Email Send Hook, or an eligible paid plan before deploying this flow. Verify the template is saved before sending a production invitation.
4. An authorised platform administrator or institution administrator sends an invitation through the protected `POST /api/admin/invitations` endpoint. The request accepts only an email address; caller permissions are checked server-side. Do not expose the Supabase secret key or call the Admin API from a browser.
5. The user follows the invitation link. The callback verifies the invitation session, then `/accept-invite` lets them set their initial password. The account remains pending until the trusted operator activates the profile and membership.
6. A trusted database operator reviews the verified Auth user and the institution/department scope. Using the SQL Editor as a privileged operator, the operator:
   - creates or activates the institution and department records;
   - sets the user's profile `account_status` to `active`;
   - inserts the appropriate `user_memberships` row with `membership_status = 'active'` and the matching seeded role ID.
7. Verify that the user can sign in and that their membership is visible. Never accept a role code, user ID, institution ID or department ID from the invited user as proof of authority.

A trusted operator should perform profile activation and membership creation in one transaction. Replace the UUID placeholders with values obtained from the trusted Auth user and institution records. Use \`NULL\` for platform-wide scope or for the department of an institution administrator.

\`\`\`sql
begin;

do $provision$
declare
  v_user_id uuid := 'REPLACE_WITH_VERIFIED_AUTH_USER_UUID';
  v_institution_id uuid := 'REPLACE_WITH_INSTITUTION_UUID';
  v_department_id uuid := 'REPLACE_WITH_DEPARTMENT_UUID';
  v_role_code text := 'department_admin';
  v_role_id uuid;
begin
  if not exists (
    select 1 from auth.users
    where id = v_user_id and email_confirmed_at is not null
  ) then
    raise exception 'User does not exist or email is not verified';
  end if;

  select id into v_role_id from public.roles where code = v_role_code;
  if v_role_id is null then
    raise exception 'Unsupported role';
  end if;

  if v_role_code <> 'platform_admin' and not exists (
    select 1 from public.institutions
    where id = v_institution_id and status = 'active'
  ) then
    raise exception 'Institution is missing or inactive';
  end if;

  if v_department_id is not null and not exists (
    select 1 from public.departments
    where id = v_department_id
      and institution_id = v_institution_id
      and status = 'active'
  ) then
    raise exception 'Department is missing, inactive, or belongs to another institution';
  end if;

  update public.profiles
  set account_status = 'active'
  where id = v_user_id and account_status in ('pending', 'active');

  if not found then
    raise exception 'Profile is missing or cannot be activated';
  end if;

  insert into public.user_memberships (
    user_id, institution_id, department_id, role_id, membership_status
  ) values (
    v_user_id, v_institution_id, v_department_id, v_role_id, 'active'
  );
end;
$provision$;

commit;
\`\`\`

The membership-scope trigger and unique index reject invalid scope and duplicate active assignments. If any check or insert fails, the transaction must be rolled back; do not split profile activation and membership insertion into separate commits.

Role and membership tables have no authenticated write policy or grant. Do not add browser-side provisioning. A future administrative provisioning interface must use a server-only Admin API client or narrowly scoped database procedure, verify the acting administrator's own permission and scope, validate every target, and execute changes transactionally.

No real administrator, institution or department has been seeded by this build.

## First-administrator bootstrap

The first pilot administrator must be a **department administrator**. There is no public bootstrap endpoint and no browser role assignment. The one-time operator script is `supabase/operator/first_department_admin.sql`.

Before execution, a trusted operator must:

1. Verify the intended Auth user exists and has a confirmed email. Obtain that user's UUID from Supabase Dashboard → Authentication → Users; do not accept a UUID from the invitee.
2. Create and activate the correct institution and department records using the actual names and details supplied by the institution. This project has no institution or department seeded by this correction build.
3. Obtain the institution and department UUIDs from the trusted database.
4. Connect with the trusted PostgreSQL `postgres` database role and run the script using psql variables (which are safely SQL-quoted by psql):

   ```bash
   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -v target_user_id="<verified-auth-user-uuid>" -v institution_id="<active-institution-uuid>" -v department_id="<active-department-uuid>" -f supabase/operator/first_department_admin.sql
   ```

The script serializes concurrent attempts with a transaction-scoped advisory lock, verifies the Auth user's confirmed email, requires a pending profile, validates active institution/department ownership, assigns only the seeded `department_admin` role, activates the profile and inserts the membership in one transaction. It rejects execution if an active administrator already exists or a prior bootstrap audit entry is present. It records the operation in the existing non-exposed `private.academic_audit_log` and rolls back all changes on any failure. It is deliberately not idempotent: repeat execution is rejected.

Never put the database connection string in Git, Vercel, or a browser environment variable. Do not run this script until the institution and department have been independently verified. It does not create either record and does not infer their names.

## Membership activation states

Auth invitation delivery, invitation acceptance, email confirmation, password establishment, profile activation and active membership are separate states. A verified account without an active profile and membership remains pending. The existing invitation endpoint sends invitations only; it does not grant roles. The first administrator is provisioned through the operator script above. Subsequent role/scope changes remain restricted to trusted operators in the current implementation; an administrator-facing membership activation interface is not yet implemented and must not be represented as available.

## Environment variables

- `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: publishable key; safe to expose.
- `APP_URL`: canonical server-side application origin used to construct authentication callback URLs. Use HTTPS in production.
- `SUPABASE_SECRET_KEY`: Supabase secret key (`sb_secret_...`) used only by the protected invitation Route Handler. It must exist only in the server environment and must never use a `NEXT_PUBLIC_*` prefix.

The invitation issuer uses the Admin API only after checking the caller's active SEAAS permission. It does not create memberships, activate profiles, or accept role/scope values from the request.

## Email delivery and operational settings

Configure a production SMTP provider, email templates, Auth rate limits and CAPTCHA/abuse controls in Supabase before real deployment. Verify that invite and recovery links reach the callback route. Supabase's default email sender is not intended as a production transactional mail service.

## Database isolation test

The SQL integration test is stored at `supabase/tests/rls_authz.sql`. GitHub Actions runs it on an isolated PostgreSQL 17 service after applying every committed migration. `supabase/tests/ci_bootstrap.sql` supplies only the minimum Auth schema/roles required by the migrations; the database is disposable and contains synthetic identities only. The test switches between separate authenticated identities and the anonymous role, checks institution and department boundaries, privilege-escalation attempts, profile self-update limits and membership write denial, and finishes with `ROLLBACK`.

The same test was previously run against the connected SEAAS Supabase project in a rollback-only transaction. The project was checked afterward and still contained zero Auth users, institutions and departments. The GitHub CI database is a real PostgreSQL integration environment, but it does not validate Supabase-hosted email delivery or project dashboard settings.

## Known limitations

- Supabase project-level Auth settings (disable signups, email confirmation, SMTP, Site URL and redirect allow-list) are dashboard/Management API settings and must be explicitly verified by an operator; repository migrations cannot prove them.
- The protected invitation endpoint issues email invitations but deliberately does not assign roles, memberships, or institution scope. A trusted operator must still activate the profile and membership after the recipient sets a password.
- Course-specific coordinator/lecturer assignments are not enforceable until course and assignment tables exist. No course endpoints are present in this build.
- Students are reserved in the role catalogue only. There is no student portal or academic-record access.
