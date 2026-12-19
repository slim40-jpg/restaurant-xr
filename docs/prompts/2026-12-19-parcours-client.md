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
