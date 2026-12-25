import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const root = mkdtempSync(join(tmpdir(),'myd1-test-'));
const code = randomUUID();
const local = 'http://127.0.0.1:3127';
const preview = 'http://127.0.0.1:8787';
const ops = local + '/operations?tab=events';
const env = {...process.env, MYD1_DATA_DIR:root, MYD1_OPERATOR_ACCESS_CODE:code, OPERATIONS_PORT:'3127'};
const app = spawn(process.execPath,['../node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3127'],{cwd:'web',env});
const gateway = spawn(process.execPath,['scripts/public-preview.mjs'],{env});
async function send(html,fields,cookie='') {
  const body = new FormData();
  body.set(html.match(/name="(\$ACTION_ID_\w+)"/)[1],'');
  for (const [k,v] of Object.entries(fields)) body.set(k,v);
  return fetch(ops,{method:'POST',body,headers:{origin:local,cookie},redirect:'manual'});
}
try {
  for(let i=0;i<60;i++){
    if (app.exitCode!==null || gateway.exitCode!==null) throw Error('Test port unavailable');
    if(await fetch(preview+'/events').then(r=>r.ok,()=>false)) break;
    await delay(250);
  }
  assert.equal(app.exitCode,null);
  assert.equal(gateway.exitCode,null);
  const locked = await (await fetch(ops)).text();
  assert.ok(locked.includes('Unlock Platform Management'));
  const denied = await send(locked,{accessCode:randomUUID()});
  assert.equal(denied.headers.get('set-cookie'),null);
  assert.ok(denied.headers.get('location')?.includes('operator-denied'));
  const login = await send(locked,{accessCode:code});
  assert.equal(login.status,303);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const invalid = cookie.slice(0,-1) + (cookie.endsWith('a') ? 'b' : 'a');
  const rejected = await fetch(ops,{headers:{cookie:invalid}});
  assert.ok((await rejected.text()).includes('Unlock Platform Management'));
  const editor = await (await fetch(ops,{headers:{cookie}})).text();
  const form = editor.split('<form').find(f=>f.split('</form>')[0].includes('name="pageKey"'));
  assert.ok(form,'Page editor unavailable');
  const headline = randomUUID();
  assert.equal((await send(form,{pageKey:'events',headline},cookie)).status,303);
  assert.ok((await (await fetch(preview+'/events')).text()).includes(headline));
  assert.equal((await fetch(preview+'/brand/MYD1%20LOGO.png')).status,200);
  for(const path of ['/operations','/admin','/api/uploads/private','/profile']) {
    assert.equal((await fetch(preview+path,{headers:{cookie}})).status,404);
  }
  assert.equal((await fetch(preview+'/',{method:'POST'})).status,404);
  for(const path of ['/','/schools','/games','/sports','/locked-in','/discover','/about','/privacy','/terms']) {
    assert.equal((await fetch(preview+path)).status,200,path);
  }
  console.log('Sign-in, event publication, public routes and staging restrictions passed');
} finally {
  gateway.kill();
  app.kill();
}
