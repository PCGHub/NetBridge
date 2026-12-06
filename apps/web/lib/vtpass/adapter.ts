import { randomUUID } from 'node:crypto';

const sandboxBase = 'https://sandbox.vtpass.com/api';
export const TEST_RECIPIENT = '08011111111';
const networks = {
  'mtn-data': 'MTN', 'glo-data': 'Glo', 'airtel-data': 'Airtel',
  'etisalat-data': '9mobile', '9mobile-data': '9mobile',
} as const;

export type Service = keyof typeof networks;
export type Outcome = 'delivered' | 'failed' | 'pending' | 'unknown';
export type Bundle = {
  service: Service;
  network: typeof networks[Service];
  code: string;
  name: string;
  size: string | null;
  validity: string | null;
  priceKobo: number;
  fixedPrice: boolean;
};

interface Config {
  baseUrl?: string;
  apiKey?: string;
  publicKey?: string;
  secretKey?: string;
}

function object(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

export function kobo(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(String(value).trim());
  if (!match) return null;
  const amount = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return amount > 0 ? amount : null;
}

export function isService(value: string): value is Service {
  return Object.hasOwn(networks, value);
}

export function isApprovedAirtelQuote(bundle: Bundle) {
  return bundle.service === 'airtel-data' && bundle.fixedPrice && bundle.priceKobo === 4999
    && /^25\s*MB$/i.test(bundle.size ?? '') && validVariation(bundle.code);
}

export function validVariation(value: string) {
  return /^[A-Za-z0-9_-]{1,72}$/.test(value);
}

export function reference(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const fields = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return fields.year + fields.month + fields.day + fields.hour + fields.minute + randomUUID().replaceAll('-', '');
}

function cleanText(value: unknown, limit: number) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, limit) : '';
}

export function normalizeBundle(service: Service, raw: unknown): Bundle | null {
  const row = object(raw);
  const code = cleanText(row.variation_code, 100);
  const name = cleanText(row.name, 160);
  const priceKobo = kobo(row.variation_amount);
  if (!validVariation(code) || !name || priceKobo === null) return null;
  return {
    service, network: networks[service], code, name, priceKobo,
    size: name.match(/\b\d+(?:\.\d+)?\s*(?:GB|MB|TB)\b/i)?.[0] ?? null,
    validity: cleanText(row.validity, 40) || name.match(/\b\d+\s*[- ]?\s*(?:hours?|days?|weeks?|months?)\b/i)?.[0] || null,
    fixedPrice: row.fixedPrice === 'Yes' || row.fixedPrice === true,
  };
}

export function classify(raw: unknown, expectedReference: string, expectedKobo: number): Outcome {
  const body = object(raw);
  if (body.requestId !== expectedReference) return 'unknown';
  const transaction = object(object(body.content).transactions);
  const state = transaction.status;
  if (state === 'delivered' && String(body.code) === '000') {
    return kobo(transaction.amount ?? body.amount) === expectedKobo ? 'delivered' : 'unknown';
  }
  if (state === 'failed' || state === 'reversed') return 'failed';
  if (state === 'pending' || state === 'initiated' || String(body.code) === '099') return 'pending';
  return 'unknown';
}

export class VtpassSandbox {
  #keys: { api: string; public: string; secret: string };
  #fetcher: typeof fetch;

  constructor(config: Config, fetcher: typeof fetch = fetch) {
    if (config.baseUrl !== sandboxBase && config.baseUrl !== sandboxBase + '/') throw new Error('SANDBOX_URL_REQUIRED');
    if (!config.apiKey || !config.publicKey || !config.secretKey) throw new Error('SANDBOX_KEYS_REQUIRED');
    this.#keys = { api: config.apiKey, public: config.publicKey, secret: config.secretKey };
    this.#fetcher = fetcher;
  }

  async #request(path: string, body?: object) {
    const response = await this.#fetcher(sandboxBase + '/' + path, {
      method: body ? 'POST' : 'GET',
      headers: body
        ? { 'api-key': this.#keys.api, 'secret-key': this.#keys.secret, 'content-type': 'application/json' }
        : { 'api-key': this.#keys.api, 'public-key': this.#keys.public },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('PROVIDER_UNAVAILABLE');
    return response.json() as Promise<unknown>;
  }

  async services() {
    const payload = object(await this.#request('services?identifier=data'));
    const rows = Array.isArray(payload.content) ? payload.content : null;
    if (!rows) throw new Error('UNEXPECTED_CATALOGUE');
    return [...new Set(rows.map(row => object(row).serviceID).filter(
      (id): id is Service => typeof id === 'string' && isService(id),
    ))];
  }

  async variations(service: Service) {
    if (!isService(service)) throw new Error('INVALID_SERVICE');
    const content = object(object(await this.#request('service-variations?serviceID=' + service)).content);
    const rows = content.varations ?? content.variations;
    if (!Array.isArray(rows)) throw new Error('UNEXPECTED_VARIATIONS');
    const bundles = rows.map(row => normalizeBundle(service, row)).filter((row): row is Bundle => row !== null);
    if (rows.length && !bundles.length) throw new Error('UNEXPECTED_VARIATIONS');
    return bundles;
  }

  async purchase(id: string, bundle: Bundle): Promise<Outcome> {
    if (!/^\d{12}[a-f0-9]{32}$/.test(id) || !isApprovedAirtelQuote(bundle)) {
      throw new Error('INVALID_SANDBOX_ORDER');
    }
    try {
      const response = await this.#request('pay', {
        request_id: id, serviceID: bundle.service, billersCode: TEST_RECIPIENT,
        variation_code: bundle.code, amount: (bundle.priceKobo / 100).toFixed(2), phone: TEST_RECIPIENT,
      });
      // Release only after a separate verification, even if the purchase response says failed.
      const outcome = classify(response, id, bundle.priceKobo);
      return outcome === 'failed' ? 'unknown' : outcome;
    } catch {
      return 'unknown';
    }
  }

  async requery(id: string, priceKobo: number): Promise<Outcome> {
    if (!/^\d{12}[a-f0-9]{32}$/.test(id)) throw new Error('INVALID_REFERENCE');
    try {
      return classify(await this.#request('requery', { request_id: id }), id, priceKobo);
    } catch {
      return 'unknown';
    }
  }
}
