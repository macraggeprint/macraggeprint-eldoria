# Les Cendres d'Eldoria

Action-RPG 3D en un seul fichier HTML (Three.js r128). Ouvrez `les-cendres-deldoria.html` dans un navigateur (connexion Internet requise pour les bibliothèques et modèles CDN).

## Jouer

- **En local** : téléchargez le fichier (`raw` → clic droit → *Enregistrer sous*) puis double-cliquez dessus.
- **En ligne** : activez GitHub Pages (*Settings → Pages → Branch: main*), puis ouvrez `https://macraggeprint.github.io/macraggeprint-eldoria/les-cendres-deldoria.html`.

## Commandes

- **PC** : ZQSD/flèches pour marcher, clic gauche ou Espace pour frapper, Maj pour esquiver, E ou F pour la braise, clic droit glissé + molette pour la caméra.
- **Mobile** : joystick, boutons (frapper / esquive / braise), glisser pour tourner.

## Le monde

- Village de départ remparté (puits, tours, étendards), routes tracées vers le lac et son embarcadère, la grande forêt de Sylvaria, le cercle de pierres, les ruines d'Aldran, le cimetière de Brumeval et le trône de Vorgath.
- Créatures : modèles GLB animés (three.js examples) avec repli procédural automatique si le CDN est indisponible.
- Vorgath, Seigneur-Dragon : 3 phases — corps à corps et ondes de choc, charge enflammée et souffle continu, puis pluie de météores.

## ASHFALL — Dernière Liaison

Jeu FPS solo en un seul fichier HTML autonome : `ashfall.html` (~28 Mo — modèles et textures embarqués, seule Three.js est chargée via CDN). **La nouvelle map `abandoned_city_street_for_games.glb` remplace l’ancien désert.**

- **Histoire** : 2189, la Vallée de Kestrel. Incarne Rook, dernier coursier de la Résistance : 4 missions, dialogues radio de Mara et finale.
- **PC** : ZQSD/flèches pour marcher, souris pour viser, clic gauche pour tirer, R pour recharger, E pour interagir, 1/2, F ou molette pour changer d’arme, Maj pour sprinter, Espace pour sauter, Échap pour pause.
- **Mobile** : joystick gauche, glisser à droite pour viser, boutons FEU / RECHARGE / ARME / E.
- **Vue animée** : le modèle Fennec fourni est utilisé comme viewmodel à la première personne, avec 13 animations (`draw_first`, `fire`, `reload`, `inspect`, `semi_on`, etc.).
- **Ennemis** : les soldats et robots conservent leurs animations ; le modèle `gun.glb` fourni est attaché à chaque ennemi et orienté dans sa direction de tir.
- **Arsenal** : fusil animé et lance-grenades avec roquettes explosives.
- **HUD** : minimap, boussole, suivi des missions, sous-titres, barres de vie et munitions.
- **Menus** : menu principal, pause, options, commandes, crédits, écran de mort avec retry et écran de fin.

## Crédits

- Modèles GLB : exemples officiels three.js r128 (Soldier, Horse, Flamingo, Parrot, Stork, RobotExpressive) — [mrdoob/three.js](https://github.com/mrdoob/three.js), licence MIT.
- Modèles fournis par le propriétaire du dépôt : `abandoned_city_street_for_games.glb`, `gun.glb` et `mw_2019_fennec_vipers_gmod_mw_base.glb` — textures optimisées et assets embarqués dans `ashfall.html`.
- Modèle FBX du héros : fourni par l'auteur du jeu.
- Moteur : [Three.js](https://threejs.org) r128, licence MIT.
