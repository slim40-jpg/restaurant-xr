# Journal des prompts — 22 décembre 2026 (plan de salle)

| Champ | Valeur |
| --- | --- |
| Projet | Restaurant XR |
| Auteur des prompts | Wassim Hajji |
| Outil / modèle | Claude Code (extension VS Code), **Claude Opus 5.5**, mode agent |
| Règle appliquée | [`CONTRIBUTING.md`](../../CONTRIBUTING.md) §8 |

Les prompts sont recopiés **tels qu'envoyés**, fautes de frappe comprises. Aucun secret ni aucune donnée
personnelle ne figure ci-dessous. Les `push` sont faits à la main par l'auteur, pas par l'agent.

---

## Prompt 1 — prochaines étapes

> ok what are the next step still needs to work on ?

## Prompt 2 — lancer la correction du plan de salle (PROGRESS 2.1)

> ok start the work and make sure always to raise the bar and create something unforgettable for th eteacher

### Diagnostic

- Rendu de la salle vue de dessus (caméra orthographique) et relevé des boîtes englobantes de tous les
  maillages : les angles courbes sont des quarts de cercle de **2,2 m centrés sur l'angle**, alors que les
  collisions n'en bloquaient qu'un carré de 1,5 m.
- Conséquences mesurées : T05, T06 et T08 (chaises et convives) dans les parois courbes ; les huit plantes
  d'angle derrière les murs (et en double) ; la cave à vin enfouie aux trois cinquièmes ; la vitrine de
  maturation traversant le mur est de 0,6 m ; la banquette entrant dans la paroi courbe et devant la porte
  de la cuisine ; T09–T11 avec des chaises sur la banquette ; T15–T16 mêlées aux tabourets du bar ; une
  plante dans le pupitre d'accueil ; appliques et ardoises noyées ; câbles des suspensions du fond
  arrêtés à 2,95 m (reste de l'ancienne mezzanine).

### Correction

- **Une source unique** : [`src/world/floor-plan.mjs`](../../src/world/floor-plan.mjs) décrit le mobilier
  fixe (banquette, îlots, vitrine, cave, plantes, tabourets, dégagements des portes). Décor, collisions
  du mode marche, navigation de la foule et contrôle de plan la lisent.
- **Places calculées une fois** : [`src/world/seat-layout.mjs`](../../src/world/seat-layout.mjs) donne
  les places de chaque table (géométrie pure) ; les tables poussées contre la banquette y installent
  leurs convives du fond, comme dans une vraie brasserie.
- **Nouveau plan** : rang de la verrière au pas régulier de 2,05 m, cinq tables de banquette, T08 dans
  la niche courbe près des toilettes, T15–T16 dégagées du comptoir, cave à vin sur le mur d'entrée
  (coin tapas avec le jambon et le bar à huîtres), vitrine adossée au mur est, plantes devant les
  parois courbes.
- **Contrôles** : `scripts/check-layout.mjs` (chaque chaise contre murs, parois courbes, colonnes,
  mobilier fixe, portes et tables voisines ; échoue sur l'ancien plan) et
  `tests/e2e/layout.spec.mjs` (maillages réels de la scène ; échoue sur l'ancienne scène).

### Correction annexe

- Le parcours e2e « salle vivante » échouait selon l'heure de lancement (16 convives entre deux
  services, 20 attendus), y compris sur l'ancien code : il s'ouvre désormais sur un samedi soir fixe.

## Prompt 3 — son plus clair, meilleure musique, options

> ok first the sound it is not clear try to minimise the bruit and but a better music . also the optional things do them .

Choix proposé puis retenu par l'auteur : **guitare espagnole** générée en direct (plutôt qu'un fichier
sous licence libre ou le jazz existant retravaillé).

### Diagnostic (mesuré, pas estimé)

Sonde Playwright sur la sortie de l'écouteur (RMS, crête, énergie par bande), assis à T13, samedi
20 h 30. Avant : −31,4 dBFS, **66 % de l'énergie sous 250 Hz**, 0,6 % entre 1 et 3 kHz — un
grondement où la musique disparaît. En isolant chaque groupe de sources : la **boucle de rue**
(bruit filtré à 180 Hz, constant) arrivait à −30,9 dB au milieu de la salle, porte fermée, soit
10 dB au-dessus de tout le reste. Le brouhaha était un bruit blanc filtré (perçu comme un souffle),
les tintements repliaient des partiels au-delà de Nyquist, l'écho de la musique (110 ms, réinjection
0,28) sonnait métallique.

### Correction

- **Voix** : [`src/audio/voices.mjs`](../../src/audio/voices.mjs) synthétise un vrai murmure (source
  glottique, formants de voyelles, syllabes, intonation, un convive parle à la fois).
- **Rue** : grondement réduit et coupé sous 90 Hz, niveau abaissé ; ce sont les voitures qui disent
  « rue ». Cuisine et WC un peu plus bas, casseroles moins fréquentes.
- **Tablées** : distance de référence 2,4 m (une table voisine ne couvre plus la musique), fond de
  salle diffus et sans grave ; limiteur en sortie (aucune saturation possible).
- **Musique** : [`guitar.mjs`](../../src/audio/guitar.mjs) (cordes Karplus-Strong étendu, justes à
  0,01 %), [`score.mjs`](../../src/audio/score.mjs) (16 mesures en la mineur, cadence andalouse,
  arpèges 3-3-2, rasgueado, mélodie nouvelle à chaque tour), [`music.mjs`](../../src/audio/music.mjs)
  (ordonnanceur à anticipation, réverbération à convolution).

| Place (sa table libre) | Salle seule | Musique | Écart | Crête | < 250 Hz | 1–3 kHz |
| --- | --- | --- | --- | --- | --- | --- |
| T13 — avant | −30,4 dB | — | musique noyée | −14,2 dB | 66 % | 0,6 % |
| T13 (centre) — après | −36,9 dB | −27,1 dB | **+9,8 dB** | −8,4 dB | 10 % | 33 % |
| T05 (verrière) | −36,4 dB | −27,0 dB | +9,4 dB | −8,2 dB | 11 % | 33 % |
| T10 (banquette) | −32,9 dB | −27,1 dB | +5,8 dB | −7,6 dB | 12 % | 28 % |
| T11 (porte cuisine) | −33,1 dB | −27,0 dB | +6,1 dB | −8,1 dB | 14 % | 29 % |

Le niveau de la salle varie de ±3 dB d'une mesure à l'autre (casseroles, portes, convives qui
arrivent) : [`tests/e2e/audio-mix.spec.mjs`](../../tests/e2e/audio-mix.spec.mjs) exige donc +4 dB
au centre et un écart positif à la place la plus exposée, sur 12 s de mesure.
Aucun échantillon saturé à aucune place ; le limiteur ne travaille pas en régime normal.

### Options demandées

- **Filtre « À l'étage » retiré** : la mezzanine n'existe plus ; `check:layout` refuse désormais une
  zone proposée sans aucune table.
- **Plan de salle vu du dessus** ([`src/app/plan-view.mjs`](../../src/app/plan-view.mjs),
  [`src/ui/plan-overlay.mjs`](../../src/ui/plan-overlay.mjs)) : la caméra principale monte à la verticale
  (champ de 14°, presque orthographique), brouillard levé et tout ce qui commence au-dessus de 2,3 m
  masqué ; une étiquette par table, à la couleur de son statut ; légende, créneau, retour exact à la vue
  d'avant. Le test e2e a révélé un vrai défaut de mise en page : à 1280 px, le bouton passait sous le
  bouton « AR » de three.js. Il est désormais posé au-dessus de la barre d'ambiance.

---

## Séance du soir — refonte visuelle en quatre jalons

### Prompts

> ok before we start looking to other backend part i think we can make the design even better and better , so use your skills and if you need anoher skills for the 3d you can install it and use it for this work , try to make it more annd mroe realistic and have a value and make sure to develope mroe the user experience , also you can add new details in the decore and the way you prensete the restaurent , because as i see i think it still miss somethign to compelte the experience .

> ok do the milestone all at ones and when you finish i will do all the test .

### Décisions

- Aucune dépendance ajoutée, aucun modèle externe : la référence est three r187 installé.
- Pas de personnages « réalistes » (licences, poids du cache hors-ligne).
- Quatre jalons, un commit chacun : lumière et rendu ; la vue sur la ville ; les tables dressées ;
  l'arrivée (entrée cinématique, visite guidée, écran épuré).

### Mesures et vérifications

| Vue (même place) | Dîner : moyenne / 10ᵉ centile | Déjeuner : moyenne / 10ᵉ centile |
| --- | --- | --- |
| Salle — avant | 112 / 32 | 153 / 55 |
| Salle — après | 78 / 20 | 137 / 47 |
| Tablée — avant | 82 / 33 | 117 / 59 |
| Tablée — après | 55 / 11 | 103 / 37 |

- Images par seconde (Intel Iris Xe, salle, soir) : 20 avant, 28 à 38 après ; 306 petits objets ne
  projettent plus d'ombre, la vaisselle instanciée tient en 13 maillages.
- Défauts trouvés par les tests et corrigés : assiettes invisibles (profil de révolution tourné vers le
  bas), plats 3 cm au-dessus du plateau, enseigne en conflit de profondeur avec le bandeau, un réverbère
  sur la chaussée, la pose finale de la visite dans un îlot de bar (T01), un trajet sous la lampe de T12.
- Trajets de caméra échantillonnés tous les 5 cm de temps contre murs, haies, colonnes et suspensions
  ([`tests/unit/showcase.test.mjs`](../../tests/unit/showcase.test.mjs)).

## Musique selon l'heure (soir)

Demande : « au déjeuner une musique calme, le soir quelque chose comme du jazz ».

- Midi : guitare en ré majeur, 72 BPM, arpèges en picking, sans percussion.
- Soir : trio de jazz en fa, 116 BPM, swing 2:1 :
  - piano électrique FM, accords sans fondamentale ;
  - walking bass avec approche chromatique ;
  - ride et balais ;
  - vibraphone après 4 mesures.
- Le style suit l'uniforme `night` de l'éclairage du créneau.

Mesures à la sortie ([`tests/e2e/audio-mix.spec.mjs`](../../tests/e2e/audio-mix.spec.mjs)) :

| Place | Écart musique / salle | Crête | Grave < 250 Hz | Présence 1–3 kHz |
| --- | --- | --- | --- | --- |
| T13, 20:30 | +10,2 dB | −11,2 dB | 14,9 % | 18,2 % |
| T11, 20:30 | +6,3 dB | −10,1 dB | 17,5 % | 16,1 % |
| T13, 12:30 | +5,1 dB | −10,4 dB | 13,2 % | 29,5 % |

Le premier mixage du jazz sortait à +18 dB avec 54 % de grave et 1,5 % de présence. Corrections :

- niveau du soir réduit ;
- vibraphone plus brillant ;
- balais dès la première mesure ;
- vibraphone dès la cinquième mesure, pour que les 12 s mesurées tombent dans le morceau et non dans
  l'introduction.
