import { mkdir, readFile, readdir, writeFile, cp, rm } from 'node:fs/promises';
import './generate-schema.mjs';
const root = new URL('../', import.meta.url);
const { validateBundle, equal } = await import('../shared/validation.mjs');
const ingredients = new Map(), recipes = new Map();
let schemaVersion = 1;
for (const name of (await readdir(new URL('recipes/', root))).filter(n => n.endsWith('.recipe.json')).sort()) {
  const bundle = JSON.parse(await readFile(new URL(`recipes/${name}`, root), 'utf8'));
  schemaVersion = Math.max(schemaVersion, bundle.schema_version);
  const errors = validateBundle(bundle); if (errors.length) throw new Error(`${name}: ${errors.join('; ')}`);
  for (const ingredient of bundle.ingredients) {
    if (ingredients.has(ingredient.id) && !equal(ingredients.get(ingredient.id), ingredient)) throw new Error(`Définition contradictoire : ${ingredient.id}`);
    ingredients.set(ingredient.id, ingredient);
  }
  for (const recipe of bundle.recipes) { if (recipes.has(recipe.id)) throw new Error(`Recette dupliquée : ${recipe.id}`); recipes.set(recipe.id, recipe); }
}
const dist = new URL('dist/', root);
await rm(dist, { recursive: true, force: true }); await mkdir(dist, { recursive: true });
await cp(new URL('public/', root), dist, { recursive: true });
await cp(new URL('shared/', root), new URL('modules/', dist), { recursive: true });
await cp(new URL('generated/recipe-schema.mjs', root), new URL('generated/recipe-schema.mjs', dist), { recursive: true });
const catalogue = { schema_version: schemaVersion, kind: 'recipe_bundle', ingredients: [...ingredients.values()].sort((a,b) => a.id.localeCompare(b.id)), recipes: [...recipes.values()].sort((a,b) => a.id.localeCompare(b.id)) };
await writeFile(new URL('catalogue.json', dist), JSON.stringify(catalogue));
await writeFile(new URL('.nojekyll', dist), '');
const { buildVisuals } = await import('./build-visuals.mjs');
await buildVisuals(dist);
console.log(`Site statique prêt : ${recipes.size} recettes, ${ingredients.size} ingrédients. Aucune dépendance d’exécution externe.`);
