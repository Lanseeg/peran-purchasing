export function repeatsCategory(category:string,leaf:string) {
  const code=category.split(" · ")[0].trim();
  return !!code && (code===leaf.trim() || category.trim()===leaf.trim());
}
