/* 引导页用到的西班牙资料：哪几条说明、读哪两条条文、画线的是哪一句。
   句子都从资料里取，这里只写编号。tests/guide.mjs 核对它们都在，画线的那一句和条文一字不差。 */
import type { Batch } from '../paper/play/player';
import type { Bi } from '../types';
import type { Route } from '../ui/route';

export const ID = 'ES';
/** 第一步的依据：国王是国家元首，首相领导政府 */
export const WHO = ['ES-01', 'ES-10'];
/** 第二步读的两条。mark 是画线的那一句：zh 在译文里，en 在西班牙文原文里 */
export const READ: { kind: 'up' | 'down'; art: string; claim: string; mark: Bi }[] = [
  { kind: 'up', art: 'es99', claim: 'ES-08', mark: { zh: '众议院以全体议员的绝对多数给予该候选人信任的，国王任命其为首相。', en: 'Si el Congreso de los Diputados, por el voto de la mayoría absoluta de sus miembros, otorgare su confianza a dicho candidato, el Rey le nombrará Presidente.' } },
  { kind: 'down', art: 'es113', claim: 'ES-12', mark: { zh: '不信任动议须由至少十分之一的众议员提出，并须写明一名首相候选人。', en: 'La moción de censura deberá ser propuesta al menos por la décima parte de los Diputados, y habrá de incluir un candidato a la Presidencia del Gobierno.' } },
];
/** 纸模分五批立起来：元首和政府；议会和别的；上任的牌子和印章；离任的牌子和推板；拉杆 */
export const BATCH: Batch = { n: 5, of: (k) => (/^lever/.test(k) ? 4 : /^(\/(sign|board)|mpusher)/.test(k) ? 3 : /^(hog\/(sign|board)|mstamp)/.test(k) ? 2 : /^(head|gov|hog)\//.test(k) ? 0 : 1), keep: ['head', 'hog', 'house'] };
/** 轮到你：三件小事各去哪里。第二件说两国离任归在同一种、上任不同种，第三件的分簇项要在星空里有 */
export const TRY: { stop: Partial<Route>; pair: Partial<Route>; sky: Partial<Route> } = { stop: { view: 'paper', id: 'JP' }, pair: { view: 'compare', id: 'DE', to: 'ES' }, sky: { view: 'sky', by: 'selectionRoute' } };
