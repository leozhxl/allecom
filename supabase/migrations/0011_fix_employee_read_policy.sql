-- Correção: a política de leitura usava can_see_employee(id), que consulta a própria tabela e não enxerga
-- a linha recém-inserida → INSERT ... RETURNING falhava ("new row violates row-level security policy").
-- Mesma regra, avaliada sobre as colunas da própria linha.
drop policy emp_read on employees;
create policy emp_read on employees for select using (
  company_id = my_company() and (
    my_role() in ('superadmin','rh')
    or user_id = auth.uid()
    or (my_role() = 'gestor' and manager_id = my_employee())));
