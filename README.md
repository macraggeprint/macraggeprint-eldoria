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

Jeu open world solo en un seul fichier HTML autonome : `ashfall.html` (~54 Mo — tous les modèles et textures sont embarqués, seule Three.js est chargée via CDN). **La map battlefield_1 desert fournie est le terrain de jeu** : le joueur, les ennemis et les véhicules suivent le relief via une heightmap.

- **Histoire** : 2189, la Vallée de Kestrel. Incarne Rook, dernier coursier de la Résistance : 4 missions (station relais, 3 jeux de codes, brouilleur, Titan), dialogues radio de Mara, finale.
- **PC** : ZQSD/flèches pour marcher, souris pour viser, clic gauche pour tirer, R pour recharger, E pour interagir, 1/2, F ou molette pour changer d'arme, Maj pour sprinter, Espace pour sauter, Échap pour pause.
- **Mobile** : joystick gauche, glisser à droite pour viser, boutons FEU / RECHARGE / ARME / E (action : codes, monter un Stryker).
- **Bots tanks** : le Christian II MBT fourni (USDZ converti via Blender) sert d'ennemi tank — 600 PV, poursuite, tourelle vers le joueur, obus en arc ; aussi un tank bot en mission 4.
- **Arsenal** : fusil d'assaut AR-15 et lance-grenades LG-40 (roquettes à explosion, dégâts de zone), avec le modèle fourni converti en GLB et orienté vers l’avant.
- **Véhicules** : 3 Stryker MGS conduisibles — approche et **E** pour monter, ZQSD pour conduire, **E** pour sortir (points cyan sur la minimap). **Clic gauche** : canon 105 mm avec tourelle lissée, caméra qui suit le viseur, obus explosifs, munitions et rechargement ; le véhicule suit le relief.
- **Terrain et ennemis** : la map `battlefield_1_-_desert_map.glb` est le terrain jouable (texture 8K d’origine, maillage aligné et heightmap 512×512, relief suivi par le joueur, les bots et les véhicules) ; le Tactical Soldier fourni est utilisé comme ennemi piéton aux côtés des robots Sentinelles.
- **HUD** : minimap, boussole avec distance à l'objectif, suivi des missions, sous-titres, barres de vie et munitions.
- **Menus** : menu principal (nouvelle partie / continuer avec sauvegarde locale / options / crédits), pause, écran de mort avec retry de mission, écran de fin, et un menu **COMMANDES** détaillant les contrôles à pied et du Stryker.

## Crédits

- Modèles GLB : exemples officiels three.js r128 (Soldier, Horse, Flamingo, Parrot, Stork, RobotExpressive) — [mrdoob/three.js](https://github.com/mrdoob/three.js), licence MIT.
- Modèles fournis par le propriétaire du dépôt : Grenade Launcher (FBX + textures Shumikha, converti en GLB), M1128 Stryker MGS (GLB), Christian II MBT (USDZ converti via Blender), battlefield_1 desert map (GLB) — convertis, optimisés et embarqués dans `ashfall.html`.
- Modèle FBX du héros : fourni par l'auteur du jeu.
- Moteur : [Three.js](https://threejs.org) r128, licence MIT.
