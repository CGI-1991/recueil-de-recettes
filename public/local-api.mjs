import { mergePublished, command } from './modules/local-state.mjs';

let database;
let offline = false;
function storageError(error) {
  if (error?.name === 'QuotaExceededError') return new Error('Le stockage de ce navigateur est plein. Exporte une sauvegarde et libère de l’espace.');
  return error instanceof Error ? error : new Error('Le stockage local est indisponible. Autorise les données de site dans ce navigateur.');
}
async function open() {
  if (!database) database = new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error('Ce navigateur ne permet pas l’enregistrement local. Utilise un navigateur avec les données de site activées.')); return; }
    const request = indexedDB.open('recueil-de-recettes-v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('documents');
    request.onsuccess = () => { const db = request.result; db.onversionchange = () => { db.close(); database = null; }; resolve(db); };
    request.onerror = () => reject(storageError(request.error));
    request.onblocked = () => reject(new Error('Ferme les autres onglets du recueil pour terminer son ouverture.'));
  }).catch(error => { database = null; throw error; });
  return database;
}
async function transaction(operation, write = false) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('documents', write ? 'readwrite' : 'readonly'), store = tx.objectStore('documents');
    const main = store.get('main'), checkpoint = store.get('restore_point');
    let output, failure;
    checkpoint.onsuccess = () => {
      try {
        const result = operation(main.result, checkpoint.result);
        if (result.changed) store.put(result.state, 'main');
        if (result.checkpoint) store.put(result.checkpoint, 'restore_point');
        if (result.clearCheckpoint) store.delete('restore_point');
        output = result.value;
      } catch (error) { failure = error; tx.abort(); }
    };
    tx.oncomplete = () => resolve(output);
    tx.onabort = tx.onerror = () => reject(failure ?? storageError(tx.error));
  });
}

export async function initialize() {
  let published;
  try { const response = await fetch(new URL('./catalogue.json', import.meta.url), { cache: 'no-store' }); if (!response.ok) throw new Error('Catalogue publié indisponible.'); published = await response.json(); offline = false; }
  catch { offline = true; }
  if (published) await transaction(state => { const merged = mergePublished(state, published); return { ...merged, value: true }; }, true);
  return request('/api/bootstrap');
}
export async function request(path, options = {}) {
  const value = await transaction((state, checkpoint) => {
    if (!state) throw new Error('Le premier chargement nécessite une connexion pour récupérer les recettes publiées.');
    return command(state, path, options, checkpoint);
  }, (options.method ?? 'GET') !== 'GET');
  if (path === '/api/bootstrap') return { ...value, offline };
  return value;
}
