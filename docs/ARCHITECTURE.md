# Architecture logicielle — Restaurant XR

| Version | 0.9.0 |
| --- | --- |
| Jalon | W6 |
| Date | 2026-12-18 |

Ce document décrit **comment** les modules s'articulent et **pourquoi** les frontières sont placées
là. Les exigences sont dans [`technical_specs.md`](technical_specs.md) et les décisions dans
[`adr/`](adr/). Le graphe ci-dessous a été relevé dans les `import` réels du code
(`grep "from '../"` par dossier), pas dessiné de mémoire.

---

## 1. Vue en couches

```
┌───────────────────────────────────────────────────────────────────────────────┐
│ Amorçage     main.mjs — câblage, boucle de rendu, redimensionnement (≤ 200 l.) │
├───────────────────────────────────────────────────────────────────────────────┤
│ Composition  app/living-restaurant.mjs   foule + effets + son + HUD             │
│              app/xr-wiring.mjs           VR, mains, gestes, couche, AR          │
├──────────────────────┬────────────────────────┬───────────────────────────────┤
│ XR                   │ Rendu & son             │ Réseau & interaction           │
│ xr/  (VR, couche)    │ render/ (WGSL, compute) │ net/ (magasins, synchro)       │
│ xr/ar/ (capteurs AR) │ audio/  (synthèse, 3D)  │ interaction/ (sélection, marche)│
│                      │                         │ ui/ (DOM, panneaux)            │
├──────────────────────┴────────────────────────┴───────────────────────────────┤
│ Monde        world/ (salle, mobilier, plan)   world/people/ (personnages, IA)  │
├───────────────────────────────────────────────────────────────────────────────┤
│ Socle        core/ (renderer, scène, PWA)     config/constants.mjs             │
└───────────────────────────────────────────────────────────────────────────────┘
```

Une couche n'importe que des couches **au-dessous** d'elle. `world/` n'importe que `config/` : il
ne produit que des `Object3D` et des données, sans rien savoir de l'XR, du réseau ni du DOM. C'est
pour cela que la foule entière se simule sous Node ([`tests/unit/people.test.mjs`](../tests/unit/people.test.mjs)).

## 2. Graphe de dépendances entre dossiers

| Dossier | Importe |
| --- | --- |
| `config/` | — (feuille) |
| `world/`, `world/people/` | `config` |
| `core/` | `config`, `ui/webgpu-gate` (écran de blocage sans WebGPU) |
| `render/` | `config`, `world` (positions des îlots de bar) |
| `audio/` | `world` (graine aléatoire) |
| `xr/`, `xr/ar/` | `config`, `world` (rayons des tables, plan) |
| `net/` | `config`, `world/table-colors`, `ui/auth-panel` |
| `interaction/` | `config`, `core` |
| `ui/` | `config`, `core`, `interaction` |
| `app/` | `xr`, `render`, `audio`, `world`, `ui`, `config` |
| `main.mjs` | tout le reste ; n'est importé par personne |

Le graphe est acyclique. Aucun module n'importe `app/` ni `main.mjs`.

## 3. Flux d'exécution

### 3.1 Amorçage

1. `main.mjs` crée le renderer WebGPU, la scène et l'éclairage, puis construit la salle
   (`world/restaurant.mjs`).
2. `createLivingRestaurant` installe la foule. Une tablée est assise à chaque table occupée, un
   chevalet est posé sur chaque table réservée, le personnel et les passants démarrent. S'y ajoutent
   les effets (flammes WGSL, vapeur et poussière en compute) et les sources sonores.
3. `createXRWiring` installe les manettes, les mains, la téléportation, les gestes, l'ardoise en
   couche XR et le mode AR.
4. La session de réservation s'ouvre **sans bloquer le rendu**.
   - En mode invité, c'est le magasin local.
   - Sinon, Supabase est chargé à la demande, avec un délai maximal de 4 s ; en cas d'échec, on
     revient au magasin local.

### 3.2 Boucle de rendu (chaque image)

```
visit.update(dt)       → marche (glisser, clavier, clic au sol) ou essai de place assis
life.update(dt)        → foule (A*, poses, gestes, accueil) · renderer.compute(particules) · son
xr.update(dt, frame)   → renderLayers() · [VR] survol + haptique, téléportation, gestes du corps
                         · [AR] hit-test/ancre, plans, profondeur, lumière
highlighter · badge · renderer.render(scene, camera)
```

### 3.3 Une réservation, de bout en bout

```
geste (clic / gâchette / pincement / toucher AR)
  → table visée (Raycaster à l'écran, sphères englobantes en XR : xr/table-ray.mjs)
  → reserveTable(table) → reservationSync.reserve → store.reserve      [net/]
       local    : localStorage + BroadcastChannel → autres onglets
       supabase : INSERT ; index unique partiel → 23505 si doublon ; Realtime → autres clients
  → succès : setTableStatus → onStatusChange
       → crowd.setTableStatus  (tablée ou chevalet RESERVADO)          [world/people/]
       → effects / ambience    (émetteurs de vapeur, sources sonores)  [render/, audio/]
       → ardoise.refresh()     (couche XR)                             [xr/menu-layer]
       → haptique 'success' en VR, toast à l'écran
```

## 4. La salle vivante (`world/people/`)

| Module | Rôle |
| --- | --- |
| `rng`, `appearance` | hasard à graine (mulberry32) → peau, coiffure, tenue par rôle |
| `loft`, `body-shape`, `head-shape`, `clothing-shape`, `outfit`, `person` | corps continu en un `SkinnedMesh` (14 os) : sections elliptiques lissées, poids de peau fondus aux articulations, tenues peintes par sommet, un seul matériau |
| `poses`, `gestures` | cibles d'articulations (assis, debout, marche, plateau) et gestes (manger, trinquer…) |
| `nav-obstacles`, `nav-grid` | grille 0,15 m gonflée du rayon d'un agent ; A* avec tas binaire et lissage par ligne de vue |
| `path-follower`, `agent` | marche le long du chemin, file de tâches `walk / wait+gesture / call` |
| `diners`, `table-life` | tablées assises selon l'état de la table, couverts et chevalet |
| `staff`, `visitors`, `crowd` | serveurs en boucle de service, postes fixes, accueil, passants ; orchestration |

## 5. Invariants d'architecture

1. `main.mjs` ne contient aucune règle métier et reste sous 200 lignes. Ces deux points sont
   vérifiés par `check:headers`.
2. Chaque fichier de `src/` porte un bloc `@file @brief @author @date @role`, et chaque fonction
   porte sa JSDoc.
3. Le **contrat de magasin** (`fetchStates / reserve / cancel / subscribe`) est l'unique frontière
   réseau. Changer de backend ne touche ni au monde ni à l'XR.
4. L'état d'une table n'est appliqué qu'après la confirmation du magasin. L'interface ne montre
   jamais un faux succès.
5. Les modules XR consomment des objets WebXR **injectés** (frame, source, session). Ils se testent
   donc avec des doublures, sans casque.
6. La liste de pré-cache n'est jamais écrite à la main (`scripts/build-precache.mjs`).

## 6. Index des décisions d'architecture

| ADR | Décision |
| --- | --- |
| [0001](adr/0001-modularisation.md) | Modularisation en ES modules par responsabilité |
| [0002](adr/0002-strategie-documentation.md) | Stratégie de documentation |
| *(à rédiger)* 0003 | Personnages procéduraux plutôt que modèles GLB : poids, licence, animation pilotée par l'état |
| *(à rédiger)* 0004 | Supabase + magasin local au même contrat plutôt qu'une API maison |
