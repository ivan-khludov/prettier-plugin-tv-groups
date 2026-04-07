import { GROUP_ORDER } from "./group-order.js";
import { splitVariantSegments } from "./split-classes.js";

const BREAKPOINTS = new Set([
  "sm",
  "md",
  "lg",
  "xl",
  "2xl",
  "3xl",
  "4xl",
  "5xl",
  "6xl",
  "7xl",
  "8xl",
]);

/**
 * Longest-prefix rules: [prefix, groupId]. Sorted by prefix length descending.
 */
const PREFIX_RULES = [
  ["placeholder-shown", "placeholder-shown"],
  ["focus-visible", "focus-visible"],
  ["in-range", "in-range"],
  ["out-of-range", "out-of-range"],
  ["read-only", "read-only"],
  ["motion-safe", "motion-safe"],
  ["motion-reduce", "motion-reduce"],
  ["contrast-more", "contrast-more"],
  ["contrast-less", "contrast-less"],
  ["indeterminate", "indeterminate"],
  ["placeholder", "placeholder"],
  ["autofill", "autofill"],
  ["landscape", "landscape"],
  ["portrait", "portrait"],
  ["pagination", "pagination"],
  ["selected", "selected"],
  ["required", "required"],
  ["invalid", "invalid"],
  ["default", "default"],
  ["disabled", "disabled"],
  ["enabled", "enabled"],
  ["checked", "checked"],
  ["pressed", "pressed"],
  ["empty", "empty"],
  ["only", "only"],
  ["odd", "odd"],
  ["even", "even"],
  ["first", "first"],
  ["last", "last"],
  ["open", "open"],
  ["closed", "closed"],
  ["valid", "valid"],
  ["before", "before"],
  ["after", "after"],
  ["print", "print"],
  ["file", "file"],
  ["dark", "dark"],
  ["rtl", "rtl"],
  ["ltr", "ltr"],
  ["hover", "hover"],
  ["focus", "focus"],
  ["active", "active"],
].sort((a, b) => b[0].length - a[0].length);

/**
 * @param {string} seg
 */
function isResponsiveVariant(seg) {
  if (BREAKPOINTS.has(seg)) {
    return true;
  }

  if (/^max-/.test(seg)) {
    return true;
  }

  if (/^min-/.test(seg)) {
    return true;
  }

  return false;
}

/**
 * Map one Tailwind class token to a group id (see GROUP_ORDER).
 *
 * @param {string} className
 * @returns {string}
 */
export function classifyClass(className) {
  const segments = splitVariantSegments(className.trim());

  if (segments.length <= 1) {
    return "base";
  }

  const first = segments[0];

  if (!first) {
    return "base";
  }

  if (isResponsiveVariant(first)) {
    return "responsive";
  }

  if (first.startsWith("@")) {
    return first.includes("[") ? "supports-arbitrary" : "supports";
  }

  if (first.startsWith("supports-")) {
    return first.includes("[") ? "supports-arbitrary" : "supports";
  }

  if (first.startsWith("group-has")) {
    return "group-has";
  }

  if (first === "peer" || first.startsWith("peer-")) {
    return "peer";
  }

  if (first === "has" || first.startsWith("has-")) {
    return "has";
  }

  if (first === "not" || first.startsWith("not-")) {
    return "not";
  }

  if (first.startsWith("aria-") || first === "aria") {
    return "aria";
  }

  if (first.startsWith("data-") || first === "data") {
    return "data";
  }

  for (const [prefix, group] of PREFIX_RULES) {
    if (first === prefix || first.startsWith(`${prefix}-`)) {
      return group;
    }
  }

  return "other";
}

/**
 * Stable bucket order from GROUP_ORDER; within each bucket, first-seen order.
 *
 * @param {string[]} classTokens
 * @returns {string[]}
 */
export function buildGroupedStrings(classTokens) {
  /** @type {Map<string, string[]>} */
  const buckets = new Map();

  for (const id of GROUP_ORDER) {
    buckets.set(id, []);
  }

  for (const tok of classTokens) {
    if (!tok.trim()) {
      continue;
    }

    const g = classifyClass(tok);
    const list = buckets.get(g);

    if (list) {
      list.push(tok);
    } else {
      buckets.get("other").push(tok);
    }
  }

  /** @type {string[]} */
  const out = [];

  for (const id of GROUP_ORDER) {
    const list = buckets.get(id);

    if (list.length) {
      out.push(list.join(" "));
    }
  }

  return out;
}
