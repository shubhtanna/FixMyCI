import { useStore } from "../../test-support/suite";
import { toggleWish } from "./wishlist";

useStore(218);

const list = { ownerId: "cus_1", skus: [] as string[] };

describe("toggleWish", () => {
  it("adds a SKU", () => expect(toggleWish(list, "JUC-0001").skus).toEqual(["JUC-0001"]));
  it("removes it again", () =>
    expect(toggleWish(toggleWish(list, "JUC-0001"), "JUC-0001").skus).toEqual([]));
  it("keeps order", () =>
    expect(toggleWish(toggleWish(list, "AAA-0001"), "BBB-0002").skus).toEqual([
      "AAA-0001",
      "BBB-0002",
    ]));
  it("validates the SKU", () => expect(() => toggleWish(list, "nope")).toThrow(/invalid SKU/));
  it("does not mutate", () => {
    toggleWish(list, "JUC-0001");
    expect(list.skus).toEqual([]);
  });
});
