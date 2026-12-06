import { markdownToPlainText } from "../src/lib/markdownToPlainText";

describe("markdownToPlainText", () => {
  it("drops bold and italic markers, keeping the words", () => {
    expect(markdownToPlainText("**Άννα** και __Νίκος__")).toBe("Άννα και Νίκος");
    expect(markdownToPlainText("*αύριο* και _μεθαύριο_")).toBe("αύριο και μεθαύριο");
  });

  it("drops bullet markers but keeps the line breaks between items", () => {
    expect(markdownToPlainText("Λίστα:\n- γάλα\n* ψωμί\n+ αυγά")).toBe("Λίστα:\nγάλα\nψωμί\nαυγά");
  });

  it("keeps the numbers of an ordered list", () => {
    expect(markdownToPlainText("1. γιατρός\n2. φαρμακείο")).toBe("1. γιατρός\n2. φαρμακείο");
  });

  it("reads a link or image as its text, without the URL", () => {
    expect(markdownToPlainText("Δες [εδώ](https://example.com) ή ![χάρτης](a.png)")).toBe(
      "Δες εδώ ή χάρτης",
    );
  });

  it("drops heading hashes and blockquote markers", () => {
    expect(markdownToPlainText("## Αύριο\n> σημείωση")).toBe("Αύριο\nσημείωση");
  });

  it("keeps code without backticks or fences", () => {
    expect(markdownToPlainText("Τρέξε `npm test`")).toBe("Τρέξε npm test");
    expect(markdownToPlainText("```js\nconst a = 1;\n```")).toBe("const a = 1;");
  });

  it("leaves plain text, times and lone symbols alone", () => {
    expect(markdownToPlainText("Στις 10:00, 2 * 3 = 6, snake_case_name")).toBe(
      "Στις 10:00, 2 * 3 = 6, snake_case_name",
    );
  });

  it("collapses runs of blank lines and trims", () => {
    expect(markdownToPlainText("\nΈνα\n\n\n\nΔύο\n")).toBe("Ένα\n\nΔύο");
  });
});
