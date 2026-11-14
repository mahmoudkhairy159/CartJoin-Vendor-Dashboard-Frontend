const fs = require('fs');
const path = require('path');

const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.html')) {
      let src = '';
      try {
        src = fs.readFileSync(p, 'utf8');
      } catch {
        continue;
      }
      if (src.includes('appDataTableCell="actions"')) out.push(p);
    }
  }
  return out;
};

const files = walk('src/app/features');
const rows = [];
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const start = src.indexOf('appDataTableCell="actions"');
  const block = src.slice(start, start + 900);
  const pats = [];
  for (const [needle, label] of [
    ['dot-btn', 'dot-btn'],
    ['app-action-button', 'action-button'],
    ['mat-button', 'mat-button'],
    ['class="gray"', 'gray'],
    ['ri-eye-line', 'eye'],
    ['ri-delete', 'delete'],
    ['stopPropagation', 'stopProp'],
    ['app-entity-link', 'entity-link'],
  ]) {
    if (block.includes(needle)) pats.push(label);
  }
  const labels = [...block.matchAll(/'([a-z]+\.[A-Za-z0-9.]+)' \| translate/g)]
    .map((x) => x[1])
    .slice(0, 3);
  rows.push(f.replace(/\\/g, '/').replace('src/app/features/', '') + ' :: ' + pats.join('+') + ' :: ' + labels.join(','));
}
console.log(rows.join('\n'));
