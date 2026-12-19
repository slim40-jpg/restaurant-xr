-- Restaurant XR : schéma complet, à exécuter dans Supabase → SQL Editor. Relançable sans risque.
-- Réservations par créneau (2 h de table), unicité garantie par la base, RLS, temps réel.
-- Voir docs/BACKEND.md. Aucun secret ici : seul le navigateur (clé publishable) parle à la base.

create extension if not exists btree_gist;

-- ---------- Profils (créés automatiquement à l'inscription) ----------
create table if not exists public.profiles (
  id         uuid primary key references auth.users on delete cascade,
  full_name  text,
  role       text not null default 'client' check (role in ('client', 'admin')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Comptes déjà créés avant ce script.
insert into public.profiles (id) select id from auth.users on conflict (id) do nothing;

-- ---------- Tables du restaurant (T01..T20 côté client = 1..20 ici) ----------
create table if not exists public.tables (
  id        int primary key check (id between 1 and 99),
  zone      text not null,
  capacity  int  not null check (capacity in (2, 4, 6)),
  features  text[] not null default '{}'
);

insert into public.tables (id, zone, capacity, features) values
  (1, 'window', 2, '{view}'), (2, 'window', 4, '{view}'), (3, 'window', 2, '{view}'),
  (4, 'window', 4, '{view}'), (5, 'window', 2, '{view}'),
  (6, 'corner', 6, '{private,quiet}'), (7, 'corner', 2, '{quiet}'), (8, 'corner', 4, '{private,quiet,near_wc}'),
  (9, 'banquette', 4, '{quiet}'), (10, 'banquette', 6, '{quiet}'), (11, 'banquette', 4, '{quiet}'),
  (12, 'center', 4, '{}'), (13, 'center', 2, '{}'), (14, 'center', 4, '{}'),
  (15, 'bar', 2, '{}'), (16, 'bar', 2, '{near_entrance}'),
  (17, 'terrace', 4, '{view}'), (18, 'terrace', 4, '{view}'), (19, 'terrace', 4, '{near_entrance}'),
  (20, 'terrace', 6, '{view,private}')
on conflict (id) do nothing;

-- ---------- Réservations ----------
create table if not exists public.reservations (
  id           bigint generated always as identity primary key,
  table_id     int  not null references public.tables(id),
  user_id      uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  guest_name   text,
  status       text not null default 'confirmed' check (status in ('confirmed', 'occupied', 'cancelled')),
  service_date date not null,
  service_time time not null,
  party_size   int  not null check (party_size between 1 and 12),
  seating      tsrange generated always as
               (tsrange(service_date + service_time, service_date + service_time + interval '2 hours')) stored,
  created_at   timestamptz not null default now()
);

-- Deux réservations actives d'une même table ne se chevauchent jamais (erreur 23P01).
alter table public.reservations drop constraint if exists no_overlapping_booking;
alter table public.reservations
  add constraint no_overlapping_booking
  exclude using gist (table_id with =, seating with &&)
  where (status in ('confirmed', 'occupied'));

-- ---------- Sécurité (Row Level Security + droits par colonne) ----------
alter table public.profiles     enable row level security;
alter table public.tables       enable row level security;
alter table public.reservations enable row level security;

drop policy if exists "lire son profil" on public.profiles;
create policy "lire son profil" on public.profiles for select using (auth.uid() = id);

drop policy if exists "plan visible" on public.tables;
create policy "plan visible" on public.tables for select using (true);

-- Tout le monde voit l'état des tables (colorer la salle) ; aucun e-mail n'est stocké.
drop policy if exists "lecture des réservations" on public.reservations;
create policy "lecture des réservations" on public.reservations for select using (true);

-- On ne réserve qu'en son nom, en « confirmée », et pas dans le passé.
drop policy if exists "réserver pour soi" on public.reservations;
create policy "réserver pour soi" on public.reservations for insert to authenticated
  with check (auth.uid() = user_id and status = 'confirmed' and service_date >= current_date);

-- On n'annule que les siennes ; un admin annule tout. Seule la colonne status peut changer.
drop policy if exists "annuler les siennes" on public.reservations;
create policy "annuler les siennes" on public.reservations for update to authenticated
  using (
    auth.uid() = user_id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  )
  with check (
    status = 'cancelled'
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

revoke update on public.reservations from anon, authenticated;
grant update (status) on public.reservations to authenticated;
revoke insert, update, delete on public.tables from anon, authenticated;
revoke insert, update, delete on public.profiles from anon, authenticated;

-- ---------- Temps réel ----------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reservations'
  ) then
    alter publication supabase_realtime add table public.reservations;
  end if;
end;
$$;
