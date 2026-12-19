import { useStore } from "../../test-support/suite";
import { createOrder } from "./order";

const store = useStore(101);

describe("createOrder", () => {
  it("starts as a draft", () => expect(createOrder("cus_1").status).toBe("draft"));
  it("starts empty", () => expect(createOrder("cus_1").lines).toEqual([]));
  it("defaults to USD", () => expect(createOrder("cus_1").currency).toBe("USD"));
  it("gives each order its own id", () =>
    expect(createOrder("a").id).not.toBe(createOrder("a").id));
  it("requires a customer", () => {
    expect(createOrder(store().customers[0]?.id ?? "").customerId).toBe("cus_0");
    expect(() => createOrder("  ")).toThrow(/customerId/);
  });
});
