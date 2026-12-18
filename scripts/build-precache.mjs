/**
 * @file    scripts/build-precache.mjs
 * @brief   Génère precache-manifest.js : la liste exacte des fichiers de l'application et son empreinte.
 * @author  Hazem Bellili — Intégration assets / UI / PWA
 * @date    2026-12-18
 * @role    Plus de liste écrite à la main dans sw.js (elle avait divergé : modules supprimés encore
 *          pré-cachés, nouveaux modules absents). L'empreinte du contenu sert de nom de cache :
 *          toute modification publie automatiquement une nouvelle version du service worker.
 *          `--check` échoue (CI) si le fichier commité n'est pas à jour.
 */

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = 'precache-manifest.js';
const SHELL = ['index.html', 'offline.html', 'manifest.webmanifest'];
const FOLDERS = [
  { dir: 'src', pattern: /\.mjs$/ },
  { dir: 'styles', pattern: /\.css$/ },
  { dir: 'icons', pattern: /\.png$/ },
];

/**
 * Liste récursive des fichiers d'un dossier.
 * @param {string} dir Dossier relatif à la racine.
 * @returns {string[]} Chemins relatifs, séparateur `/`.
 */
function walk(dir) {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = join(dir, name);
    return statSync(join(ROOT, path)).isDirectory() ? walk(path) : [path.split(sep).join('/')];
  });
}

/**
 * Fichiers pré-cachés, triés pour une sortie stable.
 * @returns {string[]} Chemins relatifs à la racine.
 */
export function collectFiles() {
  const files = FOLDERS.flatMap(({ dir, pattern }) => walk(dir).filter((file) => pattern.test(file)));
  return [...SHELL, ...files.sort()];
}

/**
 * Contenu de precache-manifest.js.
 * @param {string[]} files Fichiers à pré-cacher.
 * @returns {string} Script classique (importScripts) déclarant `self.RXR_PRECACHE`.
 */
export function renderManifest(files) {
  const hash = createHash('sha256');
  files.forEach((file) => {
    const bytes = readFileSync(join(ROOT, file));
    // Fins de ligne normalisées : même empreinte sous Windows (CRLF) et en CI (LF).
    hash.update(file).update(file.endsWith('.png') ? bytes : bytes.toString('utf8').replace(/\r\n/g, '\n'));
  });
  const version = hash.digest('hex').slice(0, 12);
  const list = files.map((file) => `    './${file}',`).join('\n');
  return [
    '// Généré par scripts/build-precache.mjs (npm run build:precache) : ne pas éditer à la main.',
    'self.RXR_PRECACHE = {',
    `  version: '${version}',`,
    '  files: [',
    "    './',",
    list,
    '  ],',
    '};',
    '',
  ].join('\n');
}

if (process.argv[1] && relative(process.argv[1], fileURLToPath(import.meta.url)) === '') {
  const next = renderManifest(collectFiles());
  const target = join(ROOT, OUTPUT);
  if (process.argv.includes('--check')) {
    let current = '';
    try {
      current = readFileSync(target, 'utf8').replace(/\r\n/g, '\n');
    } catch {
      /* absent : forcément périmé */
    }
    if (current !== next) {
      console.error(`${OUTPUT} est périmé : lancez « npm run build:precache » puis commitez-le.`);
      process.exit(1);
    }
    console.log(`${OUTPUT} à jour.`);
  } else {
    writeFileSync(target, next);
    console.log(`${OUTPUT} : ${next.split('\n').length} lignes écrites.`);
  }
}
