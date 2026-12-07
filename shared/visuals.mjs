/** Versioned, data-only illustration library. Shared by import validation and rendering. */
import { normalize, t } from './recipes.mjs';

export const visualLibraryVersion = 1;
export const paletteKeys = ['background', 'dish', 'food', 'accent', 'garnish'];
const basePalette = { background: '#F1EBDD', dish: '#FFFDFA', food: '#E4C681', accent: '#A94B37', garnish: '#547C48' };
const savoryDetails = { protein: ['none', 'sausages', 'chicken', 'fish', 'meatballs', 'tofu'], garnish: ['none', 'herbs', 'seeds', 'cheese'] };
const sweetDetails = { topping: ['none', 'chocolate', 'cream', 'fruit'], garnish: ['none', 'seeds'] };
const entry = (id, label, category, palette = {}, details = {}, defaults = {}) => ({ id, label, category, palette: { ...basePalette, ...palette }, details, defaults });
export const visualTemplates = [
  entry('couscous', 'Couscous', 'savory', {}, savoryDetails, { protein: 'sausages', garnish: 'herbs' }),
  entry('soupe', 'Soupe et velouté', 'savory', { background: '#F6E6D7', food: '#D9954F' }, { garnish: savoryDetails.garnish, topping: ['none', 'cream'] }, { garnish: 'herbs', topping: 'cream' }),
  entry('salade', 'Salade composée', 'savory', { background: '#EAF0E2', food: '#7C9C58', accent: '#C66B4F' }, savoryDetails, { protein: 'none', garnish: 'seeds' }),
  entry('pates', 'Pâtes', 'savory', { background: '#F7E8DE', food: '#E8C379', accent: '#B65E40' }, savoryDetails, { protein: 'none', garnish: 'cheese' }),
  entry('gnocchis', 'Gnocchis', 'savory', { background: '#EDF0DF', food: '#F2D89A', accent: '#BC8552' }, savoryDetails, { protein: 'none', garnish: 'herbs' }),
  entry('butternut', 'Riz et céréales', 'savory', { background: '#F5E3D4', food: '#E7B76C', accent: '#C58D46' }, savoryDetails, { protein: 'none', garnish: 'cheese' }),
  entry('mijote', 'Mijoté et curry', 'savory', { background: '#EFE5DB', food: '#BF7949', accent: '#DCA860' }, savoryDetails, { protein: 'chicken', garnish: 'herbs' }),
  entry('gratin', 'Gratin', 'savory', { background: '#E9EDDF', food: '#DFC070', accent: '#A87540' }, { garnish: savoryDetails.garnish }, { garnish: 'herbs' }),
  entry('tarte', 'Tarte et quiche', 'savory', { background: '#F2E6D8', food: '#E3BC77', accent: '#A96F45' }, { garnish: savoryDetails.garnish }, { garnish: 'herbs' }),
  entry('vol-au-vent', 'Vol-au-vent', 'savory', { background: '#E8EDF5', food: '#E7C084', accent: '#9B7A58' }, { garnish: savoryDetails.garnish }, { garnish: 'herbs' }),
  entry('crepes', 'Crêpes', 'baking', { background: '#F8E8D1', food: '#E9BD73', accent: '#BC8145', garnish: '#947349' }, sweetDetails, { topping: 'none', garnish: 'none' }),
  entry('galettes', 'Gaufres et galettes', 'baking', { background: '#E9EDDF', food: '#EBC06C', accent: '#BC8340', garnish: '#946A44' }, sweetDetails, { topping: 'none', garnish: 'none' }),
  entry('cookies', 'Cookies et biscuits', 'baking', { background: '#EEE4ED', food: '#D9AA67', accent: '#67402C', garnish: '#947349' }, sweetDetails, { topping: 'chocolate', garnish: 'none' }),
  entry('rolls', 'Brioches roulées', 'baking', { background: '#F6E5D7', food: '#E5B46D', accent: '#A26030', garnish: '#946A44' }, sweetDetails, { topping: 'none', garnish: 'none' }),
  entry('cake', 'Cake et gâteau', 'baking', { background: '#EEE5DE', food: '#D3A168', accent: '#744B36', garnish: '#91623F' }, sweetDetails, { topping: 'chocolate', garnish: 'none' }),
  entry('margarita', 'Cocktail en coupe', 'drink', { background: '#E4EDE8', dish: '#F4FCF8', food: '#DFE9A2', accent: '#A5BEC0', garnish: '#70934C' }, { garnish: ['none', 'citrus'] }, { garnish: 'citrus' }),
  entry('generic-cuisine', 'Assiette', 'savory', {}, savoryDetails, { protein: 'none', garnish: 'herbs' }),
  entry('generic-douceur', 'Dessert', 'baking', { background: '#F5E7E5', food: '#E7BEA0', accent: '#AA795C' }, sweetDetails, { topping: 'fruit', garnish: 'none' }),
  entry('generic-boisson', 'Boisson en verre', 'drink', { background: '#E6EDF0', dish: '#F4FCFF', food: '#E7BF75', accent: '#B6CDCE', garnish: '#72954E' }, { garnish: ['none', 'citrus'] }, { garnish: 'none' }),
];
const templates = new Map(visualTemplates.map(model => [model.id, model]));
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const visualTemplate = id => templates.get(id);

export function validateVisual(visual) {
  if (!object(visual)) return ['Le visuel doit être un objet.'];
  const errors = [];
  for (const key of Object.keys(visual)) if (!['enabled', 'template', 'palette', 'details'].includes(key)) errors.push(`Champ visuel inconnu : ${key}.`);
  if (visual.enabled !== undefined && typeof visual.enabled !== 'boolean') errors.push('Activation du visuel invalide.');
  if (visual.enabled === false && visual.template === undefined && visual.palette === undefined && visual.details === undefined) return errors;
  const model = templates.get(visual.template);
  if (!model) errors.push(`Modèle de visuel inconnu : ${String(visual.template)}.`);
  if (visual.palette !== undefined) {
    if (!object(visual.palette)) errors.push('Palette invalide.');
    else for (const [key, color] of Object.entries(visual.palette)) {
      if (!paletteKeys.includes(key)) errors.push(`Couleur non paramétrable : ${key}.`);
      if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) errors.push(`Couleur ${key} : format #RRGGBB requis.`);
    }
  }
  if (visual.details !== undefined) {
    if (!object(visual.details)) errors.push('Détails visuels invalides.');
    else for (const [key, value] of Object.entries(visual.details)) {
      if (!model || !Object.hasOwn(model.details, key) || !model.details[key].includes(value)) errors.push(`Détail non autorisé pour ${String(visual.template)} : ${key}=${String(value)}.`);
    }
  }
  return errors;
}

/** Compatibility for older recipes without visual metadata. Explicit metadata always wins. */
export function inferVisual(recipe) {
  const name = normalize(t(recipe.title) + ' ' + recipe.id);
  const rules = [
    ['couscous', /couscous|cuscus/], ['soupe', /soupe|veloute|potage|bouillon/],
    ['salade', /salade/], ['gnocchis', /gnocchi/], ['pates', /pates|spaghetti|tagliatelle|tortellini|ravioli|nouilles/],
    ['galettes', /galette|gaufre/], ['cookies', /cookie|biscuit|sable/], ['rolls', /cinnamon|rolls|brioche|roule/],
    ['crepes', /crepe/], ['margarita', /margarita/], ['vol-au-vent', /vol-au-vent|jambonneau/],
    ['gratin', /gratin|parmentier|lasagne/], ['tarte', /tarte|quiche/], ['cake', /cake|gateau/],
    ['mijote', /curry|mijot|ragout|tajine|chili/], ['butternut', /orzotto|risotto|butternut/],
  ];
  const template = rules.find(([, pattern]) => pattern.test(name))?.[0] ?? ({ savory: 'generic-cuisine', baking: 'generic-douceur', drink: 'generic-boisson' }[recipe.category] ?? 'generic-cuisine');
  return { template };
}

export function resolveVisual(recipe, variant = null) {
  const visual = variant?.visual ?? recipe.visual ?? inferVisual(recipe);
  const errors = validateVisual(visual);
  if (errors.length) throw new Error(errors.join(' '));
  if (visual.enabled === false) return { enabled: false };
  const model = templates.get(visual.template);
  return { enabled: true, template: model.id, palette: { ...model.palette, ...visual.palette }, details: { ...model.defaults, ...visual.details } };
}

export function visualLibrary() {
  return { version: visualLibraryVersion, recipe_schema_version: 2, palette_keys: paletteKeys, templates: visualTemplates };
}
