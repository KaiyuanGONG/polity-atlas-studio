/* 启动：载首屏两份资料，起外壳。载不到就说明白，可以再试 */
import './ui/fonts.css';
import './ui/style.css';
import { loadIndex, loadModel } from './data/load';
import { App } from './ui/app';
import { failed } from './ui/ctx';
import { h, swap } from './ui/dom';
import { langOf } from './ui/route';
import { now, setWords, t } from './ui/words';

const root = document.getElementById('app')!;
async function boot(): Promise<void> {
  setWords(langOf());
  document.documentElement.lang = now() === 'zh' ? 'zh-CN' : 'en';
  document.title = `${t('site')} · ${t('titleTail')}`;
  swap(root, h('div', { class: 'boot', role: 'status' }, h('b', null, t('site')), h('p', null, t('loading'))));
  try {
    const [model, index] = await Promise.all([loadModel(), loadIndex()]);
    await new App(root, model, index).start();
  } catch (e) {
    console.warn(e);
    swap(root, h('div', { class: 'boot' }, h('b', null, t('site')), failed(t('fail'), () => void boot())));
  }
}
void boot();
