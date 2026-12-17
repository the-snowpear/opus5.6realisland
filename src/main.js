import { App } from './app/App.js';
import { Experience } from './app/Experience.js';
import { LoadingScreen } from './ui/LoadingScreen.js';

const canvas = document.querySelector('#scene');
const loading = new LoadingScreen(document.querySelector('#loading'));
const params = new URLSearchParams(location.search);

/** 截图工具以 ?manual 打开页面：略去界面，自行驱动渲染。 */
async function startManually() {
  const app = new App(canvas, { quality: params.get('quality') });
  await app.load();
  app.resize(window.innerWidth, window.innerHeight);
  loading.root.remove();
  return app;
}

async function startExperience() {
  const experience = new Experience(canvas, loading);
  window.experience = experience;
  await experience.start();
  return experience.app;
}

try {
  window.app = await (params.has('manual') ? startManually() : startExperience());
  document.documentElement.dataset.ready = 'true';
} catch (error) {
  loading.fail(`山门未开：${error.message}。请使用新版 Chrome、Edge 或 Firefox，并更新显卡驱动后重试。`);
  throw error;
}
