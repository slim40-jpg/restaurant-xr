# Journal des prompts — 18 décembre 2026 (expérience client)

| Champ | Valeur |
| --- | --- |
| Projet | Restaurant XR |
| Auteur des prompts | Wassim Hajji |
| Outil / modèle | Claude Code (extension VS Code), **Claude Opus 5.5**, mode agent |
| Règle appliquée | [`CONTRIBUTING.md`](../../CONTRIBUTING.md) §8 |
| Commit produit | `feat(experience): visite à pied, portes vivantes, essai de place, son et musique` |

Le prompt est recopié **tel qu'envoyé**, fautes de frappe comprises. Aucun secret ni aucune donnée
personnelle ne figure ci-dessous.

---

## 2026-12-18 — Wassim Hajji

- **Outil / modèle** : Claude Code, Claude Opus 5.5 (mode agent)
- **Objectif** : faire de la visite l'expérience parfaite pour un client du restaurant

### Prompt (verbatim)

> can you remove the orbit mode just the marcher and make the element interact with me such as the door
> opening , and add a music background , also the element are in cubes , this is not realistique try to
> make it more realistique and th shapes correct them , and the reservation experience and when i click to
> reserve a table i can site and see arround me so i can know if the vue and the position is good and you
> can mek the sound if there are a WC or the kitchen etc . you see these details will make it better
> experience so go and find mroe detials and make it the perfect experience for the restaurent client

### Sous-tâches déléguées

Aucune : l'agent a travaillé seul, sans sous-agent.

### Résultat produit

| Demande | Réalisation |
| --- | --- |
| Retirer l'orbite | `controls.mjs` et `view-toggle.mjs` supprimés ; visite à pied seule (`app/visit.mjs`), glisser pour regarder, clic au sol pour y aller |
| Éléments interactifs, portes | `interaction/doors.mjs` : entrée, cuisine (va-et-vient), WC, ouvertes à l'approche ou au clic ; pièces arrière visibles (`back-rooms.mjs`) |
| Musique de fond | `audio/music.mjs` : trio jazz génératif en WebAudio |
| Formes « cubes » | `shapes.mjs` (arêtes arrondies partout), `bar-pieces.mjs`, `plants.mjs`, `facade-details.mjs` |
| S'asseoir pour juger la place | `interaction/seat-preview.mjs`, `ui/seat-hud.mjs`, bouton dans la fiche de table |
| Entendre WC et cuisine | `audio/venue-sounds.mjs`, `sfx.mjs`, `sfx-street.mjs` : sources spatiales, cuisine étouffée porte fermée |
| Autres détails | carte d'accueil, note de bruit et conseils par place, collisions avec le mobilier, clochette d'entrée |

### Vérification étudiante

- `npm run verify` : en-têtes (113 fichiers ≤ 200 lignes), plan, pré-cache, ESLint, Prettier, 60/60 tests unitaires.
- `npx playwright test` : 13/13. Les nouveaux parcours sont la marche au clavier, l'ouverture de la porte
  et l'essai de place suivi d'une réservation.
- Parcours piloté dans Chrome (WebGPU) : entrée avec musique, marche, clic au sol, glisser, porte, essai
  de place, changement de chaise, réservation, lever. Aucune erreur console.
- **Non vérifié à l'oreille en CI** : le rendu sonore. Les tests valident les signaux (bornés, finis), pas
  le ressenti.

### Corrections apportées au code généré pendant la séance

- La porte d'entrée restait ouverte : le portier, posté à 1,5 m, la déclenchait. Le seuil pour le
  personnel et les passants est passé à 1,15 m, et un test le couvre.
- La note de bruit plaçait une table « au calme » dans la catégorie « animé ». Le modèle en 1/d a été
  remplacé par 1/d^1,6, recalé sur les 20 tables : la terrasse est calme, le bar et la cuisine animés.
- Assis, le jeton de statut flottant éblouissait la vue. Il est masqué pendant l'essai.
- Le test des bruitages à 8 kHz produisait des NaN, car un filtre dépassait la fréquence de Nyquist.
  Le test tourne désormais à 22,05 kHz.
