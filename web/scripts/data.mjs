// 依次生成网页要读的资料和纸模文案。npm run data，只想看有没有过期就 npm run data -- --check
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const fits = ([exe, ...rest]) => spawnSync(exe, [...rest, '-c', 'import sys; sys.exit(sys.version_info < (3, 11))'], { stdio: 'ignore' }).status === 0;
const python = [['python'], ['python3'], ['py', '-3']].find(fits);
if (!python) {
  console.error('没有找到 Python 3.11 或更高的版本。\nPython 3.11 or later was not found.');
  process.exit(1);
}
for (const tool of ['web_data', 'paper_web', 'paper_auto']) {
  const run = spawnSync(python[0], [...python.slice(1), '-B', '-X', 'utf8', `tools/${tool}.py`, ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
  if (run.status) process.exit(run.status);
}
