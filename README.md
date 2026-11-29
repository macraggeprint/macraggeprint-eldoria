# Eldoria — Jeux 3D

Jeux en fichiers HTML uniques (Three.js).

## Les Cendres d'Eldoria

Action-RPG 3D en un seul fichier HTML (Three.js r128). Ouvrez `les-cendres-deldoria.html` dans un navigateur (connexion Internet requise pour les bibliothèques et modèles CDN).

## La Ruée aux Canards d'Eldoria

Jeu 3D **multijoueur en ligne** (2 à 8 joueurs) en un seul fichier HTML : `la-ruee-aux-canards.html`. Chacun incarne un renard ou un soldat animé sur une arène flottante et ramasse un maximum de canards en 2 minutes — les canards en or valent 3 points, et on peut tomber dans le vide.

- **En ligne** : `https://macraggeprint.github.io/macraggeprint-eldoria/la-ruee-aux-canards.html`
- **En local** : téléchargez le fichier et ouvrez-le (connexion Internet requise).
- **Multijoueur** : pair-à-pair via WebRTC (PeerJS). Un joueur crée une partie et partage le code à 5 caractères ; les autres le saisissent pour rejoindre. L'hôte arbitre la partie (scores, canards, chrono).
- **Commandes** : ZQSD/flèches pour courir, Maj pour marcher, Espace pour sauter, glisser + molette pour la caméra. Mobile : joystick tactile, bouton SAUT, glisser à droite pour tourner.
- Tous les objets 3D du jeu sont des modèles chargés en ligne : Fox, Duck, Box, DamagedHelmet (Khronos glTF samples) et Soldier (three.js examples).

## Eldoria Strike — Arena Royale

FPS d'arène **multijoueur en ligne** (2 à 8 joueurs) en un seul fichier HTML : `eldoria-strike.html`. Arène de 64×64 m, match de 3 minutes, éliminations, réapparition et régénération — le dernier à avoir le plus d'éliminations gagne le podium.

- **5 armes** avec projectiles visibles et recul : pistolet, revolver, fusil d'assaut (auto), sniper (90 dégâts) et blaster (auto, cyan Eldoria). Canon toujours orienté vers l'avant du personnage.
- **3 personnages naturels** (Soldat avec poses de tir dédiées, Explorateur, Exploratrice) animés Idle/Marche/Course/Saut/Mort, arme attachée à la main droite (os de poing/doigts).
- **Arène close** style avant-poste spatial pré-construite : plateformes modulaires, murs d'enceinte, conteneurs, caisses, casiers, tourelle et antenne — colorées avec les **vraies palettes Kenney** (embarquées dans le fichier), ville commerciale en silhouette dans la brume.
- **Corps aligné sur la visée** pendant le tir et la visée ; caméra libre verticalement (regard vers le ciel inclus).
- **Pads d'armes** flottants (5 sur la carte, réapparition 8 s).
- **En ligne** : pair-à-pair via WebRTC (PeerJS), hôte arbitre (dégâts, éliminations, pads, chrono). Un joueur crée la partie et partage le code à 5 caractères.
- **Commandes** : ZQSD/WASD/flèches, Maj sprint, Espace saut, clic gauche tir (maintien pour les armes auto), clic droit ou R pour viser (zoom), souris pour la caméra (glisser ou verrouillage du pointeur), molette distance. Mobile : joystick + boutons TIR / VISÉE / SAUT.
- **En local** : téléchargez le fichier et ouvrez-le (connexion Internet requise).
- Tous les objets 3D sont des modèles chargés en ligne : personnages toon Quaternius et armes/décor Kenney de la bibliothèque CC0 [shooter-asset-library](https://github.com/Touhid-HZ/shooter-asset-library) (palettes de couleurs Kenney CC0 incluses en base64).

## Commandes

- **PC** : ZQSD/flèches pour marcher, clic gauche ou Espace pour frapper, Maj pour esquiver, E ou F pour la braise, clic droit glissé + molette pour la caméra.
- **Mobile** : joystick, boutons (frapper / esquive / braise), glisser pour tourner.

## Le monde

- Village de départ remparté (puits, tours, étendards), routes tracées vers le lac et son embarcadère, la grande forêt de Sylvaria, le cercle de pierres, les ruines d'Aldran, le cimetière de Brumeval et le trône de Vorgath.
- Créatures : modèles GLB animés (three.js examples) avec repli procédural automatique si le CDN est indisponible.
- Vorgath, Seigneur-Dragon : 3 phases — corps à corps et ondes de choc, charge enflammée et souffle continu, puis pluie de météores.

## Crédits

- Modèles GLB : exemples officiels three.js r128 (Soldier, Horse, Flamingo, Parrot, Stork) — [mrdoob/three.js](https://github.com/mrdoob/three.js), licence MIT.
- Modèles GLB : [Khronos glTF Sample Models](https://github.com/KhronosGroup/glTF-Sample-Models) (Fox, Duck, Box, DamagedHelmet), licences variées.
- Modèle FBX du héros : fourni par l'auteur du jeu.
- Moteur : [Three.js](https://threejs.org) r128, licence MIT. Réseau : [PeerJS](https://peerjs.com), licence MIT.
- Armes, personnages et décor d'Eldoria Strike : [Touhid-HZ/shooter-asset-library](https://github.com/Touhid-HZ/shooter-asset-library) (modèles Quaternius et Kenney, CC0).
