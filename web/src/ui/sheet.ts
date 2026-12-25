/* 手机竖屏上右侧面板变成底部抽屉：拖把手调高低，三档。只认把手上的手势，不抢图上的拖动 */
import { h } from './dom';
import { t } from './words';

const STOPS = [0.24, 0.56, 0.9];

export class Sheet {
  private at = 1;
  constructor(private el: HTMLElement, private moved: () => void) {}
  /** 停稳以后占屏幕多高 */
  get share(): number { return STOPS[this.at]!; }
  reset(): void { this.at = 1; this.set(); }
  private set(): void { this.el.style.setProperty('--sheet', String(STOPS[this.at])); }
  private apply(): void { this.set(); this.moved(); }

  grip(): HTMLElement {
    const btn = h('button', { type: 'button', class: 'grip', 'aria-label': t('drag') });
    let y0 = 0, h0 = 0, dragged = false;
    btn.addEventListener('pointerdown', (e) => { btn.setPointerCapture(e.pointerId); y0 = e.clientY; h0 = this.el.getBoundingClientRect().height; dragged = false; this.el.classList.add('dragging'); });
    btn.addEventListener('pointermove', (e) => {
      if (!btn.hasPointerCapture(e.pointerId)) return;
      const d = y0 - e.clientY;
      if (Math.abs(d) > 5) dragged = true;
      if (dragged) this.el.style.setProperty('--sheet', String(Math.min(0.94, Math.max(0.12, (h0 + d) / innerHeight))));
    });
    const end = (): void => {
      this.el.classList.remove('dragging');
      if (!dragged) return;
      const now = this.el.getBoundingClientRect().height / innerHeight;
      this.at = STOPS.reduce((best, s, i) => (Math.abs(s - now) < Math.abs(STOPS[best]! - now) ? i : best), 0);
      this.apply();
    };
    btn.addEventListener('pointerup', end); btn.addEventListener('pointercancel', end);
    // 没有拖就当点了一下：在一半和展开之间换
    btn.addEventListener('click', () => { if (dragged) { dragged = false; return; } this.at = this.at === 2 ? 1 : 2; this.apply(); });
    return btn;
  }
}
