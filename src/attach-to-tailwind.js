import babelPlugin from "prettier/plugins/babel.mjs";
import tsPlugin from "prettier/plugins/typescript.mjs";

import { collectTvBaseReplacements } from "./transform-tv-base.js";
import {
  tvGroupsDefaultOptions,
  tvGroupsPrettierOptions,
} from "./tv-groups-prettier-options.js";

const TV_TRANSFORM_PARSER_NAMES = new Set(["typescript", "babel-ts"]);

/**
 * @param {string[]} grouped
 */
function printBaseArrayLiteral(grouped) {
  return `[${grouped.map((value) => JSON.stringify(value)).join(", ")}]`;
}

/**
 * @param {string} text
 * @param {{ start: number, end: number, grouped: string[] }[]} replacements
 */
function applyTvBaseReplacements(text, replacements) {
  const ordered = [...replacements].sort((a, b) => b.start - a.start);
  let next = text;

  for (const { start, end, grouped } of ordered) {
    next =
      next.slice(0, start) + printBaseArrayLiteral(grouped) + next.slice(end);
  }

  return next;
}

/**
 * Group `tv().base` in source text *before* Tailwind sorts class lists.
 * Sorting first and grouping after is not idempotent: leftover bucket
 * boundaries decide first-seen order, and the next format pass re-sorts
 * the merged bucket.
 *
 * @param {string} text
 * @param {import('prettier').ParserOptions} options
 * @param {string} parserName
 */
async function groupTvBaseInSource(text, options, parserName) {
  const coreParser =
    parserName === "babel-ts"
      ? babelPlugin.parsers["babel-ts"]
      : tsPlugin.parsers.typescript;

  const ast = await Promise.resolve(coreParser.parse(text, options));
  const replacements = collectTvBaseReplacements(ast, options);

  if (replacements.length === 0) {
    return text;
  }

  return applyTvBaseReplacements(text, replacements);
}

/**
 * Wrap `prettier-plugin-tailwindcss` parsers so grouping runs first, then
 * Tailwind's parse pass sorts classes inside each group. Use as the **last**
 * entry in `plugins` with `@ianvs/prettier-plugin-sort-imports` first.
 *
 * @param {import('prettier').Plugin} tailwindPlugin - `import * as tailwindPlugin from 'prettier-plugin-tailwindcss'`
 * @returns {import('prettier').Plugin}
 */
export function attachTvGroupsToTailwind(tailwindPlugin) {
  if (!tailwindPlugin?.parsers || typeof tailwindPlugin.parsers !== "object") {
    throw new TypeError(
      "attachTvGroupsToTailwind: expected module object from `import * as ... from 'prettier-plugin-tailwindcss'`",
    );
  }

  /** @type {Record<string, import('prettier').Parser>} */
  const parsers = {};

  for (const [name, parser] of Object.entries(tailwindPlugin.parsers)) {
    if (!parser || typeof parser.parse !== "function") {
      parsers[name] = parser;
      continue;
    }

    const originalParse = parser.parse;

    parsers[name] = {
      ...parser,
      parse: async (...args) => {
        const nextArgs = args.slice();

        if (TV_TRANSFORM_PARSER_NAMES.has(name)) {
          nextArgs[0] = await groupTvBaseInSource(args[0], args[1], name);
        }

        return originalParse.apply(parser, nextArgs);
      },
    };
  }

  return {
    ...tailwindPlugin,
    parsers,
    options: {
      ...tailwindPlugin.options,
      ...tvGroupsPrettierOptions,
    },
    defaultOptions: {
      ...(tailwindPlugin.defaultOptions ?? {}),
      ...tvGroupsDefaultOptions,
    },
  };
}
