# Mode réalité augmentée — `immersive-ar`

La salle vivante se pose en **maquette sur une surface réelle**, une table basse ou le sol. Les
convives, le personnel et la vapeur continuent de vivre à l'échelle 1:20 environ. On réserve en
touchant une table de la maquette.

| Élément | Réalité virtuelle (`immersive-vr`) | Réalité augmentée (`immersive-ar`) |
| --- | --- | --- |
| Fond | scène 3D opaque | caméra réelle (`scene.background = null`, brouillard coupé) |
| Bâtiment (murs, sol, plafond) | visible | masqué |
| Échelle | 1:1 | 2,5 à 8 %, selon la **distance mesurée** par la profondeur |
| Placement | départ devant la porte | hit-test, puis **ancre** suivie à chaque image |
| Éclairage | ambiance du bistrot | **lumière réelle** estimée (harmoniques sphériques) |
| Interface | panneau 3D, ardoise en couche | **DOM overlay** : fiche de table, toasts, bouton « Reposer » |

## Ce qui tourne à chaque image ([`src/xr/ar.mjs`](../src/xr/ar.mjs))

| Fonctionnalité | Module | Effet |
| --- | --- | --- |
| `hit-test` | [`ar/placement.mjs`](../src/xr/ar/placement.mjs) | réticule vert sur la surface visée |
| `anchors` | [`ar/placement.mjs`](../src/xr/ar/placement.mjs) | après la pose, la position est relue dans `frame.trackedAnchors` : la maquette suit les corrections du suivi au lieu de glisser |
| `plane-detection` | [`ar/planes.mjs`](../src/xr/ar/planes.mjs) | surfaces horizontales en vert et verticales en ambre ; polygone reconstruit seulement si `lastChangedTime` change ; masquées après la pose |
| `depth-sensing` (CPU) | [`ar/depth.mjs`](../src/xr/ar/depth.mjs) | profondeur au centre de la vue → « Surface à 1,24 m » et taille de maquette adaptée |
| `light-estimation` | [`ar/light-estimation.mjs`](../src/xr/ar/light-estimation.mjs) | `LightProbe` depuis les harmoniques sphériques ; direction, couleur et intensité de la source principale → lumière directionnelle ; restauration en sortie |
| `dom-overlay` | [`ar.mjs`](../src/xr/ar.mjs) | l'interface HTML reste active ; `beforexrselect` empêche le bouton de poser la maquette par erreur |

Chaque fonctionnalité optionnelle est **dégradable** : si le navigateur ne l'accorde pas, le module
correspondant ne fait rien et l'AR fonctionne quand même. La liste réellement accordée est
journalisée à l'entrée : `[AR] Fonctionnalités accordées : …`.

## Prérequis

- **HTTPS** (ou `localhost`), Chrome Android avec ARCore.
- Fonctionnalités requises : `hit-test` et `webgpu`. Sans liaison WebGPU, le renderer ne peut pas
  présenter la session.

```bash
# téléphone branché en USB, débogage activé
adb reverse tcp:8000 tcp:8000
# sur le téléphone : http://localhost:8000/?demo
```

## Vérification

- **Automatique** : [`tests/unit/xr.test.mjs`](../tests/unit/xr.test.mjs) simule `XRFrame`,
  `XRHitTestResult` et `XRAnchor`. Les tests vérifient :
  - la pose, puis le suivi d'une correction de 3 cm par l'ancre ;
  - le repli si les ancres sont refusées ;
  - la création, puis le retrait, des plans ;
  - la lecture de la profondeur au centre.
- **Sur appareil** : recette de [`technical_specs.md`](technical_specs.md) §10.2. **Elle n'est pas
  encore faite à ce jour.**

## Limites assumées

- Le placement ne persiste pas d'une session à l'autre : les ancres persistantes ne sont pas
  utilisées.
- `camera-access` n'est pas utilisé : aucun besoin produit ne justifie l'accès aux images de la
  caméra.
