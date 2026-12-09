// 사용법: node build.js  →  dist/new_edu_game.html (CSS·JS를 모두 인라인한 단일 파일)
const fs = require('fs'), path = require('path');
const root = __dirname;
const rd = p => fs.readFileSync(path.join(root, p), 'utf8');
let html = rd('index.html');
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, p) => `<style>\n${rd(p)}\n</style>`);
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, p) => `<script>\n${rd(p).replace(/<\/script/gi, '<\\/script')}\n</script>`);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', 'new_edu_game.html');
fs.writeFileSync(out, html);
console.log('생성:', out, (html.length / 1024).toFixed(0) + 'KB');
