-- Histórico de alterações de funcionários (auditoria automática)
create or replace function audit_employee() returns trigger language plpgsql security definer set search_path = public as $$
declare diff jsonb;
begin
  if tg_op = 'INSERT' then diff := to_jsonb(new) - 'pin_hash';
  else
    select jsonb_object_agg(k, jsonb_build_object('de', to_jsonb(old)->k, 'para', to_jsonb(new)->k)) into diff
    from jsonb_object_keys(to_jsonb(new)) k
    where k <> 'pin_hash' and (to_jsonb(old)->k) is distinct from (to_jsonb(new)->k);
    if diff is null then return new; end if;
  end if;
  insert into audit_logs (company_id, actor, action, entity, entity_id, data)
  values (new.company_id, auth.uid(), lower(tg_op), 'employees', new.id::text, diff);
  return new;
end $$;
create trigger employees_audit after insert or update on employees for each row execute function audit_employee();

-- Exclusão física proibida: desativar preserva o histórico
create trigger employees_no_delete before delete on employees for each row execute function forbid_change();

-- RH/gestor podem ler o histórico dos funcionários que já enxergam
create policy audit_employee_read on audit_logs for select using (entity = 'employees' and my_role() in ('superadmin','rh') and can_see_employee(entity_id::uuid));

-- PIN do terminal (bcrypt); nunca retorna o hash
create or replace function set_employee_pin(p_employee uuid, p_pin text) returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if my_role() not in ('superadmin','rh') or not can_see_employee(p_employee) then raise exception 'Sem permissão'; end if;
  if p_pin !~ '^\d{4,8}$' then raise exception 'PIN deve ter de 4 a 8 dígitos'; end if;
  update employees set pin_hash = crypt(p_pin, gen_salt('bf')) where id = p_employee;
end $$;
grant execute on function set_employee_pin to authenticated;

create index if not exists employees_name_trgm on employees (company_id, lower(full_name));
