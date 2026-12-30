import { describe, expect, it } from "vitest";
import { mergeLatestRecipeActionCounts, replaceRecipeActionCounts, type RecipeActionCounts } from "./recipeCounters";

const recipe = (id: string, like_count: number, comment_count: number, updated_at: string) => ({
  id,
  title: `Recipe ${id}`,
  like_count,
  comment_count,
  updated_at,
});

describe("recipe action counts", () => {
  it("replaces counters with the database totals instead of applying another delta", () => {
    const recipes = [recipe("a", 8, 3, "2026-01-01T00:00:00Z"), recipe("b", 1, 2, "2026-01-01T00:00:00Z")];
    const counts: RecipeActionCounts = {
      id: "a",
      like_count: 9,
      comment_count: 4,
      updated_at: "2026-01-02T00:00:00Z",
    };

    expect(replaceRecipeActionCounts(recipes, counts)).toEqual([
      { ...recipes[0], like_count: 9, comment_count: 4, updated_at: counts.updated_at },
      recipes[1],
    ]);
  });

  it("keeps a newer database fetch over an older realtime snapshot", () => {
    const recipes = [recipe("a", 10, 5, "2026-01-03T00:00:00Z")];
    const latestCounts = new Map<string, RecipeActionCounts>([
      ["a", { id: "a", like_count: 9, comment_count: 4, updated_at: "2026-01-02T00:00:00Z" }],
    ]);

    expect(mergeLatestRecipeActionCounts(recipes, latestCounts)).toEqual(recipes);
  });
});
