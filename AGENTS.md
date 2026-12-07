# Recueil de recettes

## Produit

Application publique sur GitHub Pages, en français. Aucune dépendance à un hébergeur, compte, abonnement ou API externe. Le fonctionnement courant est indépendant de ChatGPT. Le projet est statique et sans dépendance npm ; utiliser les fonctions du navigateur et les bibliothèques intégrées de Node pour la construction.

Réserve, favoris, progression et imports personnels restent dans IndexedDB sur chaque appareil. Conserver une sauvegarde complète téléchargeable, une restauration validée et son annulation. Ne pas réintroduire une connexion, un serveur ou une base externe.
GitHub : utiliser le plugin dédié pour les opérations distantes. Ne pas ouvrir de session GitHub dans un navigateur.

## Recettes et mémoire durable

- Lire `docs/recipe-preferences.json` avant de produire ou corriger une recette ; le contrat est `schema/recipe-bundle.schema.json`.
- Produire une brique JSON pour le lecteur commun. Ne pas générer un nouveau site ou un HTML indépendant par recette.
- Préserver les proportions et les variantes des sources vérifiées ; documenter les adaptations. Ne pas prétendre avoir cuisiné ou testé un appareil sans preuve.
- Poudres en cuillères, liquides en volume, beurre en grammes et œufs en unités. La grande cuillère maison de farine vaut 50 g ; cet étalon ne vaut pas pour les autres poudres.
- Courses en unités d’achat : uniquement les ingrédients principaux, un par ligne, sans titres ni puces. Huile et condiments usuels restent au placard ; les herbes fraîches spécifiques peuvent être principales.
- Séparer les variantes d’ingrédients et la méthode `quick`. Proposer cette dernière si elle conserve la qualité et apporte un vrai gain. Ne pas supprimer un repos nécessaire.
- Durées simples, sans fourchettes ni « environ ». Les phases peuvent se dérouler en parallèle ; ne pas additionner aveuglément leurs durées.
- Préserver les identifiants. Une modification existante exige `revision = previous_revision + 1`. Relire l’état actuel avant de résoudre un conflit.
- Une correction durable explicite ou un défaut reproductible peut améliorer les règles et le contrôle correspondant. Ne pas transformer une sortie antérieure de l’assistant en préférence de l’utilisateur. Ne pas conserver les exceptions ; les signaler avant application.

## Données privées

Réserve, favoris et progression sont séparés des recettes publiques. Ne jamais les déposer dans Git, ni commettre des sauvegardes personnelles ou secrets. Une présence ne garantit pas la quantité ; un ingrédient non renseigné n’est pas présent. Ne pas déduire automatiquement le stock après une recette.

Le catalogue publié est récupéré à l’ouverture. Préserver une correction personnelle en cas de divergence avec une révision publiée. Les imports de l’interface restent locaux ; une publication commune passe par les fichiers `recipes/` et le workflow Pages.

## Validation proportionnée

Pour une modification du contrat, des calculs, du stockage ou des recettes, exécuter `npm test` et `npm run check:data`. Pour l’interface, vérifier le parcours touché dans le navigateur, notamment les imports et sauvegardes sous le sous-chemin Pages. Ne jamais prétendre qu’un code enregistré ou un aperçu est un site publié.

Rapporter séparément : réalisé, vérifié et dépendances restantes de publication.

## Visuels de recettes

Les nouvelles briques avec un aperçu explicite utilisent `schema_version: 2` et `visual`. Les anciens bundles version 1 sans visuel restent acceptés. Lire `docs/visuals.md` et `shared/visuals.mjs` avant d’ajouter un modèle ou des paramètres. Les formes sont intégrées au dépôt ; aucune image ou URL d’image ne vient d’un import. Préserver la version du catalogue et les sauvegardes, ainsi que les révisions pour toute correction visuelle.
