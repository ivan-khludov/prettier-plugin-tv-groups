import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyClass } from "../src/classify-class.js";

test("classifyClass: bare utilities are base", () => {
  assert.equal(classifyClass("flex"), "base");
  assert.equal(classifyClass("peer"), "base");
});

test("classifyClass: responsive", () => {
  assert.equal(classifyClass("sm:flex"), "responsive");
  assert.equal(classifyClass("max-lg:grid"), "responsive");
  assert.equal(classifyClass("min-[100px]:block"), "responsive");
});

test("classifyClass: dark and hover", () => {
  assert.equal(classifyClass("dark:bg-black"), "dark");
  assert.equal(classifyClass("hover:underline"), "hover");
});

test("classifyClass: focus-visible before focus", () => {
  assert.equal(classifyClass("focus-visible:ring"), "focus-visible");
});

test("classifyClass: aria and data", () => {
  assert.equal(classifyClass("aria-invalid:ring"), "aria");
  assert.equal(classifyClass("data-checked:bg"), "data");
});

test("classifyClass: group-has and peer", () => {
  assert.equal(
    classifyClass("group-has-disabled/field:opacity-50"),
    "group-has",
  );
  assert.equal(classifyClass("peer-focus-visible:ring"), "peer");
});

test("classifyClass: unknown variant -> other", () => {
  assert.equal(classifyClass("custom-variant:foo"), "other");
});
