import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const base = join(import.meta.dirname, '..', 'third_party_local');
const repos = [
  {
    dir: 'lobe', repo: 'lobehub/lobe-live2d-editor',
    sha: '757c23db601c104948b155d6d3c03e076f6dc275',
    paths: ['LICENSE','package.json','src/core/image.ts','src/core/types.ts','src/core/segmentation.ts'],
  },
  {
    dir: 'rigby-0.6.2', repo: 'jaisurya-dev-art/rigby2d',
    sha: '5ff59363a6d85ee125d3dd7f94b84fcc2280ad45',
    paths: ['LICENSE-MIT','LICENSE-APACHE','package.json','src/core/','src/editor/','src/webgl/',
      'src/cli/','src/mcp/','bin/','runtimes/unity/com.rigby2d.unity/Runtime/Core/'],
  },
];
mkdirSync(base, { recursive: true });
for (const {dir, repo, sha, paths} of repos) {
  const cwd = join(base, dir);
  const git = (...args) => execFileSync('git', ['-c','http.version=HTTP/1.1',...args],
    { cwd, encoding: 'utf8', stdio: ['ignore','pipe','inherit'] }).trim();
  const url = 'https://github.com/' + repo + '.git';
  if (!existsSync(cwd)) {
    mkdirSync(cwd);
    git('init','-q');
    git('remote','add','origin',url);
    git('config','remote.origin.promisor','true');
    git('config','remote.origin.partialclonefilter','blob:none');
  }
  if (!existsSync(join(cwd,'.git')) || git('remote','get-url','origin') !== url)
    throw new Error('Unexpected local checkout at ' + cwd);
  let head;
  try { head = git('rev-parse','--verify','--quiet','HEAD'); }
  catch (e) { if (e.status !== 1) throw e; }
  if (!head) {
    git('fetch','--depth=1','--filter=blob:none','origin',sha);
    git('sparse-checkout','set','--no-cone',...paths.map(p => '/' + p));
    git('checkout','--detach',sha);
  }
  if (git('rev-parse','HEAD') !== sha || git('status','--porcelain'))
    throw new Error('Expected a clean checkout of ' + repo + ' at ' + sha);
  console.log(repo, sha);
}
