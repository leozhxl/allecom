-- Allecom Time — esquema base
create extension if not exists pgcrypto;

create type app_role as enum ('superadmin','rh','gestor','funcionario');
create type punch_type as enum ('entrada','inicio_intervalo','fim_intervalo','saida','extra');
create type punch_origin as enum ('web','mobile','terminal');
create type request_status as enum ('enviada','em_analise','aprovada','recusada');
create type request_kind as enum ('correcao','inclusao','justificativa_atraso','justificativa_ausencia','compensacao','folga','ferias','atestado');
create type closing_status as enum ('aberto','em_revisao','fechado','reaberto');

-- Estrutura organizacional -------------------------------------------------
create table companies (id uuid primary key default gen_random_uuid(), name text not null, cnpj text unique, created_at timestamptz not null default now());
create table company_settings (company_id uuid primary key references companies on delete cascade, timezone text not null default 'America/Sao_Paulo', primary_color text default '#2563EB', logo_path text, tolerance_minutes int not null default 5 check (tolerance_minutes between 0 and 10), daily_tolerance_minutes int not null default 10, geofence_enabled boolean not null default false, retention_years int not null default 5);
create table units (id uuid primary key default gen_random_uuid(), company_id uuid not null references companies, name text not null, address text, created_at timestamptz not null default now());
create table departments (id uuid primary key default gen_random_uuid(), company_id uuid not null references companies, name text not null, unique (company_id, name));
create table roles (id app_role primary key, description text not null);
create table permissions (id uuid primary key default gen_random_uuid(), role app_role not null references roles, permission text not null, unique (role, permission));

create table users (id uuid primary key references auth.users on delete restrict, company_id uuid not null references companies, role app_role not null default 'funcionario', full_name text not null, email text not null, mfa_required boolean generated always as (role in ('superadmin','rh')) stored, created_at timestamptz not null default now());

create table work_schedules (id uuid primary key default gen_random_uuid(), company_id uuid not null references companies, name text not null, kind text not null check (kind in ('comercial','44h','40h','12x36','6x1','5x2','flexivel','noturno','personalizada')), weekly_minutes int not null, created_at timestamptz not null default now());
-- Versões imutáveis: cada alteração gera nova versão com vigência
create table schedule_versions (id uuid primary key default gen_random_uuid(), schedule_id uuid not null references work_schedules, valid_from date not null, rules jsonb not null, created_by uuid references users, created_at timestamptz not null default now(), unique (schedule_id, valid_from));

create table employees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies,
  user_id uuid unique references users,
  registration text not null,
  full_name text not null,
  cpf text,
  email text, phone text, job_title text,
  department_id uuid references departments,
  manager_id uuid references employees,
  unit_id uuid references units,
  admission_date date not null,
  schedule_id uuid references work_schedules,
  pin_hash text,
  remote_allowed boolean not null default false,
  external_worker boolean not null default false,
  active boolean not null default true,
  photo_path text,
  created_at timestamptz not null default now(),
  unique (company_id, registration)
);
create index on employees (manager_id);
create index on employees (department_id);

create table shift_assignments (id uuid primary key default gen_random_uuid(), employee_id uuid not null references employees, schedule_version_id uuid not null references schedule_versions, work_date date not null, starts_at timestamptz, ends_at timestamptz, is_day_off boolean not null default false, unique (employee_id, work_date));

create table authorized_locations (id uuid primary key default gen_random_uuid(), company_id uuid not null references companies, unit_id uuid references units, name text not null, lat double precision not null, lng double precision not null, radius_m int not null default 150 check (radius_m > 0));
create table terminals (id uuid primary key default gen_random_uuid(), company_id uuid not null references companies, unit_id uuid references units, name text not null, token_hash text not null unique, active boolean not null default true);

-- REGISTRADOR (somente acréscimo) ------------------------------------------
create table time_records (
  id uuid primary key default gen_random_uuid(),
  nsr bigint generated always as identity unique,        -- número sequencial do registro
  company_id uuid not null references companies,
  employee_id uuid not null references employees,
  recorded_at timestamptz not null default now(),        -- SEMPRE horário do servidor
  timezone text not null,
  punch punch_type not null,
  origin punch_origin not null,
  terminal_id uuid references terminals,
  lat double precision, lng double precision, accuracy_m double precision,
  location_flag text check (location_flag in ('ok','fora_da_area','sem_gps')),
  idempotency_key uuid not null,
  unique (employee_id, idempotency_key)
);
create index on time_records (employee_id, recorded_at);

create table time_receipts (id uuid primary key default gen_random_uuid(), time_record_id uuid not null unique references time_records, hash text not null, prev_hash text, issued_at timestamptz not null default now());

create or replace function forbid_change() returns trigger language plpgsql as $$
begin raise exception 'Registros originais são imutáveis (%).', tg_table_name; end $$;
create trigger time_records_immutable before update or delete on time_records for each row execute function forbid_change();
create trigger time_receipts_immutable before update or delete on time_receipts for each row execute function forbid_change();

-- TRATAMENTO ---------------------------------------------------------------
create table employee_requests (id uuid primary key default gen_random_uuid(), employee_id uuid not null references employees, kind request_kind not null, status request_status not null default 'enviada', payload jsonb not null default '{}', reason text not null check (length(reason) >= 5), created_at timestamptz not null default now());
create table request_approvals (id uuid primary key default gen_random_uuid(), request_id uuid not null references employee_requests, decided_by uuid not null references users, decision request_status not null check (decision in ('em_analise','aprovada','recusada')), justification text not null check (length(justification) >= 5), decided_at timestamptz not null default now());
-- Ajustes ficam separados; nunca alteram time_records
create table attendance_adjustments (id uuid primary key default gen_random_uuid(), employee_id uuid not null references employees, request_id uuid references employee_requests, original_record_id uuid references time_records, action text not null check (action in ('incluir','desconsiderar')), adjusted_at timestamptz, punch punch_type, reason text not null, created_by uuid not null references users, created_at timestamptz not null default now());
create table attendance_summaries (employee_id uuid not null references employees, work_date date not null, expected_min int not null, worked_min int not null, break_min int not null, overtime_min int not null, late_min int not null, missing_min int not null, night_min int not null default 0, incomplete boolean not null, computed_at timestamptz not null default now(), primary key (employee_id, work_date));
create table overtime_rules (id uuid primary key default gen_random_uuid(), company_id uuid not null references companies, name text not null, percent numeric(5,2) not null default 50, credit_validity_months int not null default 6, source_instrument text);
create table hour_bank_transactions (id uuid primary key default gen_random_uuid(), employee_id uuid not null references employees, work_date date not null, minutes int not null, kind text not null check (kind in ('credito','debito','compensacao','expiracao','pagamento')), reference text, created_by uuid references users, created_at timestamptz not null default now());
create trigger hbt_immutable before update or delete on hour_bank_transactions for each row execute function forbid_change();
create index on hour_bank_transactions (employee_id, work_date);

create table holidays (id uuid primary key default gen_random_uuid(), company_id uuid not null references companies, day date not null, name text not null, unit_id uuid references units, unique (company_id, day, unit_id));
create table vacations (id uuid primary key default gen_random_uuid(), employee_id uuid not null references employees, starts_on date not null, ends_on date not null check (ends_on >= starts_on), approved_by uuid references users);
create table absences (id uuid primary key default gen_random_uuid(), employee_id uuid not null references employees, starts_on date not null, ends_on date not null check (ends_on >= starts_on), kind text not null, attachment_id uuid);
create table attachments (id uuid primary key default gen_random_uuid(), employee_id uuid not null references employees, request_id uuid references employee_requests, storage_path text not null, sensitive boolean not null default true, created_at timestamptz not null default now());

create table notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references users, kind text not null, title text not null, body text, read_at timestamptz, created_at timestamptz not null default now());
create index on notifications (user_id, read_at);
create table notification_preferences (user_id uuid primary key references users, email boolean not null default true, whatsapp boolean not null default false, reminder_times time[] default '{}');

create table monthly_closings (id uuid primary key default gen_random_uuid(), company_id uuid not null references companies, period date not null check (extract(day from period) = 1), version int not null default 1, status closing_status not null default 'aberto', justification text, decided_by uuid references users, decided_at timestamptz, unique (company_id, period, version));
create table audit_logs (id bigint generated always as identity primary key, company_id uuid, actor uuid, action text not null, entity text not null, entity_id text, data jsonb, at timestamptz not null default now());
create trigger audit_immutable before update or delete on audit_logs for each row execute function forbid_change();
create table integrations (id uuid primary key default gen_random_uuid(), company_id uuid not null references companies, provider text not null, config jsonb not null default '{}', active boolean not null default false);

-- Helpers de autorização ---------------------------------------------------
create or replace function my_role() returns app_role language sql stable security definer set search_path = public as $$ select role from users where id = auth.uid() $$;
create or replace function my_company() returns uuid language sql stable security definer set search_path = public as $$ select company_id from users where id = auth.uid() $$;
create or replace function my_employee() returns uuid language sql stable security definer set search_path = public as $$ select id from employees where user_id = auth.uid() $$;
create or replace function can_see_employee(emp uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from employees e where e.id = emp and e.company_id = my_company() and (
    my_role() in ('superadmin','rh') or e.user_id = auth.uid()
    or (my_role() = 'gestor' and e.manager_id = my_employee())))
$$;

-- Registro de ponto: único caminho de escrita em time_records ----------------
create or replace function register_punch(p_punch punch_type, p_origin punch_origin, p_idem uuid, p_employee uuid default null, p_terminal uuid default null, p_lat double precision default null, p_lng double precision default null, p_acc double precision default null)
returns table (record_id uuid, nsr bigint, recorded_at timestamptz, receipt_hash text, duplicate boolean)
language plpgsql security definer set search_path = public, extensions as $$
declare v_emp employees; v_tz text; v_rec time_records; v_prev text; v_hash text; v_flag text;
begin
  -- Terminal identifica o funcionário via PIN no servidor (p_employee); demais origens usam a sessão
  if p_origin = 'terminal' then
    if auth.role() <> 'service_role' then raise exception 'Origem terminal exige validação no servidor'; end if;
    select * into v_emp from employees where id = p_employee and active;
  else
    select * into v_emp from employees where user_id = auth.uid() and active;
  end if;
  if v_emp.id is null then raise exception 'Funcionário não encontrado ou inativo'; end if;

  -- Idempotência: a mesma chave devolve o registro já existente
  select * into v_rec from time_records t where t.employee_id = v_emp.id and t.idempotency_key = p_idem;
  if found then
    return query select v_rec.id, v_rec.nsr, v_rec.recorded_at, (select hash from time_receipts where time_record_id = v_rec.id), true; return;
  end if;

  select timezone into v_tz from company_settings where company_id = v_emp.company_id;
  v_flag := case when p_lat is null then 'sem_gps'
    when v_emp.remote_allowed or v_emp.external_worker then 'ok'
    when exists (select 1 from authorized_locations l where l.company_id = v_emp.company_id and
      6371000 * 2 * asin(sqrt(power(sin(radians(p_lat - l.lat)/2),2) + cos(radians(l.lat))*cos(radians(p_lat))*power(sin(radians(p_lng - l.lng)/2),2))) <= l.radius_m) then 'ok'
    else 'fora_da_area' end;

  insert into time_records (company_id, employee_id, timezone, punch, origin, terminal_id, lat, lng, accuracy_m, location_flag, idempotency_key)
  values (v_emp.company_id, v_emp.id, coalesce(v_tz,'America/Sao_Paulo'), p_punch, p_origin, p_terminal, p_lat, p_lng, p_acc, v_flag, p_idem)
  on conflict (employee_id, idempotency_key) do nothing returning * into v_rec;
  if v_rec.id is null then -- corrida concorrente com a mesma chave
    select * into v_rec from time_records t where t.employee_id = v_emp.id and t.idempotency_key = p_idem;
    return query select v_rec.id, v_rec.nsr, v_rec.recorded_at, (select hash from time_receipts where time_record_id = v_rec.id), true; return;
  end if;

  -- Comprovante com encadeamento de hash
  perform pg_advisory_xact_lock(hashtext('receipt_chain'));
  select r.hash into v_prev from time_receipts r order by r.issued_at desc, r.id desc limit 1;
  v_hash := encode(digest(concat_ws('|', v_rec.nsr, v_rec.employee_id, v_rec.recorded_at, v_rec.punch, v_prev), 'sha256'), 'hex');
  insert into time_receipts (time_record_id, hash, prev_hash) values (v_rec.id, v_hash, v_prev);
  insert into audit_logs (company_id, actor, action, entity, entity_id) values (v_emp.company_id, auth.uid(), 'punch', 'time_records', v_rec.id::text);
  return query select v_rec.id, v_rec.nsr, v_rec.recorded_at, v_hash, false;
end $$;
revoke all on function register_punch from public;
grant execute on function register_punch to authenticated, service_role;

-- Decisão de solicitação (registra responsável, data e justificativa)
create or replace function decide_request(p_request uuid, p_decision request_status, p_justification text) returns void
language plpgsql security definer set search_path = public as $$
declare v_req employee_requests;
begin
  select * into v_req from employee_requests where id = p_request for update;
  if v_req.id is null or not can_see_employee(v_req.employee_id) or my_role() = 'funcionario' then raise exception 'Sem permissão'; end if;
  if v_req.employee_id = my_employee() then raise exception 'Não é permitido aprovar a própria solicitação'; end if;
  if v_req.status in ('aprovada','recusada') then raise exception 'Solicitação já decidida'; end if;
  insert into request_approvals (request_id, decided_by, decision, justification) values (p_request, auth.uid(), p_decision, p_justification);
  update employee_requests set status = p_decision where id = p_request;
  if p_decision = 'aprovada' and v_req.kind = 'inclusao' then
    insert into attendance_adjustments (employee_id, request_id, action, adjusted_at, punch, reason, created_by)
    values (v_req.employee_id, p_request, 'incluir', (v_req.payload->>'at')::timestamptz, (v_req.payload->>'punch')::punch_type, p_justification, auth.uid());
  end if;
  insert into audit_logs (company_id, actor, action, entity, entity_id, data) values (my_company(), auth.uid(), 'decide', 'employee_requests', p_request::text, jsonb_build_object('decision', p_decision));
end $$;
grant execute on function decide_request to authenticated;

-- RLS ----------------------------------------------------------------------
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

create policy own_company on companies for select using (id = my_company());
create policy settings_read on company_settings for select using (company_id = my_company());
create policy settings_write on company_settings for update using (company_id = my_company() and my_role() = 'superadmin');
create policy units_read on units for select using (company_id = my_company());
create policy units_write on units for all using (company_id = my_company() and my_role() in ('superadmin','rh'));
create policy depts_read on departments for select using (company_id = my_company());
create policy depts_write on departments for all using (company_id = my_company() and my_role() in ('superadmin','rh'));
create policy roles_read on roles for select using (true);
create policy perms_read on permissions for select using (my_role() = 'superadmin');
create policy users_read on users for select using (id = auth.uid() or (company_id = my_company() and my_role() in ('superadmin','rh')));
create policy users_admin on users for update using (company_id = my_company() and my_role() = 'superadmin');
create policy emp_read on employees for select using (can_see_employee(id));
create policy emp_write on employees for insert with check (company_id = my_company() and my_role() in ('superadmin','rh'));
create policy emp_update on employees for update using (company_id = my_company() and my_role() in ('superadmin','rh'));
create policy sched_read on work_schedules for select using (company_id = my_company());
create policy sched_write on work_schedules for all using (company_id = my_company() and my_role() in ('superadmin','rh'));
create policy sv_read on schedule_versions for select using (exists (select 1 from work_schedules s where s.id = schedule_id and s.company_id = my_company()));
create policy sv_write on schedule_versions for insert with check (my_role() in ('superadmin','rh') and exists (select 1 from work_schedules s where s.id = schedule_id and s.company_id = my_company()));
create policy shift_read on shift_assignments for select using (can_see_employee(employee_id));
create policy shift_write on shift_assignments for all using (can_see_employee(employee_id) and my_role() in ('superadmin','rh','gestor'));
create policy loc_read on authorized_locations for select using (company_id = my_company());
create policy loc_write on authorized_locations for all using (company_id = my_company() and my_role() in ('superadmin','rh'));
create policy term_admin on terminals for all using (company_id = my_company() and my_role() = 'superadmin');
-- time_records: leitura apenas; sem políticas de insert/update/delete (escrita só via register_punch)
create policy tr_read on time_records for select using (can_see_employee(employee_id));
create policy rc_read on time_receipts for select using (exists (select 1 from time_records t where t.id = time_record_id and can_see_employee(t.employee_id)));
create policy req_read on employee_requests for select using (can_see_employee(employee_id));
create policy req_create on employee_requests for insert with check (employee_id = my_employee() and status = 'enviada');
create policy appr_read on request_approvals for select using (exists (select 1 from employee_requests r where r.id = request_id and can_see_employee(r.employee_id)));
create policy adj_read on attendance_adjustments for select using (can_see_employee(employee_id));
create policy adj_write on attendance_adjustments for insert with check (can_see_employee(employee_id) and my_role() in ('superadmin','rh') and created_by = auth.uid());
create policy sum_read on attendance_summaries for select using (can_see_employee(employee_id));
create policy ot_read on overtime_rules for select using (company_id = my_company());
create policy ot_write on overtime_rules for all using (company_id = my_company() and my_role() in ('superadmin','rh'));
create policy hb_read on hour_bank_transactions for select using (can_see_employee(employee_id));
create policy hb_write on hour_bank_transactions for insert with check (can_see_employee(employee_id) and my_role() in ('superadmin','rh'));
create policy hol_read on holidays for select using (company_id = my_company());
create policy hol_write on holidays for all using (company_id = my_company() and my_role() in ('superadmin','rh'));
create policy vac_read on vacations for select using (can_see_employee(employee_id));
create policy vac_write on vacations for all using (can_see_employee(employee_id) and my_role() in ('superadmin','rh'));
create policy abs_read on absences for select using (can_see_employee(employee_id));
create policy abs_write on absences for all using (can_see_employee(employee_id) and my_role() in ('superadmin','rh'));
-- Atestados: só o próprio funcionário e RH/superadmin (gestor não vê dados sensíveis)
create policy att_read on attachments for select using (employee_id = my_employee() or (can_see_employee(employee_id) and (not sensitive or my_role() in ('superadmin','rh'))));
create policy att_create on attachments for insert with check (employee_id = my_employee());
create policy notif_own on notifications for select using (user_id = auth.uid());
create policy notif_mark on notifications for update using (user_id = auth.uid());
create policy np_own on notification_preferences for all using (user_id = auth.uid());
create policy mc_read on monthly_closings for select using (company_id = my_company() and my_role() <> 'funcionario');
create policy mc_write on monthly_closings for all using (company_id = my_company() and my_role() in ('superadmin','rh'));
create policy audit_read on audit_logs for select using (company_id = my_company() and my_role() = 'superadmin');
create policy integ_admin on integrations for all using (company_id = my_company() and my_role() = 'superadmin');

-- Tempo real para o dashboard
alter publication supabase_realtime add table time_records;

insert into roles values ('superadmin','Controle total'),('rh','RH / Administrador'),('gestor','Gestor de equipe'),('funcionario','Funcionário');
