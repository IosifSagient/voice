import { floatingBarLayout } from "../src/lib/floatingBar";

describe("floatingBarLayout", () => {
  it("sits on the inset of a device with a home indicator", () => {
    expect(floatingBarLayout(34)).toEqual({
      barBottom: 34,
      scrollClearance: 112,
      chatDock: 104,
      undoBottom: 104,
    });
  });

  it("keeps a 16 margin on a device with no inset", () => {
    expect(floatingBarLayout(0)).toEqual({
      barBottom: 16,
      scrollClearance: 94,
      chatDock: 86,
      undoBottom: 86,
    });
  });
});
