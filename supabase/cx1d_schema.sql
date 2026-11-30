-- ¿Qué miro ahora? · Esquema para Supabase
-- Pegalo completo en SQL Editor y ejecutalo UNA vez. Es seguro volver a correrlo.
-- Todas las tablas y funciones llevan el prefijo cx1d_ para convivir con tus otras apps en el mismo proyecto.
--
-- Modelo de seguridad:
--  * Los alumnos NO tienen login: usan solo las funciones cx1d_* (security definer) con la clave anon.
--    No pueden leer tablas directamente.
--  * El docente (usuario autenticado) ve y administra solo SUS salas (owner = auth.uid()).
--  * Los alumnos ven la matriz de la clase solo si el docente activó "resultados_visibles".

create table if not exists public.cx1d_salas (
  codigo text primary key check (codigo ~ '^[A-Z0-9]{4,8}$'),
  nombre text not null default '',
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  abierta boolean not null default true,
  resultados_visibles boolean not null default false,
  creada_en timestamptz not null default now()
);

create table if not exists public.cx1d_participantes (
  id uuid primary key default gen_random_uuid(),
  sala text not null references public.cx1d_salas (codigo) on delete cascade,
  apodo text not null check (char_length(apodo) between 2 and 20),
  creado_en timestamptz not null default now()
);
create unique index if not exists cx1d_participantes_sala_apodo
  on public.cx1d_participantes (sala, lower(apodo));

create table if not exists public.cx1d_puntajes (
  participante uuid not null references public.cx1d_participantes (id) on delete cascade,
  pelicula text not null check (char_length(pelicula) between 1 and 40),
  puntaje smallint not null check (puntaje between 0 and 5),
  primary key (participante, pelicula)
);

alter table public.cx1d_salas enable row level security;
alter table public.cx1d_participantes enable row level security;
alter table public.cx1d_puntajes enable row level security;

-- Docente: solo lo suyo
drop policy if exists cx1d_salas_docente on public.cx1d_salas;
create policy cx1d_salas_docente on public.cx1d_salas
  for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());

drop policy if exists cx1d_participantes_docente on public.cx1d_participantes;
create policy cx1d_participantes_docente on public.cx1d_participantes
  for all to authenticated
  using (exists (select 1 from public.cx1d_salas s where s.codigo = sala and s.owner = auth.uid()));

drop policy if exists cx1d_puntajes_docente on public.cx1d_puntajes;
create policy cx1d_puntajes_docente on public.cx1d_puntajes
  for all to authenticated
  using (exists (
    select 1 from public.cx1d_participantes p
    join public.cx1d_salas s on s.codigo = p.sala
    where p.id = participante and s.owner = auth.uid()
  ));

-- Alumnos: funciones con permisos propios
create or replace function public.cx1d_unirse(p_sala text, p_apodo text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_sala public.cx1d_salas%rowtype;
  v_apodo text := btrim(p_apodo);
  v_id uuid;
begin
  select * into v_sala from public.cx1d_salas where codigo = upper(btrim(p_sala));
  if not found then raise exception 'sala_inexistente'; end if;
  if not v_sala.abierta then raise exception 'sala_cerrada'; end if;
  if char_length(v_apodo) not between 2 and 20 then raise exception 'apodo_invalido'; end if;
  if (select count(*) from public.cx1d_participantes where sala = v_sala.codigo) >= 60 then
    raise exception 'sala_llena';
  end if;
  if exists (select 1 from public.cx1d_participantes where sala = v_sala.codigo and lower(apodo) = lower(v_apodo)) then
    raise exception 'apodo_en_uso';
  end if;
  insert into public.cx1d_participantes (sala, apodo) values (v_sala.codigo, v_apodo) returning id into v_id;
  return v_id;
end $$;

create or replace function public.cx1d_puntuar(p_participante uuid, p_pelicula text, p_puntaje int)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_abierta boolean;
begin
  if p_puntaje is null or p_puntaje < 0 or p_puntaje > 5 then raise exception 'puntaje_invalido'; end if;
  select s.abierta into v_abierta
    from public.cx1d_participantes p join public.cx1d_salas s on s.codigo = p.sala
    where p.id = p_participante;
  if not found then raise exception 'participante_inexistente'; end if;
  if not v_abierta then raise exception 'sala_cerrada'; end if;
  insert into public.cx1d_puntajes (participante, pelicula, puntaje)
  values (p_participante, left(btrim(p_pelicula), 40), p_puntaje)
  on conflict (participante, pelicula) do update set puntaje = excluded.puntaje;
end $$;

create or replace function public.cx1d_estado(p_participante uuid)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  r record;
begin
  select s.codigo, s.nombre, s.abierta, s.resultados_visibles, p.apodo
    into r
    from public.cx1d_participantes p join public.cx1d_salas s on s.codigo = p.sala
    where p.id = p_participante;
  if not found then raise exception 'participante_inexistente'; end if;
  return json_build_object(
    'sala', r.codigo, 'nombre', r.nombre, 'abierta', r.abierta,
    'visibles', r.resultados_visibles, 'apodo', r.apodo,
    'puntajes', coalesce(
      (select json_object_agg(pu.pelicula, pu.puntaje) from public.cx1d_puntajes pu where pu.participante = p_participante),
      '{}'::json)
  );
end $$;

create or replace function public.cx1d_matriz(p_participante uuid)
returns table (apodo text, pelicula text, puntaje smallint)
language plpgsql security definer set search_path = public
as $$
declare
  v_sala text;
  v_visibles boolean;
begin
  select p.sala, s.resultados_visibles into v_sala, v_visibles
    from public.cx1d_participantes p join public.cx1d_salas s on s.codigo = p.sala
    where p.id = p_participante;
  if v_sala is null then raise exception 'participante_inexistente'; end if;
  if not v_visibles then raise exception 'resultados_ocultos'; end if;
  return query
    select pa.apodo, pu.pelicula, pu.puntaje
    from public.cx1d_participantes pa
    left join public.cx1d_puntajes pu on pu.participante = pa.id
    where pa.sala = v_sala;
end $$;

revoke all on function public.cx1d_unirse(text, text) from public;
revoke all on function public.cx1d_puntuar(uuid, text, int) from public;
revoke all on function public.cx1d_estado(uuid) from public;
revoke all on function public.cx1d_matriz(uuid) from public;
grant execute on function public.cx1d_unirse(text, text) to anon, authenticated;
grant execute on function public.cx1d_puntuar(uuid, text, int) to anon, authenticated;
grant execute on function public.cx1d_estado(uuid) to anon, authenticated;
grant execute on function public.cx1d_matriz(uuid) to anon, authenticated;
