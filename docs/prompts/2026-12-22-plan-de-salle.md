# Journal des prompts — 22 décembre 2026 (plan de salle)

| Champ | Valeur |
| --- | --- |
| Projet | Restaurant XR |
| Auteur des prompts | Wassim Hajji |
| Outil / modèle | Claude Code (extension VS Code), **Claude Opus 5.5**, mode agent |
| Règle appliquée | [`CONTRIBUTING.md`](../../CONTRIBUTING.md) §8 |

Les prompts sont recopiés **tels qu'envoyés**, fautes de frappe comprises. Aucun secret ni aucune donnée
personnelle ne figure ci-dessous. Les `push` sont faits à la main par l'auteur, pas par l'agent.

---

## Prompt 1 — prochaines étapes

> ok what are the next step still needs to work on ?

## Prompt 2 — lancer la correction du plan de salle (PROGRESS 2.1)

> ok start the work and make sure always to raise the bar and create something unforgettable for th eteacher

### Diagnostic

- Rendu de la salle vue de dessus (caméra orthographique) et relevé des boîtes englobantes de tous les
  maillages : les angles courbes sont des quarts de cercle de **2,2 m centrés sur l'angle**, alors que les
  collisions n'en bloquaient qu'un carré de 1,5 m.
- Conséquences mesurées : T05, T06 et T08 (chaises et convives) dans les parois courbes ; les huit plantes
  d'angle derrière les murs (et en double) ; la cave à vin enfouie aux trois cinquièmes ; la vitrine de
  maturation traversant le mur est de 0,6 m ; la banquette entrant dans la paroi courbe et devant la porte
  de la cuisine ; T09–T11 avec des chaises sur la banquette ; T15–T16 mêlées aux tabourets du bar ; une
  plante dans le pupitre d'accueil ; appliques et ardoises noyées ; câbles des suspensions du fond
  arrêtés à 2,95 m (reste de l'ancienne mezzanine).

### Correction

- **Une source unique** : [`src/world/floor-plan.mjs`](../../src/world/floor-plan.mjs) décrit le mobilier
  fixe (banquette, îlots, vitrine, cave, plantes, tabourets, dégagements des portes). Décor, collisions
  du mode marche, navigation de la foule et contrôle de plan la lisent.
- **Places calculées une fois** : [`src/world/seat-layout.mjs`](../../src/world/seat-layout.mjs) donne
  les places de chaque table (géométrie pure) ; les tables poussées contre la banquette y installent
  leurs convives du fond, comme dans une vraie brasserie.
- **Nouveau plan** : rang de la verrière au pas régulier de 2,05 m, cinq tables de banquette, T08 dans
  la niche courbe près des toilettes, T15–T16 dégagées du comptoir, cave à vin sur le mur d'entrée
  (coin tapas avec le jambon et le bar à huîtres), vitrine adossée au mur est, plantes devant les
  parois courbes.
- **Contrôles** : `scripts/check-layout.mjs` (chaque chaise contre murs, parois courbes, colonnes,
  mobilier fixe, portes et tables voisines ; échoue sur l'ancien plan) et
  `tests/e2e/layout.spec.mjs` (maillages réels de la scène ; échoue sur l'ancienne scène).

### Correction annexe

- Le parcours e2e « salle vivante » échouait selon l'heure de lancement (16 convives entre deux
  services, 20 attendus), y compris sur l'ancien code : il s'ouvre désormais sur un samedi soir fixe.
