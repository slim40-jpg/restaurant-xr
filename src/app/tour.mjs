/**
 * @file    src/app/tour.mjs
 * @brief   Visite guidée : cinq points de vue commentés, puis la meilleure table libre du créneau.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    La caméra glisse d'un point à l'autre (en arc au-dessus des convives) ; la dernière étape
 *          conduit à une table libre de la salle et propose de s'y asseoir ou d'ouvrir sa fiche.
 */

import { ZONE_LABELS_FR } from '../config/constants.mjs';
import { createGlide, legTrack, prefersReducedMotion } from '../interaction/camera-glide.mjs';
import { createTourCard } from '../ui/tour-card.mjs';
import { TOUR_HUB, TOUR_STOPS, pickTourTable, tableView } from './tour-route.mjs';

/**
 * Crée la visite guidée.
 * @param {{ camera: import('three').Camera, walkMode: object, toolbar: HTMLElement,
 *   getTables: () => object[], partySize: () => number, timeLabel: () => string,
 *   onSeat: (table: object) => void, onOpenTable: (table: object) => void }} deps Dépendances.
 * @returns {{ start: () => void, stop: () => void, update: (dt: number) => boolean, active: () => boolean,
 *   invite: () => void, step: () => number }} Visite.
 */
export function createTour({
  camera,
  walkMode,
  toolbar,
  getTables,
  partySize,
  timeLabel,
  onSeat,
  onOpenTable,
}) {
  const glide = createGlide({ camera });
  const still = prefersReducedMotion();
  let index = -1;
  let table = null;

  /** Pose courante : position et point regardé à 4 m devant. */
  function pose() {
    const dir = camera.getWorldDirection(camera.position.clone());
    return {
      pos: camera.position.toArray(),
      look: camera.position.clone().addScaledVector(dir, 4).toArray(),
    };
  }

  function travel(...targets) {
    const keys = [];
    let from = pose();
    for (const to of targets) {
      const leg = legTrack(from, to);
      const offset = keys.at(-1)?.t ?? 0;
      keys.push(...leg.slice(keys.length ? 1 : 0).map((key) => ({ ...key, t: key.t + offset })));
      from = to;
    }
    glide.play(still ? [{ ...keys.at(-1), t: 0 }] : keys);
  }

  function finalStop() {
    table = pickTourTable(getTables(), partySize());
    const total = TOUR_STOPS.length + 1;
    if (!table) {
      return card.show({
        index,
        total,
        title: `Pas de table pour ${partySize()} à ${timeLabel()}`,
        actions: [['end', 'Terminer', true]],
        text: 'La salle est prise à cette heure pour votre groupe. Changez d’heure ou de couverts dans le panneau : la salle suit.',
      });
    }
    travel({ pos: TOUR_HUB, look: [table.x, 1, table.z] }, tableView(table));
    const where = ZONE_LABELS_FR[table.zone] ?? 'Salle';
    card.show({
      index,
      total,
      title: `Votre table · ${table.id}`,
      text: `${table.capacity} couverts · ${where} · libre à ${timeLabel()}. Asseyez-vous pour juger de la vue.`,
      actions: [
        ['seat', 'M’asseoir ici', true],
        ['card', 'Voir sa fiche'],
        ['end', 'Terminer'],
      ],
    });
  }

  function go(next) {
    if (next < 0 || next > TOUR_STOPS.length) return;
    index = next;
    if (index === TOUR_STOPS.length) return finalStop();
    const stop = TOUR_STOPS[index];
    travel(stop);
    card.show({
      index,
      total: TOUR_STOPS.length + 1,
      title: stop.title,
      text: stop.text,
      actions: [
        ['prev', '‹', false, index === 0],
        ['next', 'Suivant ›', true],
        ['end', 'Quitter'],
      ],
    });
  }

  function stop() {
    if (index < 0) return;
    glide.stop();
    const { pos, look } = pose();
    index = -1;
    card.hide();
    walkMode.lookFrom(pos, look);
    walkMode.enable();
  }

  const card = createTourCard({
    toolbar,
    onLaunch: () => (index < 0 ? start() : stop()),
    onAction: (id) => {
      const chosen = table;
      if (id === 'next') go(index + 1);
      else if (id === 'prev') go(index - 1);
      else stop();
      if (id === 'seat') onSeat(chosen);
      if (id === 'card') onOpenTable(chosen);
    },
  });

  function start() {
    walkMode.disable();
    go(0);
  }

  return {
    start,
    stop,
    update: (dt) => glide.update(dt) || index >= 0,
    active: () => index >= 0,
    invite: () => card.invite(),
    step: () => index,
  };
}
