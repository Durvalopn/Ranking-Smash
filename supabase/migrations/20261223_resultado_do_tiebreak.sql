-- Guarda os pontos do tiebreak das partidas que terminam em 7 × 6.
--
-- Só acrescenta duas colunas vazias: nenhum resultado já lançado é alterado.
-- Aplicar em: Supabase > SQL Editor, ANTES de publicar o site com o campo do
-- tiebreak. Pode ser executado mais de uma vez.

alter table public.matches
  add column if not exists athlete_one_tiebreak smallint,
  add column if not exists athlete_two_tiebreak smallint;

-- Faz a API do Supabase reconhecer as colunas novas na hora.
notify pgrst, 'reload schema';
