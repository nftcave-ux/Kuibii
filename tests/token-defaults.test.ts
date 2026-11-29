import { expect, test } from "bun:test";
import { allocationTotal, emptyConfig } from "../src/lib/token-utility";

test("new tokens start with no supply split", () => {
  expect(emptyConfig().allocation).toEqual({});
});

test("empty supply split totals zero", () => {
  expect(allocationTotal(emptyConfig().allocation)).toBe(0);
});
