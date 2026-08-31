import { buildGroupedStrings } from "./classify-class.js";
import { splitClasses } from "./split-classes.js";

const SKIP_KEYS = new Set([
  "loc",
  "range",
  "start",
  "end",
  "tokens",
  "comments",
  "errors",
  "extra",
]);

/**
 * @param {any} options - Prettier options (may include tvGroupsFunctionNames)
 * @returns {Set<string>}
 */
function getCalleeNamesSet(options) {
  let list = options?.tvGroupsFunctionNames;

  if (!Array.isArray(list)) {
    list = ["tv"];
  }

  return new Set(list.filter((x) => typeof x === "string" && x.length > 0));
}

/**
 * @param {any} node
 * @returns {string | null}
 */
function stringLiteralValue(node) {
  if (!node) {
    return null;
  }

  if (
    node.type === "Literal" &&
    typeof node.value === "string" &&
    !("regex" in node && node.regex)
  ) {
    return node.value;
  }

  if (node.type === "StringLiteral") {
    return node.value;
  }

  return null;
}

/**
 * @param {any} node
 * @param {(node: any) => void} fn
 */
function walkNode(node, fn) {
  if (!node || typeof node !== "object") {
    return;
  }

  if (!("type" in node)) {
    return;
  }

  fn(node);

  for (const key of Object.keys(node)) {
    if (SKIP_KEYS.has(key)) {
      continue;
    }

    const v = node[key];

    if (Array.isArray(v)) {
      for (const item of v) {
        walkNode(item, fn);
      }
    } else if (v && typeof v === "object" && "type" in v) {
      walkNode(v, fn);
    }
  }
}

/**
 * @param {any} value
 * @returns {{ parts: string[] } | null}
 */
function extractStringPartsFromBaseValue(value) {
  if (!value) {
    return null;
  }

  const single = stringLiteralValue(value);

  if (single !== null) {
    return { parts: [single] };
  }

  if (value.type === "ArrayExpression") {
    /** @type {string[]} */
    const parts = [];

    for (const el of value.elements) {
      const s = stringLiteralValue(el);

      if (s === null) {
        return null;
      }

      parts.push(s);
    }

    return { parts };
  }

  return null;
}

/**
 * @param {any} objectExpr
 * @returns {any | null}
 */
function isObjectProperty(prop) {
  return prop && (prop.type === "Property" || prop.type === "ObjectProperty");
}

function findBaseProperty(objectExpr) {
  if (!objectExpr || objectExpr.type !== "ObjectExpression") {
    return null;
  }

  for (const prop of objectExpr.properties) {
    if (!isObjectProperty(prop) || prop.computed) {
      continue;
    }

    const key = prop.key;
    let name = null;

    if (key.type === "Identifier") {
      name = key.name;
    } else if (key.type === "Literal" && typeof key.value === "string") {
      name = key.value;
    }

    if (name === "base") {
      return prop;
    }
  }

  return null;
}

/**
 * Join every `base` array element into one class string, then tokenize once and bucket by group.
 *
 * @param {string[]} parts
 */
function regroupBaseParts(parts) {
  const merged = parts
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
    .join(" ");

  if (!merged) {
    return [];
  }

  return buildGroupedStrings(splitClasses(merged));
}

/**
 * @param {any} node
 * @returns {{ start: number, end: number } | null}
 */
function nodeSpan(node) {
  if (!node || typeof node !== "object") {
    return null;
  }

  if (typeof node.start === "number" && typeof node.end === "number") {
    return { start: node.start, end: node.end };
  }

  if (
    Array.isArray(node.range) &&
    typeof node.range[0] === "number" &&
    typeof node.range[1] === "number"
  ) {
    return { start: node.range[0], end: node.range[1] };
  }

  return null;
}

/**
 * @param {any} call
 * @param {Set<string>} functionNames
 * @returns {{ baseProp: any, grouped: string[] } | null}
 */
function getTvBaseRegroup(call, functionNames) {
  if (call.type !== "CallExpression") {
    return null;
  }

  const { callee, arguments: args } = call;

  if (
    !callee ||
    callee.type !== "Identifier" ||
    !functionNames.has(callee.name)
  ) {
    return null;
  }

  if (!args.length) {
    return null;
  }

  const baseProp = findBaseProperty(args[0]);

  if (!baseProp) {
    return null;
  }

  const extracted = extractStringPartsFromBaseValue(baseProp.value);

  if (!extracted) {
    return null;
  }

  const grouped = regroupBaseParts(extracted.parts);

  if (!grouped.length) {
    return null;
  }

  if (baseProp.value.type === "ArrayExpression") {
    const cur = [];
    let ok = true;

    for (const el of baseProp.value.elements) {
      const s = stringLiteralValue(el);

      if (s === null) {
        ok = false;
        break;
      }

      cur.push(s);
    }

    if (ok && JSON.stringify(cur) === JSON.stringify(grouped)) {
      return null;
    }
  }

  return { baseProp, grouped };
}

/**
 * Source spans of `tv().base` values that need regrouping. Used to rewrite
 * text *before* prettier-plugin-tailwindcss sorts classes.
 *
 * @param {any} ast
 * @param {any} [options]
 * @returns {{ start: number, end: number, grouped: string[] }[]}
 */
export function collectTvBaseReplacements(ast, options) {
  const root = ast?.type === "File" ? ast.program : ast;

  if (!root || root.type !== "Program") {
    return [];
  }

  const functionNames = getCalleeNamesSet(options ?? {});

  if (functionNames.size === 0) {
    return [];
  }

  /** @type {{ start: number, end: number, grouped: string[] }[]} */
  const replacements = [];

  walkNode(root, (node) => {
    if (node.type !== "CallExpression") {
      return;
    }

    const regroup = getTvBaseRegroup(node, functionNames);

    if (!regroup) {
      return;
    }

    const span = nodeSpan(regroup.baseProp.value);

    if (!span) {
      return;
    }

    replacements.push({ ...span, grouped: regroup.grouped });
  });

  return replacements;
}

/**
 * @param {any} call
 * @param {Set<string>} functionNames
 */
function tryTransformTvCall(call, functionNames) {
  const regroup = getTvBaseRegroup(call, functionNames);

  if (!regroup) {
    return false;
  }

  const previous = regroup.baseProp.value;

  regroup.baseProp.value = {
    type: "ArrayExpression",
    loc: previous.loc,
    start: previous.start,
    end: previous.end,
    range: previous.range,
    elements: regroup.grouped.map((s) => {
      const raw = JSON.stringify(s);

      return {
        type: "Literal",
        value: s,
        raw,
      };
    }),
  };

  return true;
}

/**
 * Mutate ESTree from Prettier `typescript` or `babel-ts` parsers.
 *
 * @param {any} ast - `Program` or Babel `File`
 * @param {any} [options] - Prettier options
 */
export function transformTvBaseInEstree(ast, options) {
  const root = ast?.type === "File" ? ast.program : ast;

  if (!root || root.type !== "Program") {
    return false;
  }

  const functionNames = getCalleeNamesSet(options ?? {});

  if (functionNames.size === 0) {
    return false;
  }

  let hasChanged = false;

  walkNode(root, (node) => {
    if (node.type === "CallExpression") {
      hasChanged = tryTransformTvCall(node, functionNames) || hasChanged;
    }
  });

  return hasChanged;
}
