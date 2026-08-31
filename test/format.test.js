import { test } from "node:test";
import assert from "node:assert/strict";
import prettier from "prettier";
import path from "node:path";
import { fileURLToPath } from "node:url";

const pluginPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "src",
  "index.js",
);

async function fmt(code, parser = "typescript", extraOptions = {}) {
  return prettier.format(code, {
    parser,
    filepath: parser === "babel-ts" ? "fixture.jsx" : "fixture.tsx",
    plugins: [pluginPath],
    ...extraOptions,
  });
}

function norm(s) {
  return s.replaceAll("\r\n", "\n").trimEnd();
}

test("groups base string into ordered array (typescript)", async () => {
  const input =
    "const x = tv({ base: 'peer flex dark:hidden hover:bg-red focus-visible:ring', variants: {} });\n";
  const out = norm(await fmt(input, "typescript"));
  assert.equal(
    out,
    norm(`const x = tv({
  base: ["peer flex", "hover:bg-red", "focus-visible:ring", "dark:hidden"],
  variants: {},
});`),
  );
});

test("same transform with babel-ts parser", async () => {
  const input = "const x = tv({ base: 'flex dark:hidden', variants: {} });\n";
  const out = norm(await fmt(input, "babel-ts"));
  assert.match(out, /base:\s*\[\s*"flex",\s*"dark:hidden"\s*\]/);
});

test("idempotent when base array already matches groups", async () => {
  const input = norm(`const x = tv({
  base: ["peer flex", "hover:bg-red", "focus-visible:ring", "dark:hidden"],
  variants: {},
});`);
  const once = norm(await fmt(input, "typescript"));
  const twice = norm(await fmt(once, "typescript"));
  assert.equal(once, twice);
});

test("ignores non-tv calls", async () => {
  const input = "const x = foo({ base: 'a b' });\n";
  const out = norm(await fmt(input, "typescript"));
  assert.match(out, /foo\(\{\s*base: "a b"/);
});

test("ignores tv with non-literal base", async () => {
  const input = "const x = tv({ base: tpl`a`, variants: {} });\n";
  const out = norm(await fmt(input, "typescript"));
  assert.match(out, /base: tpl`a`/);
});

test("base array is glued into one class list before grouping", async () => {
  const asArray =
    "const x = tv({ base: ['peer flex', 'dark:hidden'], variants: {} });\n";
  const asOne =
    "const x = tv({ base: 'peer flex dark:hidden', variants: {} });\n";
  const outArr = norm(await fmt(asArray, "typescript"));
  const outOne = norm(await fmt(asOne, "typescript"));

  assert.equal(outArr, outOne);
});

test("merges multiple base strings then re-groups", async () => {
  const input = `const x = tv({
  base: ['hover:a focus-visible:b', 'dark:c flex'],
  variants: {},
});
`;
  const out = norm(await fmt(input, "typescript"));
  assert.match(out, /"flex"/);
  assert.match(out, /"hover:a"/);
  assert.match(out, /"focus-visible:b"/);
  assert.match(out, /"dark:c"/);
  const flexIdx = out.indexOf('"flex"');
  const hoverIdx = out.indexOf("hover:a");
  const fvIdx = out.indexOf("focus-visible:b");
  const darkIdx = out.indexOf("dark:c");
  assert.ok(flexIdx < hoverIdx, "base before hover");
  assert.ok(hoverIdx < fvIdx, "hover before focus-visible");
  assert.ok(fvIdx < darkIdx, "focus-visible before dark");
});

test("tvGroupsFunctionNames: custom callee is grouped", async () => {
  const input =
    "const x = createVariants({ base: 'flex dark:hidden', variants: {} });\n";
  const out = norm(
    await fmt(input, "typescript", {
      tvGroupsFunctionNames: ["createVariants"],
    }),
  );
  assert.match(
    out,
    /createVariants\(\{\s*base:\s*\[\s*"flex",\s*"dark:hidden"\s*\]/,
  );
});

test("tvGroupsFunctionNames: default does not touch unrelated name", async () => {
  const input =
    "const x = createVariants({ base: 'flex dark:hidden', variants: {} });\n";
  const out = norm(await fmt(input, "typescript"));
  assert.match(out, /base:\s*"flex dark:hidden"/);
  assert.doesNotMatch(out, /createVariants\([\s\S]*base:\s*\[/);
});

test("tvGroupsFunctionNames: multiple names both grouped", async () => {
  const input = `const a = tv({ base: 'flex dark:hidden', variants: {} });
const b = createVariants({ base: 'block hover:underline', variants: {} });
`;
  const out = norm(
    await fmt(input, "typescript", {
      tvGroupsFunctionNames: ["tv", "createVariants"],
    }),
  );
  assert.match(out, /tv\([\s\S]*base:\s*\[\s*"flex",\s*"dark:hidden"\s*\]/);
  assert.match(
    out,
    /createVariants\([\s\S]*base:\s*\[\s*"block",\s*"hover:underline"\s*\]/,
  );
});

test("attach-to-tailwind is idempotent when classes of one group were split", async () => {
  const { attachTvGroupsToTailwind } = await import(
    "../src/attach-to-tailwind.js"
  );
  const tailwindPlugin = await import("prettier-plugin-tailwindcss");
  const attached = attachTvGroupsToTailwind(tailwindPlugin);

  const input = `const x = tv({
  base: [
    "flex items-center [&>svg]:size-4 [&>kbd]:rounded",
    "group-data-[disabled=true]/input-group:opacity-50",
  ],
});
`;

  const formatOnce = async (code) => {
    return prettier.format(code, {
      parser: "typescript",
      filepath: "fixture.tsx",
      plugins: [attached],
      tailwindFunctions: ["tv"],
    });
  };

  const once = norm(await formatOnce(input));
  const twice = norm(await formatOnce(once));

  assert.equal(once, twice);
  assert.match(once, /group-data-\[disabled=true\]\/input-group:opacity-50/);
});
