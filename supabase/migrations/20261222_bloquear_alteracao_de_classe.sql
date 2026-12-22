-- Só o administrador pode alterar a classe de um atleta já cadastrado.
--
-- O atleta pode atualizar o próprio registro em public.athletes (é assim que ele
-- muda o status), então a regra da classe precisa existir também no banco.
-- O cadastro não é afetado: a classe inicial entra por INSERT.
-- Continuam liberados: o administrador, a service role usada pelas rotas
-- administrativas do site e o SQL Editor do Supabase.
--
-- Aplicar em: Supabase > SQL Editor. Pode ser executado mais de uma vez.
-- Se o e-mail do administrador mudar no código (ADMIN_EMAIL), mude aqui também.

create or replace function public.bloquear_alteracao_de_classe()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated')
    and lower(trim(coalesce(auth.jwt() ->> 'email', ''))) <> 'eng.durvalneto@gmail.com'
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin'
  then
    raise exception 'Somente o administrador pode alterar a classe.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists bloquear_alteracao_de_classe on public.athletes;
create trigger bloquear_alteracao_de_classe
  before update on public.athletes
  for each row
  when (old.current_class is distinct from new.current_class)
  execute function public.bloquear_alteracao_de_classe();
