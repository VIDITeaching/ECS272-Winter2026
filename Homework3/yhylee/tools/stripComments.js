const fs = require('fs');
const file = process.argv[2];
if (!file) {
  console.error('Usage: node stripComments.js <file>');
  process.exit(1);
}
let src = fs.readFileSync(file, 'utf8');
// Remove block comments /* ... */
src = src.replace(/\/\*[\s\S]*?\*\//g, '');
// Remove line comments //... but avoid removing within strings roughly
// This is a best-effort approach and may not be perfect for every edge case.
src = src.replace(/(^|[^:\\"'`])\/\/.*$/gm, '$1');
fs.writeFileSync(file, src, 'utf8');
console.log('Stripped comments from', file);
