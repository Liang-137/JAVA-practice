const {createServer} = require('node:http');
const {readFile} = require('node:fs');
const {join} = require('node:path');
const types = {js:'text/javascript',css:'text/css',html:'text/html',png:'image/png',webmanifest:'application/manifest+json'};
const base = '/JAVA-practice/';

function preview() {
    return createServer((req,res) => {
        const path = req.url.split('?')[0];
        if (path === '/' || path === base.slice(0,-1)) return res.writeHead(302,{Location:base}).end();
        const file = path.slice(base.length) || 'index.html';
        const type = types[file.split('.').pop()];
        if (!path.startsWith(base) || !/^(?:[\w-]+\/)*[\w-]+\.[a-z]+$/.test(file) || !type) return res.writeHead(404).end();
        readFile(join(__dirname,'../target/mobile',file),(error,bytes) => {
            if (error) return res.writeHead(404).end();
            res.setHeader('content-type',type + (type === 'image/png' ? '' : '; charset=utf-8'));
            res.setHeader('cache-control','no-cache');
            res.end(bytes);
        });
    });
}

module.exports = preview;
if (require.main === module) {
    preview().listen(4177,'127.0.0.1',() => console.log('http://127.0.0.1:4177' + base));
}
