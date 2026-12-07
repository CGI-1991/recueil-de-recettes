import schema from '../generated/recipe-schema.mjs';
import { checkSchema } from './schema-check.mjs';
import { t } from './recipes.mjs';
import { validateVisual } from './visuals.mjs';

const range = /\b\d+(?:[.,]\d+)?\s*[-–—à]\s*\d+(?:[.,]\d+)?\s*(?:min\b|minutes?\b|heures?\b|secondes?\b|sec\b|h\b|s\b)/i;
const approximate = /(?:environ|approximativement|estim[ée]\w*|[~≈])\s*(?:\d|de\s+\d)/i;
const strings = value => typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];
const same = (a, b) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
export function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k => [k, sortKeys(value[k])]));
  return value;
}
export const equal = same;

export function validateBundle(bundle) {
  const structural = checkSchema(bundle, schema);
  if (structural.length) return structural;
  const errors = [], ids = new Set(), catalog = new Map();
  const unique = (values, context) => { if (new Set(values).size !== values.length) errors.push(`${context} : identifiant dupliqué.`); };
  for (const i of bundle.ingredients) { if (catalog.has(i.id)) errors.push(`Ingrédient dupliqué : ${i.id}`); catalog.set(i.id, i); }
  for (const recipe of bundle.recipes) {
    if (ids.has(recipe.id)) errors.push(`Recette dupliquée : ${recipe.id}`); ids.add(recipe.id);
    if (!recipe.servings.choices.includes(recipe.servings.base)) errors.push(`${recipe.id} : portions de base non proposées.`);
    if (recipe.previous_revision != null && recipe.revision !== recipe.previous_revision + 1) errors.push(`${recipe.id} : révision incohérente.`);
    unique(recipe.variants.map(v => v.id), recipe.id);
    for (const [context, visual] of [[recipe.id, recipe.visual], ...recipe.variants.map(v => [`${recipe.id}/${v.id}`, v.visual])]) {
      if (visual === undefined) continue;
      if (bundle.schema_version < 2) errors.push(`${context} : les visuels nécessitent schema_version: 2.`);
      errors.push(...validateVisual(visual).map(error => `${context} : ${error}`));
    }
    for (const value of strings(recipe)) {
      if (range.test(value) || approximate.test(value)) errors.push(`${recipe.id} : durée à simplifier.`);
      if (/<\s*\/?\s*[a-z]+(?:\s|>)/i.test(value)) errors.push(`${recipe.id} : le contenu doit être du texte, sans HTML.`);
    }
    for (const variant of recipe.variants) {
      unique(variant.methods.map(m => m.id), `${recipe.id}/${variant.id}`);
      const standard = variant.methods.find(m => m.id === 'standard'), quick = variant.methods.find(m => m.id === 'quick');
      if (quick && (!standard || quick.duration_minutes >= standard.duration_minutes)) errors.push(`${recipe.id} : la méthode rapide doit réellement gagner du temps.`);
      for (const method of variant.methods) {
        const amounts = new Map(method.ingredients.map(a => [a.ingredient_id, a])), totals = new Map(method.ingredients.map(a => [a.ingredient_id, 0])), steps = new Set(method.steps.map(s => s.id));
        unique(method.ingredients.map(a => a.ingredient_id), `${recipe.id}/${method.id}`); unique(method.steps.map(s => s.id), recipe.id);
        for (const a of method.ingredients) {
          const ingredient = catalog.get(a.ingredient_id);
          if (!ingredient) { errors.push(`Ingrédient inconnu : ${a.ingredient_id}`); continue; }
          if ((a.quantity === null) !== (a.unit === 'taste') || (a.quantity === null && a.role !== 'pantry')) errors.push(`${a.ingredient_id} : quantité au goût incohérente.`);
          if (a.quantity !== null && !Number.isFinite(a.quantity)) errors.push(`${a.ingredient_id} : quantité non finie.`);
          if (ingredient.kind === 'liquid' && (a.unit !== 'ml' || (a.prep && !['ml', 'cl', 'l'].includes(a.prep.unit)))) errors.push(`${a.ingredient_id} : liquide attendu en volume.`);
          if (ingredient.kind === 'butter' && a.unit !== 'g') errors.push(`${a.ingredient_id} : beurre attendu en grammes.`);
          if (ingredient.kind === 'fruit' && !['piece', 'ml'].includes(a.unit)) errors.push(`${a.ingredient_id} : fruit sans pesée de chair.`);
          if (ingredient.kind === 'egg' && (a.unit !== 'piece' || recipe.servings.choices.some(n => Math.abs((a.quantity * n / recipe.servings.base) * 2 - Math.round((a.quantity * n / recipe.servings.base) * 2)) > 1e-7))) errors.push(`${a.ingredient_id} : portions incompatibles avec les œufs.`);
          if (ingredient.kind === 'powder' && a.quantity !== null && a.unit === 'g') {
            if (!a.prep || !/cuill|c\.|pinc/i.test(a.prep.unit)) errors.push(`${a.ingredient_id} : mesure de préparation en cuillère manquante.`);
            if (/\bfarine\b/i.test(t(ingredient.label)) && (a.prep?.divisor !== 50 || !/maison|personnell/i.test(a.prep?.unit ?? ''))) errors.push(`${a.ingredient_id} : étalon personnel de farine requis.`);
          }
        }
        for (const step of method.steps) {
          unique(step.ingredients.map(u => u.ingredient_id), `${recipe.id}/${step.id}`);
          const used = new Set(step.ingredients.map(a => a.ingredient_id));
          for (const use of step.ingredients) {
            if (!amounts.has(use.ingredient_id)) errors.push(`${step.id} : ingrédient non déclaré ${use.ingredient_id}.`);
            else if (!use.reference) totals.set(use.ingredient_id, totals.get(use.ingredient_id) + (use.fraction ?? 1));
          }
          for (const value of strings([step.instructions, step.cue, step.note ?? ''])) for (const match of value.matchAll(/\{\{([a-z0-9-]+)\}\}/g)) if (!used.has(match[1])) errors.push(`${step.id} : quantité hors mise en place ${match[1]}.`);
          for (const other of step.parallel_with ?? []) if (!steps.has(other) || other === step.id) errors.push(`${step.id} : phase parallèle inconnue.`);
        }
        for (const [id, sum] of totals) if (Math.abs(sum - 1) > 1e-6) errors.push(`${id} : fractions ajoutées ${sum}, attendu 1.`);
        if (method.anchor_scaling) {
          const amount = amounts.get(method.anchor_scaling.ingredient_id);
          if (!amount || amount.unit !== method.anchor_scaling.unit) errors.push(`${recipe.id} : ancrage bouteille invalide.`);
        }
      }
    }
  }
  return [...new Set(errors)];
}

export function importPlan(current, incoming) {
  const errors = validateBundle(incoming);
  if (errors.length) return { valid: false, errors, changes: [], conflicts: [] };
  const ingredients = new Map(current.ingredients.map(i => [i.id, i])), recipes = new Map(current.recipes.map(r => [r.id, r]));
  const conflicts = [], changes = [];
  for (const i of incoming.ingredients) if (ingredients.has(i.id) && !same(ingredients.get(i.id), i)) conflicts.push(`Définition différente pour l’ingrédient ${i.id}.`);
  for (const recipe of incoming.recipes) {
    const old = recipes.get(recipe.id);
    if (!old) {
      if (recipe.revision !== 1) conflicts.push(`${t(recipe.title)} : une nouvelle recette commence à la révision 1.`);
      changes.push({ id: recipe.id, title: t(recipe.title), action: 'added' });
    } else if (same(old, recipe)) changes.push({ id: recipe.id, title: t(recipe.title), action: 'unchanged' });
    else if (recipe.previous_revision === old.revision && recipe.revision === old.revision + 1) changes.push({ id: recipe.id, title: t(recipe.title), action: 'updated' });
    else conflicts.push(`${t(recipe.title)} : conflit de révision. Relire la version actuelle avant de la remplacer.`);
  }
  return { valid: conflicts.length === 0, errors: [], conflicts, changes };
}
