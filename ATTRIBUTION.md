# Attribution et origine des ressources — Restaurant XR

| Champ | Valeur |
| --- | --- |
| Projet | Restaurant XR — plateforme immersive de réservation |
| Équipe | Slim Selmi · Hazem Bellili · Wassim Hajji |
| Version du document | 3.0 (salle vivante, XR dans la boucle, CI) |
| Dernière mise à jour | 2026-12-18 |
| Historique | 2.0 (2026-11-10, jalon W1) → 3.0 : chemins `.js` → `.mjs`, personnages, sons, shaders, IA |

> **Règle de tenue.** Ce document est mis à jour **dans le même commit** que toute ressource ou tout
> extrait qu'il décrit. Chaque ligne a été vérifiée contre le code au moment de la mise à jour
> (`grep` des imports, des chargements de fichiers et des URL).

---

## 1. Ce que l'application charge réellement

**Aucun modèle 3D, aucune texture image, aucun fichier audio externe.** Tout ce qui est visible et
audible est généré par le code de ce dépôt :

| Ressource | Origine | Fichiers | Licence |
| --- | --- | --- | --- |
| Salle El Nacional (nef, voûtes, colonnes, mosaïques, bars, façade, jardin) | Code original | `src/world/*.mjs` | MIT (ce dépôt) |
| Textures (parquet en point de Hongrie, marbres calacatta et nero, cannelures) | Code original, `CanvasTexture` (veines par marche aléatoire à graine fixe) | `src/world/luxe-textures.mjs` | MIT |
| Matières du décor (laiton, velours à reflet *sheen*, laques, plâtres, verres) | Code original, paramètres PBR | `src/world/materials.mjs` | MIT |
| Luminaires (suspensions en dôme, lustres en couronne) | Code original (`LatheGeometry`, tores) | `src/world/luminaires.mjs` | MIT |
| Tables, fauteuils en velours, vaisselle, mets | Code original | `src/world/furniture.mjs`, `tableware.mjs` | MIT |
| Rendu « soirée » (tone mapping, bloom, environnement) | Code original sur `RenderPipeline`, `BloomNode` et `RoomEnvironment` de three | `src/render/look.mjs` | MIT |
| **Personnages** : convives, serveurs, barmen, chef, écailler, trancheur, hôtesse, portier, passants | Code original : corps continu en `SkinnedMesh` (sections lissées, poids de peau), visage sculpté, tenues peintes par sommet, apparence tirée d'une graine | `src/world/people/*.mjs` | MIT |
| Animations (assis, marche, manger, boire, trinquer, rire, servir…) | Code original : cinématique directe sur 13 os du squelette | `src/world/people/poses.mjs`, `gestures.mjs` | MIT |
| Ambiance sonore (murmure de voix, tintements) | Synthèse originale : source glottique de Rosenberg, résonateurs de formants (Klatt), syllabes et tours de parole ; partiels inharmoniques | `src/audio/voices.mjs`, `ambience.mjs` | MIT |
| Bruitages du lieu (hotte, plancha, casseroles, percolateur, shaker, chasse d'eau, sèche-mains, rue, portes, clochette) | Synthèse originale : bruit filtré, partiels inharmoniques, enveloppes | `src/audio/sfx.mjs`, `sfx-street.mjs`, `venue-sounds.mjs` | MIT |
| Musique de fond générative (guitare calme le midi, trio de jazz le soir) | Composition et synthèse originales en direct : cordes Karplus-Strong étendu (Jaffe & Smith, 1983), piano électrique en synthèse FM (Chowning, 1973), vibraphone en partiels, ride, balais et réverbération synthétisés ; grilles d'accords courantes (II-V-I, non protégeables), mélodies générées, aucune mélodie existante reprise | `src/audio/guitar.mjs`, `keys.mjs`, `score.mjs`, `jazz-score.mjs`, `music.mjs` | MIT |
| Formes arrondies (îlots en stade, repose-pied, arêtes adoucies) | Code original ; `RoundedBoxGeometry` des exemples three.js | `src/world/shapes.mjs`, `bar-pieces.mjs` | MIT |
| Réservation par créneau (services, 2 h de table, salle simulée selon la demande, lumière de l'heure, fichier d'agenda) | Code original ; format iCalendar (RFC 5545, norme ouverte) | `src/net/slots.mjs`, `slot-occupancy.mjs`, `src/render/daylight.mjs`, `src/ui/slot-picker.mjs`, `booking-confirmation.mjs`, `src/app/booking.mjs` | MIT |
| Plantes (figuier lyre, olivier, buis), pots tournés | Code original : feuilles modelées et instanciées, graine fixe | `src/world/plants.mjs` | MIT |
| Portes de service, cuisine et couloir des WC, auvent, lanternes | Code original (carrelage dessiné en canvas) | `src/world/service-doors.mjs`, `back-rooms.mjs`, `facade-details.mjs` | MIT |
| Shaders WGSL (bruit, flamme, vapeur) | Code original | `src/render/wgsl-library.mjs` | MIT |
| Particules de vapeur et de poussière | Code original (compute TSL) | `src/render/particles.mjs`, `effects.mjs` | MIT |
| Ardoise « Ce soir » | Code original (canvas + couche XR) | `src/xr/menu-layer.mjs` | MIT |
| Carte des 18 plats | Rédaction de l'équipe, inspirée de la cuisine catalane | `docs/MENU.md`, `src/ui/menu-list.mjs` | MIT |

Le **décor** s'inspire d'un lieu réel, El Nacional (Barcelone). La reconstitution repose sur des
sources publiques (dossier de presse, articles), listées dans [`docs/WORLD.md`](docs/WORLD.md). Aucune
photo, aucun plan et aucun logo n'est reproduit : seules les proportions et les matériaux sont
réinterprétés en géométrie procédurale.

## 2. Modèles présents dans le dépôt mais NON utilisés

Ces fichiers ont été ajoutés au jalon W1. **Aucun module ne les charge** (`grep -rn "\.glb" src` ne
renvoie rien), et les personnages procéduraux les ont remplacés.

| Fichier | Source | Auteur | Licence affichée | Statut |
| --- | --- | --- | --- | --- |
| `assets/restaurant_in_the_evening.glb` | <https://sketchfab.com/3d-models/restaurant-in-the-evening-42b57039275c4da0941a2706f617f95a> | Katydid | Free Standard (Sketchfab), marqué *NoAI* | non chargé — retrait proposé (DT-08) |
| `assets/a_man_sitting.glb` | <https://sketchfab.com/3d-models/a-man-sitting-41b3107ced274de8a1c523d75272535e> | profil Sketchfab 1056878 | CC BY | non chargé — retrait proposé (DT-08) |

Le droit de redistribuer le premier modèle dans un dépôt public n'est pas établi. Comme ni l'un ni
l'autre n'est utilisé, l'équipe propose de les retirer du dépôt ; la décision lui revient.

## 3. Bibliothèques tierces

Les versions sont épinglées dans l'import map de `index.html` et dans `package-lock.json`.

| Bibliothèque | Version | Rôle | Fichiers |
| --- | --- | --- | --- |
| **three** (`three.webgpu.js`, `three.tsl.js`) | 0.187.0 | rendu WebGPU, TSL, `wgslFn`, compute, gestionnaire XR, couches | tous les modules de rendu |
| `three/addons/webxr/VRButton.js` | 0.187.0 | entrée en session `immersive-vr` | `src/xr/controllers.mjs` |
| `three/addons/webxr/ARButton.js` | 0.187.0 | entrée en session `immersive-ar` | `src/xr/ar.mjs` |
| `three/addons/webxr/XRControllerModelFactory.js` | 0.187.0 | modèles officiels des manettes (profils WebXR Input chargés depuis le CDN) | `src/xr/controllers.mjs` |
| `three/addons/webxr/XRHandModelFactory.js` | 0.187.0 | maillage des mains suivies | `src/xr/controllers.mjs` |
| `three/addons/controls/OrbitControls.js` | 0.187.0 | mode « Orbite » | `src/interaction/controls.mjs` |
| `three/addons/utils/BufferGeometryUtils.js` | 0.187.0 | fusion des pièces du corps d'un personnage | `src/world/people/person.mjs` |
| `@supabase/supabase-js` (esm.sh) | 2.x | authentification, base, temps réel ; import dynamique | `src/core/supabase-client.mjs` |
| Outils de développement : ESLint 9, Prettier 3, Playwright 1.66, `globals` | voir `package.json` | qualité et tests, jamais servis au navigateur | — |
| IWER (Immersive Web Emulation Runtime, Meta, licence MIT) | 2.9.2 | casque Meta Quest 3 émulé pour les tests VR, jamais servi au navigateur | `tests/e2e/xr.spec.mjs` |

## 4. Extraits et techniques adaptés

| Élément | Source | Adaptation |
| --- | --- | --- |
| Sélection par rayon de manette | exemple Three.js `webxr_xr_select` | remplacé par un test analytique rayon / sphère englobante (`src/xr/table-ray.mjs`) |
| Hachage `hash without sine` | technique publique de David Hoskins (Shadertoy, licence MIT) | réécrit en WGSL (`rxrHash13`) |
| Bruit de valeur à interpolation quintique | technique classique (Perlin, 2002) | implémentation WGSL originale |
| Filtre passe-bande biquadratique | *Audio EQ Cookbook* (R. Bristow-Johnson) | coefficients recalculés en JavaScript pour la synthèse hors-ligne |
| Générateur `mulberry32` | domaine public | `src/world/people/rng.mjs` |
| A* avec tas binaire, lissage par ligne de vue | algorithmes classiques | implémentation originale (`nav-grid.mjs`) |
| Couche de composition `createQuadLayer` | API Three.js r187 (exemple `webxr_vr_layers`) | contenu, placement et rafraîchissement originaux |

## 5. Déclaration d'usage des assistants IA

L'usage d'assistants est déclaré ci-dessous. Chaque séance est consignée **mot pour mot** dans
[`docs/prompts/`](docs/prompts/), conformément à [`CONTRIBUTING.md`](CONTRIBUTING.md) §8.

| Période | Outil / modèle | Périmètre | Vérification par l'équipe | Journal |
| --- | --- | --- | --- | --- |
| W1 (nov. 2026) | assistant de code (non consigné à l'époque) | squelette de scène, raycasting, documentation | recette manuelle, `npm run verify` | — |
| 12 → 17/11/2026 | OpenCode, `deepseek-v4.1-flash` | salle, préférences, marche, WebGPU, PWA, AR | `check:layout`, assertions, en-têtes | [2026-11-12-to-17.md](docs/prompts/2026-11-12-to-17.md) |
| 18/12/2026 | **Claude Code, Claude Opus 5.5** (mode agent) | sécurité (secret retiré, serveur durci, XSS), couche réseau, salle vivante (personnages, A*, son), WGSL et compute, XR dans la boucle (haptique, téléportation, body-tracking, couches, ancres, plans, profondeur, lumière), PWA générée, 49 tests unitaires + 10 e2e, CI, documentation | `npm run verify`, `npm run test:e2e`, captures de l'application réelle relues image par image | [2026-12-18-w4-w6-salle-vivante-xr-ci.md](docs/prompts/2026-12-18-w4-w6-salle-vivante-xr-ci.md) |
| 19/12/2026 | **Claude Code, Claude Opus 5.5** (mode agent) | personnages en corps continus (skinning, visage, tenues), réservation par créneau (salle et lumière de l’heure, agenda, annulation), correctifs XR, base Supabase (script SQL, RLS), inscription, planning de chaque table | `npm run verify`, `npm run test:e2e` (local et mode CI), captures relues image par image, mesures de rendu | [2026-12-19-parcours-client.md](docs/prompts/2026-12-19-parcours-client.md) |
| 22/12/2026 | **Claude Code, Claude Opus 5.5** (mode agent) | son (voix, guitare générative, mixage), plan de salle vu du dessus, lumière du soir (GTAO, budget d’ombres), ville et ciel, tables dressées instanciées, arrivée cinématique et visite guidée | `npm run verify`, `npm run test:e2e`, mesures de luminance et d’images par seconde, captures relues image par image | [2026-12-22-plan-de-salle.md](docs/prompts/2026-12-22-plan-de-salle.md) |

**Limite déclarée.** Les fonctionnalités XR ont été vérifiées avec des objets WebXR simulés et dans
Chrome. Elles **n'ont pas encore été validées sur casque ni sur téléphone AR** à la date de ce
document. La recette matérielle est décrite dans [`docs/technical_specs.md`](docs/technical_specs.md)
§10.

## 6. Déclaration sur l'honneur

Nous, soussignés Slim Selmi, Hazem Bellili et Wassim Hajji, déclarons que :

- l'application livrée ne charge aucune ressource tierce autre que les bibliothèques de la section 3 ;
- chaque extrait ou technique d'origine externe est cité en section 4 ;
- l'usage d'assistants IA est déclaré en section 5 et consigné dans `docs/prompts/` ; nous avons relu,
  exécuté et testé le code produit, et nous en assumons la responsabilité technique et académique.

**Signatures** : Slim Selmi — Hazem Bellili — Wassim Hajji
*Fait à Tunis, 2026.*
