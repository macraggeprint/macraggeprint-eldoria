# BRASSFALL — Protocole Aether

FPS steampunk « hyper réaliste » jouable dans le navigateur, à la première personne, dans l'esprit Ratchet & Clank (vapeur, laiton, humour) — mais avec des vrais modèles 3D PBR et un rendu physique (ACES, bloom, ombres douces, HDRI).

![Genre](https://img.shields.io/badge/genre-FPS%20steampunk-b0672f) ![Moteur](https://img.shields.io/badge/moteur-three.js%20r187-d9a441)

## Lancer le jeu

**Option A — double-clic (aucune installation)** : ouvrir `brassfall-standalone.html`.
C'est un fichier unique (~13 Mo) contenant le code et tous les assets (modèles 3D, HDRI,
textures) embarqués en base64 — il fonctionne depuis `file://`, hors ligne, partout.

**Option B — serveur local** (utile en développement) :

```bash
cd brassfall   # ou le dossier du jeu
python3 -m http.server 8123
# puis ouvrir http://localhost:8123
```

ou `npx serve .`

> Ouvrir directement `index.html` en double-clic ne fonctionne pas : les navigateurs bloquent
> les modules ES et le chargement d'assets en `file://`. Le message d'erreur de l'écran de
> chargement l'indique le cas échéant.

## Régénérer le fichier autonome

```bash
npm i          # installe three.js + esbuild (développement)
node build-standalone.mjs   # produit brassfall-standalone.html
```

## Le pitch

An 1887. La Reine a nationalisé la gravité. Les automates de la Compagnie Aether ont désobéi.
Vous êtes le dernier garde de la place — avec **Cliquot**, un robot jaune d'occasion à antennes qui
commente tout, comme lui : « J'ai calculé nos chances de survie : 12 %. J'arrondis à 100 par politesse. »

- **Cinématique d'introduction** mise en scène (grue, travelling, orbite, gros plans) avec
  sous-titres, boîtes noires cinéma et rafales de vapeur. Passable avec `E`.
- **Cliquot** (robot jaune à antennes) vous suit en combat, regarde la menace la plus proche,
  fait la roue, s'incline, et lâche des vannes — appuyez sur `F` à côté de lui pour une
  consultation gratuite (il vous ressoude au passage).
- **Salves d'automates volants** qui strafent, tirent des rivets chauffés au rouge et explosent
  en engrenages avec physique.
- **Pistolet steampunk** : recul, oscillation, visée (clic droit), recharge avec jet de vapeur,
  éclat de bouche, fumée, étincelles d'impact.

## Contrôles

| Touche | Action |
|---|---|
| `Z Q S D` / `W A S D` | se déplacer |
| `Maj` | sprint |
| `Espace` | sauter |
| `Souris` | viser |
| `Clic gauche` | tirer |
| `Clic droit` | viser (lunette) |
| `R` | recharger |
| `F` | parler à Cliquot (conseil + réparation) |
| `E` | passer la cinématique |
| `M` | couper le son |

## Technique

- **three.js r187** (vendored, aucun CDN requis), rendu ACES filmique, ombres PCF douces,
  bloom, vignettage + grain + aberration chromatique (post-processing custom).
- **HDRI ciel de coucher de soleil industriel** (Poly Haven, CC0) pour l'éclairage image-based.
- **Textures PBR** (albédo/normal/roughness) pavés, briques, tôle rouillée (Poly Haven, CC0).
- Sons 100 % procéduraux WebAudio (détonation, vapeur, cliquetis d'engrenages, bips de Cliquot,
  ambiance de chaudière) — aucun fichier audio.
- Monde procédural : place pavée, bâtiments briques/toitures zinc, conduites, lampadaires,
  engrenages géants rotatifs, conduite d'Aether centrale avec orbite pulsante.

## Structure

```
index.html          page + HUD + menus (DOM/CSS)
src/main.js         orchestration, boucle de jeu, salves, états
src/world.js        construction du monde (matériaux, bâtiments, engrenages)
src/player.js       contrôles FPS + physique + head-bob
src/weapon.js       pistolet viewmodel (recul, visée, recharge, rayon d'impact)
src/robot.js        Cliquot : suivi, animation procédurale, répliques
src/enemies.js      automates, projectiles, débris d'engrenages
src/cinematic.js    moteur de cinématique + intro + cinématique de milieu de partie
src/postfx.js       bloom + étalonnage (grain/vignette/aberration)
src/fx.js           particules (vapeur, étincelles, fumée)
src/audio.js        synthèse sonore temps réel
vendor/three/       three.js + addons (local)
assets/             GLB optimisés + HDRI + textures
```

## Crédits

- Modèle « Steampunk Pistol 3d, Retro sci fi gun » — **PixelLabs**, Pixabay (Licence Pixabay).
- Modèle « Glb, Robot, Cute robot » (robot jaune à antennes) — **PixelLabs**, Pixabay (Licence Pixabay).
- Ciel `industrial_sunset_puresky` et textures `cobblestone_floor_03`, `brick_wall_02`, `rusty_metal_02` — **Poly Haven** (CC0).
- Moteur : [three.js](https://threejs.org) (MIT). Sons : synthèse WebAudio originale.
