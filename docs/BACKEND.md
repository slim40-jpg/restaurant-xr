# Backend — réservations multi-utilisateurs

| Champ | Valeur |
| --- | --- |
| Responsable | Wassim Hajji (réservation / tests) |
| Dernière mise à jour | 2026-12-18 |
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

## 2. Schéma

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
  created_at timestamptz not null default now()
);
```

## 3. Conflits : l'unicité est garantie par la base

Le client vérifie qu'une table est libre avant d'insérer, mais **ce contrôle ne suffit pas** : deux
clics simultanés, depuis deux appareils, passent tous les deux. La vraie garantie est un index unique
partiel. Il n'y a qu'**une réservation active par table** :

```sql
create unique index one_active_reservation_per_table
  on public.reservations (table_id)
  where status in ('confirmed', 'occupied');
```

Le second insert échoue avec le code `23505`. [`supabase-store.mjs`](../src/net/supabase-store.mjs)
le traduit en « Cette table vient d'être réservée par quelqu'un d'autre ». Le nouvel état n'est
appliqué à la salle qu'après la confirmation du magasin ([`reservation-sync.mjs`](../src/net/reservation-sync.mjs)).
Le perdant ne voit donc jamais un faux succès : il reçoit l'événement temps réel du gagnant, et la
table passe en « réservée ».

## 4. Sécurité (Row Level Security)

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

## 5. Temps réel

```sql
alter publication supabase_realtime add table public.reservations;
```

Chaque `INSERT` ou `UPDATE` est diffusé à tous les clients connectés. La salle se recolore, la
tablée s'installe (ou le chevalet *RESERVADO* apparaît) et l'ardoise d'accueil se met à jour, sans
rechargement. En mode invité, la même chose se produit entre les onglets du navigateur ; c'est
vérifié par [`tests/e2e/app.spec.mjs`](../tests/e2e/app.spec.mjs).

## 6. Suite de la feuille de route

Voir [PLANNING.md](PLANNING.md), section « Feuille de route multi-utilisateur » :
1. présence des autres visiteurs (avatars) ;
2. réservation par créneau horaire ;
3. Edge Function de confirmation par e-mail.
