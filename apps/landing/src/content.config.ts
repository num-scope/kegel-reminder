import { glob } from "astro/loaders";
import { defineCollection } from "astro:content";
import { z } from "astro/zod";

const passthroughCollection = (base: string) =>
  defineCollection({
    loader: glob({ pattern: "**/*.{md,mdx}", base }),
    schema: z.object({}).catchall(z.any()),
  });

export const collections = {
  homepage: passthroughCollection("src/content/homepage"),
  sections: passthroughCollection("src/content/sections"),
};
