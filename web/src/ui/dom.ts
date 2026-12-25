/* 建 DOM 的小工具。文字一律当文字放，不拼 HTML。 */
type Kid = Node | string | number | null | undefined | false | Kid[];
type Props = { [k: string]: unknown };

const SVG = new Set(['svg', 'path', 'circle', 'line', 'g']);

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...kids: Kid[]): HTMLElementTagNameMap[K];
export function h(tag: string, props?: Props | null, ...kids: Kid[]): Element;
export function h(tag: string, props?: Props | null, ...kids: Kid[]): Element {
  const el = SVG.has(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.setAttribute('class', String(v));
    else el.setAttribute(k, v === true && !/^(aria|data)-/.test(k) ? '' : String(v));
  }
  add(el, kids);
  return el;
}
function add(el: Element, kids: Kid[]): void {
  for (const k of kids) {
    if (k === null || k === undefined || k === false) continue;
    if (Array.isArray(k)) add(el, k);
    else el.append(typeof k === 'number' ? String(k) : k);
  }
}
export const swap = (el: Element, ...kids: Kid[]): void => { el.replaceChildren(); add(el, kids); };

/** 线条图标，24 见方 */
const PATHS: Record<string, string> = {
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.4 15.4 20 20',
  close: 'M6 6l12 12M18 6 6 18',
  menu: 'M4 7h16M4 12h16M4 17h16',
  back: 'M14 5l-7 7 7 7M7 12h13',
  go: 'M10 5l7 7-7 7M17 12H4',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  star: 'M12 3.5v17M3.5 12h17M6.5 6.5l11 11M17.5 6.5l-11 11',
  out: 'M9 5H5v14h14v-4M13 5h6v6M19 5l-9 9',
  sort: 'M4 6h16M7 12h10M10 18h4',
  open: 'M6 9l6 6 6-6',
  turn: 'M4 8.500h15M15 4.500l4 4-4 4M20 15.500H5M9 11.500l-4 4 4 4',
  play: 'M8 5.500v13l10.500-6.500z',
};
export const icon = (name: string): Element => h('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true', focusable: 'false' }, h('path', { d: PATHS[name] ?? '' }));
