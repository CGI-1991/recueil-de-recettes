# Recueil de recettes

## Produit

Application privée personnelle, en français. Le fonctionnement courant doit rester indépendant de ChatGPT et d’une API d’IA. Conserver une application légère, avec données personnelles sur un volume persistant. Ne pas activer un abonnement ni changer l’authentification sans autorisation correspondante.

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

Réserve, favoris, progression et sessions sont séparés des recettes. Ne jamais les déposer dans Git, ni commettre `.env`, secrets ou SQLite. Une présence ne garantit pas la quantité ; un ingrédient non renseigné n’est pas présent. Ne pas déduire automatiquement le stock après une recette.

Le catalogue initial ajoute seulement les nouvelles familles au démarrage. Mettre à jour une recette existante par l’import validé. Le stockage persistant et les exports ne remplacent pas une politique de sauvegarde chez l’hébergeur.

## Validation proportionnée

Pour une modification du contrat, des calculs, de l’API ou des recettes, exécuter `npm run check:data` et `npm test`. Pour l’interface, vérifier le parcours touché dans le navigateur. Le mode `DEV_AUTH` reste local et doit être inopérant en production. Conserver le verrouillage au seul identifiant GitHub autorisé.

Rapporter séparément : réalisé, vérifié et dépendances restantes de publication.
