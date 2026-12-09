-- Fechamento mensal: versões somente de acréscimo; o status do mês é a última versão
alter table monthly_closings add column snapshot jsonb;
create trigger monthly_closings_immutable before update or delete on monthly_closings for each row execute function forbid_change();

create or replace function period_closed(p_company uuid, p_day date) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select status = 'fechado' from monthly_closings
    where company_id = p_company and period = date_trunc('month', p_day)::date order by version desc limit 1), false)
$$;

-- Bloqueio no banco: nada é recalculado/lançado em mês fechado
create or replace function guard_closed_period() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if period_closed((select company_id from employees where id = new.employee_id), new.work_date) then
    raise exception 'Período % fechado. Reabra o fechamento com justificativa.', to_char(new.work_date, 'MM/YYYY');
  end if;
  return new;
end $$;
create trigger summaries_closed before insert or update on attendance_summaries for each row execute function guard_closed_period();
create trigger hbt_closed before insert on hour_bank_transactions for each row execute function guard_closed_period();

-- Ciência do espelho pelo funcionário (hash do conteúdo visualizado)
create table mirror_acknowledgements (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees,
  period date not null check (extract(day from period) = 1),
  mirror_hash text not null,
  acknowledged_at timestamptz not null default now(),
  unique (employee_id, period, mirror_hash)
);
alter table mirror_acknowledgements enable row level security;
create policy ack_read on mirror_acknowledgements for select using (can_see_employee(employee_id));
create policy ack_create on mirror_acknowledgements for insert with check (employee_id = my_employee());
create trigger ack_immutable before update or delete on mirror_acknowledgements for each row execute function forbid_change();
