import { lookupBarcode, parseOffProduct } from '../openfoodfacts';

// Trimmed real response from the Open Food Facts v2 API (Nutella, 3017620422003).
const NUTELLA = {
  code: '3017620422003',
  status: 1,
  product: {
    code: '3017620422003',
    product_name: 'Nutella',
    brands: 'Ferrero, Nutella',
    image_front_small_url: 'https://images.openfoodfacts.org/x.jpg',
    nutriments: {
      'energy-kcal_100g': 539,
      'energy-kj_100g': 2252,
      proteins_100g: 6.3,
      carbohydrates_100g: 57.5,
      fat_100g: 30.9,
    },
  },
};

describe('parseOffProduct', () => {
  it('reads name, first brand and per-100 g macros', () => {
    const f = parseOffProduct(NUTELLA, '3017620422003')!;
    expect(f.name).toBe('Nutella');
    expect(f.brand).toBe('Ferrero');
    expect(f.per100).toEqual({ kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9 });
    expect(f.servingGrams).toBeNull();
    expect(f.imageUrl).toContain('openfoodfacts');
  });

  it('returns null when the product is not found', () => {
    expect(parseOffProduct({ status: 0, status_verbose: 'product not found' }, '123')).toBeNull();
  });

  it('returns null when there is no nutrition data', () => {
    expect(parseOffProduct({ status: 1, product: { product_name: 'Mystery', nutriments: {} } }, '1')).toBeNull();
  });

  it('converts kJ to kcal when kcal is missing', () => {
    const f = parseOffProduct(
      { status: 1, product: { product_name: 'Crisps', nutriments: { 'energy-kj_100g': 2092, fat_100g: 30 } } },
      '1'
    )!;
    expect(f.per100.kcal).toBeCloseTo(500, 0);
  });

  it('parses string serving quantities and pack size', () => {
    const f = parseOffProduct(
      {
        status: 1,
        product: {
          product_name: 'Yogurt',
          serving_quantity: '125',
          serving_size: '1 pot (125 g)',
          product_quantity: '500',
          nutriments: { 'energy-kcal_100g': 60, proteins_100g: 10 },
        },
      },
      '1'
    )!;
    expect(f.servingGrams).toBe(125);
    expect(f.servingLabel).toBe('1 pot (125 g)');
    expect(f.packageGrams).toBe(500);
  });

  it('falls back to a generic name', () => {
    const f = parseOffProduct({ status: 1, product: { nutriments: { 'energy-kcal_100g': 100 } } }, '42')!;
    expect(f.name).toBe('Packaged food');
    expect(f.barcode).toBe('42');
  });
});

describe('lookupBarcode', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('sends only the digits of the barcode, with a User-Agent', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => NUTELLA });
    globalThis.fetch = fetchMock as any;
    const f = await lookupBarcode(' 3017620422003 ');
    expect(f?.name).toBe('Nutella');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/api/v2/product/3017620422003.json');
    expect(init.headers['User-Agent']).toMatch(/^calories-from-photo\//);
  });

  it('ignores codes that are too short', async () => {
    const fetchMock = jest.fn();
    globalThis.fetch = fetchMock as any;
    expect(await lookupBarcode('123')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throws a friendly error when offline', async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new TypeError('Network request failed')) as any;
    await expect(lookupBarcode('3017620422003')).rejects.toThrow(/internet/);
  });
});
