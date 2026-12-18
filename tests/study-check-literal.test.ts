import { describe, expect, it } from "vitest";

import { studyLiteral } from "../packages/sources/src/study-check-literal.js";

function read(text: string, printed: string, role: Parameters<typeof studyLiteral>[3] = "number") {
  return studyLiteral(text, text.indexOf(printed), printed, role);
}

describe("reviewer-selected printed numbers", () => {
  it("verifies exact UTF-16 positions before normalizing digits or signs", () => {
    const text = "📊 −𝟠.٥٠";
    expect(studyLiteral(text, 3, "−𝟠.٥٠", "number")).toBe("-8.50");
    expect(studyLiteral(text, 2, "−𝟠.٥٠", "number")).toBeUndefined();
    expect(studyLiteral(text, 3, "-8.50", "number")).toBeUndefined();
    for (const start of [-1, 0.1, NaN, Infinity, 1, 2 ** 54]) {
      expect(studyLiteral("9", start, "9", "number")).toBeUndefined();
    }
    const long = "4".repeat(33);
    expect(read(long, long)).toBeUndefined();
    expect(read("", "")).toBeUndefined();
    expect(read("８７", "８", "count")).toBeUndefined();
    expect(read("𝟙8", "8", "count")).toBeUndefined();
  });

  it("keeps the precision, role and sign in ordinary table and paragraph forms", () => {
    expect(read("Arm (n=81)", "81", "count")).toBe("81");
    expect(read("n = ٨", "٨", "count")).toBe("8");
    expect(read("8 (20)", "8", "count")).toBe("8");
    expect(read("8 (20)", "20", "percent")).toBe("20");
    expect(read("42.86% (3/7)", "42.86", "percent")).toBe("42.86");
    expect(read("42.86% (3/7)", "3/7", "fraction")).toBe("3/7");
    expect(read("6/13, 46.15%", "46.15", "percent")).toBe("46.15");
    expect(read("| ٢/٣ |", "٢/٣", "fraction")).toBe("2/3");
    expect(read("(.7, 0.900)", ".7")).toBe("0.7");
    expect(read("(-.35, +.41)", "-.35")).toBe("-0.35");
    expect(read("(-.35, +.41)", "+.41")).toBe("+0.41");
    expect(read("−.8", "−.8")).toBe("-0.8");
    expect(read("(–0.6, 1.2)", "–0.6")).toBe("-0.6");
    expect(read("0.007", "0.007")).toBe("0.007");
    expect(read("3.00%.", "3.00")).toBe("3.00");
    expect(read("12^{a}", "12", "count")).toBe("12");
  });

  it("requires an entire fraction, an unsigned integer count and the appropriate unit", () => {
    for (const sign of ["%", "٪", "％"]) {
      expect(read("3 " + sign, "3", "count")).toBeUndefined();
      expect(read("3" + sign, "3", "percent")).toBe("3");
      expect(read("1/3" + sign, "1/3", "fraction")).toBeUndefined();
      expect(read("3" + sign, "3" + sign, "percent")).toBeUndefined();
    }
    for (const literal of ["+9", "-9", "9.0", ".7", "−4", "8/9", "09"]) {
      expect(read(literal, literal, "count"), literal).toBeUndefined();
    }
    for (const literal of ["1 / 9", "-1/9", "3.5/9", "3", "1/2/3"]) {
      expect(read(literal, literal, "fraction"), literal).toBeUndefined();
    }
    for (const literal of ["2.345", "10.000", "1,234", "4e5", "5.", "1.2.3", "⅓"]) {
      expect(read(literal, literal), literal).toBeUndefined();
    }
  });

  it("rejects either piece of a range, grouped number or compound expression", () => {
    const separators = [
      " × ",
      " x ",
      "X",
      " * ",
      " ÷ ",
      "·",
      " / ",
      "/",
      " ∕ ",
      "⁄",
      "+",
      "−",
      "±",
      "–",
      " : ",
      "^",
      " e ",
      " ",
      " ",
      " ",
      " ",
      "’",
      ",",
      ".",
      "٫",
      "٬",
      "\u200b"
    ];
    for (const separator of separators) {
      const text = "9" + separator + "23";
      for (const printed of ["9", "23"]) expect(read(text, printed), text).toBeUndefined();
    }
    expect(read("4 –8", "–8")).toBeUndefined();
    expect(read("4 −8", "−8")).toBeUndefined();
    expect(read("4–8", "–8")).toBeUndefined();
    expect(read("9.75", ".75")).toBeUndefined();
    expect(read("9/23/5", "9/23", "fraction")).toBeUndefined();
    expect(read("9/23/5", "23/5", "fraction")).toBeUndefined();
    expect(read("7 × 10⁻²", "10")).toBeUndefined();
    expect(read("2^{9}", "9")).toBeUndefined();
  });

  it("refuses comparisons, approximations, missing signs and partial tokens", () => {
    for (const text of [
      "<9",
      "≠ 9",
      "≤9",
      "∼ 9",
      "≈9",
      "~ 9",
      "≥ 9",
      "n >= 9",
      "n < = 9",
      "9% ≤ x",
      "9 ≥ n",
      "9 x 10",
      "9e-4",
      "9 × 10⁻²",
      "− 9",
      "9²",
      "9^{2}",
      "9½",
      "9‰",
      "p9",
      "9mg",
      ".9",
      "±9",
      "9%%"
    ]) {
      expect(read(text, "9"), text).toBeUndefined();
    }
  });
});

it("does not split numeric punctuation in other writing systems", () => {
  for (const separator of ["．", "，", "：", "﹒", "﹐", "﹕"]) {
    const s = "１" + separator + "５";
    expect(read(s, "１")).toBeUndefined();
    expect(read(s, "５")).toBeUndefined();
  }
});
