import { test } from "node:test";
import assert from "node:assert/strict";
import { splitClasses, splitVariantSegments } from "../src/split-classes.js";

test("splitClasses: top-level spaces only", () => {
  assert.deepEqual(splitClasses("a b  c"), ["a", "b", "c"]);
});

test("splitClasses: preserves spaces inside [...]", () => {
  assert.deepEqual(splitClasses("bg-[url('x y')] w-4"), [
    "bg-[url('x y')]",
    "w-4",
  ]);
});

test("splitClasses: calc inside brackets", () => {
  assert.deepEqual(splitClasses("w-[calc(1px+2px)] block"), [
    "w-[calc(1px+2px)]",
    "block",
  ]);
});

test("splitVariantSegments: colon inside brackets ignored", () => {
  assert.deepEqual(splitVariantSegments("min-[100px]:flex"), [
    "min-[100px]",
    "flex",
  ]);
});

test("splitVariantSegments: no variants", () => {
  assert.deepEqual(splitVariantSegments("rounded-[4px]"), ["rounded-[4px]"]);
});
