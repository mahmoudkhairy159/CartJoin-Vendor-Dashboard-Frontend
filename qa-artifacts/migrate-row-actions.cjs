const fs = require('fs');

// The 12 tables whose actions cell is the identical
// `<a mat-button><i ri-eye-line><span>{{feature key | translate}}</span></a>`.
const files = [
  'src/app/features/brands/pages/brand-list/brand-list.component',
  'src/app/features/categories/pages/category-list/category-list.component',
  'src/app/features/commissions/pages/commission-list/commission-list.component',
  'src/app/features/invoices/pages/invoice-list/invoice-list.component',
  'src/app/features/refunds/pages/refund-list/refund-list.component',
  'src/app/features/returns/pages/return-list/return-list.component',
  'src/app/features/reviews/pages/question-list/question-list.component',
  'src/app/features/reviews/pages/review-list/review-list.component',
  'src/app/features/settlements/pages/payout-list/payout-list.component',
  'src/app/features/settlements/pages/settlement-list/settlement-list.component',
  'src/app/features/shipping/pages/shipment-list/shipment-list.component',
  'src/app/features/taxes/pages/tax-list/tax-list.component',
];

for (const base of files) {
  const html = base + '.html';
  const ts = base + '.ts';
  let t = fs.readFileSync(html, 'utf8');

  // The cell: <ng-template appDataTableCell="actions" let-row> <a mat-button ...> ... </a> </ng-template>
  const re =
    /(<ng-template appDataTableCell="actions" let-row>\s*)<a\s+mat-button([^>]*)>([\s\S]*?)<\/a>(\s*<\/ng-template>)/;
  const m = re.exec(t);
  if (!m) {
    console.log('SKIP (no mat-button cell):', base);
    continue;
  }
  const attrs = m[2];
  const tidMatch = attrs.match(/\[attr\.data-testid\]=(".*?"|'.*?')/);
  const rlInA = attrs.match(/\[routerLink\]=(".*?"|'.*?')/);
  const inner = m[3];
  const rlInInner = inner.match(/\[routerLink\]=(".*?"|'.*?')/);
  const rawRouterLink = (rlInA && (rlInA[1] || rlInA[2])) || (rlInInner && (rlInInner[1] || rlInInner[2]));
  if (!rawRouterLink) {
    console.log('SKIP (no routerLink found):', base);
    continue;
  }
  // strip the surrounding quotes from the captured binding value
  const routerLink = rawRouterLink.replace(/^['"]|['"]$/g, '');
  const tid = tidMatch && tidMatch[1] ? tidMatch[1].replace(/^['"]|['"]$/g, '') : null;

  const replacement =
    m[1] +
    '            <app-row-action\n' +
    '              [link]="' +
    routerLink +
    '"\n' +
    '              [label]="(\'common.view\' | translate)"\n' +
    (tid ? '              [testId]="' + tid + '"\n' : '') +
    '            />\n' +
    m[4];
  t = t.replace(m[0], replacement);
  fs.writeFileSync(html, t);

  // ts: register the component in the standalone imports array
  let tsSrc = fs.readFileSync(ts, 'utf8');
  if (tsSrc.includes('RowActionComponent')) {
    console.log('ts already imports it:', base);
    continue;
  }
  const impMatch = /imports:\s*\[\s*\n/.exec(tsSrc) || /imports:\s*\[/.exec(tsSrc);
  if (!impMatch) {
    console.log('SKIP ts (no imports array):', base);
    continue;
  }
  tsSrc =
    tsSrc.slice(0, impMatch.index + impMatch[0].length) +
    '    RowActionComponent,\n' +
    tsSrc.slice(impMatch.index + impMatch[0].length);
  const importLine = /^import \{[^}]+\} from '@shared\/[^']+';\r?$/m.exec(tsSrc);
  if (importLine) {
    tsSrc = tsSrc.replace(
      importLine[0],
      importLine[0] + "\nimport { RowActionComponent } from '@shared/components/row-action/row-action.component';",
    );
  } else {
    tsSrc = tsSrc.replace(
      /(^import \{[^}]+\} from '@angular\/core';\r?\n)/m,
      '$1import { RowActionComponent } from \'@shared/components/row-action/row-action.component\';\n',
    );
  }
  fs.writeFileSync(ts, tsSrc);
  console.log('migrated:', base);
}
