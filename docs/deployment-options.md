# Choix de publication

État au 2 décembre 2026 : dépôt privé, aucun hébergement publié et aucun abonnement payant autorisé. L’utilisateur ne souhaite pas connecter Railway et conserve le projet dans GitHub en attendant le choix de publication.

## GitHub Pages seul

Avec GitHub Free, le dépôt de publication doit être public. Un dépôt privé est possible avec GitHub Pro, mais le site personnel publié reste public. Pages héberge des fichiers statiques ; il ne peut pas exécuter directement le serveur Node.js et la base SQLite de l’application actuelle.

Une adaptation de l’application pour Pages peut conserver la réserve dans le navigateur, avec imports/exports locaux. Cette réserve ne serait pas publiée, mais elle ne serait pas automatiquement synchronisée entre les appareils. Une suppression du stockage local impose une restauration depuis un export. Les recettes incluses dans le site seraient publiques.

Source : https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages

## Hébergement gratuit avec base privée

Cloudflare Workers et D1 proposent des quotas gratuits et permettraient de conserver le dépôt privé, une authentification indépendante et une réserve centralisée. L’interface et le contrat des recettes seraient réutilisés ; le serveur Node.js/SQLite devrait être adapté au runtime Workers et à D1. Aucun compte Cloudflare ni déploiement ne sont configurés.

Sources :
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/d1/platform/limits/

## Décision nécessaire

Choisir entre une première version GitHub Pages avec réserve locale et une application avec base centralisée sur un hébergeur gratuit. Ne pas modifier la visibilité du dépôt, l’authentification ou le modèle de persistance avant cette décision. Ne pas annoncer de mise en ligne à partir d’un aperçu de développement.
