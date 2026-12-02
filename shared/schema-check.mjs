/** Checks the JSON Schema vocabulary used by the recipe contract. No runtime library. */
export function checkSchema(value, schema) {
  const errors = [];
  const isType = (v, type) => type === 'null' ? v === null : type === 'array' ? Array.isArray(v) : type === 'object' ? !!v && typeof v === 'object' && !Array.isArray(v) : type === 'integer' ? Number.isInteger(v) : type === 'number' ? typeof v === 'number' && Number.isFinite(v) : typeof v === type;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function visit(v, rule, path, output, depth = 0) {
    if (depth > 100) { output.push(`${path} : contenu trop imbriqué.`); return; }
    if (rule.$ref) {
      const target = rule.$ref.slice(2).split('/').reduce((node, key) => node[key], schema);
      return visit(v, target, path, output, depth + 1);
    }
    if (rule.oneOf) {
      const matches = rule.oneOf.filter(option => { const issues = []; visit(v, option, path, issues, depth + 1); return !issues.length; });
      if (matches.length !== 1) output.push(`${path} : texte ou traduction invalide.`);
      return;
    }
    if (rule.type && ![].concat(rule.type).some(type => isType(v, type))) { output.push(`${path} : type attendu ${[].concat(rule.type).join('/')}.`); return; }
    if ('const' in rule && !same(v, rule.const)) output.push(`${path} : valeur attendue ${rule.const}.`);
    if (rule.enum && !rule.enum.some(item => same(v, item))) output.push(`${path} : valeur non autorisée.`);
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) output.push(`${path} : nombre non fini.`);
      if ('minimum' in rule && v < rule.minimum) output.push(`${path} : valeur trop petite.`);
      if ('exclusiveMinimum' in rule && v <= rule.exclusiveMinimum) output.push(`${path} : valeur trop petite.`);
      if ('maximum' in rule && v > rule.maximum) output.push(`${path} : valeur trop grande.`);
    }
    if (typeof v === 'string') {
      if ('minLength' in rule && [...v].length < rule.minLength) output.push(`${path} : texte vide.`);
      if (rule.pattern && !new RegExp(rule.pattern, 'u').test(v)) output.push(`${path} : format invalide.`);
    }
    if (Array.isArray(v)) {
      if ('minItems' in rule && v.length < rule.minItems) output.push(`${path} : liste vide.`);
      if ('maxItems' in rule && v.length > rule.maxItems) output.push(`${path} : liste trop longue.`);
      if (rule.uniqueItems && new Set(v.map(item => JSON.stringify(item))).size !== v.length) output.push(`${path} : doublon.`);
      if (rule.items) v.forEach((item, index) => visit(item, rule.items, `${path}/${index}`, output, depth + 1));
    } else if (v && typeof v === 'object') {
      const keys = Object.keys(v);
      if ('minProperties' in rule && keys.length < rule.minProperties) output.push(`${path} : objet vide.`);
      for (const key of rule.required ?? []) if (!Object.hasOwn(v, key)) output.push(`${path}/${key} : champ requis.`);
      for (const key of keys) {
        if (Object.hasOwn(rule.properties ?? {}, key)) visit(v[key], rule.properties[key], `${path}/${key}`, output, depth + 1);
        else if (rule.additionalProperties === false) output.push(`${path}/${key} : champ inconnu.`);
        else if (rule.additionalProperties && typeof rule.additionalProperties === 'object') visit(v[key], rule.additionalProperties, `${path}/${key}`, output, depth + 1);
      }
    }
  }
  visit(value, schema, '', errors);
  return errors;
}

export function assertSupportedSchema(schema) {
  const known = new Set(['$schema','title','$defs','$ref','type','const','enum','oneOf','minimum','maximum','exclusiveMinimum','minLength','pattern','minItems','maxItems','uniqueItems','items','minProperties','required','properties','additionalProperties']);
  function visit(rule) {
    for (const key of Object.keys(rule)) if (!known.has(key)) throw new Error(`Mot-clé du schéma non pris en charge : ${key}`);
    Object.values(rule.properties ?? {}).forEach(visit); Object.values(rule.$defs ?? {}).forEach(visit);
    if (rule.items) visit(rule.items); if (rule.additionalProperties && typeof rule.additionalProperties === 'object') visit(rule.additionalProperties);
    (rule.oneOf ?? []).forEach(visit);
  }
  visit(schema);
}
