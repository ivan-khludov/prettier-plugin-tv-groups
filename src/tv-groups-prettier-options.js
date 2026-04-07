/** Shared Prettier option definitions for tv() base grouping. */

export const tvGroupsPrettierOptions = {
  tvGroupsFunctionNames: {
    category: "Global",
    type: "string",
    array: true,
    default: [{ value: ["tv"] }],
    description:
      "Local identifier names to treat like tailwind-variants `tv` when grouping `base` class strings.",
  },
};

export const tvGroupsDefaultOptions = {
  tvGroupsFunctionNames: ["tv"],
};
