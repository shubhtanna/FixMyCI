import { useStore } from "../../test-support/suite";
import { pickProduct } from "../../test-support/seed";
import { addItem, emptyCart, setQuantity } from "./cart";
import { applyCoupon, couponDiscount } from "./coupons";
import { reserve } from "./inventory";
import { cartSubtotal } from "./pricing";

const store = useStore(220);

const coupon = {
  code: "orange10",
  percent: 10,
  minSubtotalCents: 2000,
  expiresAt: "2030-01-01T00:00:00Z",
};
const now = new Date("2026-06-01T00:00:00Z");

describe("a full cart journey", () => {
  const build = () => {
    const a = pickProduct(store(), "fruit", 3);
    const b = pickProduct(store(), "snacks", 5);
    let c = addItem(emptyCart("cus_9"), { sku: a.sku, quantity: 1, unitPriceCents: a.priceCents });
    c = addItem(c, { sku: b.sku, quantity: 1, unitPriceCents: b.priceCents });
    return { c, a, b };
  };
  it("builds a two-line cart", () => expect(build().c.items).toHaveLength(2));
  it("updates quantities", () => {
    const { c, a } = build();
    expect(setQuantity(c, a.sku, 1).items).toHaveLength(2);
  });
  it("applies a coupon when big enough", () => {
    const { c } = build();
    const big = addItem(c, { sku: "BIG-0001", quantity: 1, unitPriceCents: 5000 });
    expect(couponDiscount(applyCoupon(big, coupon, now), [coupon])).toBe(
      Math.round(cartSubtotal(big) / 10),
    );
  });
  it("reserves seeded stock", () => {
    const { c, a } = build();
    const stock = new Map(store().products.map((p) => [p.sku, p.stock]));
    expect(reserve(c, stock).get(a.sku)).toBe(a.stock - 1);
  });
  it("totals the cart", () => {
    const { c, a, b } = build();
    expect(cartSubtotal(c)).toBe(a.priceCents + b.priceCents);
  });
});
