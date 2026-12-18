# Commandes — visite à pied

Hors casque, il n'y a qu'un mode : la **visite à pied**. La caméra est à hauteur d'œil (1,65 m) et se
déplace comme les yeux du client. On apparaît sur le trottoir, face à la porte d'entrée. L'ancien mode
« orbite » (vue maquette tournant autour de la salle) a été retiré : un client ne voit jamais son
restaurant d'en haut.

## Tableau des commandes

| Action | Souris / doigt | AZERTY | QWERTY | Autre |
| --- | --- | --- | --- | --- |
| Regarder autour de soi | glisser | — | — | — |
| Avancer | — | `Z` | `W` | `↑` |
| Reculer | — | `S` | `S` | `↓` |
| Aller à gauche / à droite | — | `Q` / `D` | `A` / `D` | `←` / `→` |
| Presser le pas | — | `Maj` | `Shift` | — |
| Aller quelque part | clic au sol | — | — | — |
| Découvrir une table | clic sur la table | — | — | — |
| Ouvrir / fermer une porte | clic sur le vantail | — | — | ou s'en approcher |
| Micro-mouvements on/off | — | `M` | `M` | — |

- **Glisser** « attrape » la vue (comme une visite virtuelle) : aucun pointer lock, le curseur reste libre
  pour cliquer. Un geste de plus de 6 px ou de plus de 400 ms est un glisser, jamais un clic.
- **Clic au sol** : le visiteur marche jusqu'au point, le regard suit doucement la direction de marche.
  Le clavier reprend la main à tout moment ; un obstacle arrête la marche automatique.
- Les touches sont reconnues par le caractère produit : `z` en AZERTY et `w` en QWERTY marchent tous deux.
  La frappe dans un champ de saisie est ignorée.

## Essai de place

| Action | Commande |
| --- | --- |
| S'asseoir | fiche d'une table → « 🪑 M'asseoir pour voir la vue » |
| Regarder autour de soi | glisser |
| Changer de chaise | `◀` `▶` (boutons ou flèches) |
| Réserver | « Réserver cette table » dans la fiche « Vous êtes assis » |
| Se lever | « Me lever » ou `Échap` : retour là où l'on se tenait |

La caméra rejoint la chaise libre la plus tournée vers la salle en 1,5 s, puis s'assoit (yeux à 1,18 m).
Le jeton de statut de la table est masqué pendant l'essai, ainsi que les panneaux latéraux.

## Collisions

Murs, colonnes, comptoirs, îlots de bar, bar à huîtres, vitrines, plantes et **tables avec leurs
chaises** sont des volumes bloquants (`WALK_COLLIDERS` + `walkObstacleColliders()`, déduits du même plan
que la navigation du personnel). On glisse le long d'un obstacle au lieu de s'y arrêter net. Hors des
surfaces praticables, `surfaceHeightAt` renvoie `null` et le pas est annulé.

## Portes

| Porte | S'ouvre quand… | Comportement | Son |
| --- | --- | --- | --- |
| Entrée (double vantail vitré) | le client est à moins de 2,2 m, un passant à moins de 1,15 m, ou clic | vers la rue, amortie | clochette |
| Cuisine (va-et-vient à hublot) | client à 1,7 m, serveur à 0,95 m, un commis toutes les 16–30 s, ou clic | rebondit deux ou trois fois en se refermant | souffle d'air |
| Toilettes | client à 1,5 m, un client toutes les 45–80 s, ou clic | amortie | grincement, puis pêne |

La lampe de la pièce arrière s'allume à proportion de l'ouverture, et les sons de la cuisine passent
d'étouffés (passe-bas 550 Hz) à clairs.

## Limites connues

- Pas de saut ni d'accroupissement : la hauteur suit le sol.
- La marche automatique va en ligne droite ; elle s'arrête devant un obstacle au lieu de le contourner.
- En VR et en AR, la visite à pied est suspendue : le casque pilote la caméra, la téléportation prend
  le relais.

---

## Ressenti — la caméra est portée par un corps

Le regard n'est pas une caméra sur rail : cinq micro-mouvements sont appliqués **par-dessus**
la trajectoire du marcheur. Ils ne modifient jamais la position de collision.

| Effet | Réglage | Déclencheur |
| --- | --- | --- |
| Balancement du pas | 3,2 cm d'amplitude, 1,75 Hz (×1,55 en course) | indexé sur la **distance parcourue** |
| Respiration | 7 mm, 0,22 Hz | uniquement à l'arrêt (< 0,15 m/s) |
| Roulis | 0,9° max | vitesse angulaire du regard |
| Inclinaison | 0,7° max | accélération / freinage |

- **Bascule** : touche `M` (ignorée dans un champ de saisie).
- **Accessibilité** : si le système demande `prefers-reduced-motion: reduce`, les offsets sont nuls par
  défaut.
- **Pourquoi la distance et non le temps** : bloqué contre un mur, le marcheur ne balance plus.
