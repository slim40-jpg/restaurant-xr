# Spécifications techniques — Restaurant XR

| Champ | Valeur |
| --- | --- |
| Projet | Restaurant XR — plateforme immersive de réservation |
| Version du document | 0.9.0 |
| Jalon | W6 — salle vivante, XR dans la boucle, CI |
| Date | 2026-12-18 |
| Équipe | Slim Selmi · Hazem Bellili · Wassim Hajji |
| Établissement | SUP'COM — Extended Reality (2026–2027) |

---

## 1. Objet

Ce document constitue la référence technique du projet : périmètre, exigences,
architecture modulaire, modèle de données, machine à états, APIs navigateur
sollicitées, conventions de développement et dette technique assumée.

Il ne remplace pas le `README.md` (prise en main rapide) ni `docs/PLANNING.md`
(feuille de route). Toute décision d'architecture structurante est tracée dans
`docs/adr/`.

---

## 2. Périmètre

### 2.1 Inclus (MUST)

| ID | Exigence | État |
| --- | --- | --- |
| MUST-01 | Scène 3D d'un restaurant (sol, murs, plafond, 6 tables, chaises, éclairage) | ✅ |
| MUST-02 | Session immersive `immersive-vr` via WebXR dans un navigateur standard | ✅ |
| MUST-03 | Rendu des manettes VR (modèle 3D chargé depuis les profils d'entrée) | ✅ |
| MUST-04 | Sélection d'une table par raycasting depuis la manette | ✅ |
| MUST-05 | Affichage de l'état d'une table (disponible / occupée / réservée / indisponible) | ✅ |
| MUST-06 | Réservation d'une table disponible (transition d'état visible) | ✅ |
| MUST-07 | Aucune installation native : ES Modules + import map, sans étape de build | ✅ |

### 2.2 Souhaité (SHOULD)

| ID | Exigence | Jalon |
| --- | --- | --- |
| SHOULD-01 | Three.js r187+ avec `WebGPURenderer` et repli WebGL2 | W2 |
| SHOULD-02 | Application installable (PWA) avec fonctionnement hors-ligne | W3 |
| SHOULD-03 | Téléportation au joystick avec retour visuel | W4 |
| SHOULD-04 | Persistance des réservations et synchronisation multi-utilisateur | W5 |
| SHOULD-05 | Interface de statut lisible **à l'intérieur** du casque | W4 |
| SHOULD-06 | Intégration des modèles GLB du dossier `assets/` | W4 |

### 2.3 Hors périmètre (WON'T)

- Paiement en ligne et gestion de facturation.
- Authentification multi-rôles complète (client / administrateur / serveur).
- Application native Android / iOS / Unity.
- Reconnaissance des mains sans manettes (reportée après le cours).
- Backend de production scalable (le jalon W5 vise un backend de démonstration).

Toute demande sortant de ce périmètre est enregistrée dans la section 9 du
`docs/PLANNING.md` et arbitrée avant implémentation.

---

## 3. Exigences non fonctionnelles

| ID | Exigence | Critère mesurable |
| --- | --- | --- |
| NFR-01 | Fluidité | Boucle de rendu pilotée par `renderer.setAnimationLoop` (synchronisée casque, 72/90 Hz) — jamais `requestAnimationFrame` en session XR |
| NFR-02 | Compatibilité | Chrome 79+, Edge 79+, Meta Quest Browser ; repli écran (souris) si WebXR indisponible |
| NFR-03 | Contexte sécurisé | Servi en `https://` ou `http://localhost` — WebXR refuse `file://` |
| NFR-04 | Maintenabilité | Aucun fichier > 200 lignes, un module = une responsabilité, en-tête + JSDoc obligatoires |
| NFR-05 | Qualité vérifiable | `npm run verify` (en-têtes + ESLint + Prettier) sans erreur avant chaque PR |
| NFR-06 | Traçabilité | Commits conventionnels, une branche par jalon, une Pull Request par jalon |

---

## 4. Architecture modulaire

```
src/
├── main.mjs        amorçage : assemble les modules, aucune logique métier (≤ 200 lignes)
├── app/            living-restaurant (foule + effets + son + HUD), xr-wiring (toute l'XR)
├── config/         constantes : statuts, couleurs, zones, libellés
├── core/           renderer WebGPU, scène et éclairage, enregistrement PWA
├── world/          salle El Nacional, mobilier, plan des 20 tables, zones praticables
│   └── people/     personnages procéduraux, poses, gestes, A*, convives, personnel, visiteurs
├── render/         bibliothèque WGSL, flammes WGSL, particules compute
├── audio/          voix, tintements, guitare et partition synthétisées, sources spatiales
├── xr/             session VR, manettes et mains, haptique, téléportation, gestes, ardoise-couche
│   └── ar/         hit-test + ancres, plans détectés, profondeur, estimation de lumière
├── net/            magasin local / Supabase (même contrat), synchronisation, session
├── interaction/    sélection, pointeur, marche, portes, essai de place, recommandation, surbrillance
└── ui/             fiche de table, panneaux DOM et 3D, toasts, session, HUD d'ambiance
```

### 4.1 Responsabilités et dépendances

Le graphe complet, relevé dans les imports réels, est dans [`ARCHITECTURE.md`](ARCHITECTURE.md) §2.
En résumé : `world/` ne dépend que de `config/` ; `xr/`, `render/` et `audio/` lisent `world/` ;
`app/` compose le tout ; personne n'importe `app/` ni `main.mjs`.

### 4.2 Règles de dépendance

1. **Aucune dépendance circulaire.** Le graphe est un DAG orienté vers `config`.
2. `world/**` ne connaît ni la XR, ni le réseau, ni le DOM : il ne produit que des `Object3D` et des données.
3. `interaction/**` ne crée jamais de géométrie ; il lit et mute l'état d'objets existants.
4. `ui/**` est le seul module autorisé à écrire du texte applicatif dans le DOM.
5. `main.mjs` ne contient aucune règle métier (aucun `if` sur un statut de table).
6. Aucun module n'importe `main.mjs`.

---

## 5. Modèle de données

### 5.1 Table (état runtime, client)

Chaque table est décrite dans `src/world/layout.mjs` (`TABLE_CATALOGUE`) puis
instanciée en `Object3D`. Les propriétés de choix d'une place sont **des données**,
pas du code : c'est ce qui permet de trier, filtrer et, plus tard, persister.

| Champ | Type | Description |
| --- | --- | --- |
| `id` | `string` | Identifiant **stable** `T01`…`T16`, indépendant de la position (clé primaire en W5) |
| `x`, `z` | `number` | Position du centre de la table, en mètres |
| `rotation` | `number` | Rotation autour de l'axe Y, en radians |
| `capacity` | `2 \| 4 \| 6` | Nombre de couverts |
| `shape` | `'round' \| 'rect'` | Forme du plateau |
| `zone` | `enum` | `window`, `corner`, `center`, `bar`, `banquette` — critère principal de choix |
| `features` | `string[]` | `quiet`, `private`, `view`, `near_wc`, `near_entrance` — cumulables |
| `status` | `enum` | `available`, `occupied`, `reserved`, `unavailable` |
| `isTable` | `boolean` | Marqueur utilisé par la remontée de hiérarchie au raycasting |
| `marker` | `THREE.Mesh` | Cylindre coloré au-dessus du plateau, recoloré lors d'un changement d'état |

Le statut et les attributs sont portés par `Object3D.userData`, ce qui évite une
structure parallèle à désynchroniser. Le `marker` est référencé directement dans
`userData` (et non retrouvé par inspection de géométrie), pour éviter tout
couplage à la forme du maillage.

**Conséquence produit** : une table n'est plus « un meuble libre » mais une place
caractérisée. `interaction/recommend.mjs` note chaque table selon les préférences du
client (zone, nombre de couverts, calme, éloignement des WC) et écarte les tables
incompatibles ou indisponibles.

### 5.2 Réservation (livré)

Le schéma, l'index unique partiel `one_active_reservation_per_table` et les politiques RLS sont
décrits dans [`BACKEND.md`](BACKEND.md). Côté client, la base stocke l'entier `4` et le plan
l'identifiant `T04` : la conversion est faite uniquement dans `net/table-ids.mjs`.

--- | --- | --- |
| `id` | `uuid` | Clé primaire |
| `table_id` | `string` | Référence une table du plan (`T01`…`T06`) |
| `label` | `string` | Nom ou identifiant du client (démo) |
| `created_at` | `timestamptz` | `DEFAULT now()` |
| `status` | `enum` | `confirmed`, `cancelled`, `seated` |

Invariant métier : au plus une réservation `confirmed` active par table,
garanti par un index unique partiel côté base (voir `docs/PLANNING.md`, W5).

---

## 6. Machine à états des tables

```
                    sélection manette
      ┌──────────┐ ─────────────────► ┌──────────┐
      │available │                    │ reserved │
      └──────────┘ ◄───────────────── └──────────┘
           ▲          annulation (W4)       │
           │                                │ arrivée client (W5)
           │ départ client (W5)             ▼
      ┌──────────┐                    ┌──────────┐
      │  free    │                    │ occupied │
      └──────────┘                    └──────────┘
```

| État courant | Événement | État suivant | Implémenté |
| --- | --- | --- | --- |
| `available` | `selectstart` sur la table | `reserved` | ✅ W1 (client) |
| `reserved` | annulation utilisateur | `available` | ⬜ W4 |
| `reserved` | arrivée du client | `occupied` | ⬜ W5 |
| `occupied` | départ du client | `available` | ⬜ W5 |
| quelconque | action administrateur | `unavailable` | ⬜ W5 |
| `unavailable` | remise en service | `available` | ⬜ W5 |

Règles :

- Toute transition non listée est refusée (pas de `occupied → reserved` direct).
- Les transitions deviennent **idempotentes** dès qu'un serveur existe (W5) :
  rejouer le même événement ne doit pas produire d'effet supplémentaire.
- L'état affiché doit toujours dériver de l'état source, jamais d'une copie locale
  divergente (W5 : l'état serveur fait foi, le client reste optimiste puis réconcilie).

---

## 7. APIs navigateur sollicitées

Légende : ✓ = utilisé à chaque image dans la boucle de rendu ; ◐ = demandé, sans traitement propre.

| API / fonctionnalité | Rôle | Module | Preuve dans le code | |
| --- | --- | --- | --- | --- |
| **WebGPU** | Rendu principal, WGSL, compute | `core/renderer.mjs`, `render/*` | `WebGPURenderer`, `backend.isWebGPUBackend`, `wgslFn`, `renderer.compute()` | ✓ |
| WebXR `immersive-vr` | Session VR | `xr/controllers.mjs` | `VRButton.createButton(renderer, VR_SESSION_INIT)` | ✓ |
| WebXR Input / Gamepad | Rayons, gâchette, poignée | `xr/vr-input.mjs` | `selectstart`, `squeezestart/end`, `userData.inputSource` | ✓ |
| Gamepad **haptique** | Retour au survol, au succès, à l'erreur et à la téléportation | `xr/haptics.mjs` | `gamepad.hapticActuators[0].pulse()` | ✓ |
| `XRRigidTransform` | Téléportation | `xr/vr-input.mjs` | `getOffsetReferenceSpace(new XRRigidTransform(...))` | ✓ |
| `hand-tracking` | Rayon de main, pincement | `xr/vr-input.mjs`, `xr/controllers.mjs` | `hand.joints.wrist`, `pinchend` | ✓ |
| `body-tracking` | Signe de la main | `xr/body-gestures.mjs` | `frame.body.get('left-hand-wrist')` → `frame.getPose(jointSpace)` | ✓ |
| `layers` | Ardoise composée par le casque | `xr/menu-layer.mjs` | `renderer.xr.createQuadLayer`, `renderer.xr.renderLayers()` | ✓ |
| `secondary-views` | Vues d'observateur | `xr/session-config.mjs` | demandé ; rendu par la boucle de vues de Three.js | ◐ |
| `local-floor`, `bounded-floor` | Hauteur du sol réel | `xr/session-config.mjs` | `optionalFeatures` | ◐ |
| WebXR `immersive-ar` + `hit-test` | Réticule, pose | `xr/ar/placement.mjs` | `requestHitTestSource`, `getHitTestResults` | ✓ |
| `anchors` | Maquette suivie | `xr/ar/placement.mjs` | `hit.createAnchor()`, `frame.trackedAnchors`, `anchorSpace` | ✓ |
| `plane-detection` | Surfaces détectées | `xr/ar/planes.mjs` | `frame.detectedPlanes`, `plane.polygon`, `lastChangedTime` | ✓ |
| `depth-sensing` (CPU) | Distance, échelle | `xr/ar/depth.mjs` | `frame.getDepthInformation(view).getDepthInMeters(0.5, 0.5)` | ✓ |
| `light-estimation` | Éclairage réel | `xr/ar/light-estimation.mjs` | `session.requestLightProbe()`, `frame.getLightEstimate()` | ✓ |
| `dom-overlay` | Interface 2D en AR | `xr/ar.mjs` | `domOverlay: { root: document.body }`, `beforexrselect` | ✓ |
| **Web Audio** | Son spatial synthétisé | `audio/ambience.mjs` | `PositionalAudio` (HRTF), `AudioBuffer` généré | ✓ |
| Service Worker + Cache Storage | Hors-ligne | `sw.js`, `precache-manifest.js` | `importScripts`, `caches.open(VERSION)` | — |
| `BroadcastChannel` + `localStorage` | Mode invité multi-onglets | `net/local-store.mjs` | `new BroadcastChannel('restaurant-xr:reservations')` | — |
| Supabase (REST + Realtime) | Persistance, temps réel | `net/supabase-store.mjs` | `.from('reservations')`, `postgres_changes` | — |
| Pointer Events | Sélection à la souris | `interaction/pointer.mjs` | `pointerdown` / `pointerup` | — |

---

## 8. Contraintes d'exécution

1. **Contexte sécurisé obligatoire** : `localhost` ou HTTPS. On utilise `npm run dev` (`server.mjs` :
   bons types MIME, CSP, liste noire), jamais `file://`.
2. **WebGPU obligatoire** : sans adaptateur, l'application affiche un écran d'explication
   (`ui/webgpu-gate.mjs`) au lieu d'une page blanche.
3. **Test sans casque** : extension Chrome *Immersive Web Emulator*. Elle ne valide **pas**
   l'ergonomie réelle, ni les capteurs AR (plans, profondeur, lumière).
4. **Test sur casque / téléphone** : servir en HTTPS (tunnel ou certificat local), sur le même réseau.

---

## 9. Conventions de développement

### 9.1 En-tête de fichier (obligatoire)

```javascript
/**
 * @file    src/<chemin>
 * @brief   <une phrase>
 * @author  <Nom> — <rôle>
 * @date    2026-11-10
 * @role    <responsabilité du module dans l'architecture>
 */
```

Vérifié automatiquement par `scripts/check-headers.mjs` (`npm run check:headers`).

### 9.2 Documentation des fonctions

Chaque fonction exportée porte un bloc JSDoc avec `@param` et `@returns`.
Les commentaires expliquent **pourquoi**, jamais la syntaxe évidente.

### 9.3 Qualité

| Outil | Commande | Bloquant |
| --- | --- | --- |
| En-têtes | `npm run check:headers` | Oui |
| ESLint (flat config, ES2022) | `npm run lint` | Oui |
| Prettier | `npm run format:check` | Oui |
| Plan de salle | `npm run check:layout` | Oui |
| Pré-cache PWA à jour | `npm run check:precache` | Oui |
| Tests unitaires | `npm run test:unit` | Oui |
| Tests de bout en bout | `npm run test:e2e` | Oui (CI) |
| Vérification globale | `npm run verify` | Oui avant merge |

### 9.4 Git

- Convention **Conventional Commits** : `feat(xr):`, `fix(ui):`, `docs(specs):`,
  `chore(ci):`, `test(interaction):`.
- Une branche par jalon (`chore/engineering-baseline`, `feat/three-r187`, …),
  une Pull Request par jalon, `main` protégée, fusion en *squash*.
- Répartition des périmètres d'écriture : voir `CODEOWNERS` et `CONTRIBUTING.md`.

---

## 10. Procédure de vérification

### 10.1 Automatique (exécutée par la CI à chaque push)

```bash
npm ci
npm run verify      # en-têtes, plan de salle, pré-cache, ESLint, Prettier, 49 tests unitaires
npm run test:e2e    # 10 parcours Playwright dans un vrai navigateur
```

| Suite | Fichier | Couvre |
| --- | --- | --- |
| Réseau | `tests/unit/net.test.mjs` | ids, agrégation, doublon refusé, synchronisation entre onglets |
| Salle vivante | `tests/unit/people.test.mjs` | A*, 20 tables servies, marche, simulation de la foule, réponse au signe |
| XR | `tests/unit/xr.test.mjs` | rayons, téléportation, haptique, sessions, gestes, ancre, plans, profondeur, ardoise |
| Sécurité | `tests/unit/server-security.test.mjs` | traversée, fichiers secrets, en-têtes, XSS, pré-cache |
| Audio / WGSL | `tests/unit/audio-render.test.mjs` | signal borné, dépendances WGSL |
| Bout en bout | `tests/e2e/*.spec.mjs` | démarrage sans erreur, réservation, persistance, multi-onglets, hors-ligne, en-têtes |

### 10.2 Recette matérielle (manuelle, avant la soutenance)

**VR — Meta Quest 3, Quest Browser** (`https://<hôte>/?demo`) :

1. Entrer en VR : on apparaît sur la terrasse, face à la porte et au portier.
2. Viser une table : le rayon devient ambre, la manette vibre légèrement, le panneau 3D l'annonce.
3. Gâchette sur une table libre : double vibration, la table passe en réservée, le chevalet apparaît,
   l'ardoise se met à jour.
4. Gâchette sur une table occupée : triple vibration courte, rien ne change.
5. Poignée maintenue : rayon et anneau verts au sol ; relâcher = téléportation. On ne peut pas se
   téléporter dans une table ni dans un mur.
6. Poser les manettes : les mains apparaissent ; pincer sur une table libre la réserve.
7. Lever la main au-dessus de la tête et l'agiter près de l'entrée : le portier salue en retour.
8. L'ardoise reste nette en la lisant de près (couche de composition).

**AR — Android, Chrome, ARCore** :

1. Entrer en AR : les surfaces détectées se colorent ; l'aide indique la distance mesurée.
2. Toucher : la maquette se pose sur la table réelle ; marcher autour, elle ne glisse pas (ancre).
3. L'éclairage de la maquette suit la pièce (allumer/éteindre une lampe).
4. Toucher une table de la maquette : la fiche s'ouvre (DOM overlay) et l'on peut réserver.
5. « Reposer la maquette » : la pose recommence.

Résultats à consigner dans [`DEMO_LOG.md`](DEMO_LOG.md) avec la date et l'appareil.

---

## 11. Limites connues et dette technique

| ID | Limite | Impact | État |
| --- | --- | --- | --- |
| DT-01 | ~~Three.js r160, aucun rendu WebGPU~~ | — | ✅ r187, WGSL, compute |
| DT-02 | ~~Aucun manifeste ni service worker~~ | — | ✅ pré-cache généré, hors-ligne testé |
| DT-03 | ~~Panneau de statut invisible en VR~~ | — | ✅ panneau 3D + ardoise en couche |
| DT-04 | ~~Téléportation absente~~ | — | ✅ poignée + rayon, destination validée |
| DT-05 | ~~`id` de table dérivé des coordonnées~~ | — | ✅ `T01`…`T20` |
| DT-06 | ~~État purement local~~ | — | ✅ Supabase + magasin local au même contrat |
| DT-07 | `.glb` de 30 Mo versionné | dépôt lourd | ⬜ retrait proposé (non utilisé) |
| DT-08 | Licence Sketchfab non confirmée | risque juridique | ⬜ sans objet si DT-07 est retiré |
| DT-09 | ~~Aucun test automatisé~~ | — | ✅ 49 unitaires + 10 e2e + CI |
| DT-10 | Recette XR sur matériel non faite | comportement casque non prouvé | ⬜ §10.2 avant le gel |
| DT-11 | Pas de snap turn ni de fondu à la téléportation | confort VR | ⬜ PLANNING §7 |
| DT-12 | `secret.txt` présent dans l'historique Git | fuite d'un mot de passe | ⬜ changer le secret ; réécrire l'historique sur décision d'équipe |

---

## 12. Historique du document

| Version | Date | Changement |
| --- | --- | --- |
| 0.1.0 | 2026-11-10 | Création : extraction de la documentation technique du README, modularisation du code (W1) |
| 0.9.0 | 2026-12-18 | APIs XR utilisées dans la boucle, procédure automatique (CI) et recette matérielle, dette mise à jour |
