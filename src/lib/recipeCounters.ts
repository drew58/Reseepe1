export type RecipeActionCounts = {
  id: string;
  like_count: number;
  comment_count: number;
  updated_at: string;
};

export const replaceRecipeActionCount = <T extends RecipeActionCounts>(
  recipe: T,
  counts: RecipeActionCounts,
): T => ({
  ...recipe,
  like_count: counts.like_count,
  comment_count: counts.comment_count,
  updated_at: counts.updated_at,
});

export const replaceRecipeActionCounts = <T extends RecipeActionCounts>(
  recipes: T[],
  counts: RecipeActionCounts,
): T[] =>
  recipes.map((recipe) =>
    recipe.id === counts.id
      ? replaceRecipeActionCount(recipe, counts)
      : recipe,
  );

export const mergeLatestRecipeActionCounts = <T extends RecipeActionCounts>(
  recipes: T[],
  latestCounts: ReadonlyMap<string, RecipeActionCounts>,
): T[] =>
  recipes.map((recipe) => {
    const latest = latestCounts.get(recipe.id);
    return latest && latest.updated_at > recipe.updated_at
      ? { ...recipe, like_count: latest.like_count, comment_count: latest.comment_count, updated_at: latest.updated_at }
      : recipe;
  });
