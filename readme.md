# 🍽️ Restaurant XR — El Nacional

**Un bistrot barcelonais qu'on visite dans le navigateur : on entre depuis la rue, on marche dans la nef, on choisit sa place sur le plan, on lit la carte — à l'écran ou en réalité virtuelle.**

![La nef vue depuis l'entrée](docs/img/nave.png)

<sub>Rendu du monde du projet via `tools/preview.html` (aperçu WebGL) : quinze voûtes catalanes, colonnes de fonte, mosaïque ivoire et verte, îlots de bar en marbre.</sub>

Projet académique — **Extended Reality (XR)** · SUP'COM · 2026–2027
Encadrant : **Dr. Ing. Mohamed-Bécha Kaâniche**
Équipe : **Slim Selmi · Hazem Bellili · Wassim Hajji**

[![Three.js](https://img.shields.io/badge/three.js-r187-black)](https://threejs.org/)
[![WebGPU](https://img.shields.io/badge/WebGPU-obligatoire-4ade80)](docs/MIGRATION_R160_R187.md)
[![PWA](https://img.shields.io/badge/PWA-installable-6e40c9)](docs/PWA.md)
[![Supabase](https://img.shields.io/badge/Backend-Supabase-3ECF8E)](https://supabase.com/)
[![Tests](https://img.shields.io/badge/tests-42%20assertions-brightgreen)](tests/smoke.html)
[![Licence](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)
[Démo : entrée → sélection de table → réservation](docs/demo.gif)

---

## En trente secondes

Une réservation de restaurant classique ne dit pas où l'on sera assis. **Restaurant XR** en fait
un lieu : une salle en 3D où chaque table porte son état, sa zone et sa capacité, où l'on
**marche** entre les tables, où l'on **clique** une table pour lire la carte, et où l'on
**réserve** la place qui correspond à ce qu'on cherche — près de la fenêtre, dans un coin,
au calme, ou loin des toilettes.

Le décor n'est pas inventé : il s'appuie sur une reconstitution documentée d'**El Nacional
(Barcelone)** — nef de 8 m, quinze voûtes catalanes, colonnes de fonte, verrières, trois îlots
de bar en marbre, mosaïques ivoire et verte. Les sources et les choix sont dans
[`docs/WORLD.md`](docs/WORLD.md).

| Ce qu'on peut faire   | Détail                                                                                               |
| --------------------- | ---------------------------------------------------------------------------------------------------- |
| **Explorer**          | marche à hauteur d'yeux (`ZQSD`/`WASD` + souris), balancement du pas, respiration à l'arrêt          |
| **Choisir une place** | critères : fenêtre, coin, banquette, bar, au calme, loin des WC ; les tables compatibles s'éclairent |
| **Consulter**         | clic sur une table → fiche (zone, capacité, statut) + **carte barcelonaise** de 18 plats             |
| **Réserver**          | bouton explicite dans la fiche, désactivé si la table n'est pas libre. Persisté en base de données.  |
| **Entrer en VR**      | session `immersive-vr` à la manette, avec panneau d'état lisible dans le casque                      |
| **Passer en AR**      | `immersive-ar` : le restaurant se pose en maquette sur une surface réelle                            |
| **Installer**         | PWA installable, utilisable hors-ligne, mise à jour signalée                                         |

---

## Lancer le projet

```bash
git clone https://github.com/slim40-jpg/restaurant-xr.git
cd restaurant-xr
npm install
node server.mjs   # Remplace python -m http.server pour garantir les bons MIME types
```
