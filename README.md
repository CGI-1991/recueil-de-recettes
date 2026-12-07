# Recueil de recettes

Recueil public de cuisine, pâtisserie et boissons, publié avec **GitHub Pages**. L’application fonctionne dans le navigateur, sans serveur applicatif, compte supplémentaire, abonnement, API d’IA, paquet JavaScript externe ni CDN. Le dépôt et les recettes publiées sont publics.

## Utilisation

- Huit familles : gnocchis, vol-au-vent de jambonneau, butternut–chèvre, crêpes, cinnamon rolls, cookies, galettes et Tommy’s Margarita.
- Variantes d’ingrédients et méthode « Moins de temps » séparées ; portions et calcul à partir d’une bouteille quand pertinent.
- Lecteur par phases, ingrédients et matériel, cases de préparation, progression, mode cuisine et impression.
- Mesures personnalisées en préparation ; courses en unités d’achat, copiables en texte brut pour Google Keep.
- Réserve présent/absent avec quantité facultative approximative ; aucune déduction automatique.
- Recherche par ingrédients, catégories et temps ; pas d’obligation de tout mélanger.
- Favoris, imports de recettes et sauvegardes complètes.

## Où vivent les données ?

| Données | Emplacement |
| --- | --- |
| Code, règles durables et recettes publiées | Dépôt GitHub public |
| Interface et catalogue publié | GitHub Pages |
| Réserve, favoris, progression, recettes importées personnellement | IndexedDB dans le navigateur de chaque appareil |
| Copie transférable de l’ensemble | Fichier JSON téléchargé depuis « Imports & sauvegardes » |

Le site ne transmet pas les données du ménage à GitHub. Elles survivent à un rechargement et à une fermeture normale du navigateur, mais pas nécessairement à l’effacement des données du site, à la navigation privée, à une éviction du stockage ou à la perte de l’appareil. La conservation persistante peut être demandée au navigateur ; une sauvegarde externe reste nécessaire.

Il n’y a pas de synchronisation automatique entre téléphone et PC. Pour transférer l’état, télécharger une sauvegarde complète sur l’appareil source, puis l’ouvrir dans **Imports & sauvegardes** sur l’autre. La restauration remplace les données de cet autre navigateur après aperçu ; elle conserve un point de retour local permettant d’annuler la dernière restauration.

Les exports séparés des recettes et de la réserve restent disponibles. Un fichier de réserve peut être repris sans effacer les ingrédients qui n’y figurent pas.

## Publier sur GitHub Pages

Le workflow `.github/workflows/pages.yml` vérifie les recettes, construit `dist/`, exécute les tests et publie le site lors d’un envoi sur `main`. Aucun secret personnel ni clé de déploiement n’est nécessaire.

Une fois, dans le dépôt : **Settings → Pages → Build and deployment → Source : GitHub Actions**. Si le premier déploiement a échoué avant ce réglage, relancer le workflow « Vérifier et publier le recueil ». Le plugin de gestion des dépôts utilisé pour le développement ne propose pas ce réglage Pages.

Voir [les détails de publication](docs/deployment-options.md). Une URL prévisible ou un aperçu de développement ne constituent pas une preuve de mise en ligne ; vérifier le résultat du workflow et l’adresse publiée.

## Développer et vérifier

Node.js 24 suffit. Le projet n’a aucune dépendance npm à installer.

```bash
npm test
npm run check:data
npm start
```

`npm test` construit le site avant les tests. `npm start` reconstruit et sert la version statique sous `/recueil-de-recettes/`, pour vérifier les chemins utilisés par GitHub Pages. `npm run build` produit seulement `dist/`.

Les contrôles couvrent les huit familles et leurs variantes, les mesures et courses, le contrat d’import, les sauvegardes complètes et leur annulation, les conflits de révision, la conservation des données personnelles lors d’une mise à jour et les chemins statiques. Les vérifications dans le navigateur couvrent l’enregistrement local, la reprise, l’export et la restauration. Le goût et tous les modèles de téléphones n’ont pas été testés.

## Ajouter et corriger une recette

Lire `AGENTS.md`, `docs/recipe-preferences.json` et `schema/recipe-bundle.schema.json`. Ajouter la brique dans `recipes/`, réutiliser les identifiants d’ingrédients et conserver les révisions. Une mise à jour porte `revision = previous_revision + 1`. Le workflow reconstruit le catalogue commun.

Les nouvelles recettes publiées sont récupérées à la prochaine ouverture. Une révision publiée plus récente remplace une ancienne version publiée sur l’appareil ; une correction importée personnellement est conservée en cas de divergence et signalée dans l’écran d’import. Réserve, favoris et progression compatible sont préservés.

Un import effectué directement dans l’interface reste sur cet appareil. Pour ajouter la recette au recueil commun et la retrouver partout, ajouter son fichier JSON au dépôt. Ne jamais déposer une sauvegarde personnelle ou un export de réserve dans le dépôt public.

Les illustrations sont des SVG locaux, régénérables avec `python3 scripts/build-art.py`. Aucune image distante n’est nécessaire.

## Aperçus graphiques

La page **Les visuels** expose 19 modèles SVG intégrés. Un fichier de recette version 2 sélectionne le modèle, cinq couleurs facultatives et des détails autorisés. Les anciennes recettes version 1 restent lisibles et reçoivent un aperçu automatique. Les choix sont conservés dans les exports et sauvegardes. Voir [le contrat des visuels](docs/visuals.md).
