/** Shared pure recipe calculations. No remote service or AI required. */
export const t = (value, locale = 'fr') => typeof value === 'string' ? value : value?.[locale] ?? value?.fr ?? Object.values(value ?? {})[0] ?? '';
export const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
export const number = value => new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 2 }).format(value);
export const keyFor = (recipe, variant, method) => `${recipe.id}/${variant.id}/${method.id}`;

function kitchenNumber(value, unit, preparation) {
  if (preparation && (unit === 'piece' || /cuillère|c\. à/.test(unit))) {
    const whole = Math.floor(value + 1e-8), rest = value - whole;
    const fractions = [[1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾'], [7 / 8, '⅞']];
    const fraction = fractions.find(([n]) => Math.abs(rest - n) < 0.003);
    if (fraction) return `${whole ? `${number(whole)} ` : ''}${fraction[1]}`;
  }
  const digits = ['g', 'ml'].includes(unit) ? value >= 100 ? 0 : value >= 10 ? 1 : 2 : 2;
  return new Intl.NumberFormat('fr-BE', { maximumFractionDigits: digits }).format(value);
}

export function getContext(recipe, variantId, methodId = 'standard') {
  const variant = recipe.variants.find(v => v.id === variantId) ?? recipe.variants[0];
  const method = variant.methods.find(m => m.id === methodId) ?? variant.methods[0];
  return { variant, method };
}

export function factorFor(recipe, method, portions = recipe.servings.base, anchor = null) {
  if (anchor) {
    const amount = method.ingredients.find(a => a.ingredient_id === anchor.ingredient_id);
    if (!amount || !Number.isFinite(anchor.quantity) || anchor.quantity <= 0 || !amount.quantity) throw new Error('Quantité de bouteille invalide.');
    return anchor.quantity / amount.quantity;
  }
  if (!recipe.servings.choices.includes(portions)) throw new Error('Choisis un nombre de portions proposé.');
  return portions / recipe.servings.base;
}

export function amountText(amount, factor = 1, { preparation = false, fraction = 1 } = {}) {
  if (amount.quantity === null) return 'au goût';
  let value = amount.quantity * factor * fraction;
  let unit = amount.unit;
  if (preparation && amount.prep) {
    value /= amount.prep.divisor;
    unit = amount.prep.unit;
  }
  const formatted = kitchenNumber(value, unit, preparation);
  if (unit === 'piece') {
    if (!preparation) value = Math.ceil(value - 1e-8);
    unit = value === 1 ? 'unité' : 'unités';
  } else if (unit === 'pinch') unit = value === 1 ? 'pincée' : 'pincées';
  return `${amount.unit === 'piece' && !preparation ? number(value) : formatted} ${unit}`;
}

export function shoppingLines(catalogue, recipe, method, factor = 1, locale = 'fr') {
  const ingredients = new Map(catalogue.ingredients.map(i => [i.id, i]));
  return method.ingredients.filter(a => a.role === 'main').map(a => `${t(ingredients.get(a.ingredient_id)?.label, locale)} — ${amountText(a, factor)}`);
}

export function matchContext(recipe, variant, method, pantry = [], selected = [], factor = 1) {
  const stock = new Map(pantry.map(p => [p.ingredient_id, p]));
  const result = { recipe_id: recipe.id, variant: variant.id, method: method.id, present: [], missing: [], unknown: [], quantity_to_check: [], insufficient: [], pantry_to_check: [], selected_used: [], duration_minutes: method.duration_minutes };
  const used = new Set(method.ingredients.map(a => a.ingredient_id));
  result.selected_used = selected.filter(id => used.has(id));
  for (const amount of method.ingredients) {
    const id = amount.ingredient_id, entry = stock.get(id);
    if (amount.role === 'pantry') {
      if (!entry || entry.status === 'absent') result.pantry_to_check.push(id);
      continue;
    }
    if (!entry) result.unknown.push(id);
    else if (entry.status === 'absent') result.missing.push(id);
    else {
      result.present.push(id);
      if (entry.quantity == null || entry.approximate !== false || entry.unit !== amount.unit) result.quantity_to_check.push(id);
      else if (entry.quantity < amount.quantity * factor) result.insufficient.push(id);
    }
  }
  return result;
}

export function compareMatches(a, b) {
  return (a.missing.length + a.insufficient.length) - (b.missing.length + b.insufficient.length) || a.unknown.length - b.unknown.length || b.selected_used.length - a.selected_used.length || a.duration_minutes - b.duration_minutes;
}

export function bestMatch(recipe, pantry = [], selected = [], { maxMinutes = Infinity, mustUse = [] } = {}) {
  const contexts = [];
  for (const variant of recipe.variants) for (const method of variant.methods) {
    const ids = new Set(method.ingredients.map(a => a.ingredient_id));
    if (method.duration_minutes > maxMinutes || mustUse.some(id => !ids.has(id))) continue;
    if (selected.length && !selected.some(id => ids.has(id))) continue;
    contexts.push(matchContext(recipe, variant, method, pantry, selected));
  }
  return contexts.sort(compareMatches)[0] ?? null;
}

export function prepQuantity(method, ingredientId, step, factor = 1) {
  const amount = method.ingredients.find(a => a.ingredient_id === ingredientId);
  const use = step.ingredients.find(a => a.ingredient_id === ingredientId);
  if (!amount || !use) throw new Error(`Quantité non définie : ${ingredientId}`);
  return amountText(amount, factor, { preparation: true, fraction: use.fraction ?? 1 });
}

export function localizedLanguages(recipe) {
  const languages = new Set(['fr']);
  const visit = value => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (value && typeof value === 'object') {
      if (typeof value.fr === 'string') Object.keys(value).forEach(k => languages.add(k));
      else Object.values(value).forEach(visit);
    }
  };
  visit(recipe);
  return [...languages];
}
