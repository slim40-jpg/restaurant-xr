# Journal des prompts — 18 décembre 2026 (W4 → W6)

| Champ | Valeur |
| --- | --- |
| Projet | Restaurant XR |
| Auteur des prompts | Wassim Hajji |
| Outil / modèle | Claude Code (extension VS Code), **Claude Opus 5.5**, mode agent |
| Règle appliquée | [`CONTRIBUTING.md`](../../CONTRIBUTING.md) §8 |
| Commits produits | `569bc82` → dernier commit `docs(...)` du 18/12 (voir `git log --since=2026-12-18`) |

Les prompts sont recopiés **tels qu'envoyés**, fautes de frappe comprises. Une seule omission est
signalée : les deux courriels de l'enseignant collés dans le premier message. Il s'agit de son texte
et non d'un prompt de l'équipe ; leur contenu est résumé dans la section « Contexte ». Aucun secret
ni aucune donnée personnelle ne figure ci-dessous.

---

## 2026-12-18 — Wassim Hajji

- **Outil / modèle** : Claude Code, Claude Opus 5.5 (mode agent)
- **Objectif** : passer de D-- à A++ avant le gel du code — salle réaliste et vivante, dépôt structuré, CI, README

### Prompt 1 (verbatim)

> i have this project is a class project , take a look for it and you can check whether there is a
> new update in the repo so you pull the last version , then we will start working on it and make it
> the unique project , i have to send it next week to the teacher and in this situation we had a mark
> as D-- so what we will doo to level up and make it A++ , go on and make htis 3d AR experience more
> realistique and we will add new idea and new elemnt , i want a real restaurent and create people on
> the table that are really occuped etc and create worker therr and someon in the door etc.... go and
> add all the details to make it looks as a real life experience . in this case you will take a look
> abou thte current situation of the project and then prepare th ultimate final vision , dont limite
> youself i want when auser test it feel like in a real reastaurent , alsi this is two email send by
> the teacher [deux courriels de l'enseignant collés ici — non recopiés, voir « Contexte »] make it
> look well in a structured repo soand make sure to add some ci test rebuild the readme file etc all
> of it .

### Prompt 2 (verbatim)

> Continue from where you left off.

### Prompt 3 (verbatim)

> you have permission to install them

*(Réponse à la demande de l'agent d'installer `three` et `@playwright/test` en dépendances de
développement.)*

### Contexte : les courriels de l'enseignant (résumé)

- La grille de notation porte sur trois axes : WebXR Device API, rendu 3D / WebGPU, PWA / sécurité.
- Constat commun à toutes les équipes : layers, secondary-views et body-tracking ne sont jamais
  utilisés dans une vraie boucle. Une seule équipe écrit du WGSL. Compute, plans, profondeur et accès
  caméra sont rarement utilisés dans la boucle.
- Retours propres à Restaurant XR :
  - structurer le code ;
  - ajouter un manifeste PWA et un service worker ;
  - faire plus de commits ;
  - mettre un en-tête (auteur, date, rôle) sur chaque fonction ;
  - migrer vers Three r187+ ;
  - rédiger `technical_specs.md` et `PLANNING.md` (téléportation, backend multi-utilisateur) ;
  - tenir `ATTRIBUTION.md` à jour, faute de quoi les notes de suivi tombent à zéro.

### Sous-tâches déléguées

Aucune : l'agent a travaillé seul, sans sous-agent.

### Résultat produit (par commit)

| Commit | Contenu |
| --- | --- |
| `fix(security)` | `secret.txt` retiré du suivi et ignoré ; `server.mjs` durci (CSP, liste noire, 405, 404 sans chemin disque) |
| `fix(net)` | mode invité hors-ligne (`local-store`), ids `T04` ↔ `4`, clé `status` au lieu de `state`, import Supabase dynamique |
| `feat(world)` | `src/world/people/` : personnages procéduraux, poses et gestes, A*, convives, serveurs, postes, accueil, passants |
| `feat(render)` | `src/render/` : bibliothèque WGSL, flammes WGSL, vapeur et poussière en compute ; `src/audio/` : son spatial synthétisé |
| `feat(xr)` (×2) | VR : haptique, téléportation, mains, body-tracking (signe de la main) ; AR : ancres, plans, profondeur, lumière, DOM overlay ; ardoise en couche `layers` |
| `fix(pwa)` | liste de pré-cache générée, versionnée par empreinte |
| `test(ci)` | 49 tests unitaires, 10 parcours Playwright, workflow GitHub Actions |
| `style` | Prettier appliqué (le script ne visait aucun fichier `.mjs`) |
| `docs` | README, ATTRIBUTION, BACKEND, PLANNING, technical_specs, ARCHITECTURE, ce journal |

### Vérification étudiante

- `npm run verify` : 95/95 en-têtes, plan conforme, pré-cache à jour, ESLint et Prettier sans erreur,
  49/49 tests unitaires.
- `npm run test:e2e` : 10/10 (Chrome, WebGPU matériel).
- Captures de l'application réelle en WebGPU (`scripts/capture-app.mjs`) relues : 41 convives,
  11 membres du personnel, 6 visiteurs, aucune erreur console.
- **Non vérifié** : sessions XR sur casque Quest et sur téléphone ARCore. À faire avant la soutenance
  (technical_specs §10).

### Corrections apportées au code généré pendant la séance

- Les serveurs ne pouvaient pas atteindre T01, T06 et T07 : l'emprise des chaises a été réduite
  (0,55 m) et la grille affinée (0,15 m). Un test garantit désormais que les 20 tables sont servies.
- Les pieds des personnages flottaient : la hauteur des hanches est passée de 0,95 m à 0,90 m.
- La vapeur ressemblait à de la fumée grise (opacité appliquée deux fois) : passage en mélange additif.
- La téléportation initiale en VR ne se déclenchait pas, car `requestAnimationFrame` est suspendu en
  session immersive. Elle est maintenant faite dans la boucle XR.
- L'ardoise d'accueil était d'abord tournée vers le mur. Elle a été déplacée, orientée vers la porte
  et ajoutée aux obstacles de navigation.
- Le test WGSL passait sans rien vérifier (mauvaise propriété lue). Il a été rendu strict et vérifie
  aussi les dépendances (`includes`).
- La documentation affirmait une mise à jour optimiste avec retour arrière. Le code applique en
  réalité l'état après confirmation : la documentation a été corrigée.

### Action laissée à l'équipe

- **Changer le secret** qui figurait dans `secret.txt`. Il reste lisible dans l'historique Git d'un
  dépôt public ; le retirer du suivi ne suffit pas.
