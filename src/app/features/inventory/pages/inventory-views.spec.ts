import { InventoryBalance } from '@domain/models/inventory.model';
import { I18nService } from '@core/i18n/i18n.service';
import { inventoryBalanceColumns, inventoryBalanceFilters } from './inventory-views';

/** Echoes the key back, the way `provideTranslateStub` does. */
const i18n = { instant: (key: string) => key } as unknown as I18nService;

const balance = (overrides: Partial<InventoryBalance> = {}): InventoryBalance => ({
  id: 1,
  variant_id: 12,
  product_id: 7,
  product_name: 'Cotton tee',
  variant_name: 'Large / Red',
  sku: 'TEE-L-RED',
  location_id: 3,
  location_name: 'Main warehouse',
  location_code: 'WH-MAIN',
  on_hand: 10,
  reserved: 2,
  available: 8,
  low_stock_threshold: 2,
  is_low_stock: false,
  created_at: null,
  updated_at: null,
  ...overrides,
});

describe('inventoryBalanceColumns', () => {
  // I1: the row used to read "#12 / #3" and nothing else.
  it('exposes a product column for the entity link', () => {
    const keys = inventoryBalanceColumns(i18n).map((column) => column.key);

    expect(keys).toContain('product');
    expect(keys).toContain('sku');
  });

  // a57e462: the variant names the goods — variant label first, then the
  // product name, and only a bare "#id" when neither resolved.
  it('renders the variant name, falling back to product name, then the id', () => {
    const column = inventoryBalanceColumns(i18n).find((c) => c.key === 'variant_id');

    expect(column?.cell?.(balance())).toBe('Large / Red');
    expect(column?.cell?.(balance({ variant_name: null }))).toBe('Cotton tee');
    expect(column?.cell?.(balance({ variant_name: null, product_name: null }))).toBe('#12');
  });

  it('renders the sku, falling back to the empty placeholder', () => {
    const column = inventoryBalanceColumns(i18n).find((c) => c.key === 'sku');

    expect(column?.cell?.(balance())).toBe('TEE-L-RED');
    expect(column?.cell?.(balance({ sku: null }))).toBe('invoices.emptyValue');
  });
});

describe('inventoryBalanceFilters', () => {
  // I2: the controller dropped `productId` even though the filter class
  // implemented it.
  it('offers a productId control', () => {
    const keys = inventoryBalanceFilters(i18n).map((filter) => filter.key);

    expect(keys).toContain('productId');
    expect(keys).toContain('variantId');
    expect(keys).toContain('locationId');
    expect(keys).toContain('lowStock');
  });

  // `FilterDefinition` has no date-pair kind yet; `dateRange` round-trips
  // through the URL only.
  it('does not offer a dateRange control', () => {
    expect(inventoryBalanceFilters(i18n).map((filter) => filter.key)).not.toContain('dateRange');
  });
});
