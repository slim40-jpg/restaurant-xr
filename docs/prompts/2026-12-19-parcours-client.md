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
