const fs = require('fs');
for (const [f, remove, view] of [
  ['public/i18n/en.json', 'Remove', 'View'],
  ['public/i18n/ar.json', 'إزالة', 'عرض'],
]) {
  let t = fs.readFileSync(f, 'utf8');
  const re = /(  "common": \{\r?\n    "remove": ")[^"]+("\r?\n  \},)/;
  if (!re.test(t)) throw new Error('anchor missing in ' + f);
  t = t.replace(re, '$1' + remove + '$2\n    "view": "' + view + '"');
  fs.writeFileSync(f, t);
}
console.log('common.view added to both');
