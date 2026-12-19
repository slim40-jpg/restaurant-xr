# Journal des prompts — 19 décembre 2026 (feuille de route de l'expérience)

| Champ | Valeur |
| --- | --- |
| Projet | Restaurant XR |
| Auteur des prompts | Wassim Hajji |
| Outil / modèle | Claude Code (extension VS Code), **Claude Opus 5.5**, mode agent |
| Règle appliquée | [`CONTRIBUTING.md`](../../CONTRIBUTING.md) §8 |

Les prompts sont recopiés **tels qu'envoyés**, fautes de frappe comprises. Aucun secret ni aucune donnée
personnelle ne figure ci-dessous. Les `push` sont faits à la main par l'auteur, pas par l'agent.

---

## Prompt 1 — idées (réponse seule, sans code)

> what do you think we can do more to improve the experience ? just answer not implementation

Réponse retenue, dans l'ordre : (1) personnages réalistes et animés, (2) choix de la date et de l'heure
avec la table vue à cette heure-là, (3) XR corrigée et testée avec IWER, (4) backend rétabli, (5) visite
guidée pour la soutenance.

## Prompt 2 — réalisation, étape par étape

> ok so do this in order one by one , each time test and when it is  time to push the work i will do it by my hand

### Étape 1 — personnages réalistes

- **Avant** : chaque membre était un segment rigide (capsules, sphères) accroché à une articulation ;
  les jointures se voyaient, le visage était fait de pastilles posées sur une boule.
- **Après** : un seul `SkinnedMesh` par personne, déformé par les 14 os déjà animés par `poses.mjs`.
  Buste, bras, jambes, cou et tête sont des « lofts » de sections elliptiques lissées (Catmull-Rom).
  Les poids de peau se fondent aux articulations. Le visage a des yeux (blanc, iris, pupille, paupière),
  un nez, des lèvres et des oreilles ; les mains ont un pouce. Les cheveux sont une coque qui épouse le
  crâne et dessine une ligne d'implantation. Les tenues sont peintes par sommet : gilet en V, cravate,
  bavette, ceinture, manteau à boutons de laiton, jupe et tablier liés aux cuisses.
- **Choix écarté** : télécharger des personnages rigués externes. Cela imposait un risque de licence
  (ATTRIBUTION), plusieurs Mo dans le pré-cache hors-ligne, et une reprise de toutes les poses.
- **Mesures** (même scène, même caméra) : appels de dessin 3 056 → 2 457 (un maillage par personne) ;
  triangles 0,85 M → 1,6 M avec les ombres. Temps de rendu GPU médian identique (≈ 120 ms sur le
  portable de développement, contre 99 à 122 ms avant) : la scène entière y est lourde, indépendamment
  des personnages.
- **Corrections pendant la séance** : épaules en « épaulettes » (sommet des bras trop haut, buste trop
  étroit sous le cou), col blanc qui couvrait les épaules des serveurs, encolure féminine peinte en
  tache floue, lunettes rendues comme des verres opaques. Corps non cliquable : la sélection par rayon
  traverse vers la table et évite de calculer la peau au CPU.
- **Tests** : `tests/unit/people-body.test.mjs` (7 tests : un maillage et 14 os par rôle, poids
  normalisés, pose de repos fidèle, coude qui bouge la main et pas la tête, chaussure qui avance
  quand on s'assoit, tenues peintes au bon endroit, sections lissées valides).

### Étape 2 — choisir son créneau et voir sa table à cette heure-là

- **Avant** : une réservation n'avait pas d'heure ; une table réservée l'était pour toujours, et la salle
  était la même à toute heure.
- **Après** : on choisit d'abord le jour, l'heure d'arrivée et les couverts. Une réservation tient la
  table 2 h (`net/slots.mjs`). La salle se recompose pour ce créneau : réservations enregistrées, plus
  d'autres clients simulés selon la demande du jour et de l'heure (`net/slot-occupancy.mjs`,
  déterministe, toujours au moins trois tables libres), avec les convives assis aux tables prises. La
  lumière suit l'heure (`render/daylight.mjs`) : soleil, ciel clair et halo réduit au déjeuner, lampes et
  nuit au dîner. La fiche dit pour quand on réserve et refuse une table trop petite. Après réservation :
  récapitulatif, fichier `.ics` pour l'agenda, annulation.
- **Défaut corrigé au passage** : la façade vitrée ouest était entièrement masquée par la boiserie et un
  panneau crème ajoutés avec le décor du 18/12 ; les tables « près de la fenêtre » faisaient face à un
  mur. La boiserie s'arrête maintenant à l'allège (0,9 m) et la verrière se voit.
- **Corrections pendant la séance** : le sélecteur s'affichait hors du panneau, illisible sur la 3D ; au
  déjeuner, le soleil direct brûlait le marbre et le halo (bloom) faisait briller chemises et cheveux.
  Le halo suit maintenant l'heure (fort le soir, presque nul à midi).
- **Base de données** : `docs/BACKEND.md` documente les colonnes de créneau et une contrainte
  d'exclusion (`btree_gist`, `23P01`) qui remplace l'index « une réservation active par table ». Elle
  sera appliquée sur une vraie base à l'étape 4.
- **Tests** : `tests/unit/booking.test.mjs` (11 tests) et un parcours Playwright (créneau du midi puis
  du soir, lumière, réservation, téléchargement du `.ics`, annulation).

### Étape 3 — XR (arrêtée à la demande)

- Correctifs trouvés en testant dans un casque Meta Quest 3 émulé (IWER) : backend WebGL2 choisi pour
  un casque sans `XRGPUBinding` (jumeaux GLSL des fonctions WGSL), `XRSession.mode` (hors
  spécification) remplacé par le mode retenu à la demande, apparition VR mesurée depuis la tête, CSP
  `connect-src blob:` pour les modèles de manettes. Aucun test sur casque réel.

## Prompt 3 — arrêt de la VR

> if you are trying to add the VR i am not oblige it to use it so let's passe it .

## Prompt 4 — compétence Supabase

> install this npx skills add supabase/server so it can help you

## Prompt 5 — nouveau projet Supabase

> (URL du projet et clé publishable, reprises dans `src/core/supabase-client.mjs`.)

## Prompt 6 — question sur le compte de démonstration

> first what is this 2. Create a demo account. Go to Authentication → Users → Add user and tick "Auto Confirm User". Use a throwaway password, not one of your real ones, because you'll send it to me in the next step.
> is it in the webite , becuase i test it is like no registration there , and if it is in another place where to do iit . and when i do the step 3 i have nothing in the profiles tables is it ok ?

## Prompt 7 — inscription et planning des tables

> add create an account then i will do the test by my self also in the reservation can you make the form better like it show if there is some reservation and a different time , , so many people can reserve it but it for a duration of time and i another person take it after he finish . and improve the experience

### Étape 4 — base Supabase, inscription, planning de chaque table

- **Base** : `supabase/migrations/20261219000000_restaurant_xr.sql`, relançable : tables, plan des
  20 tables, créneaux, contrainte d'exclusion (`23P01`), RLS, profil créé à l'inscription (avec le
  nom saisi), temps réel. Durcissements : plus aucun e-mail stocké (lecture publique), insertion
  seulement « confirmée », à son nom, pas dans le passé ; un client ne modifie que `status` pour annuler.
- **Inscription** : « Créer un compte » sur l'écran d'accueil (nom facultatif, e-mail, mot de passe de
  8 caractères minimum confirmé), confirmation par e-mail gérée, erreurs Supabase traduites.
- **Planning** : la fiche d'une table montre sa journée (libre, réservée par un autre, à vous, clients
  sur place, passée) et les plages « réservée de … à …, libre ensuite » ; une table prise propose sa
  prochaine heure libre. En mode invité, chaque onglet joue un client distinct.
- **Tests** : `tests/unit/table-day.test.mjs` (6 tests) ; parcours e2e « table occupée → heure libre
  suivante → réservation → « Votre réservation » ».

