# Restaurant XR — El Nacional

**Une soirée dans un restaurant barcelonais, dans le navigateur. On entre par la rue et le portier nous salue.
L'hôtesse nous accueille. Les serveurs passent avec leurs plateaux, les convives mangent, trinquent et rient,
la vapeur monte des assiettes. On choisit sa table et on la réserve : à l'écran, en réalité virtuelle, ou
en maquette posée sur sa propre table en réalité augmentée.**

![La salle en service, rendue en WebGPU](docs/img/app-tablee.png)

Projet académique — **Extended Reality (XR)** · SUP'COM · 2026–2027
Encadrant : **Dr. Mohamed-Bécha Kaâniche**
Équipe : **Slim Selmi** (3D / WebXR) · **Hazem Bellili** (assets / UI / PWA) · **Wassim Hajji** (réservation / tests)

[![CI](https://github.com/slim40-jpg/restaurant-xr/actions/workflows/ci.yml/badge.svg)](https://github.com/slim40-jpg/restaurant-xr/actions/workflows/ci.yml)
[![Three.js](https://img.shields.io/badge/three.js-r187-black)](https://threejs.org/)
[![WebGPU](https://img.shields.io/badge/WebGPU-WGSL%20%2B%20compute-4ade80)](#rendu-webgpu-wgsl-et-compute)
[![PWA](https://img.shields.io/badge/PWA-hors--ligne-6e40c9)](docs/PWA.md)
[![Tests](https://img.shields.io/badge/tests-132%20unitaires%20%C2%B7%2033%20e2e-brightgreen)](#tests-et-intégration-continue)
[![Licence](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)

> **Où en est le projet ?** Ce qui est fait, ce qui reste à faire et par où commencer :
> [PROGRESS.md](PROGRESS.md).

---

## Démarrer en une minute

```bash
git clone https://github.com/slim40-jpg/restaurant-xr.git
cd restaurant-xr
npm ci
npm run dev            # http://localhost:8000/?demo
```

- **`?demo`** : mode invité. Les réservations sont gardées dans le navigateur et synchronisées entre
  les onglets. Aucun compte ni réseau n'est nécessaire.
- Sans `?demo`, l'application propose la **connexion ou la création d'un compte** Supabase. Le projet
  Supabase est déjà renseigné dans [`src/core/supabase-client.mjs`](src/core/supabase-client.mjs) (URL et
  clé *publishable*, faites pour le navigateur). Pour une base neuve : exécuter une fois
  [`supabase/migrations/20261219000000_restaurant_xr.sql`](supabase/migrations/20261219000000_restaurant_xr.sql)
  dans le SQL Editor de Supabase. Détails et réglages d'authentification : [docs/BACKEND.md](docs/BACKEND.md).
- Navigateur requis : **Chrome / Edge récent avec WebGPU** (vérifier `chrome://gpu`). Pour la VR : Meta Quest Browser. Pour l'AR :
  Chrome Android avec ARCore. Pour tester l'XR sur PC : extension *Immersive Web Emulator*.

| Contrôle              | Écran                                                         | VR (manettes / mains)                                  | AR (téléphone)                            |
| --------------------- | ------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------- |
| Se déplacer           | glisser = regarder · `ZQSD`/`WASD`/flèches · clic au sol = y aller | poignée maintenue → rayon et anneau verts → relâcher = téléportation | —                                         |
| Viser une table       | survol / clic                                                 | rayon : la table s'annonce, vibration légère           | toucher la table sur la maquette          |
| Réserver              | fiche → « M’asseoir pour voir la vue » → réserver depuis la chaise | gâchette ou pincement pouce-index sur une table libre  | fiche de table (DOM overlay)              |
| Saluer                | —                                                             | lever la main et l'agiter : le portier répond          | —                                         |
| Poser la maquette     | —                                                             | —                                                      | viser une surface, toucher ; « Reposer »  |

Détail des commandes : [docs/CONTROLS.md](docs/CONTROLS.md).

---

## L'expérience du client

On arrive **sur le trottoir d'en face**, comme un vrai client. Pas de vue « maquette » : on visite à
hauteur d'yeux, on entre, on se promène entre les tables, et on **s'assoit avant de réserver**.

|                                                              |                                                              |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| ![L'arrivée, depuis la rue](docs/img/app-arrivee.png)        | ![La visite guidée](docs/img/app-visite.png)                 |
| L'arrivée : la rue, le jardin, la porte qui s'ouvre, la salle. | La visite guidée finit devant une table libre du créneau.   |

- **Une arrivée de cinéma (12 s, passable).** Derrière la carte d'accueil, la caméra glisse le long de la
  rue la nuit : façades éclairées, réverbères, voitures. Au clic, elle traverse le jardin par le
  portillon, attend que la porte s'ouvre, entre, et rend la main dans la salle. Bandes cinéma avec le
  créneau du soir ; <kbd>Échap</kbd> ou « Passer l'entrée » à tout moment.
- **Une visite guidée en six étapes.** L'accueil, le comptoir, le bar à huîtres, la grande salle, la
  verrière, puis **la meilleure table libre pour votre groupe à l'heure choisie** : « M'asseoir ici » ou
  « Voir sa fiche ». La caméra passe en arc au-dessus des convives et sous les suspensions (trajets
  vérifiés contre les murs, haies et lampes en test unitaire). Flèches ◀ ▶, <kbd>Échap</kbd> pour quitter.
- **Un écran calme.** Les filtres « Trouver une place » se replient sous le créneau, l'aide de navigation
  s'efface au premier pas, et les boutons VR / AR n'apparaissent que si le navigateur sert l'immersion.
- **Moins d'animations respecté.** Avec `prefers-reduced-motion`, pas de travelling : le visiteur
  démarre devant la porte et la visite guidée passe d'un point de vue à l'autre en coupe franche.

|                                                              |                                                              |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| ![Devant la porte](docs/img/app-trottoir.png)                | ![Assis à une table libre](docs/img/app-assis.png)           |
| La porte s'ouvre à votre approche, avec sa clochette.        | Assis : bruit estimé, vue, distances à la cuisine, aux WC, au bar. |
| ![La porte de la cuisine ouverte](docs/img/app-cuisine.png)  | ![La salle](docs/img/app-salle.png)                          |
| Porte va-et-vient à hublot : la cuisine se voit et s'entend. | Îlots en stade, tabourets capitonnés, vraies plantes.        |
| ![Samedi midi](docs/img/app-midi.png)                        | ![Samedi soir](docs/img/app-soir.png)                        |
| Samedi, 13h : jour par la verrière, salle à moitié pleine.   | Samedi, 20h30 : lampes, nuit dehors, salle presque complète. |

![Plan de salle vu du dessus, samedi 20h30](docs/img/app-plan.png)

**Le plan de salle, d'un coup d'œil** (bouton « 🗺 Plan de salle », touche <kbd>P</kbd> ou `?plan`) : la
caméra monte à la verticale, plafond et suspensions s'effacent, chaque table porte son statut au créneau
choisi, et les convives restent visibles. Changer l'heure recolore la salle en direct ; un clic sur une
table ouvre sa fiche ; <kbd>Échap</kbd> rend la vue exacte d'avant.

- **D'abord : quand venez-vous ?** Le jour (14 prochains jours), l'heure d'arrivée (déjeuner 12h–14h, dîner
  19h30–22h30) et le nombre de couverts. La salle se recompose **telle qu'elle sera à ce moment-là** : plus
  pleine un samedi à 21h qu'un mardi midi, avec les convives assis aux tables prises. La **lumière suit
  l'heure** : soleil et ciel clair par la verrière au déjeuner, lampes et nuit bleutée au dîner. Une
  réservation tient la table 2 h : la même table se réserve au déjeuner et au dîner, jamais deux fois en
  même temps. Une table trop petite pour le groupe ne se réserve pas.
- **Le planning de chaque table.** La fiche montre la journée de la table, heure par heure : libre
  (vert, cliquable), réservée par un autre client (rouge), **votre** réservation (or), clients sur place
  (gris). « Réservée de 19h30 à 21h30 · libre ensuite dès 21h30 » : le client suivant la prend dès la fin.
  Une table prise à l'heure choisie propose directement sa **prochaine heure libre**.
- **Une vraie confirmation.** Récapitulatif (table, jour, heure, couverts), **ajout à l'agenda** (fichier
  `.ics` lu par Google Agenda, Outlook, Calendrier Apple) et **annulation** immédiate.
- **Visite à pied uniquement.** Glisser pour regarder, clavier pour marcher, **clic au sol pour s'y rendre**
  (le regard suit la marche). On contourne îlots, tables et plantes ; rien ne se traverse.
- **Des portes qui vivent.** L'entrée (double vantail, clochette), la cuisine (va-et-vient qui bat deux ou
  trois fois avant de s'arrêter) et les toilettes (grincement, pêne) s'ouvrent devant vous, devant les
  serveurs et les passants, ou d'un clic. Derrière : une vraie cuisine carrelée et un couloir de WC,
  éclairés à mesure que la porte s'ouvre.
- **« M'asseoir pour voir la vue ».** Depuis la fiche d'une table libre, la caméra rejoint une chaise libre et
  s'assoit (yeux à 1,18 m). On regarde autour de soi, on change de chaise (◀ ▶) et on réserve sans se lever.
  La fiche affiche une **note de bruit** calculée depuis la place (cuisine, bar, entrée, WC, tables occupées
  voisines), la vue, les distances et des conseils (« Proche de la cuisine : vous entendrez le passe »).
- **Entendre sa future place.** Tout est synthétisé, sans fichier audio, et spatialisé (HRTF) :
  - cuisine : hotte, plancha, casseroles, **étouffés porte fermée** ;
  - bar : percolateur, shaker ;
  - WC : chasse d'eau, sèche-mains ;
  - rue : circulation, entendue par la porte ouverte ;
  - murmure de conversation et verres des tables occupées.
- **Une musique qui suit l'heure.** Au déjeuner, une guitare calme en ré majeur (72 BPM, arpèges en
  picking, pas de percussion) ; le soir, un trio de jazz en fa (116 BPM, croches swinguées) : piano
  électrique en accords sans fondamentale, contrebasse en walking bass, ride et caisse claire aux balais,
  vibraphone en solo après quatre mesures d'introduction. Le style suit la lumière du créneau et change à
  la barre de mesure. Tout est synthétisé en direct : cordes Karplus-Strong, piano en FM, vibraphone en
  partiels inharmoniques. Mélodie nouvelle à chaque tour ; aucun fichier, aucun droit d'auteur.
- **Un mixage pensé pour rester clair.** La musique passe 5 à 10 dB au-dessus de la salle à toutes les
  places mesurées, sans saturation (limiteur en sortie) ; la rue et la cuisine informent sans gronder.
- **Des formes, pas des cubes.** Arêtes arrondies partout, îlots de bar en stade (marbre, noyer cannelé,
  repose-pied en laiton), tabourets tournés, bouteilles tournées, figuiers, oliviers et buis à feuilles
  modelées, auvent courbe festonné, lanternes à potence.

---

## Une salle vivante

|                                                    |                                                           |
| -------------------------------------------------- | --------------------------------------------------------- |
| ![Le portier à l'entrée](docs/img/app-accueil.png) | ![L'ardoise de l'accueil](docs/img/app-ardoise.png)        |
| Le portier se tourne vers vous et vous salue.      | L'ardoise « Ce soir » est une **couche WebXR**, mise à jour à chaque réservation. |
| ![Le bar et la cuisine](docs/img/app-bar.png)      | ![La salle](docs/img/app-salle.png)                        |
| Barmen, chef au passe, serveurs en circulation.    | 41 convives, 11 membres du personnel, des passants dans la rue. |

- **Les tables occupées sont vraiment occupées.** Chaque table « occupée » reçoit une tablée assise,
  avec ses assiettes et ses verres. Les convives mangent, boivent, parlent, rient et trinquent.
  Une table « réservée » porte un chevalet *RESERVADO*. Quand vous réservez une table, elle change
  sous vos yeux.
- **Le personnel travaille.**
  - Quatre serveurs font la navette entre le passe et les tables occupées, plateau en main. Leur
    chemin est calculé par A* sur une grille de navigation, puis lissé.
  - Les barmen, le chef, l'écailler et le trancheur de jambon travaillent à leur poste.
  - L'hôtesse et le portier se tournent vers vous quand vous approchez, et lui répondent quand vous
    agitez la main en VR.
- **La rue vit.** Des passants marchent sur le trottoir. Certains entrent, s'accoudent au bar à huîtres
  puis repartent, et le portier les salue.
- **Le son est spatialisé.** Chaque tablée a sa propre conversation, synthétisée (aucun fichier audio) :
  des voix avec une hauteur, des voyelles et des tours de parole, pas un souffle. On entend aussi les
  couverts qui tintent. Les sources sont placées en 3D (HRTF) : en marchant, on
  passe d'une conversation à l'autre.
- **Les personnages sont 100 % procéduraux.** Chacun est un seul maillage continu, déformé par un
  squelette de 14 os (skinning) : les coudes et les genoux plient la peau, sans jointure visible. Le
  visage a des yeux avec iris et paupières, un nez, des lèvres et des oreilles ; les mains ont un pouce.
  Les tenues sont peintes sur le corps (gilet en V, cravate, bavette, manteau à boutons de laiton). Il y
  a 7 teintes de peau, 6 coiffures et des uniformes par rôle. Le hasard a une graine fixe, donc la salle
  est la même à chaque visite. Aucun modèle externe n'est utilisé.

---

## WebXR dans la boucle de rendu

Le retour de l'enseignant à toutes les équipes : *les layers, les secondary-views et le body-tracking
ne sont utilisés dans une vraie boucle par personne ; compute, plans, profondeur et accès caméra le
sont rarement.* Voici ce que fait ce dépôt. ✓ = consommé à chaque image dans la boucle ;
◐ = demandé, mais pris en charge par Three.js ou sans effet visible propre.

| Fonctionnalité WebXR     | Où                                                                     | Ce qui se passe à chaque image                                                         |     |
| ------------------------ | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | --- |
| `immersive-vr`           | [`xr/controllers.mjs`](src/xr/controllers.mjs)                         | 2 manettes + 2 mains, rayon coloré selon la cible                                      | ✓   |
| Gamepad / **haptique**   | [`xr/haptics.mjs`](src/xr/haptics.mjs), [`xr/vr-input.mjs`](src/xr/vr-input.mjs) | une impulsion au survol d'une table, des motifs *succès* / *erreur* / *téléportation* | ✓   |
| **Téléportation**        | [`xr/vr-input.mjs`](src/xr/vr-input.mjs)                               | point d'arrivée validé (praticable, hors obstacle) → `XRRigidTransform` + `getOffsetReferenceSpace` | ✓   |
| `hand-tracking`          | [`xr/vr-input.mjs`](src/xr/vr-input.mjs)                               | rayon poignet → index, réservation par pincement                                       | ✓   |
| **`body-tracking`**      | [`xr/body-gestures.mjs`](src/xr/body-gestures.mjs)                     | poignets lus dans `XRFrame.body` (sinon mains, sinon manettes) → détection du signe de la main | ✓   |
| **`layers`**             | [`xr/menu-layer.mjs`](src/xr/menu-layer.mjs)                           | `createQuadLayer` + `renderLayers()` : l'ardoise est composée par le casque            | ✓   |
| `secondary-views`        | [`xr/session-config.mjs`](src/xr/session-config.mjs)                   | demandé ; les vues supplémentaires sont rendues par la boucle de vues de Three.js      | ◐   |
| `immersive-ar` + `hit-test` | [`xr/ar/placement.mjs`](src/xr/ar/placement.mjs)                    | réticule sur la surface visée                                                           | ✓   |
| **`anchors`**            | [`xr/ar/placement.mjs`](src/xr/ar/placement.mjs)                       | la pose de la maquette est relue depuis l'ancre (`trackedAnchors`) et suit les corrections du suivi | ✓   |
| **`plane-detection`**    | [`xr/ar/planes.mjs`](src/xr/ar/planes.mjs)                             | polygones des plans détectés, reconstruits quand `lastChangedTime` change              | ✓   |
| **`depth-sensing`**      | [`xr/ar/depth.mjs`](src/xr/ar/depth.mjs)                               | profondeur CPU au centre de la vue → distance affichée et échelle de la maquette       | ✓   |
| `light-estimation`       | [`xr/ar/light-estimation.mjs`](src/xr/ar/light-estimation.mjs)         | harmoniques sphériques → `LightProbe`, source principale → lumière directionnelle      | ✓   |
| `dom-overlay`            | [`xr/ar.mjs`](src/xr/ar.mjs)                                           | fiche de table, toasts et bouton « Reposer » utilisables en AR                         | ✓   |
| `camera-access`          | —                                                                      | non utilisé (pas de besoin produit)                                                    | —   |

Ces modules sont testés sans casque. Les tests simulent `XRFrame`, `XRHitTestResult`, `XRAnchor` et le
gamepad, puis vérifient ce que le code en fait image par image ([`tests/unit/xr.test.mjs`](tests/unit/xr.test.mjs)).
La recette sur matériel réel (Quest 3, Android ARCore) est décrite dans
[docs/technical_specs.md §10](docs/technical_specs.md).

---

## Rendu WebGPU, WGSL et compute

- **`WebGPURenderer`** (Three.js r187). Le backend est vérifié après l'initialisation, et l'application
  s'arrête proprement si WebGPU est absent. Seule exception, choisie et affichée : un casque XR sans
  liaison WebXR/WebGPU (`XRGPUBinding`, encore expérimentale) démarre le même renderer sur son backend
  WebGL2, avec les mêmes matériaux TSL ([`core/backend-route.mjs`](src/core/backend-route.mjs)). Le badge
  en bas à droite affiche le backend actif.
- **WGSL écrit par l'équipe** : [`render/wgsl-library.mjs`](src/render/wgsl-library.mjs) contient un
  hachage 3D, un bruit de valeur, le vacillement et la couleur des flammes, et la turbulence de la
  vapeur. Ces fonctions sont branchées dans les graphes TSL via `wgslFn` ; leurs jumeaux GLSL
  ([`render/glsl-library.mjs`](src/render/glsl-library.mjs)) ne servent que sur le backend WebGL2 d'un casque.
- **Flammes de bougies** ([`render/flames.mjs`](src/render/flames.mjs)) : le matériau des flammes est
  remplacé par un shader de flamme WGSL.
- **Lumière du soir sculptée** ([`render/look.mjs`](src/render/look.mjs)) : chaîne de post-traitement
  `RenderPipeline` avec occlusion ambiante GTAO (floutée, bornée), bloom, vignette et MSAA 4×. Le soir,
  la salle est mesurée 43 à 47 % plus sombre que le midi (luminance moyenne) et ses ombres (10ᵉ
  centile) 57 à 70 % plus profondes ([`scripts/measure-look.mjs`](scripts/measure-look.mjs)). Halos chauds sous chaque table.
- **Budget de rendu** ([`render/budget.mjs`](src/render/budget.mjs)) : les petits objets ne projettent
  plus d'ombre, l'ombre du soleil est recalculée à 10 Hz, et la qualité baisse d'elle-même (sans GTAO)
  si la médiane descend sous 28 images/s. Couverts instanciés : 13 maillages pour toute la vaisselle.
- **La ville autour** ([`world/city.mjs`](src/world/city.mjs)) : façades peintes en canvas avec fenêtres
  allumées le soir, réverbères, voitures sur quatre voies, ciel de l'heure (étoiles, lune, halo de la
  ville) en TSL. Tout est fusionné : moins de 20 maillages, aucun ne capte un clic.
- **Particules en compute shader** ([`render/particles.mjs`](src/render/particles.mjs)) : la vapeur des
  assiettes et la poussière dans la lumière sont simulées sur GPU. Les buffers de stockage
  (`instancedArray`) sont mis à jour par `renderer.compute()` à chaque image, et les émetteurs suivent
  les tables occupées.

---

## Architecture

```
index.html ─ src/main.mjs                composition uniquement (< 200 lignes)
             ├─ app/                    living-restaurant (foule, portes, effets, son), visit (marche, essai de place),
             │                          arrival (entrée cinématique), tour (visite guidée), xr-wiring
             ├─ core/                   renderer WebGPU (route WebGL2 pour casque), scène, PWA, client Supabase
             ├─ world/                  salle El Nacional, mobilier, plan des 20 tables, zones praticables
             │   └─ people/             personnages, poses et gestes, A*, serveurs, convives, visiteurs
             ├─ render/                 post-traitement (GTAO, bloom, vignette), budget, WGSL, flammes, compute
             ├─ audio/                  voix, bruitages du lieu, guitare générative, sources spatiales
             ├─ xr/                     VR : manettes, mains, haptique, téléportation, gestes, couche
             │   └─ ar/                 hit-test + ancres, plans, profondeur, lumière
             ├─ net/                    magasin local (invité) ou Supabase, même contrat ; synchronisation
             ├─ interaction/            sélection, marche, portes, essai de place, recommandation
             └─ ui/                     fiche de table, panneaux, toasts, session, HUD d'ambiance
server.mjs   serveur de dev durci (CSP, liste noire, 405, pas de fuite de chemin)
supabase/    script SQL de la base (tables, contrainte d'exclusion, RLS, temps réel)
sw.js        service worker ; precache-manifest.js généré par scripts/build-precache.mjs
```

Les règles de dépendance et les flux sont décrits dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
Chaque fichier de `src/` commence par un bloc `@file @author @date @role` et fait au plus 200 lignes.
Chaque fonction est documentée en JSDoc. Ces deux règles sont vérifiées en CI.

---

## Tests et intégration continue

```bash
npm run verify       # en-têtes, plan de salle, pré-cache, ESLint, Prettier, tests unitaires
npm run test:e2e     # Playwright : 31 parcours dans un vrai navigateur (dont 3 en casque émulé)
npm test             # unitaires + e2e
```

| Suite                                                         | Ce qu'elle garantit                                                                                              |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| [`net`](tests/unit/net.test.mjs)                              | ids `T04` ↔ `4`, agrégation des réservations, refus du doublon, synchronisation entre onglets                    |
| [`people`](tests/unit/people.test.mjs)                        | hasard reproductible, A* sans traverser d'obstacle, **les 20 tables servies depuis la cuisine**, simulation complète de la foule |
| [`xr`](tests/unit/xr.test.mjs)                                | rayons, téléportation refusée dans un mur, haptique, descripteurs de session, gestes, ancre suivie, plans, profondeur, ardoise |
| [`server-security`](tests/unit/server-security.test.mjs)      | traversée de répertoire, fichiers secrets, en-têtes, XSS, pré-cache cohérent                                     |
| [`audio-render`](tests/unit/audio-render.test.mjs)            | murmure de voix borné et sans souffle, tintement sans repliement, dépendances des fonctions WGSL                 |
| [`music`](tests/unit/music.test.mjs)                          | cordes et piano justes à 0,5 %, extinction, ride, balais, partitions du jour et du soir dans la gamme             |
| [`experience`](tests/unit/experience.test.mjs)                | portes (ouverture, refermeture, rebond du va-et-vient), pose assise, note de bruit, bruitages                     |
| [`people-body`](tests/unit/people-body.test.mjs)              | un maillage et 14 os par personne, poids de peau, le coude plie la main et pas la tête, tenues peintes          |
| [`booking`](tests/unit/booking.test.mjs)                      | services et chevauchement (2 h), salle d'un samedi soir vs un mardi midi, table réservable midi **et** soir, lumière de l'heure, fichier `.ics` |
| [`table-day`](tests/unit/table-day.test.mjs)                  | une réservation tient 2 h, la suivante dès la fin, « à moi » vs un autre client, heures passées, inscription |
| [`look`](tests/unit/look.test.mjs)                            | choix de qualité (images figées ignorées, verdict unique), ombres des petits objets coupées, ombre à 10 Hz, halos, jambon dans son emprise |
| [`city`](tests/unit/city.test.mjs)                            | aucun immeuble sur la salle, le jardin ou la rue ; réverbères sur les trottoirs ; voitures dans leur voie ; ciel avant le plan lointain |
| [`tableware`](tests/unit/tableware.test.mjs)                  | couverts posés à 0,77 m, un couvert par chaise sur le plateau, bougie et vase loin du centre, 13 maillages instanciés |
| [`showcase`](tests/unit/showcase.test.mjs)                    | courbes de caméra, **trajets d'arrivée et de visite échantillonnés contre murs, haies et lampes**, table finale libre, boutons XR |
| [`e2e/look`](tests/e2e/look.spec.mjs)                         | dîner plus sombre et plus contrasté que le déjeuner (pixels mesurés), rue éclairée dans la baie, qualité choisie |
| [`e2e/arrival`](tests/e2e/arrival.spec.mjs)                   | entrée par la porte qui s'ouvre, Échap passe l'entrée, visite en six étapes jusqu'à une table libre puis assis, moins d'animations, filtres repliés, boutons XR |
| [`e2e/xr`](tests/e2e/xr.spec.mjs)                             | casque Meta Quest 3 émulé (IWER) : backend WebGL2 choisi, session VR, gâchette sur une table → réservation       |
| [`e2e/app`](tests/e2e/app.spec.mjs)                           | démarrage sans erreur, salle vivante, réservation + persistance, deux onglets, marche au clavier, porte qui s'ouvre, essai de place puis réservation, **créneau → salle et lumière, agenda, annulation** |
| [`e2e/pwa`](tests/e2e/pwa.spec.mjs)                           | manifeste et icônes, **application démarrée hors-ligne**, en-têtes de sécurité                                    |
| [`e2e/layout`](tests/e2e/layout.spec.mjs)                     | maillages réels de la scène : aucune table, chaise, plante ou décoration dans un mur, une paroi courbe ou une colonne |
| [`e2e/audio-mix`](tests/e2e/audio-mix.spec.mjs)               | midi et soir, deux tables : musique au-dessus de la salle, aucune saturation ; le style suit l’heure      |
| [`e2e/plan`](tests/e2e/plan.spec.mjs)                         | plan vu du dessus : statut de chaque étiquette = statut de la table 3D, fiche en un clic, Échap rend la vue d'avant, recoloration au changement de créneau |

La CI GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) enchaîne trois étapes :
1. qualité ;
2. tests unitaires sur Node 22 et 24 ;
3. Playwright, avec WebGPU par l'adaptateur logiciel SwiftShader.

---

## PWA et sécurité

- **Installable et hors-ligne.** Le manifeste comporte des icônes *maskable*. Le service worker
  pré-cache les fichiers listés dans `precache-manifest.js`. Cette liste est générée, et son empreinte
  sert de nom de cache : chaque déploiement publie donc une nouvelle version, et la CI échoue si la
  liste est périmée. Voir [docs/PWA.md](docs/PWA.md).
- **Sécurité.**
  - CSP stricte, en balise `meta` et dans les en-têtes du serveur de développement.
  - Toute donnée utilisateur est échappée avant d'être insérée en HTML.
  - Aucun `alert` ni `eval`.
  - Supabase est chargé à la demande, avec un délai maximal ; le mode invité fonctionne sans réseau.
  - Aucun secret dans le dépôt, et le `.gitignore` les bloque.

---

## Documentation

| Document                                                     | Contenu                                                    |
| ------------------------------------------------------------ | ---------------------------------------------------------- |
| [PROGRESS.md](PROGRESS.md)                                   | **état du projet : fait, à faire, prochaines étapes**      |
| [technical_specs.md](docs/technical_specs.md)                | exigences, modèle de données, APIs, procédure de recette   |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md)                      | couches, dépendances, flux d'exécution                     |
| [PLANNING.md](docs/PLANNING.md)                              | jalons, état d'avancement, feuille de route multi-utilisateur |
| [BACKEND.md](docs/BACKEND.md)                                | schéma Supabase, contraintes, politique RLS                 |
| [AR.md](docs/AR.md) · [PWA.md](docs/PWA.md) · [WORLD.md](docs/WORLD.md) | AR, PWA, reconstitution d'El Nacional             |
| [ATTRIBUTION.md](ATTRIBUTION.md)                             | origine de chaque ressource, usage déclaré de l'IA         |
| [docs/prompts/](docs/prompts/)                               | journal des prompts (CONTRIBUTING §8)                      |
| [CONTRIBUTING.md](CONTRIBUTING.md)                           | branches, commits, Definition of Done                      |

---

Licence [MIT](LICENSE). Le décor s'inspire d'El Nacional (Barcelone), un lieu réel, à des fins
pédagogiques : les sources sont dans [docs/WORLD.md](docs/WORLD.md). Il n'y a ni logo ni marque
déposée, et toute la géométrie est générée par le code.
