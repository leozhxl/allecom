-- Terminal de ponto: identificação por matrícula + PIN com bloqueio progressivo
alter table employees add column pin_failed int not null default 0, add column pin_locked_until timestamptz;
alter table terminals add column last_seen_at timestamptz, add column created_at timestamptz not null default now();

create or replace function terminal_identify(p_token_hash text, p_registration text, p_pin text)
returns table (employee_id uuid, first_name text, terminal_id uuid, result text)
language plpgsql security definer set search_path = public, extensions as $$
declare v_term terminals; v_emp employees;
begin
  select * into v_term from terminals where token_hash = p_token_hash and active;
  if v_term.id is null then return query select null::uuid, null::text, null::uuid, 'terminal_invalido'; return; end if;
  update terminals set last_seen_at = now() where id = v_term.id;

  select * into v_emp from employees where company_id = v_term.company_id and registration = p_registration and active for update;
  -- Resposta genérica: não revela se a matrícula existe
  if v_emp.id is null or v_emp.pin_hash is null then return query select null::uuid, null::text, v_term.id, 'credenciais'; return; end if;
  if v_emp.pin_locked_until > now() then return query select null::uuid, null::text, v_term.id, 'bloqueado'; return; end if;

  if v_emp.pin_hash = crypt(p_pin, v_emp.pin_hash) then
    update employees set pin_failed = 0, pin_locked_until = null where id = v_emp.id;
    return query select v_emp.id, split_part(v_emp.full_name, ' ', 1), v_term.id, 'ok';
  else
    update employees set pin_failed = case when pin_failed + 1 >= 5 then 0 else pin_failed + 1 end,
      pin_locked_until = case when pin_failed + 1 >= 5 then now() + interval '5 minutes' else null end
    where id = v_emp.id;
    insert into audit_logs (company_id, action, entity, entity_id, data) values (v_term.company_id, 'pin_falhou', 'terminals', v_term.id::text, jsonb_build_object('registration', p_registration));
    return query select null::uuid, null::text, v_term.id, 'credenciais';
  end if;
end $$;
revoke all on function terminal_identify from public, anon, authenticated;
grant execute on function terminal_identify to service_role;
