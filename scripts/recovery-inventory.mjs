// Read-only inventory of a private export. No file contents or paths in stdout.
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readdir,writeFile} from 'node:fs/promises';
import {join,resolve,relative,extname} from 'node:path';
const [, ,source,output] = process.argv;
if(!source || !output) throw Error('Supply an export directory and a new private manifest path');
const base = resolve(source);
const entries = [];
async function walk(dir) {
  for(const item of await readdir(dir,{withFileTypes:true})) {
    const file=join(dir,item.name);
    if(item.isDirectory()) await walk(file);
    else if(item.isFile() && /^(\.json|\.jsonl|\.csv|\.webp|\.gif|\.png|\.jpe?g|\.mp4|\.webm|\.mov|\.sql|\.dump)$/i.test(extname(file))) {
      const hash=createHash('sha256');
      let bytes=0;
      for await(const chunk of createReadStream(file)) {bytes+=chunk.length; hash.update(chunk);}
      entries.push({path:relative(base,file),bytes,sha256:hash.digest('hex')});
    }
  }
}
await walk(base);
await writeFile(output,JSON.stringify(entries,null,2),{flag:'wx',mode:0o600});
console.log(entries.length,'files inventoried,',entries.reduce((n,x)=>n+x.bytes,0),'bytes');
