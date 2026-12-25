// Export only anonymous marketing pages for visual review on a static host.
import {mkdir, mkdtemp, writeFile, cp} from 'node:fs/promises';
import {join} from 'node:path';
await mkdir('dist',{recursive:true});
const dir = await mkdtemp('dist/staging-');
for(const route of ['','about','schools','sports','games','events','locked-in','contact','support','terms','privacy','discover','search']) {
  const response = await fetch('http://127.0.0.1:8787/'+route,{redirect:'error'});
  if(!response.ok) throw Error(route+' returned '+response.status);
  const html = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
    .replace(/<link [^>]*(?:as="script"|rel="modulepreload")[^>]*>/gi,'')
    .replace(/<form\b[^>]*>/gi,'<fieldset disabled>').replaceAll('</form>','</fieldset>');
  if(!html.includes('MyD1') || html.includes('myd1_operator_access')) throw Error('Unexpected page '+route);
  await mkdir(join(dir,route),{recursive:true});
  await writeFile(join(dir,route,'index.html'),html);
}
await cp('web/.next/static',join(dir,'_next/static'),{recursive:true,filter:p=>!p.endsWith('.js')&&!p.endsWith('.map')});
await cp('web/public/brand',join(dir,'brand'),{recursive:true});
await cp('web/public/manifest.webmanifest',join(dir,'manifest.webmanifest'));
await writeFile(join(dir,'_headers'),"/*\n  X-Robots-Tag: noindex\n  Content-Security-Policy: script-src 'none'; form-action 'none'; base-uri 'none'\n");
console.log(dir);
