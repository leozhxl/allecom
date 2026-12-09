-- Lançamentos do funcionário: horas extras declaradas e descargas de carreta (pagas por unidade).
-- Não alteram marcações: são conferidos contra o ponto e aprovados por gestor/RH.
alter table company_settings add column carreta_value numeric(10,2) not null default 100 check (carreta_value >= 0);

create table extra_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies,
  employee_id uuid not null references employees,
  kind text not null check (kind in ('carreta', 'hora_extra')),
  work_date date not null,
  starts_at time, ends_at time,
  quantity int not null default 1 check (quantity between 1 and 20),
  unit_value numeric(10,2) check (unit_value >= 0),
  reference text,                       -- placa / nota fiscal
  description text not null check (length(description) >= 3),
  status request_status not null default 'enviada',
  decided_by uuid references users, decided_at timestamptz, decision_note text,
  created_at timestamptz not null default now(),
  check (kind <> 'hora_extra' or (starts_at is not null and ends_at is not null)),
  check (kind <> 'carreta' or unit_value is not null)
);
create index on extra_entries (employee_id, work_date);
create index on extra_entries (company_id, status);
alter table extra_entries enable row level security;
grant select, insert, update on extra_entries to authenticated;
grant all on extra_entries to service_role;

create policy extra_read on extra_entries for select using (can_see_employee(employee_id));
create policy extra_create on extra_entries for insert with check (
  employee_id = my_employee() and status = 'enviada' and decided_by is null and work_date <= current_date
  and company_id = my_company());

-- Decisão: somente gestor/RH/superadmin, nunca o próprio, e só uma vez
create or replace function decide_extra(p_id uuid, p_decision request_status, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v extra_entries;
begin
  select * into v from extra_entries where id = p_id for update;
  if v.id is null or not can_see_employee(v.employee_id) or my_role() = 'funcionario' then raise exception 'Sem permissão'; end if;
  if v.employee_id = my_employee() then raise exception 'Não é permitido aprovar o próprio lançamento'; end if;
  if v.status in ('aprovada', 'recusada') then raise exception 'Lançamento já decidido'; end if;
  if p_decision not in ('aprovada', 'recusada') then raise exception 'Decisão inválida'; end if;
  if p_decision = 'recusada' and length(coalesce(p_note, '')) < 5 then raise exception 'Justifique a recusa'; end if;
  update extra_entries set status = p_decision, decided_by = auth.uid(), decided_at = now(), decision_note = nullif(p_note, '') where id = p_id;
  insert into audit_logs (company_id, actor, action, entity, entity_id, data) values (v.company_id, auth.uid(), 'decide', 'extra_entries', p_id::text, jsonb_build_object('decision', p_decision, 'kind', v.kind));
  perform notify_user((select user_id from employees where id = v.employee_id), 'extra_' || p_decision,
    case v.kind when 'carreta' then 'Descarga ' else 'Hora extra ' end || p_decision,
    to_char(v.work_date, 'DD/MM/YYYY') || coalesce(' · ' || nullif(p_note, ''), ''));
end $$;
grant execute on function decide_extra to authenticated;

-- Após decidido, o lançamento não muda; pendente só muda pela função de decisão
create or replace function guard_extra() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' or old.status in ('aprovada', 'recusada') then raise exception 'Lançamento decidido é imutável'; end if;
  return new;
end $$;
create trigger extra_guard before update or delete on extra_entries for each row execute function guard_extra();

create or replace function on_extra_created() returns trigger language plpgsql security definer set search_path = public as $$
declare v_mgr uuid; v_name text;
begin
  select m.user_id, e.full_name into v_mgr, v_name from employees e left join employees m on m.id = e.manager_id where e.id = new.employee_id;
  perform notify_user(v_mgr, 'extra_novo', case new.kind when 'carreta' then 'Nova descarga lançada' else 'Nova hora extra lançada' end, v_name || ' · ' || to_char(new.work_date, 'DD/MM/YYYY'));
  return new;
end $$;
create trigger extra_created after insert on extra_entries for each row execute function on_extra_created();
