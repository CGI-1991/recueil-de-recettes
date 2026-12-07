import * as local from './local-api.mjs';
import { visualTemplates } from './modules/visuals.mjs';
import { renderVisual } from './modules/visual-renderer.mjs';
import { t, normalize, number, getContext, factorFor, amountText, shoppingLines, matchContext, compareMatches, bestMatch, prepQuantity, localizedLanguages, keyFor } from './modules/recipes.mjs';

const app = document.querySelector('#app'), modal = document.querySelector('#modal');
const state = { session: null, data: null, query: '', category: 'all', maxMinutes: Infinity, selected: [], requireAll: false, useReserve: false, pantryQuery: '', pantryScope: 'all', reader: null, import: null, lastImport: null, focus: false };
let toastTimer, progressTimer, progressQueue = Promise.resolve(), deckFrame = 0;
const pendingProgress = new Map();
const e = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths = {
  image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m3 17 6-5 4 3 4-5 4 7"/>',
  book:'<path d="M4 3h7a3 3 0 0 1 3 3v15a4 4 0 0 0-4-3H4z"/><path d="M20 3h-3a3 3 0 0 0-3 3m0 15a4 4 0 0 1 4-3h2z"/>',
  basket:'<path d="m4 10 2 10h12l2-10zM2 10h20M8 10l4-7 4 7m-6 4v3m4-3v3"/>',
  heart:'<path d="M20.5 4.5a5 5 0 0 0-7 0L12 6l-1.5-1.5a5 5 0 0 0-7 7L12 20l8.5-8.5a5 5 0 0 0 0-7Z"/>',
  import:'<path d="M12 3v12m-4-4 4 4 4-4M5 15v6h14v-6"/>', search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', close:'<path d="m6 6 12 12M6 18 18 6"/>',
  check:'<path d="m5 12 4 4L19 6"/>', settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>',
  list:'<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/>',
  print:'<path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6z"/>',
  focus:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>', back:'<path d="m14 5-7 7 7 7"/>',
  github:'<path d="M9 19c-4 1-4-2-6-2m12 4v-3a4 4 0 0 0-1-3c3-.3 6-1.5 6-6a5 5 0 0 0-1.5-3.5 5 5 0 0 0-.1-3.5S17 1.5 14 3a12 12 0 0 0-6 0C5 1.5 3.6 2 3.6 2a5 5 0 0 0-.1 3.5A5 5 0 0 0 2 9c0 4.5 3 5.7 6 6a4 4 0 0 0-1 3v3"/>',
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? paths.book}</svg>`;
const button = (label, action, attrs = '', kind = '') => `<button class="button ${kind}" data-action="${action}" ${attrs}>${label}</button>`;
const categories = { savory: 'Cuisine', baking: 'Douceurs', drink: 'Boissons' };
const unitNames = { person: ['personne','personnes'], piece: ['pièce','pièces'], glass: ['verre','verres'], batch: ['fournée','fournées'] };
const portionLabel = (recipe, n) => `${number(n)} ${(unitNames[recipe.servings.unit] ?? unitNames.person)[n === 1 ? 0 : 1]}`;

async function api(path, options = {}) { return local.request(path, options); }
function toast(message, error = false) {
  const box = document.querySelector('#toast'); box.textContent = message; box.className = `visible${error ? ' error' : ''}`;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { box.className = ''; }, error ? 8000 : 3500);
}
const report = error => toast(error.message || 'L’action a échoué. Réessaie.', true);
const ingredientById = id => state.data.catalogue.ingredients.find(i => i.id === id);
const label = (id, locale = 'fr') => t(ingredientById(id)?.label, locale) || id;
function route() {
  const [path = '', search = ''] = location.hash.replace(/^#\/?/, '').split('?');
  return { page: path.split('/')[0] || 'recueil', id: decodeURIComponent(path.split('/')[1] ?? ''), query: new URLSearchParams(search) };
}
function shell(content, page = route().page) {
  const links = [['recueil','Le recueil','book'],['reserve','Ma réserve','basket'],['favoris','Favoris','heart'],['illustrations','Les visuels','image'],['imports','Imports & sauvegardes','import']];
  app.innerHTML = `<div class="shell"><aside class="sidebar"><a href="#/recueil" class="brand"><img src="./assets/icon.svg" alt=""><span>Recueil<br>de recettes</span></a><nav class="nav" aria-label="Navigation principale">${links.map(([id,name,art]) => `<a href="#/${id}" ${page === id || (page === 'recette' && id === 'recueil') ? 'class="active" aria-current="page"' : ''}>${icon(art)}<span>${name}</span></a>`).join('')}</nav><div class="sidebar-bottom"><div class="account"><span class="avatar">${icon('basket')}</span><div>Sur cet appareil<small>Données enregistrées ici</small></div></div><a class="logout" href="#/imports">Sauvegarder mes données</a></div></aside><main id="main" class="workspace">${content}</main></div>`;
}
function empty(title, message, action = '') { return `<section class="empty">${icon('book')}<h2>${e(title)}</h2><p>${e(message)}</p>${action}</section>`; }
function renderOpeningError(error) {
  document.body.classList.remove('focus-mode');
  app.innerHTML = `<main class="loading"><h1>Le recueil ne peut pas s’ouvrir</h1><p>${e(error.message ?? error)}</p><p>Le navigateur doit autoriser l’enregistrement des données de ce site.</p>${button('Réessayer','retry')}</main>`;
}
function renderIllustrations() {
  shell(`<header class="page-heading"><div><div class="small-title">La bibliothèque du carnet</div><h1>Les visuels</h1><p>Un dessin pour chaque famille de recettes. Le fichier de recette choisit le modèle, ses couleurs et ses détails.</p></div></header><div class="recipe-grid visual-library">${visualTemplates.map(model => `<article class="recipe-card">${renderVisual({ visual: { template: model.id } })}<div class="card-body"><div class="card-kicker">${categories[model.category]}</div><h2>${e(model.label)}</h2><p class="visual-id">${e(model.id)}</p><p class="card-description">${Object.keys(model.details).map(key => ({protein:'Protéine',garnish:'Garniture',topping:'Nappage'})[key]).join(' · ') || 'Couleurs personnalisables'}</p><button class="button small" data-action="copy-visual" data-template="${model.id}">Copier les paramètres</button></div></article>`).join('')}</div>`,'illustrations');
}
async function copyVisual(id) {
  const model=visualTemplates.find(item=>item.id===id);
  if(!model)return;
  const text=JSON.stringify({visual:{enabled:true,template:model.id,palette:model.palette,details:model.defaults}},null,2);
  try { await navigator.clipboard.writeText(text); toast('Paramètres du visuel copiés.'); }
  catch { openDialog('Paramètres du visuel',`<p class="modal-message">Copie ce bloc dans la recette de ton fichier JSON.</p><textarea class="copy-fallback" readonly aria-label="Paramètres du visuel">${e(text)}</textarea>`); }
}
function preferredContext(recipe) {
  const variant = recipe.variants[0], method = variant.methods.find(m => m.id === 'quick') ?? variant.methods[0];
  return { variant, method };
}
function matchingRecipes() {
  const favorites = route().page === 'favoris';
  const query = normalize(state.query).split(/\s+/).filter(Boolean);
  const matching = [];
  for (const recipe of state.data.catalogue.recipes) {
    if (favorites && !state.data.favorites.includes(recipe.id)) continue;
    if (state.category !== 'all' && recipe.category !== state.category) continue;
    const names = recipe.variants.flatMap(v => v.methods.flatMap(m => m.ingredients.map(a => label(a.ingredient_id))));
    const haystack = normalize([t(recipe.title),t(recipe.summary),recipe.tags?.join(' '),...names].join(' '));
    if (query.some(q => !haystack.includes(q))) continue;
    const discovery = state.selected.length > 0 || state.useReserve;
    let match;
    if (discovery) match = bestMatch(recipe,state.data.pantry,state.selected,{maxMinutes:state.maxMinutes,mustUse:state.requireAll ? state.selected : []});
    else {
      const { variant, method } = preferredContext(recipe);
      if (method.duration_minutes > state.maxMinutes) continue;
      match = matchContext(recipe,variant,method);
    }
    if (match) matching.push({ recipe, match });
  }
  return matching.sort((a,b) => state.useReserve || state.selected.length ? compareMatches(a.match,b.match) : t(a.recipe.title).localeCompare(t(b.recipe.title),'fr'));
}
function recipeCard({ recipe, match }) {
  const favorite = state.data.favorites.includes(recipe.id), variants = recipe.variants.length;
  const artwork = renderVisual(recipe, recipe.variants.find(v => v.id === match.variant));
  const href = `#/recette/${encodeURIComponent(recipe.id)}?variante=${encodeURIComponent(match.variant)}&methode=${match.method}`;
  const discovery = state.selected.length || state.useReserve;
  const note = discovery ? (match.missing.length + match.insufficient.length ? `${match.missing.length + match.insufficient.length} principal${match.missing.length + match.insufficient.length > 1 ? 's' : ''} à acheter` : match.unknown.length ? `${match.unknown.length} à vérifier dans la réserve` : 'Les principaux sont présents') : `${variants} variante${variants > 1 ? 's' : ''}`;
  return `<article class="recipe-card${artwork ? '' : ' no-art'}"><a class="card-link" href="${href}">${artwork}<div class="card-body"><div class="card-kicker"><span>${categories[recipe.category]}</span><span class="time-tag">${icon('clock')}${number(match.duration_minutes)} min</span>${match.method === 'quick' ? '<span>Rapide</span>' : ''}</div><h2>${e(t(recipe.title))}</h2><p class="card-description">${e(t(recipe.summary))}</p></div></a><button class="favorite" data-action="favorite" data-recipe="${e(recipe.id)}" aria-label="${favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'} : ${e(t(recipe.title))}" aria-pressed="${favorite}">${icon('heart')}</button><div class="card-footer"><span class="${discovery ? 'card-match' : 'variant-count'}">${e(note)}</span>${match.selected_used.length ? `<span class="variant-count">${match.selected_used.length} de ta sélection</span>` : ''}</div></article>`;
}
function selectedMarkup() {
  if (!state.selected.length) return '';
  return `${state.selected.map(id => `<span class="ingredient-tag">${e(label(id))}<button aria-label="Retirer ${e(label(id))} de la sélection" data-action="unselect" data-id="${id}">${icon('close')}</button></span>`).join('')}<button class="text-button" data-action="clear-selection">Effacer</button><p class="selection-note">Les recettes peuvent utiliser une partie de ta sélection, sans tout mélanger.${state.requireAll ? ' Tous les ingrédients sélectionnés sont exigés.' : ''}</p>`;
}
function updateCards() {
  const matches = matchingRecipes(), results = document.querySelector('#recipe-results'); if (!results) return;
  document.querySelector('#results-count').textContent = `${matches.length} recette${matches.length > 1 ? 's' : ''}${state.selected.length ? ' pour ta sélection' : ' dans le carnet'}`;
  document.querySelector('#selected-line').innerHTML = selectedMarkup();
  results.innerHTML = matches.length ? `<div class="recipe-grid">${matches.map(recipeCard).join('')}</div>` : empty(route().page === 'favoris' && !state.data.favorites.length ? 'Tes coups de cœur, ici.' : 'Pas de recette avec ces choix.',route().page === 'favoris' && !state.data.favorites.length ? 'Ajoute un cœur sur les recettes que tu veux retrouver facilement.' : 'Retire un filtre, augmente le temps disponible ou essaie un autre ingrédient.',button('Voir tout le recueil','reset-filters'));
}
function renderCatalogue() {
  const fav = route().page === 'favoris', present = state.data.pantry.filter(p => p.status === 'present').length;
  shell(`<header class="page-heading"><div><div class="small-title">${fav ? 'À refaire, sans hésiter.' : 'Le carnet de la maison'}</div><h1>${fav ? 'Mes favoris' : 'Qu’est-ce qu’on cuisine ?'}</h1><p>${fav ? 'Les recettes que tu as envie de retrouver.' : 'Tes recettes, leurs variantes, et ce que tu as déjà.'}</p></div><a class="button intro-action" href="#/imports">${icon('import')} Ajouter une recette</a></header><div class="search-row"><label class="searchbox">${icon('search')}<input id="recipe-search" type="search" placeholder="Une recette, un ingrédient…" aria-label="Rechercher une recette" value="${e(state.query)}"></label>${button(`${icon('settings')} Choisir des ingrédients`,'pick-ingredients','aria-label="Choisir des ingrédients"')}</div><div class="filter-row"><div class="tabs" role="group" aria-label="Catégories">${[['all','Tout le carnet'],['savory','Cuisine'],['baking','Douceurs'],['drink','Boissons']].map(([id,name]) => `<button class="tab ${state.category === id ? 'active' : ''}" data-action="category" data-id="${id}" aria-pressed="${state.category === id}">${name}</button>`).join('')}</div><label class="duration-filter">Temps disponible <select id="time-filter" aria-label="Temps disponible">${[[Infinity,'Tous les temps'],[15,'15 min max'],[30,'30 min max'],[45,'45 min max'],[60,'60 min max']].map(([v,name]) => `<option value="${v}" ${state.maxMinutes === v ? 'selected' : ''}>${name}</option>`).join('')}</select></label></div><section class="reserve-strip"><div><strong>${present ? `${present} ingrédient${present > 1 ? 's' : ''} dans ma réserve` : 'La réserve, c’est le point de départ.'}</strong><p>${present ? 'Retrouve les recettes qui en utilisent, puis vérifie ce qu’il manque.' : 'Quelques ingrédients renseignés suffisent pour commencer.'}</p></div>${present ? button('Cuisiner avec','use-pantry','','small') : '<a class="button small" href="#/reserve">La remplir</a>'}</section><div id="selected-line" class="selected-line"></div><p id="results-count" class="results-meta"></p><div id="recipe-results"></div>`,fav ? 'favoris' : 'recueil');
  updateCards();
}

function pantryRow(ingredient) {
  const p = state.data.pantry.find(p => p.ingredient_id === ingredient.id), unit = p?.unit ?? (ingredient.kind === 'liquid' ? 'ml' : ['egg','fruit'].includes(ingredient.kind) ? 'piece' : 'g');
  return `<div class="pantry-row" data-pantry-row="${ingredient.id}"><div class="pantry-name">${e(t(ingredient.label))}<small>${p ? p.status === 'present' ? 'Dans la réserve' : 'À racheter si besoin' : 'Pas encore renseigné'}</small></div><div class="availability" role="group" aria-label="Disponibilité de ${e(t(ingredient.label))}"><button data-action="stock" data-id="${ingredient.id}" data-status="present" class="${p?.status === 'present' ? 'on-present' : ''}" aria-pressed="${p?.status === 'present'}">Présent</button><button data-action="stock" data-id="${ingredient.id}" data-status="absent" class="${p?.status === 'absent' ? 'on-absent' : ''}" aria-pressed="${p?.status === 'absent'}">Absent</button>${p ? `<button data-action="stock" data-id="${ingredient.id}" data-status="reset" aria-label="Effacer la disponibilité de ${e(t(ingredient.label))}">${icon('close')}</button>` : ''}</div>${p?.status === 'present' ? `<div class="quantity-row"><span>Quantité facultative</span><input type="number" min="0" step="any" value="${e(p.quantity ?? '')}" data-stock-quantity="${ingredient.id}" aria-label="Quantité de ${e(t(ingredient.label))}" placeholder="Ex. 250"><select data-stock-unit="${ingredient.id}" aria-label="Unité pour ${e(t(ingredient.label))}">${[['g','g'],['ml','ml'],['piece','unités']].map(([v,l]) => `<option value="${v}" ${unit === v ? 'selected' : ''}>${l}</option>`).join('')}</select><label><input type="checkbox" data-stock-approx="${ingredient.id}" ${p.approximate !== false ? 'checked' : ''}>Quantité approximative</label></div>` : ''}</div>`;
}
function updatePantryList() {
  const query = normalize(state.pantryQuery), entries = new Map(state.data.pantry.map(p => [p.ingredient_id,p]));
  const ingredients = state.data.catalogue.ingredients.filter(i => !query || normalize([t(i.label),...(i.aliases ?? [])].join(' ')).includes(query)).filter(i => state.pantryScope === 'all' || (state.pantryScope === 'unknown' ? !entries.has(i.id) : entries.get(i.id)?.status === state.pantryScope)).sort((a,b) => t(a.label).localeCompare(t(b.label),'fr'));
  document.querySelector('#pantry-list').innerHTML = ingredients.length ? `<div class="pantry-list">${ingredients.map(pantryRow).join('')}</div>` : empty('Rien ici pour le moment.','Essaie un autre nom ou affiche tous les ingrédients du recueil.');
  const count = state.data.pantry.filter(p => p.status === 'present').length;
  document.querySelector('#stock-count').textContent = `${count} ingrédient${count > 1 ? 's' : ''} présent${count > 1 ? 's' : ''}`;
}
function renderPantry() {
  shell(`<header class="page-heading"><div><div class="small-title">Ce qu’il y a à la maison</div><h1>Ma réserve</h1><p>Présent ou absent. Ajoute une quantité quand cela aide ; elle reste facultative.</p></div>${button(`${icon('import')} Exporter`,'export-pantry','','intro-action')}</header><label class="searchbox">${icon('search')}<input id="pantry-search" type="search" placeholder="Chercher un ingrédient…" aria-label="Chercher dans les ingrédients" value="${e(state.pantryQuery)}"></label><div class="pantry-toolbar"><div class="tabs" role="group" aria-label="Filtrer la réserve">${[['all','Tout'],['present','Présents'],['absent','Absents'],['unknown','À renseigner']].map(([id,name]) => `<button class="tab ${state.pantryScope === id ? 'active' : ''}" data-action="pantry-scope" data-id="${id}">${name}</button>`).join('')}</div>${button(`${icon('basket')} Trouver une recette`,'use-pantry','','green')}</div><p class="results-meta" id="stock-count"></p><div id="pantry-list"></div><p class="method-note">La réserve n’est pas diminuée quand tu consultes ou termines une recette. Tu gardes la main sur ce qui reste.</p>`,'reserve');
  updatePantryList();
}
async function saveStock(id, status, quantityData = null, refresh = true) {
  const row = document.querySelector(`[data-pantry-row="${id}"]`); row?.classList.add('pending');
  const previous = state.data.pantry.find(p => p.ingredient_id === id);
  try {
    const payload = { status, ...(quantityData ?? (status === 'present' && previous?.status === 'present' ? previous : {})) };
    const result = await api(`/api/pantry/${encodeURIComponent(id)}`,{method:'PUT',body:payload}); state.data.pantry = result.pantry;
    if (refresh && route().page === 'reserve') updatePantryList();
  } finally { row?.classList.remove('pending'); }
}

function openDialog(title, body) {
  modal.setAttribute('aria-label',title);
  modal.innerHTML = `<div class="modal-header"><h2>${e(title)}</h2><button class="modal-close" data-action="close-modal" aria-label="Fermer">${icon('close')}</button></div><div class="modal-body">${body}</div>`;
  if (!modal.open) modal.showModal();
}
function ingredientPicker() {
  openDialog('Avec quels ingrédients ?',`<p class="modal-message">Choisis ce que tu as envie d’utiliser. Les recettes n’ont pas besoin de tout réunir.</p><label class="searchbox">${icon('search')}<input id="picker-search" type="search" placeholder="Un ingrédient…" aria-label="Chercher un ingrédient à sélectionner"></label><div id="ingredient-choices" class="ingredient-choices"></div><label class="switch-label"><input type="checkbox" id="require-all" ${state.requireAll ? 'checked' : ''}>Exiger tous les ingrédients sélectionnés</label><div class="modal-footer"><span id="selection-count"></span>${button('Voir les recettes','apply-selection','','primary')}</div>`);
  updateIngredientChoices('');
}
function updateIngredientChoices(query) {
  const present = new Set(state.data.pantry.filter(p => p.status === 'present').map(p => p.ingredient_id));
  const items = state.data.catalogue.ingredients.filter(i => !query || normalize([t(i.label),...(i.aliases ?? [])].join(' ')).includes(normalize(query))).sort((a,b) => Number(present.has(b.id)) - Number(present.has(a.id)) || t(a.label).localeCompare(t(b.label),'fr'));
  document.querySelector('#ingredient-choices').innerHTML = items.map(i => `<label class="ingredient-choice"><input type="checkbox" data-select-ingredient="${i.id}" ${state.selected.includes(i.id) ? 'checked' : ''}><span>${e(t(i.label))}${present.has(i.id) ? '<small>Dans ma réserve</small>' : ''}</span></label>`).join('');
  document.querySelector('#selection-count').textContent = `${state.selected.length} sélectionné${state.selected.length > 1 ? 's' : ''}`;
}

function enterReader(recipe, query) {
  const { variant, method } = getContext(recipe,query.get('variante'),query.get('methode') || preferredContext(recipe).method.id), context = keyFor(recipe,variant,method);
  const saved = state.data.progress[context] ?? {};
  state.reader = { recipe, variant, method, step: Math.min(saved.step ?? 0,method.steps.length-1), done: new Set(saved.done ?? []), ready: new Set(saved.checked_ingredients ?? []), servings: recipe.servings.choices.includes(saved.servings) ? saved.servings : recipe.servings.base, locale:'fr', anchor:null };
}
const readerFactor = () => factorFor(state.reader.recipe,state.reader.method,state.reader.servings,state.reader.anchor);
function rich(value, step) {
  let html = e(t(value,state.reader.locale));
  html = html.replace(/\{\{([a-z0-9-]+)\}\}/g,(_,id) => `<strong>${e(prepQuantity(state.reader.method,id,step,readerFactor()))}</strong>`);
  return html.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');
}
function stepCard(step,index) {
  const r = state.reader, amounts = new Map(r.method.ingredients.map(a => [a.ingredient_id,a]));
  const kit = role => step.ingredients.filter(use => amounts.get(use.ingredient_id).role === role).map(use => `<label class="kit-chip ${r.ready.has(use.ingredient_id) ? 'checked' : ''}"><input type="checkbox" data-ready="${use.ingredient_id}" ${r.ready.has(use.ingredient_id) ? 'checked' : ''}><span><strong>${e(prepQuantity(r.method,use.ingredient_id,step,readerFactor()))}</strong> ${e(label(use.ingredient_id,r.locale))}${amounts.get(use.ingredient_id).condition ? ` <span>(${e(amounts.get(use.ingredient_id).condition)})</span>` : ''}</span></label>`).join('');
  return `<article class="reader-slide" data-phase="${index}" aria-label="Étape ${index+1} : ${e(t(step.title,r.locale))}"><div class="phase-top"><span class="phase-index">Étape ${index+1}</span>${step.duration_minutes ? `<span class="phase-duration">${step.duration_minutes < 1 ? `${number(step.duration_minutes*60)} s` : `${number(step.duration_minutes)} min`}</span>` : ''}</div><h2>${e(t(step.title,r.locale))}</h2><details class="prep-kit" open><summary>À préparer pour cette étape</summary><div class="prep-body">${kit('main') ? `<div class="kit-label">Ingrédients</div><div class="kit-list">${kit('main')}</div>` : ''}${kit('pantry') ? `<div class="kit-label">Placard et condiments</div><div class="kit-list">${kit('pantry')}</div>` : ''}<div class="kit-label">Matériel</div><div class="kit-list">${step.equipment.map(item => `<span class="kit-chip gear">${e(t(item,r.locale))}</span>`).join('')}</div></div></details><ol class="instructions">${step.instructions.map(instruction => `<li><p>${rich(instruction,step)}</p></li>`).join('')}</ol><div class="cue"><strong>Le bon repère.</strong> ${rich(step.cue,step)}</div>${step.note ? `<p class="phase-note">${rich(step.note,step)}</p>` : ''}<button class="done-step" data-action="done-step" data-id="${step.id}" aria-pressed="${r.done.has(step.id)}">${icon('check')}${r.done.has(step.id) ? 'Étape terminée' : 'Marquer cette étape terminée'}</button></article>`;
}
function shoppingMarkup() {
  const r = state.reader;
  return `<ul class="shopping-list">${r.method.ingredients.filter(a => a.role === 'main').map(a => `<li><span>${e(label(a.ingredient_id,r.locale))}</span><span>${e(amountText(a,readerFactor()))}</span></li>`).join('')}</ul>`;
}
function renderRecipe() {
  const r = state.reader;
  if (!r) return;
  const time = r.method.duration_minutes, favorite = state.data.favorites.includes(r.recipe.id);
  shell(`<a href="#/recueil" class="back">${icon('back')} Le recueil</a><header class="reader-header"><div><h1>${e(t(r.recipe.title,r.locale))}</h1><p>${e(t(r.recipe.summary,r.locale))}</p><div class="recipe-meta"><span class="meta-chip blue">${icon('clock')}${number(time)} min</span><span class="meta-chip">${e(r.anchor ? `${number(r.recipe.servings.base*readerFactor())} verres` : portionLabel(r.recipe,r.servings))}</span>${r.recipe.variants.length > 1 ? `<span class="meta-chip">${e(t(r.variant.label,r.locale))}</span>` : ''}${r.method.id === 'quick' ? '<span class="meta-chip blue">Moins de temps</span>' : ''}</div></div><div class="reader-actions">${button(`${icon('settings')} Adapter`,'reader-settings','aria-label="Adapter la recette"')}${button(`${icon('list')} Ingrédients`,'reader-shopping','aria-label="Ingrédients et courses"')}${button(icon('focus'),'focus','aria-label="'+(state.focus ? 'Quitter le mode cuisine' : 'Mode cuisine')+'" aria-pressed="'+state.focus+'"')}${button(icon('print'),'print','aria-label="Imprimer la recette"')}${button(icon('heart'),'favorite',`data-recipe="${e(r.recipe.id)}" aria-label="${favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}" aria-pressed="${favorite}"`)}</div></header><div class="reader-layout"><div><div class="reader-progress" role="progressbar" aria-label="Avancement de la recette" aria-valuemin="1" aria-valuemax="${r.method.steps.length}" aria-valuenow="${r.step+1}"><div class="reader-progress-fill"></div></div><section id="reader-deck" class="reader-deck" aria-label="Étapes de la recette">${r.method.steps.map(stepCard).join('')}</section><nav class="reader-navigation" aria-label="Navigation dans la recette">${button('Précédent','previous-step',r.step === 0 ? 'disabled' : '')}<div><div id="phase-count" class="phase-count"></div><div class="phase-dots">${r.method.steps.map((_,i) => `<button class="phase-dot ${i === r.step ? 'active' : ''}" data-action="phase" data-index="${i}" aria-label="Étape ${i+1}"></button>`).join('')}</div></div>${button('Suivant','next-step',r.step === r.method.steps.length-1 ? 'disabled' : '','primary')}</nav>${r.method.note ? `<p class="method-note">${e(t(r.method.note,r.locale))}</p>` : ''}</div><aside class="reader-sidebar"><h2>Les courses</h2><p>Quantités pour ${e(portionLabel(r.recipe,r.recipe.servings.base*readerFactor()))}. Ingrédients principaux seulement.</p>${button('Copier la liste','copy-courses','','primary')}${shoppingMarkup()}<details><summary>À vérifier au placard</summary><ul class="shopping-list">${r.method.ingredients.filter(a => a.role === 'pantry').map(a => `<li><span>${e(label(a.ingredient_id,r.locale))}</span><span>${e(amountText(a,readerFactor(),{preparation:true}))}</span></li>`).join('')}</ul></details></aside></div>${r.recipe.sources?.length ? `<details class="sources"><summary>Sources et adaptations</summary><ul>${r.recipe.sources.map(s => `<li>${s.url ? `<a href="${e(s.url)}" target="_blank" rel="noopener noreferrer">${e(s.label)}</a>` : e(s.label)}${s.adaptations ? ` — ${e(s.adaptations)}` : ''}</li>`).join('')}</ul></details>` : ''}`,'recette');
  document.body.classList.toggle('focus-mode',state.focus);
  const deck = document.querySelector('#reader-deck'); deck.scrollTo({left:r.step*deck.clientWidth,behavior:'instant'});
  deck.addEventListener('scroll',() => { if (deckFrame) return; deckFrame=requestAnimationFrame(() => { deckFrame=0; const index=Math.max(0,Math.min(r.method.steps.length-1,Math.round(deck.scrollLeft/deck.clientWidth))); if (index!==r.step) { r.step=index; updatePhase(); saveProgress(); } }); },{passive:true});
  updatePhase();
}
function updatePhase() {
  const r=state.reader;if (!r || !document.querySelector('#phase-count')) return;
  document.querySelector('#phase-count').textContent=`Étape ${r.step+1} / ${r.method.steps.length}`;
  document.querySelector('.reader-progress').setAttribute('aria-valuenow',r.step+1);
  document.querySelector('.reader-progress-fill').style.width=`${(r.step+1)/r.method.steps.length*100}%`;
  document.querySelector('[data-action="previous-step"]').disabled=r.step===0;document.querySelector('[data-action="next-step"]').disabled=r.step===r.method.steps.length-1;
  document.querySelectorAll('.phase-dot').forEach((dot,i) => { dot.classList.toggle('active',i===r.step);dot.setAttribute('aria-current',i===r.step ? 'step' : 'false'); });
  document.querySelectorAll('.reader-slide').forEach((slide,i)=>{slide.inert=i!==r.step;});
}
function goPhase(index) {
  const r=state.reader;r.step=Math.max(0,Math.min(index,r.method.steps.length-1));
  const deck=document.querySelector('#reader-deck');deck.scrollTo({left:deck.clientWidth*r.step,behavior:'instant'});updatePhase();saveProgress();
}
function saveProgress() {
  const r=state.reader,context=keyFor(r.recipe,r.variant,r.method),payload={recipe_id:r.recipe.id,variant:r.variant.id,method:r.method.id,step:r.step,done:[...r.done],servings:r.servings,checked_ingredients:[...r.ready]};
  state.data.progress[context]={...payload};pendingProgress.set(context,payload);clearTimeout(progressTimer);
  flushProgress();
}
function flushProgress() {
  clearTimeout(progressTimer);
  for (const payload of pendingProgress.values()) {
    progressQueue=progressQueue.catch(()=>{}).then(()=>api('/api/progress',{method:'PUT',body:payload,keepalive:true})).catch(error=>toast(`La progression n’a pas été enregistrée : ${error.message}`,true));
  }
  pendingProgress.clear();
}
function switchContext(variantId,methodId) {
  flushProgress();
  const r=state.reader,oldLocale=r.locale,oldServings=r.servings,recipe=r.recipe;
  const params=new URLSearchParams({variante:variantId,methode:methodId});enterReader(recipe,params);
  state.reader.locale=oldLocale;state.reader.servings=oldServings;
  params.set('methode',state.reader.method.id);
  history.replaceState(null,'',`#/recette/${encodeURIComponent(recipe.id)}?${params}`);renderRecipe();saveProgress();
}
function readerSettings() {
  const r=state.reader,languages=localizedLanguages(r.recipe),choices=r.recipe.servings.choices;
  openDialog('Adapter la recette',`${r.recipe.variants.length>1 ? `<section class="settings-section"><label for="recipe-variant">Variante de recette</label><select id="recipe-variant">${r.recipe.variants.map(v=>`<option value="${v.id}" ${r.variant.id===v.id?'selected':''}>${e(t(v.label,r.locale))}</option>`).join('')}</select></section>`:''}<section class="settings-section"><div class="settings-label">Préparation</div><div class="method-toggle">${r.variant.methods.map(m=>`<button data-action="method" data-id="${m.id}" class="${r.method.id===m.id?'active':''}" aria-pressed="${r.method.id===m.id}">${e(t(m.label,r.locale))}<br>${number(m.duration_minutes)} min</button>`).join('')}</div></section><section class="settings-section"><div class="stepper"><span class="settings-label">${unitNames[r.recipe.servings.unit]?.[1] ?? 'Portions'}</span><div class="stepper-controls"><button data-action="portion" data-delta="-1" ${choices.indexOf(r.servings)===0?'disabled':''} aria-label="Diminuer les portions">−</button><output>${number(r.servings)}</output><button data-action="portion" data-delta="1" ${choices.indexOf(r.servings)===choices.length-1?'disabled':''} aria-label="Augmenter les portions">+</button></div></div>${r.method.anchor_scaling ? `<label class="switch-label"><input type="checkbox" id="bottle-mode" ${r.anchor?'checked':''}>Calculer avec une bouteille</label>${r.anchor ? `<p class="bottle-caption">${e(label(r.anchor.ingredient_id,r.locale))}</p><input class="bottle-input" id="bottle-quantity" type="number" min="1" step="1" value="${r.anchor.quantity}" aria-label="Volume de la bouteille">ml<p class="bottle-caption">Soit ${number(r.recipe.servings.base*readerFactor())} verres avec les proportions de la recette.</p>`:''}`:''}</section>${languages.length>1?`<section class="settings-section"><label for="recipe-language">Langue de la recette</label><select id="recipe-language">${languages.map(code=>`<option value="${code}" ${r.locale===code?'selected':''}>${({fr:'Français',en:'English',es:'Español'})[code]??code}</option>`).join('')}</select></section>`:''}<div class="modal-footer"><span>Les ingrédients et les courses suivent tes choix.</span>${button('Cuisiner','close-modal','','primary')}</div>`);
}
function readerShopping() {
  const r=state.reader,match=matchContext(r.recipe,r.variant,r.method,state.data.pantry,[],readerFactor());
  openDialog('Les courses',`<p class="modal-message">${e(portionLabel(r.recipe,r.recipe.servings.base*readerFactor()))} · ingrédients principaux seulement.</p>${button('Copier la liste de courses','copy-courses','','primary')}${shoppingMarkup()}<p class="modal-message">Un ingrédient par ligne, sans titre ni puces, pour coller dans Google Keep.</p>${match.missing.length||match.unknown.length ? `<details><summary>À vérifier dans la réserve</summary><p class="modal-message">${e([...match.missing,...match.unknown,...match.insufficient].map(id=>label(id,r.locale)).join(', '))}</p></details>`:''}`);
}
async function copyCourses() {
  const text=shoppingLines(state.data.catalogue,state.reader.recipe,state.reader.method,readerFactor(),state.reader.locale).join('\n');
  let copied=false;
  try{await navigator.clipboard.writeText(text);copied=true;}catch{}
  if (!copied) {
    const area=document.createElement('textarea');area.value=text;area.style.position='fixed';area.style.left='-9999px';(modal.open?modal:document.body).append(area);area.select();
    try{copied=document.execCommand('copy');}catch{}area.remove();
  }
  if(copied){toast('Liste de courses copiée.');return;}
  openDialog('La liste est prête à copier',`<p class="modal-message">Ce lecteur bloque la copie automatique. Sélectionne « Copier » dans le menu du texte ci-dessous.</p><textarea class="copy-fallback" id="copy-text" readonly aria-label="Liste de courses">${e(text)}</textarea>`);
  document.querySelector('#copy-text').focus();document.querySelector('#copy-text').select();
}

function exportDate(value) {
  return value ? new Intl.DateTimeFormat('fr-BE',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value)) : 'Aucun export complet pour le moment';
}
function renderImports() {
  const meta=state.data.metadata;
  shell(`<header class="page-heading"><div><div class="small-title">Un carnet qui se garde</div><h1>Imports et sauvegardes</h1><p>Ajoute des recettes ou retrouve tes données à partir d’une copie.</p></div></header><div class="import-layout"><section class="import-box"><h2>Ouvrir un fichier</h2><p>Choisis une recette, une réserve exportée ou une sauvegarde complète. Le contenu est vérifié avant toute modification.</p><button class="drop-zone" data-action="choose-file">${icon('import')}<strong>Choisir un fichier JSON</strong><small>Recette ou sauvegarde · 20 Mo maximum</small></button><input type="file" id="import-file" accept=".json,application/json" class="hidden" aria-label="Fichier recette ou sauvegarde"><div id="import-status">${state.lastImport?`<div class="notice success">${e(state.lastImport)}</div>`:''}</div><p>Un import de recette est enregistré sur cet appareil. Les recettes ajoutées au recueil publié sur GitHub deviennent disponibles pour tous ses visiteurs.</p>${state.data.publication_notices?.length?`<div class="notice">${state.data.publication_notices.map(e).join('<br>')}</div>`:''}</section><aside class="export-box"><h2>Sauvegarde complète</h2><p>Un seul fichier pour tes recettes, ta réserve, tes favoris et ta progression. Garde cette copie pour restaurer les données sur cet appareil ou les transférer vers un autre.</p>${button(`${icon('import')} Télécharger ma sauvegarde`,'export-backup','','primary')}<p><strong>Dernier export :</strong><br>${e(exportDate(meta.last_export_at))}${meta.changes_since_export?`<br>${meta.changes_since_export} modification${meta.changes_since_export>1?'s':''} ${meta.last_export_at?'depuis cet export':'à sauvegarder'}.`:''}</p><details class="export-options"><summary>Exports séparés</summary>${button('Exporter les recettes','export-catalogue')}${button('Exporter la réserve','export-pantry')}</details>${state.data.has_restore_point?`<div class="notice">Une copie locale a été conservée avant la dernière restauration.${button('Annuler cette restauration','undo-restore','','small')}</div>`:''}</aside></div><section class="storage-notice"><h2>Sur cet appareil</h2><p>La réserve, les favoris, la progression et les imports personnels restent dans ce navigateur. Ils ne sont pas envoyés sur GitHub. Il n’y a pas de synchronisation automatique entre tes appareils.</p><p>Effacer les données du site, utiliser la navigation privée ou perdre l’appareil peut les faire disparaître. La sauvegarde complète permet de les retrouver.</p>${button('Demander la conservation du stockage','persist-storage','','small')}<p id="persistence-status" class="storage-status"></p></section>`,'imports');
  if (state.import) renderImportPreview();
  if(navigator.storage?.persisted)navigator.storage.persisted().then(persisted=>{const box=document.querySelector('#persistence-status');if(box)box.textContent=persisted?'Le navigateur accorde la conservation persistante. Garde aussi une sauvegarde externe.':'L’enregistrement local est actif. Une sauvegarde complète reste nécessaire.';}).catch(()=>{});
}
function renderImportPreview() {
  const {name,plan,kind}=state.import,box=document.querySelector('#import-status');if(!box)return;
  if(kind==='backup'||kind==='pantry') {
    box.innerHTML=`<div class="file-name">${e(name)}</div><div class="import-preview"><div class="notice"><strong>${kind==='backup'?'Sauvegarde complète reconnue':'Réserve reconnue'}</strong><p>${kind==='backup'?`${plan.recipes} recettes · ${plan.pantry} ingrédient${plan.pantry>1?'s':''} renseigné${plan.pantry>1?'s':''} · ${plan.favorites} favori${plan.favorites>1?'s':''} · ${plan.progress} préparation${plan.progress>1?'s':''} suivie${plan.progress>1?'s':''}`:`${plan.pantry} ingrédients à reprendre`}</p><p>${kind==='backup'?'La restauration remplacera les données de ce navigateur par celles de ce fichier.':'Les ingrédients du fichier seront repris dans ta réserve. Les autres seront conservés.'} Une copie locale de l’état actuel permettra d’annuler cette action.</p></div>${button(kind==='backup'?'Restaurer cette sauvegarde':'Reprendre cette réserve','confirm-import','','primary')}</div>`;return;
  }
  const changes=plan.changes??[],modified=changes.filter(c=>c.action!=='unchanged');
  box.innerHTML=`<div class="file-name">${e(name)}</div><div class="import-preview">${[...(plan.errors??[]),...(plan.conflicts??[])].length?`<div class="notice error"><strong>Ce fichier ne peut pas encore être importé.</strong><ul class="import-errors">${[...(plan.errors??[]),...(plan.conflicts??[])].map(error=>`<li>${e(error)}</li>`).join('')}</ul></div>`:''}${changes.map(c=>`<div class="import-change"><span>${({added:'Nouvelle',updated:'Mise à jour',unchanged:'Déjà présente'})[c.action]}</span><strong>${e(c.title)}</strong></div>`).join('')}${plan.valid?`<div class="notice ${modified.length?'':'success'}">${modified.length?`${modified.length} recette${modified.length>1?'s seront ajoutées ou mises à jour':' sera ajoutée ou mise à jour'} sur cet appareil.`:'Ce contenu est déjà dans ton recueil. Rien ne sera ajouté.'}</div>${modified.length?button('Importer les recettes','confirm-import','','primary'):''}`:''}</div>`;
}
async function readImport(file) {
  if(!file)return;
  state.import=null;state.lastImport=null;
  const box=document.querySelector('#import-status');
  try {
    if(file.size>20*1024*1024)throw new Error('Choisis un fichier de moins de 20 Mo.');
    let bundle;try{bundle=JSON.parse(await file.text());}catch{throw new Error('Ce fichier JSON est illisible.');}
    box.innerHTML='<p class="modal-message">Vérification du fichier…</p>';
    const kind=bundle.kind==='recueil_backup'?'backup':Array.isArray(bundle.items)&&bundle.kind!=='recipe_bundle'?'pantry':'recipe';
    const path=kind==='backup'?'/api/backup/preview':kind==='pantry'?'/api/pantry/preview':'/api/import/preview';
    const body=kind==='backup'?{backup:bundle}:kind==='pantry'?{items:bundle.items}:{bundle};
    const plan=await api(path,{method:'POST',body});state.import={name:file.name,bundle,plan,kind};renderImportPreview();
  }catch(error){box.innerHTML=`<div class="notice error">${e(error.message)}</div>`;}
}
async function confirmImport(buttonElement) {
  if(!state.import?.plan.valid)return;buttonElement.disabled=true;
  const {kind,bundle,plan}=state.import;
  try {
    await progressQueue;
    const path=kind==='backup'?'/api/backup/restore':kind==='pantry'?'/api/pantry/restore':'/api/import';
    const body=kind==='backup'?{backup:bundle,state_version:plan.state_version}:kind==='pantry'?{items:bundle.items,state_version:plan.state_version}:{bundle,catalogue_revision:plan.catalogue_revision};
    await api(path,{method:'POST',body});state.import=null;state.lastImport=kind==='recipe'?'Recettes importées sur cet appareil.':'Données restaurées sur cet appareil.';state.data=await api('/api/bootstrap');renderImports();toast(state.lastImport);
  }finally{buttonElement.disabled=false;}
}
async function exportData(kind) {
  flushProgress();await progressQueue;
  const path=kind==='backup'?'/api/backup/export':kind==='pantry'?'/api/export/pantry':'/api/export/catalogue';
  const content=await api(path,kind==='backup'?{method:'POST'}:{});
  const date=new Date().toISOString().slice(0,10),filename=kind==='backup'?`recueil-sauvegarde-${date}.json`:kind==='pantry'?`ma-reserve-${date}.json`:`recueil-recettes-${date}.json`;
  const blob=new Blob([JSON.stringify(content,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=filename;document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  state.data=await api('/api/bootstrap');if(route().page==='imports')renderImports();toast(kind==='backup'?'Export complet préparé. Conserve le fichier téléchargé.':'Export préparé.');
}

function render() {
  if(!state.data)return;
  const current=route();
  if(current.page!=='recette'){state.focus=false;document.body.classList.remove('focus-mode');}
  if(current.page==='reserve')renderPantry();
  else if(current.page==='illustrations')renderIllustrations();
  else if(current.page==='imports')renderImports();
  else if(current.page==='recette'){
    const recipe=state.data.catalogue.recipes.find(r=>r.id===current.id);
    if(!recipe){shell(empty('Cette recette est introuvable.','Reviens au carnet pour choisir une recette.','<a class="button" href="#/recueil">Ouvrir le carnet</a>'));return;}
    enterReader(recipe,current.query);renderRecipe();
  }else renderCatalogue();
}
async function favorite(id) {
  const result=await api(`/api/favorites/${encodeURIComponent(id)}`,{method:'PUT',body:{favorite:!state.data.favorites.includes(id)}});state.data.favorites=result.favorites;
  if(route().page==='recette')renderRecipe();else updateCards();
}

document.addEventListener('click',event=>{
  const target=event.target.closest('[data-action]');if(!target||target.disabled)return;
  const action=target.dataset.action,id=target.dataset.id;
  Promise.resolve().then(async()=>{
    if(action==='retry')return initialize();
    if(action==='copy-visual')return copyVisual(target.dataset.template);
    if(action==='export-backup')return exportData('backup');
    if(action==='export-catalogue')return exportData('catalogue');
    if(action==='export-pantry')return exportData('pantry');
    if(action==='undo-restore'){await api('/api/backup/undo',{method:'POST'});state.data=await api('/api/bootstrap');state.lastImport='La dernière restauration a été annulée.';renderImports();return;}
    if(action==='persist-storage'){
      const granted=await navigator.storage?.persist?.();
      const box=document.querySelector('#persistence-status');if(box)box.textContent=granted?'Le navigateur accorde la conservation persistante. Garde aussi une sauvegarde externe.':'Le navigateur n’a pas accordé cette protection. Les données restent enregistrées ; conserve une sauvegarde complète.';return;
    }
    if(action==='close-modal'){modal.close();return;}
    if(action==='favorite')return favorite(target.dataset.recipe);
    if(action==='category'){state.category=id;document.querySelectorAll('[data-action="category"]').forEach(b=>{b.classList.toggle('active',b.dataset.id===id);b.setAttribute('aria-pressed',b.dataset.id===id);});return updateCards();}
    if(action==='pick-ingredients')return ingredientPicker();
    if(action==='apply-selection'){modal.close();if(!['recueil','favoris'].includes(route().page))location.hash='/recueil';else updateCards();return;}
    if(action==='unselect'){state.selected=state.selected.filter(x=>x!==id);return updateCards();}
    if(action==='clear-selection'){state.selected=[];state.useReserve=false;state.requireAll=false;return updateCards();}
    if(action==='reset-filters'){state.query='';state.category='all';state.maxMinutes=Infinity;state.selected=[];state.useReserve=false;state.requireAll=false;location.hash='/recueil';renderCatalogue();return;}
    if(action==='use-pantry'){state.selected=state.data.pantry.filter(p=>p.status==='present').map(p=>p.ingredient_id);state.useReserve=true;state.requireAll=false;state.maxMinutes=Infinity;state.category='all';if(route().page!=='recueil')location.hash='/recueil';else renderCatalogue();return;}
    if(action==='pantry-scope'){state.pantryScope=id;document.querySelectorAll('[data-action="pantry-scope"]').forEach(b=>b.classList.toggle('active',b.dataset.id===id));return updatePantryList();}
    if(action==='stock')return saveStock(id,target.dataset.status==='reset'?null:target.dataset.status);
    if(action==='reader-settings')return readerSettings();if(action==='reader-shopping')return readerShopping();
    if(action==='copy-courses')return copyCourses();
    if(action==='choose-file'){const input=document.querySelector('#import-file');input.value='';return input.click();}
    if(action==='previous-step')return goPhase(state.reader.step-1);if(action==='next-step')return goPhase(state.reader.step+1);if(action==='phase')return goPhase(Number(target.dataset.index));
    if(action==='done-step'){const r=state.reader;r.done.has(id)?r.done.delete(id):r.done.add(id);target.setAttribute('aria-pressed',r.done.has(id));target.innerHTML=icon('check')+(r.done.has(id)?'Étape terminée':'Marquer cette étape terminée');saveProgress();return;}
    if(action==='method'){switchContext(state.reader.variant.id,id);return readerSettings();}
    if(action==='portion'){const r=state.reader,choices=r.recipe.servings.choices,index=choices.indexOf(r.servings)+Number(target.dataset.delta);if(index>=0&&index<choices.length){r.servings=choices[index];r.anchor=null;renderRecipe();readerSettings();saveProgress();}return;}
    if(action==='focus'){state.focus=!state.focus;return renderRecipe();}
    if(action==='print'){if(modal.open)modal.close();return window.print();}
    if(action==='confirm-import')return confirmImport(target);
  }).catch(report);
});
document.addEventListener('input',event=>{
  const target=event.target;
  if(target.id==='recipe-search'){state.query=target.value;updateCards();}
  if(target.id==='pantry-search'){state.pantryQuery=target.value;updatePantryList();}
  if(target.id==='picker-search')updateIngredientChoices(target.value);
  if(target.dataset.stockQuantity){
    const id=target.dataset.stockQuantity,row=target.closest('[data-pantry-row]'),raw=target.value;
    if(raw===''||(Number.isFinite(Number(raw))&&Number(raw)>0))saveStock(id,'present',{quantity:raw===''?null:Number(raw),unit:row.querySelector('[data-stock-unit]').value,approximate:row.querySelector('[data-stock-approx]').checked},false).catch(report);
  }
});
document.addEventListener('change',event=>{
  const target=event.target;
  Promise.resolve().then(async()=>{
    if(target.id==='time-filter'){state.maxMinutes=Number(target.value);return updateCards();}
    if(target.dataset.selectIngredient){const id=target.dataset.selectIngredient;state.selected=target.checked?[...new Set([...state.selected,id])]:state.selected.filter(x=>x!==id);document.querySelector('#selection-count').textContent=`${state.selected.length} sélectionné${state.selected.length>1?'s':''}`;return;}
    if(target.id==='require-all'){state.requireAll=target.checked;return;}
    if(target.id==='recipe-variant'){switchContext(target.value,state.reader.method.id);return readerSettings();}
    if(target.id==='recipe-language'){state.reader.locale=target.value;renderRecipe();return readerSettings();}
    if(target.id==='bottle-mode'){state.reader.anchor=target.checked?{...state.reader.method.anchor_scaling}:null;renderRecipe();return readerSettings();}
    if(target.id==='bottle-quantity'){const value=Number(target.value);if(!Number.isFinite(value)||value<=0)throw new Error('Indique un volume positif.');state.reader.anchor.quantity=value;renderRecipe();return readerSettings();}
    if(target.dataset.ready){const id=target.dataset.ready,r=state.reader;target.checked?r.ready.add(id):r.ready.delete(id);document.querySelectorAll(`[data-ready="${id}"]`).forEach(box=>{box.checked=target.checked;box.closest('label').classList.toggle('checked',target.checked);});return saveProgress();}
    const stockId=target.dataset.stockQuantity??target.dataset.stockUnit??target.dataset.stockApprox;
    if(stockId){const row=document.querySelector(`[data-pantry-row="${stockId}"]`),raw=row.querySelector('[data-stock-quantity]').value;return saveStock(stockId,'present',{quantity:raw===''?null:Number(raw),unit:row.querySelector('[data-stock-unit]').value,approximate:row.querySelector('[data-stock-approx]').checked});}
    if(target.id==='import-file')return readImport(target.files[0]);
  }).catch(report);
});
modal.addEventListener('click',event=>{if(event.target===modal)modal.close();});
window.addEventListener('hashchange',()=>{flushProgress();if(modal.open)modal.close();render();window.scrollTo({top:0,behavior:'instant'});});
window.addEventListener('pagehide',flushProgress);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushProgress();});
window.addEventListener('resize',()=>{const deck=document.querySelector('#reader-deck');if(deck&&state.reader)deck.scrollTo({left:deck.clientWidth*state.reader.step,behavior:'instant'});});
document.addEventListener('keydown',event=>{if(route().page!=='recette'||modal.open||event.target.matches('input,select,textarea,button'))return;if(event.key==='ArrowRight')goPhase(state.reader.step+1);if(event.key==='ArrowLeft')goPhase(state.reader.step-1);});
let openedDetails=[];
window.addEventListener('beforeprint',()=>{openedDetails=[...document.querySelectorAll('.prep-kit')].map(d=>d.open);document.querySelectorAll('.prep-kit').forEach(d=>d.open=true);});
window.addEventListener('afterprint',()=>document.querySelectorAll('.prep-kit').forEach((d,i)=>d.open=openedDetails[i]!==false));

async function initialize() {
  try { state.data=await local.initialize();render();if(state.data.offline)toast('Le catalogue enregistré sur cet appareil est utilisé.'); }
  catch(error){renderOpeningError(error);}
}
initialize();
