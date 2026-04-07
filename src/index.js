import { createRequire } from "node:module";
import tsPlugin from "prettier/plugins/typescript.mjs";
import babelPlugin from "prettier/plugins/babel.mjs";
import { transformTvBaseInEstree } from "./transform-tv-base.js";
import {
  tvGroupsDefaultOptions,
  tvGroupsPrettierOptions,
} from "./tv-groups-prettier-options.js";

const require = createRequire(import.meta.url);

/**
 * When `prettier-plugin-tailwindcss` is loaded, Prettier keeps its parser if it
 * is registered last — then this plugin’s parse hook never runs. Chain by using
 * Tailwind’s `typescript` / `babel-ts` parser as the inner parser when available.
 *
 * Standalone plugin for tests / usage without attach-to-tailwind. For full
 * Prettier + Tailwind compatibility use `attachTvGroupsToTailwind` instead.
 *
 * @param {import('prettier').Parser} coreParser
 * @param {"typescript" | "babel-ts"} parserName
 */
function resolveInnerParser(coreParser, parserName) {
  try {
    const twMod = require("prettier-plugin-tailwindcss");
    const tailwind = twMod?.default ?? twMod;
    const candidate = tailwind?.parsers?.[parserName];

    if (candidate && typeof candidate.parse === "function") {
      return candidate;
    }
  } catch {
    // Optional: prettier-plugin-tailwindcss not installed
  }

  return coreParser;
}

const tsParser = resolveInnerParser(tsPlugin.parsers.typescript, "typescript");
const babelTsParser = resolveInnerParser(
  babelPlugin.parsers["babel-ts"],
  "babel-ts",
);

function wrapParser(parser) {
  return {
    ...parser,
    async parse(text, options) {
      const ast = await Promise.resolve(parser.parse(text, options));
      transformTvBaseInEstree(ast, options);

      return ast;
    },
  };
}

/** @type {import('prettier').Plugin} */
const plugin = {
  parsers: {
    typescript: wrapParser(tsParser),
    "babel-ts": wrapParser(babelTsParser),
  },
  options: tvGroupsPrettierOptions,
  defaultOptions: tvGroupsDefaultOptions,
};

export default plugin;
