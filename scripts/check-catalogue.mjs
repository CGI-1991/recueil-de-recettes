import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { validateBundle, equal } from '../shared/validation.mjs';

const directory = resolve(new URL('../recipes/', import.meta.url).pathname);
const ingredients = new Map(), recipes = new Map();
let contexts = 0;
for (const name of (await readdir(directory)).filter(n=>n.endsWith('.recipe.json')).sort()) {
  const bundle = JSON.parse(await readFile(resolve(directory,name),'utf8'));
  const errors = validateBundle(bundle); if (errors.length) throw new Error(`${name}\n${errors.join('\n')}`);
  for (const i of bundle.ingredients) { if (ingredients.has(i.id) && !equal(ingredients.get(i.id),i)) throw new Error(`Définition contradictoire : ${i.id} dans ${name}`); ingredients.set(i.id,i); }
  for (const recipe of bundle.recipes) { if (recipes.has(recipe.id)) throw new Error(`Recette dupliquée : ${recipe.id}`); recipes.set(recipe.id,recipe); contexts += recipe.variants.reduce((n,v)=>n+v.methods.length,0); }
  console.log(`Valide : ${name}`);
}
console.log(`${recipes.size} recettes · ${ingredients.size} ingrédients normalisés · ${contexts} contextes de préparation`);
