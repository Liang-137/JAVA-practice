import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';

const here = fileURLToPath(new URL('.',import.meta.url));
const web = join(here,'../web');
const target = join(here,'../target/mobile');
const hash = createHash('sha256');
const files = [];
function emit(name,bytes) {
    mkdirSync(dirname(join(target,name)),{recursive:true});
    writeFileSync(join(target,name),bytes);
    hash.update(name).update(bytes);
    files.push(name);
}
const html = readFileSync(join(web,'index.html'),'utf8');
const entry = '<script src="js/core.js"';
if (!html.includes(entry)) throw new Error('未找到前端入口');
for (const [,name] of html.matchAll(/(?:src|href)="((?:[\w-]+\/)*[\w-]+\.(?:js|css))(?:\?[^"]*)?"/g)) {
    emit(name,readFileSync(join(web,name)));
}
const scripts = ['storage.js','insights.js','device.js','diary.js'];
for (const name of [...scripts,'mobile.css']) emit(name,readFileSync(join(here,'src',name)));
for (const name of ['manifest.webmanifest','rice-192.png','rice-512.png','rice-maskable.png']) {
    emit(name,readFileSync(join(here,'pwa',name)));
}
emit('index.html',html.replace('#ffffff','#ffd744').replace(entry,
    `<link rel="manifest" href="manifest.webmanifest">
    <link rel="icon" href="rice-192.png">
    <link rel="apple-touch-icon" href="rice-192.png">
    <link rel="stylesheet" href="mobile.css">
    ${scripts.map(name => '<script src="' + name + '" defer></script>').join('\n    ')}
    ${entry}`));
const worker = readFileSync(join(here,'pwa/sw.js'),'utf8');
const version = hash.update(worker).digest('hex').slice(0,16);
writeFileSync(join(target,'sw.js'),
    `const BUILD_VERSION = '${version}';\nconst BUILD_FILES = ${JSON.stringify(files)};\n` + worker);
writeFileSync(join(target,'.nojekyll'),'');
console.log('校园食记手机版',version,target);
