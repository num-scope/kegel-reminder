import type { Post, CaseStudy } from "@/types/index";

// sort by date
export const sortByDate = <T extends Post | CaseStudy>(array: T[]): T[] => {
  const sortedArray = array.sort(
    (a: any, b: any) =>
      new Date(b.frontmatter.date ?? 0).valueOf() - new Date(a.frontmatter.date ?? 0).valueOf(),
  );
  return sortedArray;
};

// sort product by weight
export const sortByWeight = (array: any[]) => {
  const withWeight = array.filter(
    (item: { frontmatter: { weight: any } }) => item.frontmatter.weight,
  );
  const withoutWeight = array.filter(
    (item: { frontmatter: { weight: any } }) => !item.frontmatter.weight,
  );
  const sortedWeightedArray = withWeight.sort(
    (a: { frontmatter: { weight: number } }, b: { frontmatter: { weight: number } }) =>
      a.frontmatter.weight - b.frontmatter.weight,
  );
  const sortedArray = [...new Set([...sortedWeightedArray, ...withoutWeight])];
  return sortedArray;
};
