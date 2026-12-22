/**
 * @file    src/world/environment.mjs
 * @brief   Décor de la nef : sols, murs traités par zone, portes et signalétique.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-11-17
 * @role    Habille la coquille sans jamais fermer le volume : les voûtes doivent rester visibles.
 */

import * as THREE from 'three/webgpu';

import { ROOM_ANCHORS, ROOM_LAYOUT } from './layout.mjs';
import { MATERIALS as LX, tiled } from './materials.mjs';
import { SERVICE_DOORS, wallSegments } from './service-doors.mjs';
import { softBox } from './shapes.mjs';

const { WIDTH, DEPTH, HEIGHT } = ROOM_LAYOUT;
const HALF_W = WIDTH / 2;
const HALF_D = DEPTH / 2;
const DOOR = ROOM_ANCHORS.entrance;
const WC = ROOM_ANCHORS.wc;
const KITCHEN = ROOM_ANCHORS.kitchen;

/** Matériaux partagés. */
const MAT = {
  plaster: LX.plasterIvory,
  wood: LX.walnut,
  woodLight: LX.oak,
  terracotta: LX.leatherOxblood,
  stone: LX.plasterClay,
  iron: LX.bronze,
  brass: LX.brass,
  enamel: LX.lacquerEmerald,
};

/**
 * Ajoute une boîte positionnée au centre.
 * @param {THREE.Group} parent Groupe porteur.
 * @param {number} w Largeur.
 * @param {number} h Hauteur.
 * @param {number} d Profondeur.
 * @param {THREE.Material} material Matériau.
 * @param {number} x Position X.
 * @param {number} y Position Y.
 * @param {number} z Position Z.
 * @returns {THREE.Mesh} Maillage ajouté.
 */
function box(parent, w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(softBox(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Sol : parquet dans la nef, cubes de bois hexagonaux à l'entrée, terre cuite en terrasse. */
function buildFloor(group) {
  const parquet = new THREE.Mesh(
    new THREE.PlaneGeometry(WIDTH, DEPTH),
    tiled(LX.floorHerringbone, WIDTH / 4.8, DEPTH / 4.8)
  );
  parquet.rotation.x = -Math.PI / 2;
  parquet.receiveShadow = true;
  group.add(parquet);

  // Entrée : grandes dalles de marbre clair, qui annoncent le lieu dès la porte.
  // Teinté et moins poli qu'un plateau : en blanc pur sous la lampe d'entrée, il saturait l'image.
  const stone = Object.assign(tiled(LX.calacatta, 3, 1.7), { roughness: 0.32 });
  stone.color.setHex(0xc4bbad);
  const entrance = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), stone);
  entrance.rotation.x = -Math.PI / 2;
  entrance.position.set(DOOR.x - 1.2, 0.012, HALF_D - 2.6);
  entrance.receiveShadow = true;
  group.add(entrance);

  // Frise de terre cuite devant la cuisine, comme un tapis de service.
  box(group, 3.2, 0.02, 1.4, MAT.terracotta, KITCHEN.x, 0.011, -HALF_D + 1.1);
}

/** Quatre traitements de mur : mosaïque ivoire/vert, carreaux cobalt, boiserie noyer, crème. */
function buildWalls(group) {
  const cream = LX.plasterIvory;

  // Mur du fond : lambris cannelé laqué émeraude, la signature colorée de la salle.
  // Tronçons coupés aux portes ; 22 cannelures pour 20,8 m gardent leur pas sur chaque tronçon.
  const panel = (x, width, y, height) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      tiled(LX.emeraldFluted, (22 * width) / (WIDTH - 1.2), 1)
    );
    mesh.position.set(x, y, -HALF_D + 0.13);
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  const openings = SERVICE_DOORS.map((d) => ({ x: d.x, width: d.width + 0.16 }));
  wallSegments(-(WIDTH - 1.2) / 2, (WIDTH - 1.2) / 2, openings).forEach(({ x, width }) =>
    panel(x, width, 2.1, 4.2)
  );
  SERVICE_DOORS.forEach(({ x, width, height }) =>
    panel(x, width + 0.16, (4.2 + height + 0.08) / 2, 4.2 - height - 0.08)
  );

  // Mur est : plaques de marbre Calacatta sur 2,6 m, poli miroir.
  const east = new THREE.Mesh(new THREE.PlaneGeometry(DEPTH - 1.5, 2.6), tiled(LX.calacatta, 4, 1));
  east.rotation.y = -Math.PI / 2;
  east.position.set(HALF_W - 0.13, 1.3, 0);
  group.add(east);
  box(group, 0.1, 4.6, DEPTH - 1.2, cream, HALF_W - 0.1, 5.0, 0);

  // Mur d'entrée : soubassement bois de part et d'autre de la baie, sinon il reste nu.
  const openLeft = DOOR.x - DOOR.width / 2;
  const openRight = DOOR.x + DOOR.width / 2;
  box(group, openLeft + HALF_W, 1.1, 0.06, MAT.wood, (-HALF_W + openLeft) / 2, 0.55, HALF_D - 0.14);
  box(group, HALF_W - openRight, 1.1, 0.06, MAT.wood, (openRight + HALF_W) / 2, 0.55, HALF_D - 0.14);
  box(group, WIDTH - 0.4, 0.08, 0.05, MAT.brass, 0, 1.14, HALF_D - 0.15);

  // Mur ouest = façade vitrée (architecture.mjs) : boiserie noyer jusqu'à l'allège seulement,
  // pour que les tables « près de la fenêtre » voient vraiment le jour (ou la nuit) dehors.
  box(group, 0.08, 0.9, DEPTH - 1.4, MAT.wood, -HALF_W + 0.14, 0.45, 0);
}

/**
 * Panneau de signalétique dessiné en canvas.
 * @param {string} text Texte à afficher.
 * @param {number} width Largeur du panneau.
 * @param {number} height Hauteur du panneau.
 * @returns {THREE.Mesh} Panneau prêt à poser.
 */
function makeSign(text, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1d3a2b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#b08d57';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
  ctx.fillStyle = '#f1e8da';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.6 })
  );
}

/** Enseignes en émail : cuisine, WC et nom du lieu au-dessus du passage. */
function buildSigns(group) {
  const kitchen = makeSign('CUISINE', 1.5, 0.55);
  kitchen.position.set(KITCHEN.x, 2.45, -HALF_D + 0.18);
  group.add(kitchen);

  const wc = makeSign('WC', 1.1, 0.5);
  wc.position.set(WC.x, 2.4, -HALF_D + 0.18);
  group.add(wc);
}

/** Plinthes et cimaises : donnent l'échelle du volume. */
function buildBaseboards(group) {
  const doorGaps = SERVICE_DOORS.map((d) => ({ x: d.x, width: d.width + 0.16 }));
  wallSegments(-HALF_W + 0.2, HALF_W - 0.2, doorGaps).forEach(({ x, width }) =>
    box(group, width, 0.18, 0.06, MAT.stone, x, 0.09, -HALF_D + 0.15)
  );
  box(group, WIDTH - 0.4, 0.1, 0.05, MAT.brass, 0, 2.42, -HALF_D + 0.16);
  box(group, 0.06, HEIGHT - 0.4, 0.14, MAT.stone, -HALF_W + 0.16, HEIGHT / 2, HALF_D - 0.15);
}

/**
 * Crée le groupe d'environnement : sols, murs traités, portes, enseignes.
 *
 * Aucun plafond n'est dessiné ici : les quinze voûtes de `architecture.mjs` doivent
 * rester visibles. C'est l'erreur commise dans la version précédente, où une dalle
 * fermait le volume et faisait lire la nef comme une salle banale.
 *
 * @returns {THREE.Group} Décor intérieur, sans mobilier ni tables.
 */
export function createEnvironment() {
  const environment = new THREE.Group();
  environment.name = 'environment';
  buildFloor(environment);
  buildWalls(environment);
  buildSigns(environment);
  buildBaseboards(environment);
  return environment;
}
