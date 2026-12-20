import { describe, expect, it } from "vitest";
import { SandboxWallet, type FakePayment } from "./fixtures/unified-credit-wallet.js";

const order = { id: "order-a", account: "alice", product: "test-pack", amountMinor: 500, currency: "USD", units: 100 };
const paid: FakePayment = { verified: true, orderId: order.id, account: order.account, product: order.product,
  amountMinor: order.amountMinor, currency: order.currency, paymentId: "payment-a", state: "paid" };
const services = {
  literature: { units: 30, providerHolds: { "example-search": 20 } },
  comparison: { units: 40, providerHolds: { "example-search": 10, "example-model": 50 } },
};
const build = () => new SandboxWallet({ "example-search": 100, "example-model": 100 }, services);
function funded() { const w = build(); w.addOrder(order); w.applyPayment(paid); return w; }

describe("offline unified AskRigor service credit contract", () => {
  it("one balance funds different approved services; providers are independent native-unit pools", () => {
    const w = funded();
    w.reserve("alice", "op-a", "literature", 30);
    w.reserve("alice", "op-b", "comparison", 40);
    expect(w.balance("alice")).toEqual({ available: 30, held: 70, consumed: 0 });
    expect(w.provider("example-search")).toEqual({ limit: 100, held: 30, spent: 0 });
    expect(w.provider("example-model")).toEqual({ limit: 100, held: 50, spent: 0 });
    w.finish("alice", "op-a", true, { "example-search": 15 });
    w.finish("alice", "op-b", true, { "example-search": 8, "example-model": 30 });
    expect(w.balance("alice")).toEqual({ available: 30, held: 0, consumed: 70 });
    expect(w.provider("example-search")).toEqual({ limit: 100, held: 0, spent: 23 });
    expect(w.provider("example-model")).toEqual({ limit: 100, held: 0, spent: 30 });
  });
  it("requires matching verified paid facts, rejects forged/mismatched/duplicate-bind payments", () => {
    const w = build(); w.addOrder(order);
    expect(() => w.applyPayment({ ...paid, verified: false })).toThrow();
    for (const patch of [{account:"bob"}, {currency:"EUR"}, {amountMinor:499}, {product:"fake"}]) {
      expect(() => w.applyPayment({ ...paid, ...patch })).toThrow();
    }
    w.applyPayment({ ...paid, state: "pending" });
    expect(w.balance("alice").available).toBe(0);
    w.applyPayment(paid); w.applyPayment(paid);
    expect(w.balance("alice").available).toBe(100);
    w.addOrder({ ...order, id:"other", account:"bob" });
    expect(() => w.applyPayment({ ...paid, orderId:"other", account:"bob" })).toThrow();
    expect(w.balance("bob").available).toBe(0);
  });
  it("binds a verified pending payment to the same account and order without granting credit", () => {
    const w = build();
    w.addOrder(order);
    w.addOrder({ ...order, id: "other", account: "bob" });
    w.applyPayment({ ...paid, state: "pending" });
    expect(() => w.applyPayment({ ...paid, orderId: "other", account: "bob" })).toThrow();
    expect(() => w.applyPayment({ ...paid, paymentId: "another" })).toThrow();
    expect(w.balance("alice").available).toBe(0);
    w.applyPayment(paid);
    expect(w.balance("alice").available).toBe(100);
    expect(w.balance("bob").available).toBe(0);
  });
  it("releases the entire customer hold when one of two funding lots is reversed", () => {
    const w = build();
    w.addOrder({ ...order, units: 10 });
    w.applyPayment(paid);
    w.addOrder({ ...order, id: "order-b" });
    w.applyPayment({ ...paid, orderId: "order-b", paymentId: "payment-b" });
    w.reserve("alice", "split", "literature", 30);
    w.reserve("alice", "unrelated", "comparison", 40);
    w.applyPayment({ ...paid, state: "reversed" });
    w.applyPayment({ ...paid, state: "reversed" });
    expect(w.balance("alice")).toEqual({ available: 60, held: 40, consumed: 0 });
    expect(w.reserve("alice", "split", "literature", 30)).toBe("already-abandoned");
    expect(w.provider("example-search").held).toBe(30);
    w.finish("alice", "split", true, { "example-search": 15 });
    expect(w.provider("example-search")).toEqual({ limit: 100, held: 10, spent: 15 });
    w.finish("alice", "unrelated", true, { "example-search": 7, "example-model": 20 });
    expect(w.balance("alice")).toEqual({ available: 60, held: 0, consumed: 40 });
  });
  it("rejects a second grant that would exceed the exact integer range without mutating either order", () => {
    const w = build();
    w.addOrder({...order, units:Number.MAX_SAFE_INTEGER});
    w.applyPayment(paid);
    w.addOrder({...order, id:"order-b", units:1});
    expect(() => w.applyPayment({...paid, orderId:"order-b", paymentId:"payment-b"})).toThrow();
    expect(w.balance("alice").available).toBe(Number.MAX_SAFE_INTEGER);
  });
  it("reserves multi-provider capacity atomically and rejects unapproved service/price/account/overspend", async () => {
    const w = funded();
    expect(() => w.reserve("alice","bad","unknown",1)).toThrow();
    expect(() => w.reserve("alice","bad","literature",29)).toThrow();
    expect(() => w.reserve("bob","bad","literature",30)).toThrow();
    const attempts = await Promise.allSettled([1,2,3].map(n => Promise.resolve().then(() =>
      w.reserve("alice", "request-"+n, "comparison",40))));
    expect(attempts.filter(x => x.status === "fulfilled")).toHaveLength(2);
    expect(w.balance("alice")).toEqual({available:20,held:80,consumed:0});
    expect(w.provider("example-search").held).toBe(20);
    expect(w.provider("example-model").held).toBe(100);
    expect(() => w.reserve("alice","another","literature",30)).toThrow();
    expect(w.provider("example-search").held).toBe(20);
  });
  it("fails cleanly when one provider is exhausted, even with a funded user", () => {
    const w = new SandboxWallet({"example-search":100,"example-model":49},services);
    w.addOrder(order); w.applyPayment(paid);
    expect(() => w.reserve("alice","blocked","comparison",40)).toThrow();
    expect(w.provider("example-search").held).toBe(0);
    expect(w.balance("alice").available).toBe(100);
  });
  it("idempotent operation retries, no charge on failure, actual provider cost still recorded", () => {
    const w = funded(); expect(w.reserve("alice","op","comparison",40)).toBe("reserved");
    expect(w.reserve("alice","op","comparison",40)).toBe("already-reserved");
    expect(() => w.reserve("bob","op","comparison",40)).toThrow();
    expect(() => w.reserve("alice","op","literature",30)).toThrow();
    expect(() => w.finish("bob","op",true,{"example-search":0,"example-model":0})).toThrow();
    w.finish("alice","op",false,{"example-search":5,"example-model":33});
    w.finish("alice","op",false,{"example-search":5,"example-model":33});
    expect(() => w.finish("alice","op",true,{"example-search":5,"example-model":33})).toThrow();
    expect(w.reserve("alice","op","comparison",40)).toBe("already-finished");
    expect(w.balance("alice")).toEqual({available:100,held:0,consumed:0});
    expect(w.provider("example-model")).toEqual({limit:100,held:0,spent:33});
  });
  it("records provider overruns instead of erasing spend; never charges more than accepted price", () => {
    const w = funded(); w.reserve("alice","op","comparison",40);
    w.finish("alice","op",true,{"example-search":12,"example-model":101});
    expect(w.balance("alice").consumed).toBe(40);
    expect(w.provider("example-model").spent).toBe(101);
    expect(() => w.reserve("alice","other","comparison",40)).toThrow();
  });
  it("refund/chargeback arriving before paid prevents later grant; unrelated paid lots survive", () => {
    const w = build(); w.addOrder(order);
    w.applyPayment({...paid,state:"reversed"}); w.applyPayment(paid);
    expect(w.balance("alice").available).toBe(0);
    w.addOrder({...order,id:"order-b"});
    w.applyPayment({...paid,orderId:"order-b",paymentId:"payment-b"});
    w.applyPayment({...paid,state:"reversed"});
    expect(w.balance("alice").available).toBe(100);
  });
  it("reversals withdraw only that lot; consumed credits go to reconciliation; in-flight provider holds stay", () => {
    const w = funded();
    w.addOrder({...order,id:"order-b"}); w.applyPayment({...paid,orderId:"order-b",paymentId:"payment-b"});
    w.reserve("alice","done","literature",30);
    w.finish("alice","done",true,{"example-search":10});
    w.reserve("alice","inflight","comparison",40);
    w.applyPayment({...paid,state:"reversed"});
    expect(w.reconciliation("payment-a")).toBe(30);
    expect(w.balance("alice").available).toBe(100);
    expect(w.provider("example-model").held).toBe(50);
    w.finish("alice","inflight",true,{"example-search":5,"example-model":20});
    expect(w.balance("alice").available).toBe(100);
    expect(w.provider("example-model").spent).toBe(20);
  });
  it("unknown actual consumption never releases a provider reservation or charges a user", () => {
    const w = funded(); w.reserve("alice","op","comparison",40);
    expect(() => w.finish("alice","op",false,{"example-search":0})).toThrow();
    expect(w.provider("example-model").held).toBe(50);
    expect(w.balance("alice").consumed).toBe(0);
  });
  it("cancellation releases user hold immediately but fences late results and retains provider holds until actual usage known", () => {
    const w = funded(); w.reserve("alice","op","comparison",40);
    expect(() => w.abandon("bob","op")).toThrow();
    w.abandon("alice","op"); w.abandon("alice","op");
    expect(w.balance("alice")).toEqual({available:100,held:0,consumed:0});
    expect(w.provider("example-model").held).toBe(50);
    expect(w.reserve("alice","op","comparison",40)).toBe("already-abandoned");
    w.finish("alice","op",true,{"example-search":3,"example-model":35});
    expect(w.balance("alice")).toEqual({available:100,held:0,consumed:0});
    expect(w.provider("example-model")).toEqual({limit:100,spent:35,held:0});
  });
});
