# Eldoria — Jeux 3D

Deux jeux en fichiers HTML uniques (Three.js).

## Les Cendres d'Eldoria

Action-RPG 3D en un seul fichier HTML (Three.js r128). Ouvrez `les-cendres-deldoria.html` dans un navigateur (connexion Internet requise pour les bibliothèques et modèles CDN).

## La Ruée aux Canards d'Eldoria

Jeu 3D **multijoueur en ligne** (2 à 8 joueurs) en un seul fichier HTML : `la-ruee-aux-canards.html`. Chacun incarne un renard ou un soldat animé sur une arène flottante et ramasse un maximum de canards en 2 minutes — les canards en or valent 3 points, et on peut tomber dans le vide.

- **En ligne** : `https://macraggeprint.github.io/macraggeprint-eldoria/la-ruee-aux-canards.html`
- **En local** : téléchargez le fichier et ouvrez-le (connexion Internet requise).
- **Multijoueur** : pair-à-pair via WebRTC (PeerJS). Un joueur crée une partie et partage le code à 5 caractères ; les autres le saisissent pour rejoindre. L'hôte arbitre la partie (scores, canards, chrono).
- **Commandes** : ZQSD/flèches pour courir, Maj pour marcher, Espace pour sauter, glisser + molette pour la caméra. Mobile : joystick tactile, bouton SAUT, glisser à droite pour tourner.
- Tous les objets 3D du jeu sont des modèles chargés en ligne : Fox, Duck, Box, DamagedHelmet (Khronos glTF samples) et Soldier (three.js examples).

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
