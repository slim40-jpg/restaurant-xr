# Avancement du projet — Restaurant XR

| Champ                | Valeur                                                             |
| -------------------- | ------------------------------------------------------------------ |
| Dernière mise à jour | 22/12/2026                                                         |
| Gel du code          | 05/01/2027, 12h59                                                  |
| Soutenance           | 06/01/2027                                                         |
| Pour démarrer        | [README.md](README.md) · `npm ci` · `npm run dev` → `http://localhost:8000/?demo` |
| Avant tout commit    | `npm run verify` (et `npm run test:e2e` si l'interface change)     |

Ce fichier dit **ce qui marche aujourd'hui** et **ce qu'il reste à faire**, dans l'ordre conseillé.
Mettez-le à jour à la fin de chaque séance de travail.

---

## 1. Ce qui est fait

### Expérience client (écran)

- Visite à pied depuis le trottoir : marche au clavier, clic au sol, portes qui s'ouvrent (entrée,
  cuisine, WC) ; aucune vue « maquette ».
- Salle vivante : convives attablés qui mangent et trinquent, serveurs qui circulent (A*), barmen, chef,
  portier et hôtesse qui saluent, passants dans la rue.
- Personnages procéduraux : un maillage continu par personne, squelette de 14 os, visage, tenues.
- Son spatial synthétisé (voix des tablées, cuisine, bar, WC, rue) et musique générative selon
  l'heure (guitare calme à midi, trio de jazz le soir), mixage mesuré : musique 5 à 10 dB au-dessus de la
  salle, aucune saturation.
- « M'asseoir pour voir la vue » : on s'assoit à la table avant de réserver (bruit estimé, vue, distances).
- Plan de salle vu du dessus (bouton, touche P, `?plan`) : statut de chaque table au créneau, recoloré en
  direct quand l'heure change, fiche de table en un clic.
- Arrivée cinématique (22/12) : plan large de la rue derrière la carte d'accueil, puis entrée par le
  jardin et la porte (12 s, Échap pour passer). Visite guidée en six étapes qui finit devant la meilleure
  table libre du créneau (« M'asseoir ici »). `prefers-reduced-motion` : ni travelling, ni glissé.
- Écran épuré : filtres repliables sous le créneau, aide qui s'efface au premier pas, boutons VR/AR
  masqués quand le navigateur ne sert pas l'immersion.
- Tables dressées : couvert complet par place (assiette de présentation, serviette, verres), bougie sur
  chaque table, fleurs sur les tables de 4 et plus ; tout est instancié (13 maillages).

### Réservation

- **Créneau** : jour (14 jours), heure d'arrivée (déjeuner 12h–14h, dîner 19h30–22h30), couverts. La
  salle et la lumière (jour / soir) se recomposent pour ce moment-là.
- **Une réservation tient la table 2 h** ; le client suivant peut la prendre dès la fin. Deux
  réservations qui se chevauchent sont refusées (dans le navigateur **et** par la base).
- **Planning de chaque table** dans sa fiche : libre (vert, cliquable), réservée par un autre (rouge),
  à vous (or), clients sur place (gris), passée. Une table prise propose sa prochaine heure libre.
- Confirmation : récapitulatif, fichier `.ics` pour l'agenda, annulation.
- Mode invité (`?demo`) sans réseau : chaque onglet joue un client différent.

### Comptes et base de données (Supabase)

- Projet Supabase renseigné dans [`src/core/supabase-client.mjs`](src/core/supabase-client.mjs) (URL et
  clé *publishable* uniquement).
- Script unique et relançable :
  [`supabase/migrations/20261219000000_restaurant_xr.sql`](supabase/migrations/20261219000000_restaurant_xr.sql)
  (tables, plan des 20 tables, contrainte d'exclusion, RLS, profils, temps réel).
- Écran d'accueil : invité, connexion, **création de compte**.
- Sécurité : aucun e-mail stocké dans les réservations, un client ne réserve qu'à son nom et ne peut
  qu'annuler ses propres réservations. Détails : [docs/BACKEND.md](docs/BACKEND.md).

### Rendu, XR, PWA, qualité

- Three.js r187, `WebGPURenderer`, WGSL écrit à la main, particules en compute shader.
- XR : VR (manettes, mains, haptique, téléportation, couche WebXR), AR (hit-test, ancres, plans,
  profondeur, lumière). Sur un casque sans `XRGPUBinding`, le rendu passe sur le backend WebGL2 du même
  renderer (affiché par le badge).
- Lumière du soir (22/12) : GTAO, bloom, vignette, halos sous les tables, ombres des petits objets
  coupées, ombre du soleil à 10 Hz, qualité qui baisse seule sous 28 images/s (`?quality=low|high` pour
  forcer). Mesures : [`scripts/measure-look.mjs`](scripts/measure-look.mjs).
- La ville (22/12) : immeubles aux fenêtres allumées, réverbères, voitures, ciel de l'heure (étoiles, lune).
- PWA installable et hors-ligne, CSP stricte, serveur de développement durci.
- Plan de salle sans chevauchement (22/12) : aucune table, chaise, plante ou vitrine dans un mur, une
  paroi courbe, une colonne, la banquette ou un îlot. Tables de banquette poussées contre l'assise (les
  convives du fond s'assoient sur la banquette), banquette arrêtée avant la porte de la cuisine, cave à
  vin et vitrine de maturation replacées. Une seule source pour les emprises :
  [`src/world/floor-plan.mjs`](src/world/floor-plan.mjs) ; deux contrôles empêchent le retour du
  problème : [`scripts/check-layout.mjs`](scripts/check-layout.mjs) (plan, en CI) et
  [`tests/e2e/layout.spec.mjs`](tests/e2e/layout.spec.mjs) (maillages réels de la scène).
- Tests : 132 unitaires, 33 parcours Playwright (dont 3 dans un casque Meta Quest 3 émulé). CI GitHub
  Actions (qualité, unitaires Node 22/24, e2e). Les 3 parcours en casque émulé sont **ignorés en CI**
  (pas de GPU sur les serveurs GitHub : la page se fige) et se lancent en local avec `npm run test:e2e`.

---

## 2. Ce qu'il reste à faire (par priorité)

### 2.1 Design de la salle — fait le 22/12

Voir la section 1. Pour déplacer un meuble : modifier [`src/world/floor-plan.mjs`](src/world/floor-plan.mjs)
(mobilier fixe) ou [`src/world/layout.mjs`](src/world/layout.mjs) (tables), puis `npm run check:layout`
et `npx playwright test tests/e2e/layout.spec.mjs`.

Le filtre « À l'étage » de la recherche de place (mezzanine disparue) est retiré ;
`npm run check:layout` vérifie désormais que chaque zone proposée a au moins une table.

### 2.1 bis Son — fait le 22/12

Mixage mesuré à quatre places (voir [`docs/prompts/2026-12-22-plan-de-salle.md`](docs/prompts/2026-12-22-plan-de-salle.md)).
Pour régler un niveau : `TABLE_VOLUME` / `ROOM_VOLUME` dans `src/audio/ambience.mjs`, `base` des boucles
dans `src/audio/venue-sounds.mjs`, `volume` de `createMusic`.

### 2.2 Administration — gestion de l'équipe du restaurant

Objectif : le gérant (rôle `admin`) organise son personnel.

- Planning de travail : horaires du chef, des cuisiniers, des serveurs, des barmen, du portier et de
  l'hôtesse, par jour et par service (déjeuner / dîner).
- À prévoir côté base : une table du personnel (nom, rôle) et une table des services travaillés (qui,
  quel jour, de quelle heure à quelle heure), protégées par la RLS : seul un `admin` écrit, chaque
  employé lit son propre planning.
- Point de départ existant : [`src/ui/admin-panel.mjs`](src/ui/admin-panel.mjs) (historique des
  réservations). **Il n'est pas encore affiché dans l'application**, et sa requête lit encore
  `guest_name`, qui n'est plus rempli : afficher plutôt `profiles.full_name`.
- Nommer un admin : `update public.profiles set role = 'admin' where id = '<uuid du compte>';`
- Idée : relier le planning à la salle 3D (le nombre de serveurs visibles suit l'équipe prévue).

### 2.3 Réservation et expérience utilisateur — optionnel

- Page « Mes réservations » : liste des réservations à venir, annulation, modification d'heure.
- E-mail de confirmation (Edge Function Supabase) et rappel la veille.
- Liste d'attente quand une table est prise, demandes particulières (anniversaire, allergies).
- Mot de passe oublié sur l'écran de connexion.
- Chevalet *RESERVADO* avec l'heure de la réservation : demande que `fetchStates` (src/net) renvoie
  l'heure de début, pas seulement le statut.

### 2.4 Plus tard, si le temps le permet

Des pistes ont été discutées le 19/12 (vue « chef de salle » en 3D pour l'admin, capacité liée à
l'équipe prévue, lien de partage d'une table, réservation hors-ligne, tests de sécurité automatisés,
réglage de qualité, autres lieux : théâtre, hôtel, coworking). **Mises de côté** : on termine d'abord
le point 2.2, puis on y reviendra.

### 2.5 Soutenance

- Démo pour le jury, parcours prêt : arrivée (laisser jouer les 12 s) → visite guidée → « M'asseoir
  ici » → réserver → agenda ; puis plan de salle (P) et changement d'heure (midi / soir). Sur une machine
  lente : `?quality=low`.
- Le rendu n'a été mesuré que sur une Intel Iris Xe (28 à 38 images/s le soir en qualité haute) : à
  vérifier sur la machine de la soutenance.

### 2.6 À vérifier ou à nettoyer

- **XR sur matériel réel** : jamais testé sur un casque (Quest) ni sur un téléphone ARCore. L'AR n'est
  pas testée automatiquement (IWER demande son module `@iwer/sem` pour émuler le hit-test).
- **Secret** : un ancien `secret.txt` reste dans l'historique Git public ; la clé correspondante doit
  être révoquée côté Supabase si ce n'est pas déjà fait.
- `assets/*.glb` : deux modèles inutilisés par le code ; les garder (et les citer dans ATTRIBUTION) ou
  les retirer.
- Documents datés à relire : [docs/PLANNING.md](docs/PLANNING.md) et
  [docs/MIGRATION_R160_R187.md](docs/MIGRATION_R160_R187.md) (qui décrit encore le « WebGPU
  obligatoire » d'avant la route WebGL2 pour casque).
- En-têtes `@author` : vérifier que chaque fichier porte le bon auteur.
- Reste de l'ancienne mezzanine, sans effet mais à retirer : `LEVELS.MEZZANINE` et `MEZZANINE_Y`
  ([src/world/layout.mjs](src/world/layout.mjs)), le seuil d'étage de
  [src/interaction/walk-mode.mjs](src/interaction/walk-mode.mjs), le paramètre `level` ignoré de
  `surfaceHeightAt`.

---

## 3. Règles à respecter (rappel)

- Chaque fichier `src/**/*.mjs` : bloc `@file @author @date @role`, 200 lignes au plus (vérifié en CI).
- Aucun secret dans le dépôt : seulement l'URL Supabase et la clé *publishable*.
- Toute aide d'une IA est déclarée dans [ATTRIBUTION.md](ATTRIBUTION.md) et dans le journal
  [docs/prompts/](docs/prompts/) ([CONTRIBUTING.md](CONTRIBUTING.md) §8).
