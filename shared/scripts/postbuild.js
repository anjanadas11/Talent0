const fs = require('fs');
const path = require('path');

const esmPkg = path.resolve(__dirname, '../dist/esm/package.json');
const cjsPkg = path.resolve(__dirname, '../dist/cjs/package.json');

fs.mkdirSync(path.dirname(esmPkg), { recursive: true });
fs.writeFileSync(esmPkg, JSON.stringify({ type: 'module' }, null, 2));

fs.mkdirSync(path.dirname(cjsPkg), { recursive: true });
fs.writeFileSync(cjsPkg, JSON.stringify({ type: 'commonjs' }, null, 2));
