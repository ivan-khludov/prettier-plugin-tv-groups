import { transformTvBaseInEstree } from "./transform-tv-base.js";
import {
  tvGroupsDefaultOptions,
  tvGroupsPrettierOptions,
} from "./tv-groups-prettier-options.js";

const TV_TRANSFORM_PARSER_NAMES = new Set(["typescript", "babel-ts"]);

/**
 * Wrap `prettier-plugin-tailwindcss` parsers so `tv().base` grouping runs after
 * Tailwind's parse pass. Use as the **last** entry in `plugins` with
 * `@ianvs/prettier-plugin-sort-imports` first — this preserves Tailwind's
 * "must be last" compatibility while still mutating the ESTree for tv-groups.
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
        const ast = await Promise.resolve(originalParse.apply(parser, args));

        if (TV_TRANSFORM_PARSER_NAMES.has(name)) {
          const options = args[1];
          transformTvBaseInEstree(ast, options);
        }

        return ast;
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
