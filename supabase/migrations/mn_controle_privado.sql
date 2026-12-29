create table public.mn_controle (
  maquina_id uuid primary key references public.mn_maquinas(id) on delete cascade,
  cliente text check (char_length(cliente) <= 120),
  numero text check (char_length(numero) <= 40),
  contato text check (char_length(contato) <= 160),
  preco numeric check (preco >= 0),
  anotacoes text check (char_length(anotacoes) <= 4000),
  atualizada_em timestamptz not null default now()
);
alter table public.mn_controle enable row level security;
revoke all on public.mn_controle from anon, authenticated;
grant select, insert, update, delete on public.mn_controle to authenticated;
create policy "mn admin controla" on public.mn_controle for all to authenticated
  using (exists (select 1 from public.mn_admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.mn_admins a where a.user_id = (select auth.uid())));
