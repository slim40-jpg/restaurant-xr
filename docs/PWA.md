# PWA — installation, hors-ligne et vérification

L'application est une **Progressive Web App** : elle s'installe depuis le navigateur, se lance
en plein écran comme une application native et continue de fonctionner sans réseau après la
première visite.

## 1. Ce qui rend l'application installable

Les critères réellement vérifiés par les navigateurs :

| Critère | Implémentation |
| --- | --- |
| Contexte sécurisé | HTTPS ou `localhost` (`npm run dev`) |
| Manifeste lié au document | `<link rel="manifest" href="./manifest.webmanifest" />` dans `index.html` |
| Nom | `name` et `short_name` renseignés |
| Point d'entrée et périmètre | `start_url: "./"` et `scope: "./"` — relatifs, donc valides en sous-chemin |
| Mode d'affichage | `display: "standalone"`, avec `display_override` |
| Icônes | 192×192, 512×512 et 512×512 `maskable` dans `icons/` |
| Service worker | `sw.js` enregistré par `src/core/pwa.mjs` avec au moins un gestionnaire `fetch` |
| Couleurs | `background_color` et `theme_color` = `#0d0d16` |

> Le service worker et le manifeste ne prennent effet que si `src/core/pwa.mjs` est appelé au
> démarrage (`registerServiceWorker()`) et si le manifeste est bien lié dans `index.html`.
> Ces deux branchements sont hors du périmètre de ce module et doivent être vérifiés à
> l'intégration.

## 2. Installer l'application

### Desktop — Chrome / Edge

1. Servir l’application en local : `npm run dev`, puis ouvrir
   `http://localhost:8000/`.
2. Attendre le chargement complet (le service worker s'installe après l'événement `load`).
3. Cliquer sur l'icône d'installation dans la barre d'adresse, ou ouvrir le menu
   **⋮ → Installer Restaurant XR** / **Applications → Installer ce site**.
4. L'application s'ouvre dans sa propre fenêtre, sans barre d'adresse.

### Android — Chrome

1. Ouvrir l'URL HTTPS de l'application.
2. Menu **⋮ → Ajouter à l'écran d'accueil** (ou la bannière d'installation si elle apparaît).
3. Confirmer : l'icône maskable est utilisée pour le lanceur.

### Casque Meta Quest — navigateur Meta Quest

1. Ouvrir l'URL HTTPS dans le navigateur du casque.
2. Menu du navigateur → **Installer** / **Ajouter à l'accueil**.
3. Lancer l'application depuis la bibliothèque du casque, puis entrer en session immersive
   avec le bouton **VR** de l'application.

## 3. Vérifier le fonctionnement hors-ligne

1. Charger l'application une première fois **avec réseau** et attendre la fin de
   l'installation du service worker (onglet **Application → Service workers** : état
   *activated*).
2. Naviguer dans la salle et réserver une table une fois, pour confirmer que tout fonctionne
   en ligne.
3. Passer hors-ligne : cocher **Offline** dans l'onglet **Network** des DevTools, ou couper
   le Wi-Fi de l'appareil.
4. Recharger la page (F5 / tirer pour rafraîchir).
   - Attendu : l'application se charge normalement depuis le cache (coque, modules locaux et
     modules Three.js épinglés).
   - Si la coque n'est pas en cache : la page `offline.html` s'affiche avec le bouton
     **Réessayer**.
5. Vérifier que la réservation et le choix de table restent utilisables hors-ligne.
6. Revenir en ligne et recharger : la version réseau reprend la main.

## 4. Auditer l'installation

- **Lighthouse** (DevTools → Lighthouse) : cocher *Progressive Web App* / *Installability*,
  générer le rapport et vérifier l'absence d'erreur bloquante.
- **Application → Manifest** : le manifeste doit être lu sans erreur, avec les trois icônes
  et `display: standalone`.
- **Application → Service workers** : le worker `sw.js` doit être *activated and is running*,
  avec la case *Update on reload* pour les tests.
- **Application → Cache Storage** : le cache `restaurant-xr-<empreinte>` doit contenir une
  centaine d'entrées : tous les fichiers de `precache-manifest.js` et les modules Three.js du CDN.

## 5. Ce qui n'est pas garanti

- **Première visite hors-ligne** : impossible. Le service worker ne peut se installer et
  pré-cacher les fichiers qu'après un premier chargement en ligne.
- **Modules CDN si le réseau les bloque dès l'installation** : le pré-cache utilise
  `Promise.allSettled`, donc un module CDN inaccessible n'empêche pas l'installation, mais
  l'application ne pourra pas démarrer hors-ligne tant que ces modules n'auront pas été mis en
  cache lors d'une visite en ligne ultérieure.
- **Fichiers absents au moment de l'installation** : ils sont simplement ignorés (même
  mécanisme `allSettled`) et ne seront mis en cache qu'à leur première requête réussie.

## 6. Mettre à jour l'application

La liste des fichiers pré-cachés n'est **jamais écrite à la main**. L'ancienne liste de `sw.js`
avait divergé : elle contenait des modules supprimés, et une cinquantaine de nouveaux modules en
étaient absents.

1. Modifier les fichiers de l'application.
2. `npm run build:precache` : ce script régénère `precache-manifest.js`, qui contient la liste de
   `index.html`, `offline.html`, du manifeste, de `src/**/*.mjs`, `styles/` et `icons/`, ainsi
   qu'une **empreinte SHA-256 du contenu**.
3. Commiter `precache-manifest.js`. Le nom de cache est `restaurant-xr-<empreinte>`. Comme le
   worker importe ce fichier par `importScripts`, toute modification déclenche l'installation d'un
   nouveau worker et la purge des anciens caches à l'activation.
4. Oublier l'étape 2 est impossible en pratique : `npm run check:precache` (dans `verify` et en CI)
   échoue si le fichier est périmé.
5. Au rechargement, la bannière « Une nouvelle version est disponible — Recharger » apparaît si un
   contrôleur existait déjà (jamais à la première visite).

Ce comportement est vérifié par [`tests/e2e/pwa.spec.mjs`](../tests/e2e/pwa.spec.mjs). Le test
attend le pré-cache, coupe le réseau, recharge, puis vérifie que la scène démarre.

> Les modules Three.js restent épinglés à `0.187.0` (`THREE_VERSION` dans `sw.js`). Pour monter de
> version, il faut changer l'import map de `index.html`, `THREE_VERSION`, et la liste des addons
> CDN de `sw.js` si de nouveaux addons sont importés.
