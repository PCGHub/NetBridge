import { validNigerianMsisdn, validateIdempotencyKey, type AllocationStatus } from '@netbridge/core';

export interface DataProduct {
  id: string;
  operator: 'MTN' | 'GLO' | 'AIRTEL' | '9MOBILE';
  sizeMb: number;
  costKobo: number;
  validityDays: number;
  simulated: true;
}

interface OrderInput {
  reference: string;
  productId: string;
  msisdn: string;
}

export interface ProviderOrder extends OrderInput {
  status: AllocationStatus;
  simulated: true;
}

export interface DataProvider {
  readonly id: string;
  catalogue(): Promise<DataProduct[]>;
  purchase(input: OrderInput): Promise<ProviderOrder>;
  query(reference: string): Promise<ProviderOrder | undefined>;
}

/** In-memory demonstration only. Orders are local to this instance. */
export class SimulatedProvider implements DataProvider {
  readonly id = 'simulation';
  private readonly orders = new Map<string, ProviderOrder>();

  async catalogue(): Promise<DataProduct[]> {
    return [
      { id: 'sim-mtn-100', operator: 'MTN', sizeMb: 100, costKobo: 10000, validityDays: 1, simulated: true },
      { id: 'sim-glo-100', operator: 'GLO', sizeMb: 100, costKobo: 10000, validityDays: 1, simulated: true },
    ];
  }

  async purchase(input: OrderInput): Promise<ProviderOrder> {
    const { reference, productId, msisdn } = input;
    if (!validateIdempotencyKey(reference)) throw new Error('INVALID_REFERENCE');
    if (!validNigerianMsisdn(msisdn)) throw new Error('INVALID_MSISDN');

    const products = await this.catalogue();
    if (!products.some(product => product.id === productId)) throw new Error('UNKNOWN_PRODUCT');

    // Keep lookup and insertion synchronous so concurrent calls cannot overwrite an order.
    const previous = this.orders.get(reference);
    if (previous) {
      if (previous.msisdn !== msisdn || previous.productId !== productId) {
        throw new Error('IDEMPOTENCY_CONFLICT');
      }
      return { ...previous };
    }

    let status: AllocationStatus = 'delivered';
    if (reference.startsWith('unknown-')) status = 'unknown';
    if (reference.startsWith('failed-')) status = 'failed';

    const order: ProviderOrder = { reference, productId, msisdn, status, simulated: true };
    this.orders.set(reference, order);
    return { ...order };
  }

  async query(reference: string): Promise<ProviderOrder | undefined> {
    const order = this.orders.get(reference);
    return order && { ...order };
  }
}
