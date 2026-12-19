# Backend — réservations multi-utilisateurs

| Champ | Valeur |
| --- | --- |
| Responsable | Wassim Hajji (réservation / tests) |
| Dernière mise à jour | 2026-12-19 |
| Code | [`src/net/`](../src/net/) · [`src/core/supabase-client.mjs`](../src/core/supabase-client.mjs) |

## 1. Deux magasins, un seul contrat

L'application ne parle jamais directement à Supabase. Elle parle à un **magasin**
([`reservation-sync.mjs`](../src/net/reservation-sync.mjs)) qui expose toujours le même contrat :

```text
fetchStates() → Map<'T04', 'reserved' | 'occupied'>
reserve(id)   → { success: true } | { error: string }
cancel(id)    → { success: true } | { error: string }
subscribe(cb) → désabonnement ; cb({ eventType, tableId: 'T04', status })
```

| Magasin | Quand | Persistance | Temps réel |
| --- | --- | --- | --- |
| [`local-store.mjs`](../src/net/local-store.mjs) | `?demo`, bouton « Invité », Supabase injoignable (délai de 4 s) | `localStorage` | `BroadcastChannel` entre les onglets |
| [`supabase-store.mjs`](../src/net/supabase-store.mjs) | utilisateur connecté | PostgreSQL | Supabase Realtime (`postgres_changes`) |

Le client Supabase est importé **dynamiquement**. Sans réseau, l'application démarre quand même en
mode invité, et la PWA reste utilisable hors-ligne.

Les identifiants sont convertis à un seul endroit, [`table-ids.mjs`](../src/net/table-ids.mjs). Le
plan utilise `T04` et la base utilise l'entier `4`. Avant cette conversion, aucune réservation
Supabase ne colorait jamais une table.

## 2. Mise en place (projet Supabase neuf)

Tout le schéma tient dans un seul script :
[`supabase/migrations/20261219000000_restaurant_xr.sql`](../supabase/migrations/20261219000000_restaurant_xr.sql).

1. Supabase → **SQL Editor** → coller le script → **Run** (tables, 20 tables du plan, contrainte
   d'exclusion, RLS, profil créé à l'inscription, temps réel).
2. **Authentication → Users → Add user** : un compte de démonstration, « Auto Confirm User » coché.
3. Optionnel, pour le panneau admin : `update public.profiles set role = 'admin' where id = '<uuid>';`
4. Le client ([`supabase-client.mjs`](../src/core/supabase-client.mjs)) ne contient que l'URL du
   projet et la clé **publishable**. Aucune clé secrète, aucun mot de passe dans le dépôt.

Le script durcit aussi l'ancien schéma : aucune adresse e-mail n'est plus stockée (la lecture est
publique pour colorer la salle), une réservation ne peut être créée que « confirmée », à son nom et
pas dans le passé, et un client ne peut modifier que la colonne `status`, pour annuler.

## 3. Schéma (extrait)

```sql
create table public.profiles (
  id         uuid primary key references auth.users on delete cascade,
  full_name  text,
  role       text not null default 'client' check (role in ('client', 'admin')),
  created_at timestamptz not null default now()
);

create table public.tables (
  id        int primary key check (id between 1 and 99),   -- T01..T20 côté client
  zone      text not null,
  capacity  int  not null check (capacity in (2, 4, 6)),
  features  text[] not null default '{}'
);

create table public.reservations (
  id         bigint generated always as identity primary key,
  table_id   int  not null references public.tables(id),
  user_id    uuid references public.profiles(id),
  guest_name text,
  status     text not null default 'confirmed' check (status in ('confirmed', 'occupied', 'cancelled')),
  -- Créneau (depuis le 19/12/2026) : une réservation tient la table 2 h à partir de l'heure d'arrivée.
  service_date date not null,
  service_time time not null,
  party_size   int  not null check (party_size between 1 and 12),
  seating      tsrange generated always as
               (tsrange(service_date + service_time, service_date + service_time + interval '2 hours')) stored,
  created_at timestamptz not null default now()
);
```

## 4. Conflits : l'unicité est garantie par la base

Le client vérifie qu'une table est libre avant d'insérer, mais **ce contrôle ne suffit pas** : deux
clics simultanés, depuis deux appareils, passent tous les deux. La vraie garantie est un index unique
d'exclusion. Une même table peut être réservée au déjeuner et au dîner, mais **deux réservations
actives d'une même table ne peuvent pas se chevaucher** :

```sql
create extension if not exists btree_gist;

alter table public.reservations
  add constraint no_overlapping_booking
  exclude using gist (table_id with =, seating with &&)
  where (status in ('confirmed', 'occupied'));
```

Le second insert échoue avec le code `23P01` (exclusion), ou `23505` avec l'ancien index unique.
[`supabase-store.mjs`](../src/net/supabase-store.mjs) traduit les deux en « Cette table vient d'être
réservée par quelqu'un d'autre ». Les règles du créneau côté client (services, 2 h de table,
chevauchement) sont dans [`slots.mjs`](../src/net/slots.mjs) et testées sans réseau. Le nouvel état n'est
appliqué à la salle qu'après la confirmation du magasin ([`reservation-sync.mjs`](../src/net/reservation-sync.mjs)).
Le perdant ne voit donc jamais un faux succès : il reçoit l'événement temps réel du gagnant, et la
table passe en « réservée ».

## 5. Sécurité (Row Level Security)

```sql
alter table public.reservations enable row level security;
alter table public.profiles     enable row level security;

-- Tout le monde voit l'état des tables (nécessaire pour colorer la salle).
create policy "lecture des réservations" on public.reservations
  for select using (true);

-- On ne réserve qu'en son propre nom.
create policy "réserver pour soi" on public.reservations
  for insert with check (auth.uid() = user_id);

-- On n'annule que ses propres réservations ; un admin annule tout.
create policy "annuler les siennes" on public.reservations
  for update using (
    auth.uid() = user_id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

create policy "lire son profil" on public.profiles
  for select using (auth.uid() = id);
```

La clé embarquée dans [`supabase-client.mjs`](../src/core/supabase-client.mjs) est la clé
**publishable** (anon). Elle est faite pour le navigateur, et ce sont les politiques ci-dessus qui
protègent les données. Aucune clé `service_role` et aucun mot de passe de base ne doit apparaître
dans le dépôt : le `.gitignore` bloque `secret*`, `.env*`, `*.pem` et `*.key`.

## 6. Temps réel

```sql
alter publication supabase_realtime add table public.reservations;
```

Chaque `INSERT` ou `UPDATE` est diffusé à tous les clients connectés. La salle se recolore, la
tablée s'installe (ou le chevalet *RESERVADO* apparaît) et l'ardoise d'accueil se met à jour, sans
rechargement. En mode invité, la même chose se produit entre les onglets du navigateur ; c'est
vérifié par [`tests/e2e/app.spec.mjs`](../tests/e2e/app.spec.mjs).

## 7. Suite de la feuille de route

Voir [PLANNING.md](PLANNING.md), section « Feuille de route multi-utilisateur » :
1. présence des autres visiteurs (avatars) ;
2. réservation par créneau horaire ;
3. Edge Function de confirmation par e-mail.
