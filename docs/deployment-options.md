# Publication retenue : GitHub Pages uniquement

Décision du 2 décembre 2026 : dépôt public `CGI-1991/recueil-de-recettes`, aucun hébergeur externe, compte supplémentaire ou abonnement. Le fonctionnement courant n’utilise pas ChatGPT.

## Configuration

Dans les paramètres du dépôt, choisir **Pages → Source : GitHub Actions**. Le workflow `pages.yml` construit et teste les fichiers statiques, puis utilise les actions officielles GitHub pour publier `dist/`. La publication se déclenche sur `main` ou par lancement manuel du workflow. Aucun jeton personnel n’est demandé.

Le workflow dispose uniquement de lecture du code pour la construction, et de `pages: write` / `id-token: write` pour la publication. Il ne publie pas les pull requests. Ne jamais augmenter ces droits pour contourner un réglage Pages absent.

## Construction

Node.js 24 et ses bibliothèques intégrées suffisent. Aucun téléchargement npm n’est nécessaire. Le schéma JSON canonique est converti en module local ; le validateur contrôle le vocabulaire pris en charge avant la construction. Le catalogue publié est construit à partir des seules briques de `recipes/`.

Toutes les URLs de fichiers sont relatives et fonctionnent sous le sous-chemin du dépôt. Le serveur de développement sert ce même sous-chemin. Les fichiers de données de test, caches, sauvegardes personnelles et bases locales ne font pas partie de `dist/`.

## Données locales et limites

IndexedDB conserve l’état dans chaque navigateur. L’utilisateur peut demander sa conservation persistante et télécharger une sauvegarde complète. Ce mécanisme n’offre pas une synchronisation entre appareils, une garantie contre l’effacement du navigateur ni un contrôle d’accès privé au catalogue public.

La récupération sans réseau du catalogue déjà enregistré est possible si les fichiers de l’interface sont disponibles ; aucun fonctionnement hors ligne complet n’est revendiqué.

## Références GitHub

- https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
- https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
