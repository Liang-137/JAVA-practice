import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const here = fileURLToPath(new URL('.',import.meta.url));
const prototype = join(here,'../src/main/resources/static/prototype');
const target = join(here,'../target/mobile');
mkdirSync(target,{recursive:true});
const hash = createHash('sha256');
const files = [];
function emit(name,bytes) {
    writeFileSync(join(target,name),bytes);
    hash.update(name).update(bytes);
    files.push(name);
}
for (const name of ['app.js','campus.js','sprites.js','styles.css']) emit(name,readFileSync(join(prototype,name)));
const scripts = ['storage.js','insights.js','device.js','diary.js'];
for (const name of [...scripts,'mobile.css','manifest.webmanifest','rice-192.png','rice-512.png','rice-maskable.png']) {
    emit(name,readFileSync(join(here,name)));
}
const html = readFileSync(join(prototype,'index.html'),'utf8');
if (!html.includes('<script src="app.js')) throw new Error('未找到前端入口');
emit('index.html',html.replace('#ffffff','#ffd744').replace('<script src="app.js',
    `<link rel="manifest" href="manifest.webmanifest">
    <link rel="icon" href="rice-192.png">
    <link rel="apple-touch-icon" href="rice-192.png">
    <link rel="stylesheet" href="mobile.css">
    ${scripts.map(name => '<script src="' + name + '" defer></script>').join('\n    ')}
    <script src="app.js`));
const worker = readFileSync(join(here,'sw.js'),'utf8');
const version = hash.update(worker).digest('hex').slice(0,16);
writeFileSync(join(target,'sw.js'),
    `const BUILD_VERSION = '${version}';\nconst BUILD_FILES = ${JSON.stringify(files)};\n` + worker);
writeFileSync(join(target,'.nojekyll'),'');
console.log('校园食记手机版',version,target);
