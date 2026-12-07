import { validateBundle, importPlan, equal } from './validation.mjs';
import { getContext } from './recipes.mjs';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const now = () => new Date().toISOString();
const assert = (condition, message) => { if (!condition) throw fail(message); };
const copy = value => structuredClone(value);
const bundleErrors = bundle => validateBundle(bundle);
function validBundle(bundle) { const errors = bundleErrors(bundle); assert(!errors.length, `Recettes invalides : ${errors.slice(0, 3).join(' ')}`); }

export function newState(catalogue) {
  validBundle(catalogue);
  return { version: 1, catalogue: copy(catalogue), catalogue_revision: 1, state_version: 1, pantry: [], favorites: [], progress: {}, published_versions: Object.fromEntries(catalogue.recipes.map(r => [r.id, r.revision])), metadata: { updated_at: now(), last_export_at: null, changes_since_export: 0 }, publication_notices: [] };
}

export function mergePublished(state, published) {
  validBundle(published);
  if (!state) return { state: newState(published), changed: true };
  assert(state.version === 1, 'Ces données locales utilisent une version inconnue. Conserve une copie avant de continuer.');
  const next = copy(state), ingredients = new Map(next.catalogue.ingredients.map(i => [i.id, i]));
  const notices = []; let changed = false;
  for (const recipe of published.recipes) {
    const previous = next.catalogue.recipes.find(r => r.id === recipe.id);
    if (previous && equal(previous, recipe)) { next.published_versions[recipe.id] = recipe.revision; continue; }
    if (previous && (previous.revision > (state.published_versions[recipe.id] ?? 0) || recipe.revision <= previous.revision)) {
      notices.push(`Ta version de « ${typeof recipe.title === 'string' ? recipe.title : recipe.title.fr} » est conservée sur cet appareil.`); continue;
    }
    const ids = new Set(recipe.variants.flatMap(v => v.methods.flatMap(m => m.ingredients.map(a => a.ingredient_id))));
    const definitions = published.ingredients.filter(i => ids.has(i.id));
    if (definitions.some(i => ingredients.has(i.id) && !equal(ingredients.get(i.id), i))) { notices.push('Une mise à jour publiée utilise une définition différente d’un ingrédient local.'); continue; }
    for (const ingredient of definitions) if (!ingredients.has(ingredient.id)) { ingredients.set(ingredient.id, ingredient); next.catalogue.ingredients.push(copy(ingredient)); }
    if (previous) next.catalogue.recipes[next.catalogue.recipes.indexOf(previous)] = copy(recipe);
    else next.catalogue.recipes.push(copy(recipe));
    next.published_versions[recipe.id] = recipe.revision; changed = true;
  }
  const metadataChanged = !equal(next.published_versions, state.published_versions) || !equal(notices, state.publication_notices);
  next.publication_notices = notices;
  if (changed) { next.catalogue.schema_version = Math.max(next.catalogue.schema_version, published.schema_version); next.catalogue_revision++; reconcileProgress(next); touch(next); }
  return { state: next, changed: changed || metadataChanged };
}

function touch(state) { state.state_version++; state.metadata.updated_at = now(); state.metadata.changes_since_export++; }
function reconcileProgress(state) {
  for (const [context, item] of Object.entries(state.progress)) {
    const [recipeId, variantId, methodId] = context.split('/');
    const recipe = state.catalogue.recipes.find(r => r.id === recipeId), variant = recipe?.variants.find(v => v.id === variantId), method = variant?.methods.find(m => m.id === methodId);
    if (!method) { delete state.progress[context]; continue; }
    item.step = Math.min(item.step, method.steps.length - 1);
    item.done = item.done.filter(id => method.steps.some(s => s.id === id));
    item.checked_ingredients = (item.checked_ingredients ?? []).filter(id => method.ingredients.some(a => a.ingredient_id === id));
    if (!recipe.servings.choices.includes(item.servings)) item.servings = recipe.servings.base;
  }
}
function pantryItems(items, catalogue) {
  assert(Array.isArray(items), 'La réserve doit contenir une liste.');
  const known = new Set(catalogue.ingredients.map(i => i.id)), ids = new Set();
  return items.map(item => {
    assert(item && known.has(item.ingredient_id) && !ids.has(item.ingredient_id), 'Ingrédient inconnu ou dupliqué dans la réserve.'); ids.add(item.ingredient_id);
    assert(['present', 'absent'].includes(item.status), 'Disponibilité invalide dans la réserve.');
    const quantity = item.status === 'absent' ? null : item.quantity ?? null;
    assert(quantity === null || (Number.isFinite(quantity) && quantity > 0 && ['g', 'ml', 'piece', 'pinch'].includes(item.unit)), 'Quantité de réserve invalide.');
    assert(item.approximate === undefined || typeof item.approximate === 'boolean', 'Indique si la quantité est approximative.');
    return { ingredient_id: item.ingredient_id, status: item.status, quantity, unit: quantity === null ? null : item.unit, approximate: item.approximate !== false, updated_at: typeof item.updated_at === 'string' ? item.updated_at : now() };
  });
}
function progressItem(catalogue, context, item) {
  const [recipeId, variantId, methodId, extra] = context.split('/');
  const recipe = catalogue.recipes.find(r => r.id === recipeId);
  assert(recipe && !extra, 'Recette de progression inconnue.');
  const { variant, method } = getContext(recipe, variantId, methodId);
  assert(item && variant.id === variantId && method.id === methodId, 'Variante de progression inconnue.');
  assert(Number.isInteger(item.step) && item.step >= 0 && item.step < method.steps.length, 'Étape de progression invalide.');
  assert(recipe.servings.choices.includes(item.servings), 'Nombre de portions invalide.');
  assert(Array.isArray(item.done) && item.done.every(id => method.steps.some(s => s.id === id)), 'Étapes terminées invalides.');
  const ready = item.checked_ingredients ?? [];
  assert(Array.isArray(ready) && ready.every(id => method.ingredients.some(a => a.ingredient_id === id)), 'Ingrédients cochés invalides.');
  return { step: item.step, servings: item.servings, done: [...new Set(item.done)], checked_ingredients: [...new Set(ready)] };
}

export function readBackup(backup) {
  assert(backup?.kind === 'recueil_backup' && backup.schema_version === 1, 'Format de sauvegarde inconnu.');
  assert(typeof backup.exported_at === 'string' && Number.isFinite(Date.parse(backup.exported_at)), 'Date de sauvegarde invalide.');
  validBundle(backup.catalogue);
  const pantry = pantryItems(backup.pantry, backup.catalogue);
  assert(Array.isArray(backup.favorites) && backup.favorites.every(id => backup.catalogue.recipes.some(r => r.id === id)), 'Favoris invalides.');
  assert(backup.progress && typeof backup.progress === 'object' && !Array.isArray(backup.progress), 'Progression invalide.');
  const progress = Object.fromEntries(Object.entries(backup.progress).map(([context, item]) => [context, progressItem(backup.catalogue, context, item)]));
  return { catalogue: copy(backup.catalogue), pantry, favorites: [...new Set(backup.favorites)], progress };
}

export function bootstrap(state, hasRestorePoint = false) {
  return { catalogue: state.catalogue, catalogue_revision: state.catalogue_revision, state_version: state.state_version, pantry: state.pantry, favorites: state.favorites, progress: state.progress, metadata: state.metadata, publication_notices: state.publication_notices, has_restore_point: hasRestorePoint };
}

/** Execute against a transaction's private copy. The IndexedDB adapter commits only on success. */
export function command(state, path, { method = 'GET', body = {} } = {}, restorePoint = null) {
  const result = (value, changed = false, checkpoint = null) => ({ value, state, changed, checkpoint });
  if (path === '/api/bootstrap' && method === 'GET') return result(bootstrap(state, !!restorePoint));
  if (path === '/api/import/preview' && method === 'POST') return result({ ...importPlan(state.catalogue, body.bundle), catalogue_revision: state.catalogue_revision });
  if (path === '/api/import' && method === 'POST') {
    assert(body.catalogue_revision === state.catalogue_revision, 'Le recueil a changé. Vérifie à nouveau ce fichier.');
    const plan = importPlan(state.catalogue, body.bundle); assert(plan.valid, 'Cet import comporte des erreurs ou des conflits.');
    let changed = false;
    for (const ingredient of body.bundle.ingredients) if (!state.catalogue.ingredients.some(i => i.id === ingredient.id)) { state.catalogue.ingredients.push(copy(ingredient)); changed = true; }
    for (const item of plan.changes.filter(c => c.action !== 'unchanged')) {
      const recipe = copy(body.bundle.recipes.find(r => r.id === item.id)), index = state.catalogue.recipes.findIndex(r => r.id === item.id);
      if (index < 0) state.catalogue.recipes.push(recipe); else state.catalogue.recipes[index] = recipe;
      changed = true;
    }
    if (changed) { state.catalogue.schema_version = Math.max(state.catalogue.schema_version, body.bundle.schema_version); state.catalogue_revision++; reconcileProgress(state); touch(state); }
    return result({ ...plan, catalogue_revision: state.catalogue_revision }, changed);
  }
  if (path.startsWith('/api/pantry/') && method === 'PUT') {
    const id = decodeURIComponent(path.slice('/api/pantry/'.length));
    assert(state.catalogue.ingredients.some(i => i.id === id), 'Ingrédient inconnu.');
    const existing = state.pantry.filter(p => p.ingredient_id !== id);
    if (body.status !== null) existing.push(...pantryItems([{ ...body, ingredient_id: id }], state.catalogue));
    state.pantry = existing; touch(state); return result({ pantry: state.pantry }, true);
  }
  if (path.startsWith('/api/favorites/') && method === 'PUT') {
    const id = decodeURIComponent(path.slice('/api/favorites/'.length));
    assert(typeof body.favorite === 'boolean' && state.catalogue.recipes.some(r => r.id === id), 'Favori invalide.');
    state.favorites = [...new Set([...state.favorites.filter(r => r !== id), ...(body.favorite ? [id] : [])])]; touch(state);
    return result({ favorites: state.favorites }, true);
  }
  if (path === '/api/progress' && method === 'PUT') {
    const context = `${body.recipe_id}/${body.variant}/${body.method}`, item = progressItem(state.catalogue, context, body);
    if (equal(item, state.progress[context])) return result({ ok: true });
    state.progress[context] = item; touch(state); return result({ ok: true }, true);
  }
  if (path === '/api/export/catalogue' && method === 'GET') return result(copy(state.catalogue));
  if (path === '/api/export/pantry' && method === 'GET') return result({ schema_version: 1, exported_at: now(), items: state.pantry });
  if (path === '/api/backup/export' && method === 'POST') {
    const date = now(); state.metadata.last_export_at = date; state.metadata.changes_since_export = 0; state.state_version++;
    return result({ schema_version: 1, kind: 'recueil_backup', exported_at: date, catalogue: copy(state.catalogue), pantry: copy(state.pantry), favorites: copy(state.favorites), progress: copy(state.progress) }, true);
  }
  if (path === '/api/backup/preview' && method === 'POST') {
    const checked = readBackup(body.backup);
    return result({ valid: true, state_version: state.state_version, recipes: checked.catalogue.recipes.length, pantry: checked.pantry.length, favorites: checked.favorites.length, progress: Object.keys(checked.progress).length, exported_at: body.backup.exported_at });
  }
  if (path === '/api/backup/restore' && method === 'POST') {
    assert(body.state_version === state.state_version, 'Les données locales ont changé. Vérifie à nouveau la sauvegarde.');
    const checked = readBackup(body.backup), checkpoint = copy(state);
    Object.assign(state, checked); state.catalogue_revision++; touch(state);
    return result({ ok: true }, true, checkpoint);
  }
  if (path === '/api/backup/undo' && method === 'POST') {
    assert(restorePoint, 'Aucune restauration à annuler.');
    const previous = copy(restorePoint); previous.state_version = state.state_version + 1; previous.catalogue_revision = state.catalogue_revision + 1; previous.metadata.updated_at = now();
    return { value: { ok: true }, state: previous, changed: true, clearCheckpoint: true };
  }
  if (path === '/api/pantry/preview' && method === 'POST') {
    const items = pantryItems(body.items, state.catalogue);
    return result({ valid: true, pantry: items.length, state_version: state.state_version });
  }
  if (path === '/api/pantry/restore' && method === 'POST') {
    assert(body.state_version === state.state_version, 'La réserve a changé. Vérifie à nouveau ce fichier.');
    const items = pantryItems(body.items, state.catalogue), checkpoint = copy(state);
    for (const item of items) { state.pantry = state.pantry.filter(p => p.ingredient_id !== item.ingredient_id); state.pantry.push(item); }
    touch(state); return result({ ok: true }, true, checkpoint);
  }
  throw fail('Cette action locale est introuvable.', 404);
}
