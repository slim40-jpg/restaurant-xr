# Journal des prompts — 18 décembre 2026 (décor luxe moderne)

| Champ | Valeur |
| --- | --- |
| Projet | Restaurant XR |
| Auteur des prompts | Wassim Hajji |
| Outil / modèle | Claude Code (extension VS Code), **Claude Opus 5.5**, mode agent |
| Règle appliquée | [`CONTRIBUTING.md`](../../CONTRIBUTING.md) §8 |
| Commit produit | `feat(world): décor luxe moderne` |

Les prompts sont recopiés **tels qu'envoyés**, fautes de frappe comprises. Aucun secret ni aucune
donnée personnelle ne figure ci-dessous.

---

## 2026-12-18 — Wassim Hajji

- **Outil / modèle** : Claude Code, Claude Opus 5.5 (mode agent)
- **Objectif** : moderniser le décor existant avant de reprendre le backend

### Prompts de cadrage (verbatim)

> push it on the main

> is ti fully working , front and back , a fullstakc working ?

> ok  her is what to show me , the plan we will work with until i get a fully workign  project to
> give to theh teacher ?

> i will work alone

> no i dont have a meta quest even the AR core phone no

### Prompt « restaurant réel » (verbatim, abandonné ensuite)

> ok for this moment and before go to to the backend system and logic i think about change the
> decore of the restaurent and try to simulate a real life restaurent , go and pick me a real
> reastaurent and let's try to make it as a solution for him and later we will sell it for him ,
> pick me a well designed restaurent , lux one with a lux vibe

### Prompt retenu (verbatim)

> forget about simulate a real life one , and try to take the oen we have and make it more modern adn
> give it a vibe and a better shape in the element and the decore

### Sous-tâches déléguées

Aucune : l'agent a travaillé seul, sans sous-agent.

### Résultat produit

- `src/world/materials.mjs` : une seule bibliothèque de matières (noyer, laque émeraude, laiton,
  velours à reflet, marbres, verres fumés). Les modules du décor y puisent tous.
- `src/world/luxe-textures.mjs` : parquet en point de Hongrie, marbres veinés, cannelures, tous
  procéduraux. Il remplace `src/world/textures.mjs`, qui a été supprimé.
- `src/world/furniture.mjs` : fauteuils bas en velours avec passepoil laiton, tables en marbre sur
  pied tulipe.
- `src/world/luminaires.mjs` : suspensions en dôme de laiton, lustres en couronne à ampoules.
- `src/render/look.mjs` : tone mapping ACES, bloom, environnement PMREM. L'effet est coupé en XR.
- `src/core/scene.mjs` : éclairage du soir, avec une lumière froide de lune et des points chauds.
- `src/core/viewport.mjs` : le redimensionnement est sorti de `main.mjs`.

### Vérification étudiante

- `npm run verify` : en-têtes, plan, pré-cache, ESLint, Prettier, 49/49 tests unitaires.
- `npx playwright test` : 10/10.
- Avant/après comparés sur des captures WebGPU réelles : 41 convives, 11 membres du personnel,
  aucune erreur console. Les nouvelles captures sont dans `docs/img/`.

### Corrections apportées au code généré pendant la séance

- Le premier rendu était surexposé et plat. L'éclairage a été assombri en ambiance du soir.
- La carte de relief des cannelures produisait un moiré. Elle est devenue une carte de couleur peu
  contrastée.
- Le plâtre ivoire des murs hauts était trop blanc. Il a été réchauffé.
