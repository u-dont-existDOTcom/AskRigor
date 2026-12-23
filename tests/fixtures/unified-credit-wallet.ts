/**
 * Test-only executable specification. No server imports, persistence, network or payments.
 * Verified payment means the fixture asserts an authoritative payment snapshot, NOT signature verification.
 * Synchronous in-process transactions only: real SQL locking/idempotency must be tested separately.
 */
type Amounts = Readonly<Record<string, number>>;
type Service = { units: number; providerHolds: Amounts };
type Order = { id: string; account: string; product: string; amountMinor: number; currency: string; units: number };
export type FakePayment = { verified: boolean; orderId: string; account: string; product: string;
  amountMinor: number; currency: string; paymentId: string; state: "pending" | "paid" | "reversed" };
type Lot = { order: Order; spent: number; held: number; reversed: boolean };
type Pool = { limit: number; held: number; spent: number };
type Allocation = { lot: Lot; amount: number };
type Operation = { account: string; service: string; price: number; reserves: Amounts; allocations: Allocation[];
  abandoned?: boolean; outcome?: { usable: boolean; actual: Amounts } };

function demand(condition: unknown): asserts condition {
  if (!condition) throw Error("Invalid, unavailable or conflicting transaction");
}
const integer = (n: number) => Number.isSafeInteger(n) && n >= 0;
const positive = (n: number) => integer(n) && n > 0;
const sameAmounts = (a: Amounts, b: Amounts) => Object.keys(a).length === Object.keys(b).length &&
  Object.entries(a).every(([k, v]) => Object.hasOwn(b, k) && b[k] === v);

export class SandboxWallet {
  private orders = new Map<string, Order>();
  private payments = new Map<string, string>();
  private orderPayments = new Map<string, string>();
  private lots = new Map<string, Lot>();
  private reversed = new Set<string>();
  private pools = new Map<string, Pool>();
  private services = new Map<string, Service>();
  private operations = new Map<string, Operation>();

  constructor(limits: Amounts, services: Readonly<Record<string, Service>>) {
    for (const [key, limit] of Object.entries(limits)) {
      demand(integer(limit)); this.pools.set(key, {limit, held:0, spent:0});
    }
    for (const [key, service] of Object.entries(services)) {
      demand(positive(service.units) && Object.entries(service.providerHolds).length > 0 &&
        Object.entries(service.providerHolds).every(([pool, amount]) => this.pools.has(pool) && positive(amount)));
      this.services.set(key, { units: service.units, providerHolds: {...service.providerHolds} });
    }
  }

  addOrder(order: Order) {
    demand(!this.orders.has(order.id) && order.id && order.account && order.product && order.currency &&
      positive(order.amountMinor) && positive(order.units));
    this.orders.set(order.id, {...order});
  }

  applyPayment(payment: FakePayment) {
    const order = this.orders.get(payment.orderId);
    demand(payment.verified === true && order && payment.paymentId && order.account === payment.account &&
      order.product === payment.product && order.currency === payment.currency && order.amountMinor === payment.amountMinor &&
      ["pending","paid","reversed"].includes(payment.state));
    demand(!this.payments.has(payment.paymentId) || this.payments.get(payment.paymentId) === order.id);
    demand(!this.orderPayments.has(order.id) || this.orderPayments.get(order.id) === payment.paymentId);
    const lot = this.lots.get(payment.paymentId);
    if (payment.state === "paid" && !lot && !this.reversed.has(payment.paymentId)) {
      let total = order.units;
      for (const existing of this.lots.values()) if (existing.order.account === order.account) {
        demand(existing.order.units <= Number.MAX_SAFE_INTEGER - total);
        total += existing.order.units;
      }
    }
    this.payments.set(payment.paymentId, order.id);
    this.orderPayments.set(order.id, payment.paymentId);
    if (payment.state === "pending") return;
    if (payment.state === "reversed") {
      this.reversed.add(payment.paymentId);
      if (lot && !lot.reversed) {
        lot.reversed = true;
        // A split reservation can no longer settle. Free the other lots now,
        // keeping the supplier hold until actual use is known.
        for (const [id, op] of this.operations) {
          if (op.allocations.some(part => part.lot === lot)) this.abandon(order.account, id);
        }
      }
    } else if (!lot && !this.reversed.has(payment.paymentId)) {
      this.lots.set(payment.paymentId, {order, spent:0, held:0, reversed:false});
    }
  }

  balance(account: string) {
    let available = 0, held = 0, consumed = 0;
    for (const lot of this.lots.values()) if (lot.order.account === account) {
      consumed += lot.spent;
      if (!lot.reversed) {
        held += lot.held;
        available += lot.order.units - lot.spent - lot.held;
      }
    }
    return {available, held, consumed};
  }

  provider(pool: string): Readonly<Pool> {
    const found = this.pools.get(pool); demand(found);
    return {...found};
  }

  reconciliation(paymentId: string): number {
    const lot = this.lots.get(paymentId); return lot?.reversed ? lot.spent : 0;
  }

  reserve(account: string, id: string, serviceName: string, acceptedPrice: number) {
    const service = this.services.get(serviceName);
    demand(id && service && service.units === acceptedPrice);
    const old = this.operations.get(id);
    if (old) {
      demand(old.account === account && old.service === serviceName && old.price === acceptedPrice);
      return old.outcome ? "already-finished" : old.abandoned ? "already-abandoned" : "already-reserved";
    }
    const allocations: Allocation[] = [];
    let needed = acceptedPrice;
    for (const lot of this.lots.values()) if (!lot.reversed && lot.order.account === account && needed > 0) {
      const amount = Math.min(needed, lot.order.units - lot.spent - lot.held);
      if (amount > 0) {allocations.push({lot, amount}); needed -= amount;}
    }
    demand(needed === 0);
    // Validate every pool BEFORE touching either ledger.
    for (const [key, amount] of Object.entries(service.providerHolds)) {
      const pool = this.pools.get(key)!;
      demand(amount <= pool.limit - pool.spent - pool.held);
    }
    for (const allocation of allocations) allocation.lot.held += allocation.amount;
    for (const [key, amount] of Object.entries(service.providerHolds)) this.pools.get(key)!.held += amount;
    this.operations.set(id, {account, service:serviceName, price:acceptedPrice,
      reserves:{...service.providerHolds}, allocations});
    return "reserved";
  }

  abandon(account: string, id: string) {
    const op = this.operations.get(id);
    demand(op && op.account === account);
    if (op.abandoned || op.outcome) return;
    for (const allocation of op.allocations) allocation.lot.held -= allocation.amount;
    op.abandoned = true;
    // Unknown real provider usage stays reserved until reconciled. Late results cannot charge the user.
  }

  finish(account: string, id: string, usable: boolean, actual: Amounts) {
    const op = this.operations.get(id);
    demand(op && op.account === account && typeof usable === "boolean" &&
      Object.keys(actual).length === Object.keys(op.reserves).length &&
      Object.keys(op.reserves).every(key => Object.hasOwn(actual,key) && integer(actual[key]!)));
    if (op.outcome) {
      demand(op.outcome.usable === usable && sameAmounts(op.outcome.actual,actual));
      return;
    }
    for (const [key, amount] of Object.entries(actual))
      demand(integer(this.pools.get(key)!.spent + amount));
    const charge = usable && !op.abandoned && op.allocations.every(allocation => !allocation.lot.reversed);
    if (!op.abandoned) for (const allocation of op.allocations) {
      allocation.lot.held -= allocation.amount;
      if (charge) allocation.lot.spent += allocation.amount;
    }
    for (const [key, amount] of Object.entries(op.reserves)) {
      const pool = this.pools.get(key)!;
      pool.held -= amount; pool.spent += actual[key]!;
    }
    op.outcome = {usable, actual:{...actual}};
  }
}
