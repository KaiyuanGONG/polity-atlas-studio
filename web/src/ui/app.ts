/* 外壳：顶栏、左右面板、中间的图或页面。所有动作都先改地址，再按地址画一遍。 */
import { loadCountry } from '../data/load';
import { Query } from '../data/query';
import type { Country, GraphHost, GraphView, Index, Lang, Model, Pick } from '../types';
import { aboutPage, lostPage, papersPage } from './about';
import { backLink, claimPanel, countryPanel, entityPanel, itemPanel } from './country';
import type { Ctx } from './ctx';
import { countryName, failed, rowOf, skyHref, waiting } from './ctx';
import { h, icon, swap } from './dom';
import { blocksPanel, leftPanel } from './left';
import { countryList, ontologyList, skyList } from './list';
import { goodPair, ownPair, pairName, pairsPage } from './pairs';
import { hasPaper } from './papers';
import type { Route } from './route';
import { HOME, langOf, parse, setLang, write } from './route';
import { Search } from './search';
import { Sheet } from './sheet';
import { findTerm, groupPanel, termPanel } from './terms';
import { now, say, setWords, t } from './words';

/** move：同一页里地址变了（换一国、对调、引导走到下一步），接着用，不重新来过 */
interface Mounted { setLang(l: Lang): void; destroy(): void; move?(): void }
/** 占着整个页面、自己管自己的几种：一国的纸模、法德对比、任选两国、引导 */
type Live = '' | 'paper' | 'own' | 'pair' | 'guide';
type GraphModule = { createGraph(m: Model, i: Index, host: GraphHost, l: Lang): GraphView };
type PaperModule = { openPaper(el: HTMLElement, id: string, l: Lang): Promise<Mounted>; openCompare?(el: HTMLElement, l: Lang): Promise<Mounted> };
// 用 glob 找，模块还没写好也能编译
const GRAPH = import.meta.glob<GraphModule>('../graph/index.ts'), PAPER = import.meta.glob<PaperModule>('../paper/index.ts');
// 程序文件载不到，多半是网站更新后旧页面还开着，只有整页重载才拿得到新的；看到哪儿都记在地址里
const reload = (): void => location.reload();

export class App {
  private route: Route; private sky: Route = HOME; private q: Query;
  private top = h('header', { class: 'top' }); private left = h('aside', { id: 'left', class: 'panel' }); private side = h('aside', { id: 'side', class: 'panel' });
  private stage = h('div', { id: 'stage' }); private page = h('section', { id: 'page', tabindex: -1 }); private foot = h('footer', { class: 'foot' }); private nav = h('nav');
  private search: Search; private sheet: Sheet; private graph: GraphView | null = null; private graphBroken = false; private graphMissed = false; private paper: Mounted | null = null; private paperKey = '';
  private shown = { left: '', side: '', page: '', graph: '' };
  /** 用户自己关掉的面板；leftOpen 只在手机上用 */
  private sideShut = false; private leftOpen = false; private menuOpen = false; private keyed = false; private turn = 0;

  constructor(private root: HTMLElement, private model: Model, private index: Index) {
    this.q = new Query(model, index);
    this.route = parse(location.hash);
    setWords(langOf());
    this.search = new Search(() => this.ctx(), () => document.body.classList.remove('finding'));
    this.sheet = new Sheet(this.side, () => this.inset());
    swap(root, h('a', { class: 'skip', href: '#page', onclick: (e: Event) => { e.preventDefault(); (this.page.hidden ? this.side : this.page).focus(); } }), this.top, h('main', null, this.stage, this.page), this.left, this.side, this.foot);
    this.side.tabIndex = -1;
    addEventListener('hashchange', () => { this.route = parse(location.hash); this.sideShut = false; this.menuOpen = false; this.render(); });
    // 后退到换语言之前的地址，语言不跟着变回去
    addEventListener('popstate', () => { if (langOf() !== now()) setLang(now()); });
    addEventListener('resize', () => this.inset());
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('pointerdown', () => { this.keyed = false; }, true);
    // 视口太窄放不下左栏时，图谱要重新让位
    for (const m of ['(max-width: 900px)', '(max-height: 480px)']) matchMedia(m).addEventListener('change', () => this.render());
  }
  private ctx(): Ctx { return { model: this.model, index: this.index, q: this.q, route: this.route, sky: this.sky, go: (r) => this.go(r) }; }
  private go(r: Partial<Route>): void { const to = write(r); if (to !== location.hash) location.hash = to; else this.render(); }

  async start(): Promise<void> {
    this.render();
    let got = false;
    try {
      const load = Object.values(GRAPH)[0];
      if (!load) throw new Error('graph');
      const mod = await load(); got = true;
      const host: GraphHost = { onPick: (p) => this.picked(p), onHover: () => undefined };
      const g = mod.createGraph(this.model, this.index, host, now());
      await g.mount(this.stage);
      this.graph = g;
    } catch (e) {
      console.warn(e);
      this.graphBroken = true; this.graphMissed = !got;
    }
    this.shown.graph = '';
    this.render();
  }

  /* ── 图上点了东西 ── */
  private picked(p: Pick): void {
    const r = this.route, x = this.ctx();
    if (!p) { if (r.sel || r.view === 'ontology') this.go({ ...r, sel: '', id: r.view === 'ontology' ? '' : r.id }); return; }
    if (p.kind === 'country') { this.go(r.view === 'sky' ? (r.sel === p.id ? { view: 'country', id: p.id } : { ...r, sel: p.id }) : { view: 'country', id: p.id }); return; }
    if (p.kind === 'entity') { this.go({ view: 'country', id: p.country, sel: 'e.' + p.id }); return; }
    // 属性星的编号就是分簇项的编号
    if (r.view === 'country') { this.go({ ...r, sel: (x.q.dims.has(p.id) ? 'd.' : 'c.') + p.id }); return; }
    if (r.view === 'sky') { this.go({ ...r, sel: this.selOf(r.by, p.id) }); return; }
    this.go({ view: 'ontology', id: p.id });
  }
  private selOf(by: string, id: string): string {
    if (this.q.concepts.has(id)) return 'c.' + id;
    return this.q.groupsOf(by).some((g) => g.key === id) ? 'v.' + id : 'v.~' + id;
  }
  private pickOf(): Pick {
    const { sel, view, id } = this.route, tail = sel.slice(2);
    if (view === 'ontology') { const term = id ? findTerm(this.ctx(), id) : null; return term && term.kind !== 'relation' ? { kind: term.kind, id: term.item.id } : null; }
    if (view === 'country') return sel.startsWith('e.') ? { kind: 'entity', country: id, id: tail } : sel.startsWith('d.') ? { kind: 'attribute', id: tail } : null;
    if (sel.startsWith('c.')) return { kind: 'concept', id: tail };
    if (sel.startsWith('v.')) return { kind: 'concept', id: tail };
    return sel && rowOf(this.ctx(), sel) ? { kind: 'country', id: sel } : null;
  }

  /* ── 画 ── */
  private render(): void {
    const r = this.route, turn = ++this.turn;
    if (r.view === 'sky') this.sky = { ...r, list: false };
    if (r.view === 'sky' && r.by !== 'region' && !this.q.dims.has(r.by)) { this.route = { ...r, by: 'region' }; this.sky = this.route; }
    // 地址里写错的筛选不认，免得一国都不亮又看不出原因
    const keep = this.route.filters.map((f) => ({ dim: f.dim, keys: f.dim === 'region' || this.q.dims.has(f.dim) ? f.keys.filter((k) => this.q.groupsOf(f.dim).some((g) => g.key === k)) : [] })).filter((f) => f.keys.length);
    if (keep.length !== r.filters.length || keep.some((f, i) => f.keys.length !== r.filters[i]!.keys.length)) { this.route = { ...this.route, filters: keep }; if (r.view === 'sky') this.sky = { ...this.route, list: false }; }
    if ((r.view === 'country' || r.view === 'paper') && !rowOf(this.ctx(), r.id)) { this.route = { ...r, view: 'lost', id: '?' + r.id }; }
    if (r.view === 'ontology' && r.id && !findTerm(this.ctx(), r.id)) this.route = { ...r, view: 'lost', id: '' };
    const v = this.route.view, map = v === 'sky' || v === 'country' || v === 'ontology', list = map && (this.route.list || this.graphBroken);
    document.documentElement.lang = now() === 'zh' ? 'zh-CN' : 'en';
    document.body.dataset.view = v;
    document.title = this.title();
    this.bar(); this.drawLeft(v === 'sky' || v === 'ontology'); this.drawFoot(map, list);
    this.drawPage(map, list, turn); this.drawSide(map);
    this.stage.hidden = !map || list;
    this.graph?.pause?.(this.stage.hidden);
    if (map && !list) this.drawGraph(turn);
    this.inset();
  }
  private title(): string {
    const r = this.route, x = this.ctx(), at = r.view === 'country' || r.view === 'paper' ? countryName(x, r.id) + (r.view === 'paper' ? ` · ${t('papers')}` : '') : r.view === 'ontology' ? (r.id ? say(findTerm(x, r.id)?.item) : t('ontology')) : r.view === 'about' ? t('about') : r.view === 'papers' ? t('papers') : r.view === 'compare' ? (goodPair(x) ? pairName(x, r.id, r.to) : t('pairs')) : r.view === 'guide' ? t('guide') : r.view === 'lost' ? say(this.index.without.find((c) => '?' + c.id === r.id)) || t('lostTitle') : r.by === 'region' ? '' : say(this.q.dimName(r.by));
    return at ? `${at} · ${t('site')}` : `${t('site')} · ${t('titleTail')}`;
  }
  private bar(): void {
    const v = this.route.view, item = (word: 'sky' | 'ontology' | 'papers' | 'pairNav' | 'guideNav' | 'about', href: string, on: boolean): Element => h('a', { href, 'aria-current': on ? 'page' : null }, t(word));
    swap(this.nav, h('div', { class: 'nav-in' }, item('sky', skyHref(this.ctx()), v === 'sky' || v === 'country'), item('ontology', write({ view: 'ontology' }), v === 'ontology'), item('papers', write({ view: 'papers' }), v === 'papers' || v === 'paper'), item('pairNav', write({ view: 'compare' }), v === 'compare'), item('guideNav', write({ view: 'guide' }), v === 'guide'), item('about', write({ view: 'about' }), v === 'about')),
      h('button', { type: 'button', class: 'lang', lang: now() === 'zh' ? 'en' : 'zh-CN', 'aria-label': t('langOtherLong'), onclick: () => this.tongue(now() === 'zh' ? 'en' : 'zh') }, t('langOther')));
    this.nav.setAttribute('aria-label', t('nav'));
    document.body.classList.toggle('menu', this.menuOpen);
    const key = now();
    if (this.top.dataset.key !== key) {
      this.top.dataset.key = key;
      const brand = h('a', { class: 'brand', href: '#/' }, h('b', null, t('site')), h('span', { lang: now() === 'zh' ? 'en' : 'zh-CN' }, t('siteAlt')));
      swap(this.top, brand, this.search.el, h('button', { type: 'button', class: 'ico small-only', 'aria-label': t('searchShort'), onclick: () => { document.body.classList.add('finding'); this.search.focus(); } }, icon('search')),
        h('button', { type: 'button', class: 'ico small-only burger', 'aria-label': t('menu'), onclick: () => { this.menuOpen = !this.menuOpen; this.bar(); } }, icon('menu')), this.nav);
      this.root.querySelector('.skip')!.textContent = t('skip');
    }
    this.top.querySelector('.burger')?.setAttribute('aria-expanded', String(this.menuOpen));
  }
  private tongue(l: Lang): void {
    const held = this.nav.contains(document.activeElement);
    setWords(l); setLang(l);
    this.shown = { left: '', side: '', page: '', graph: this.shown.graph };
    this.search.words(); this.graph?.setLang(l); this.paper?.setLang(l);
    this.render();
    // 顶栏重画过，焦点回到换语言的钮上
    if (held) this.nav.querySelector<HTMLElement>('.lang')?.focus();
  }

  private drawLeft(show: boolean): void {
    const r = this.route;
    this.left.hidden = !show || (r.list && r.view === 'ontology');
    document.body.classList.toggle('left-open', this.leftOpen && show);
    if (!show) return;
    const key = [now(), r.view, r.by, JSON.stringify(r.filters), r.view === 'ontology' ? r.id : '', r.sel, r.list].join('|');
    if (key === this.shown.left) return;
    // 重画后焦点回到刚才那个按钮，键盘才能接着用
    const held = this.left.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null, at = held?.dataset.key ?? held?.getAttribute('href'), y = this.left.scrollTop;
    this.shown.left = key;
    const shut = (): void => { this.leftOpen = false; this.render(); };
    swap(this.left, r.view === 'ontology' ? blocksPanel(this.ctx(), shut) : leftPanel(this.ctx(), shut));
    this.left.setAttribute('aria-label', t(r.view === 'ontology' ? 'ontology' : 'panelLeft'));
    this.left.scrollTop = y;
    if (at) [...this.left.querySelectorAll<HTMLElement>('[data-key],a')].find((e) => e.dataset.key === at || e.getAttribute('href') === at)?.focus({ preventScroll: true });
  }
  private drawFoot(map: boolean, list: boolean): void {
    const r = this.route, claims = this.index.countries.reduce((n, c) => n + c.claims, 0);
    this.foot.hidden = !map;
    if (!map) return;
    const lit = this.q.matchFilters(r.filters);
    swap(this.foot, r.view !== 'country' && h('button', { type: 'button', class: 'btn small-only', 'aria-expanded': String(this.leftOpen), onclick: () => { this.leftOpen = !this.leftOpen; this.render(); } }, icon('sort'), r.view === 'ontology' ? t('byBlock') : lit ? t('matchShort', { n: lit.size }) : t('panelLeft')),
      r.view === 'country' && this.sideShut && h('button', { type: 'button', class: 'btn', onclick: () => { this.sideShut = false; this.render(); } }, countryName(this.ctx(), r.id)),
      !this.graphBroken && h('a', { class: 'btn', href: write({ ...r, list: !r.list }), 'aria-label': t(list ? 'asGraph' : 'asList') }, icon(list ? 'star' : 'list'), h('span', null, t(list ? 'asGraph' : 'asList'))), r.view === 'sky' && h('a', { class: 'btn small-only new', href: write({ view: 'guide' }) }, t('guideNav')),
      h('p', { class: 'note-line' }, h('span', null, t('stat', { n: this.index.countries.length, c: claims.toLocaleString('en') })), h('span', null, t('asOf', { d: this.index.asOf })), h('a', { href: write({ view: 'about' }) }, t('draft'))));
  }

  private drawGraph(turn: number): void {
    const g = this.graph, r = this.route;
    if (!g) return;
    const key = r.view === 'sky' ? `sky|${r.by}|${JSON.stringify(r.filters)}` : r.view === 'country' ? `c|${r.id}` : `o|${r.id}`;
    if (key !== this.shown.graph) {
      if (r.view === 'country') {
        this.mapView = r.view;
        loadCountry(r.id).then((c) => { if (turn !== this.turn && this.route.id !== r.id) return; this.shown.graph = key; g.country(c); g.select(this.pickOf()); this.inset(true); }, () => undefined);
        return;
      }
      this.shown.graph = key;
      // 先选中再重新分簇：反过来的话，星星还在飞，图谱会朝它的旧位置移镜头
      if (r.view === 'sky') { g.select(this.pickOf()); g.sky(r.by, this.q.matchFilters(r.filters)); } else { g.ontology(r.id || null); g.select(this.pickOf()); }
    } else g.select(this.pickOf());
    // 换了一张图就多报一次，让它重新取景
    this.inset(this.mapView !== r.view);
    this.mapView = r.view;
    const name = r.view === 'country' ? countryName(this.ctx(), r.id) : r.view === 'sky' ? t('sky') : t('ontology');
    this.stage.setAttribute('role', 'group'); this.stage.setAttribute('aria-label', `${name}${now() === 'zh' ? '。' : '. '}${t('asList')}`);
  }

  private drawPage(map: boolean, list: boolean, turn: number): void {
    const r = this.route, x = this.ctx(), key = [now(), r.view, r.id, r.by, JSON.stringify(r.filters), list, r.sel && list ? r.sel : '', r.to].join('|');
    const live = this.live();
    if (!live) this.closePaper();
    this.page.hidden = map && !list;
    this.page.className = live === 'paper' || live === 'own' ? 'full' : live ? 'wide' : list ? 'list' : 'text';
    if (this.page.hidden) { if (this.shown.page) { this.page.replaceChildren(); this.shown.page = ''; } return; }
    if (live) { this.openLive(live); return; }
    if (key === this.shown.page) return;
    const same = this.shown.page.split('|').slice(1, 4).join() === key.split('|').slice(1, 4).join(), y = this.page.scrollTop;
    this.shown.page = key;
    const put = (els: Element[]): void => { swap(this.page, h('div', { class: 'inner' }, list && (this.graphMissed ? failed(t('missGraph'), reload) : this.graphBroken && h('p', { class: 'warn' }, t('failGraph'))), els)); this.page.scrollTop = same ? y : 0; };
    if (r.view === 'about') { put(aboutPage(x)); if (r.sel) this.page.querySelector(`#${CSS.escape(r.sel)}`)?.scrollIntoView(); }
    else if (r.view === 'papers') put(papersPage(x));
    else if (r.view === 'compare') put(pairsPage(x));
    else if (r.view === 'lost') put(lostPage(x, r.id.startsWith('?') ? r.id.slice(1) : ''));
    else if (r.view === 'sky') put(skyList(x));
    else if (r.view === 'ontology') put(ontologyList(x));
    else {
      put([waiting()]);
      loadCountry(r.id).then((c) => { if (this.turn === turn || this.shown.page === key) put(countryList(this.ctx(), c)); }, () => { if (this.shown.page === key) put([failed(t('failCountry'), () => { this.shown.page = ''; this.render(); })]); });
    }
  }
  private closePaper(): void { this.paperKey = ''; if (this.paper) { this.paper.destroy(); this.paper = null; } }
  private live(): Live { const r = this.route; return r.view === 'paper' || r.view === 'guide' ? r.view : r.view === 'compare' && goodPair(this.ctx()) ? (ownPair(r) ? 'own' : 'pair') : ''; }
  private openLive(live: Exclude<Live, ''>): void {
    const { id } = this.route, key = live + (live === 'paper' ? id : ''), paper = live === 'paper';
    if (key === this.paperKey) { this.paper?.move?.(); return; }
    this.closePaper(); this.paperKey = key; this.shown.page = '';
    const el = h('div', { class: paper || live === 'own' ? 'paper-stage' : 'inner' }), back = paper ? backLink(write({ view: 'country', id }), countryName(this.ctx(), id)) : live === 'guide' ? backLink('#/', t('sky')) : backLink(write({ view: 'compare' }), t('pairs'));
    const say2 = (kids: Element): void => swap(el, h('div', { class: 'inner' }, h('h1', null, paper ? countryName(this.ctx(), id) : live === 'own' ? t('compare') : live === 'guide' ? t('guide') : pairName(this.ctx(), id, this.route.to)), kids, h('p', { class: 'acts' }, back)));
    swap(this.page, el); this.page.scrollTop = 0;
    // 打包时没有这一国的纸模，不用去载
    if (paper && !hasPaper(id)) { say2(h('p', { class: 'lead' }, t('paperTodo'))); return; }
    say2(waiting());
    const here = (): boolean => this.paperKey === key, x = (): Ctx => this.ctx();
    const load = async (): Promise<Mounted | null> => {
      if (live === 'pair') { const m = await import('../pair'); if (!here()) return null; el.replaceChildren(); return m.openPair(el, x); }
      if (live === 'guide') { const m = await import('../guide'); if (!here()) return null; el.replaceChildren(); return m.openGuide(el, x); }
      const mod = await Object.values(PAPER)[0]?.();
      if (!here()) return null;
      if (!mod) throw new Error('paper');
      el.replaceChildren();
      return paper ? mod.openPaper(el, id, now()) : mod.openCompare!(el, now());
    };
    load().then((m) => { if (!here()) { m?.destroy(); return; } this.paper = m; if (this.keyed) el.querySelector<HTMLElement>('h1[tabindex]')?.focus({ preventScroll: true }); }, (e) => {
      console.warn(e);
      if (here()) say2(failed(t('paperFail'), reload));
    });
  }

  private drawSide(map: boolean): void {
    const r = this.route, x = this.ctx(), key = [now(), r.view, r.id, r.sel, r.view === 'sky' ? r.by : ''].join('|');
    const want = map && !this.sideShut && (r.view === 'country' || (r.view === 'sky' && !!r.sel) || (r.view === 'ontology' && !!r.id));
    this.side.hidden = !want;
    if (!want) { this.shown.side = ''; return; }
    if (key === this.shown.side) return;
    const fresh = this.shown.side === ''; this.shown.side = key;
    const live = (): boolean => this.shown.side === key, again = (): void => { this.shown.side = ''; this.render(); };
    const put = (els: Element[] | null): void => {
      const inner = h('div', { class: 'side-in' }, els ?? lostPage());
      swap(this.side, this.sheet.grip(), h('div', { class: 'side-top' }, this.backTo(), h('button', { type: 'button', class: 'ico', 'aria-label': t('close'), onclick: () => this.shut() }, icon('close'))), inner);
      this.side.scrollTop = 0;
      const head = inner.querySelector('h2');
      this.side.setAttribute('aria-label', head?.textContent ?? '');
      if (this.keyed) head?.focus({ preventScroll: true });
    };
    if (fresh) this.sheet.reset();
    const tail = r.sel.slice(2);
    if (r.view === 'ontology') { const term = r.id ? findTerm(x, r.id) : null; put(term && termPanel(x, term)); return; }
    if (r.view === 'sky' && !rowOf(x, r.sel)) {
      const g = this.q.groupsOf(r.by).find((q) => q.key === tail), term = r.sel.startsWith('c.') ? findTerm(x, tail) : null;
      put(term ? termPanel(x, term) : g ? groupPanel(x, r.by, g) : null); return;
    }
    const id = r.view === 'sky' ? r.sel : r.id;
    const fill = (c: Country): Element[] | null => { const k = r.view === 'country' ? r.sel.slice(0, 2) : ''; if (k === 'e.') return entityPanel(x, c, tail); if (k === 'm.') return claimPanel(x, c, tail); if (k === 'd.') return itemPanel(x, c, tail); if (k === 'c.') { const term = findTerm(x, tail); return term && termPanel(x, term); } return countryPanel(x, id, c); };
    // 换国家时先留着旧的，资料一般几十毫秒就到，不闪一下“正在载入”
    const slow = setTimeout(() => { if (live()) put([h('h2', { tabindex: -1 }, countryName(x, id)), waiting()]); }, 180);
    loadCountry(id).then((c) => { clearTimeout(slow); if (live()) { put(fill(c)); this.inset(); } }, () => { clearTimeout(slow); if (live()) put([h('h2', { tabindex: -1 }, countryName(x, id)), failed(t('failCountry'), again)]); });
  }
  /** 面板左上角往回走的一步 */
  private backTo(): Element | null {
    const r = this.route;
    if (r.view === 'country') return r.sel ? backLink(write({ view: 'country', id: r.id, list: r.list }), countryName(this.ctx(), r.id)) : backLink(skyHref(this.ctx(), { sel: r.id }), t('sky'));
    if (r.view === 'ontology' && r.id) return backLink(write({ view: 'ontology', list: r.list }), t('ontology'));
    return null;
  }
  private shut(): void {
    const r = this.route;
    if (r.view === 'sky') this.go({ ...r, sel: '' });
    else if (r.view === 'ontology' && r.id) this.go({ ...r, id: '' });
    else { this.sideShut = true; this.render(); }
  }

  /** 告诉图谱哪些边被挡住了 */
  private inset(again = false): void {
    if (!this.graph || this.stage.hidden) return;
    // 用 offset 量，不受滑入动画影响
    const box = (el: HTMLElement) => (el.offsetWidth ? { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, right: el.offsetLeft + el.offsetWidth } : null);
    const W = innerWidth, H = innerHeight, side = box(this.side), left = box(this.left), foot = box(this.foot), top = this.top.offsetHeight;
    const low = !!side && side.width > W * 0.8;
    const pad: [number, number, number, number] = [top, side && !low ? W - side.left : 0, low ? H * Math.min(0.62, this.sheet.share) : foot ? H - foot.top : 0, left && left.width < W * 0.8 ? left.right : 0];
    const key = pad.map(Math.round).join();
    if (again || key !== this.padKey) { this.padKey = key; this.graph.inset(...pad); }
  }
  private padKey = ''; private mapView = '';

  private key(e: KeyboardEvent): void {
    if (e.key === 'Tab' || e.key === 'Enter') this.keyed = true;
    const el = e.target as HTMLElement, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable;
    if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); document.body.classList.add('finding'); this.search.focus(); }
    else if (e.key === 'Escape' && !typing) {
      if (this.menuOpen) { this.menuOpen = false; this.bar(); } else if (this.leftOpen) { this.leftOpen = false; this.render(); } else if (!this.side.hidden && this.route.view !== 'paper') { if (this.route.view === 'country' && this.route.sel) this.go({ ...this.route, sel: '' }); else this.shut(); }
    }
  }
}
