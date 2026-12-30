create index if not exists role_permissions_permission_id_idx on public.role_permissions (permission_id);
create index if not exists user_memberships_role_id_idx on public.user_memberships (role_id);
create index if not exists user_memberships_department_institution_idx on public.user_memberships (department_id, institution_id);
