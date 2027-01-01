\\set ON_ERROR_STOP on

-- Execute only with psql as the trusted Supabase database operator (postgres).
-- Supply all identifiers using psql -v arguments; values are quoted by psql.
BEGIN;

SELECT pg_advisory_xact_lock(hashtextextended('seaas:first-department-admin-bootstrap', 0));

SELECT set_config('seaas.bootstrap.target_user_id', :'target_user_id', true);
SELECT set_config('seaas.bootstrap.institution_id', :'institution_id', true);
SELECT set_config('seaas.bootstrap.department_id', :'department_id', true);

DO $bootstrap$
DECLARE
  v_user_id uuid := nullif(current_setting('seaas.bootstrap.target_user_id', true), '')::uuid;
  v_institution_id uuid := nullif(current_setting('seaas.bootstrap.institution_id', true), '')::uuid;
  v_department_id uuid := nullif(current_setting('seaas.bootstrap.department_id', true), '')::uuid;
  v_role_id uuid;
  v_membership_id uuid;
  v_actor_id uuid;
  v_confirmed_at timestamptz;
  v_profile_status text;
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'First-admin bootstrap requires the trusted postgres database operator';
  END IF;

  IF v_user_id IS NULL OR v_institution_id IS NULL OR v_department_id IS NULL THEN
    RAISE EXCEPTION 'Target user, institution and department UUIDs are required';
  END IF;

  -- Serialize bootstrap attempts and reject any prior bootstrap or active admin.
  IF EXISTS (
    SELECT 1
    FROM private.academic_audit_log
    WHERE entity = 'first_admin_bootstrap'
  ) OR EXISTS (
    SELECT 1
    FROM public.user_memberships AS m
    JOIN public.roles AS r ON r.id = m.role_id
    WHERE m.membership_status = 'active'
      AND r.code IN ('platform_admin', 'institution_admin', 'department_admin')
  ) THEN
    RAISE EXCEPTION 'First-admin bootstrap has already been completed';
  END IF;

  SELECT u.email_confirmed_at
    INTO v_confirmed_at
  FROM auth.users AS u
  WHERE u.id = v_user_id;

  IF v_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'Target Auth user does not exist or has not verified their email';
  END IF;

  SELECT p.account_status
    INTO v_profile_status
  FROM public.profiles AS p
  WHERE p.id = v_user_id
  FOR UPDATE;

  IF v_profile_status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'Target profile must exist and be pending activation';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.institutions AS i
    WHERE i.id = v_institution_id
      AND i.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Institution does not exist or is not active';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.departments AS d
    WHERE d.id = v_department_id
      AND d.institution_id = v_institution_id
      AND d.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Department does not exist, is not active, or belongs to another institution';
  END IF;

  SELECT r.id
    INTO v_role_id
  FROM public.roles AS r
  WHERE r.code = 'department_admin';

  IF v_role_id IS NULL THEN
    RAISE EXCEPTION 'The seeded department_admin role is missing';
  END IF;

  UPDATE public.profiles
  SET account_status = 'active',
      updated_at = now()
  WHERE id = v_user_id
    AND account_status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile activation failed; no changes were committed';
  END IF;

  INSERT INTO public.user_memberships (
    user_id,
    institution_id,
    department_id,
    role_id,
    membership_status
  )
  VALUES (
    v_user_id,
    v_institution_id,
    v_department_id,
    v_role_id,
    'active'
  )
  RETURNING id INTO v_membership_id;

  v_actor_id := nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;

  INSERT INTO private.academic_audit_log (
    actor_id,
    action,
    entity,
    record_id,
    institution_id,
    department_id,
    changed_fields,
    status_change
  )
  VALUES (
    v_actor_id,
    'INSERT',
    'first_admin_bootstrap',
    v_membership_id,
    v_institution_id,
    v_department_id,
    ARRAY['profile.account_status', 'membership.role_id', 'membership.membership_status'],
    jsonb_build_object(
      'source', 'trusted_operator_bootstrap',
      'database_role', current_user,
      'role_code', 'department_admin',
      'profile_status', 'pending -> active',
      'membership_status', 'active'
    )
  );
END;
$bootstrap$;

COMMIT;
