# Recueil de recettes

Application privée de cuisine, pâtisserie et boissons, avec réserve personnelle et imports de recettes. Le fonctionnement courant n’utilise ni ChatGPT ni une API d’intelligence artificielle.

## Fonctionnement

- Huit familles initiales : gnocchis, vol-au-vent de jambonneau, butternut–chèvre, crêpes, cinnamon rolls, cookies, galettes et Tommy’s Margarita.
- Variantes d’ingrédients et méthode rapide séparées ; portions et ancrage bouteille quand pertinent.
- Lecteur par phases, ingrédients et matériel, progression et préparation à cocher, mode cuisine et impression.
- Préparation en mesures personnalisées ; courses en unités usuelles, copiables pour Google Keep.
- Réserve présent/absent, quantité facultative approximative ; aucune déduction automatique.
- Recherche par ingrédients, catégories et temps. La sélection n’oblige pas à tout mélanger.
- Favoris, import JSON avec vérification des doublons et révisions, exports du recueil et de la réserve.

## État de publication

Code et huit familles intégrées ; 15 tests locaux validés. La publication sur un hébergeur et la connexion GitHub réelle restent à configurer. Budget autorisé : aucun abonnement payant. Choix d’hébergement en attente ; Railway écarté. Voir [les options de publication](docs/deployment-options.md).

## Lancer

Node.js 24 est requis. La base SQLite est gérée par `node:sqlite` et conservée dans un dossier de données. Le seul paquet d’exécution ajouté est Ajv pour valider le schéma des imports.

```bash
npm ci
cp .env.example .env
npm start
```

Configurer les variables dans `.env` ou chez l’hébergeur. En production, utiliser une URL HTTPS et un volume persistant pour `DATABASE_PATH`. GitHub Pages et un disque éphémère ne suffisent pas pour conserver la réserve.

## Connexion GitHub

La connexion est limitée au compte `OWNER_GITHUB_ID` (initialement CGI-1991). Elle demande l’identité GitHub, sans droit de lecture des dépôts. Le jeton GitHub sert à vérifier l’identité puis n’est pas conservé ; l’application crée sa propre session.

1. Enregistrer une OAuth App GitHub pour l’URL d’hébergement retenue.
2. Callback : `https://adresse-de-l-application/auth/callback`.
3. Configurer `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `PUBLIC_URL` et `OWNER_GITHUB_ID` chez l’hébergeur.
4. Ne jamais déposer `.env`, secrets, bases SQLite ou sauvegardes personnelles dans Git.

Tant que la connexion n’est pas configurée, les API de recettes, de réserve et d’export restent fermées. Le mode de travail `DEV_AUTH=1` fonctionne uniquement pour une connexion locale et lorsque `NODE_ENV` n’est pas `production` ; il ne constitue pas un mode d’hébergement.

## Données et déploiement

`recipes/` contient les briques de recettes, servies uniquement après authentification dans cette application. Le registre d’ingrédients est contrôlé à l’intégration ; la réserve, les favoris, la progression et les sessions vivent séparément dans SQLite.

Les recettes initiales sont ajoutées au premier démarrage. Les démarrages suivants ajoutent les familles nouvelles mais ne remplacent pas une recette déjà importée. Les mises à jour passent par l’import avec révision attendue. Une erreur laisse l’import entier non appliqué ; un import strictement identique est sans effet.

Le `Dockerfile` permet un hébergement Node avec stockage persistant (par exemple Railway avec volume monté sur `/app/data`). Fournir `PUBLIC_URL` en HTTPS, les paramètres GitHub et un volume. Le dépôt ne contient aucune identité d’hébergeur ni activation de service payant.

L’application peut être ajoutée à l’écran d’accueil via le manifeste web. Elle ne revendique pas de fonctionnement hors ligne : les données persistantes restent côté serveur.

## Vérifier

```bash
npm run check:data
npm test
```

Les tests couvrent les calculs, les huit familles et les imports, l’isolation des données privées, OAuth avec état et PKCE, le propriétaire autorisé, les écritures intersites, la persistance au redémarrage et la conservation des données après mise à jour.

## Ajouter une recette

Préparer un fichier conforme à `schema/recipe-bundle.schema.json` avec la skill « Alimenter le recueil de recettes », puis utiliser **Importer**. Réutiliser les identifiants du registre actuel. Chaque mise à jour conserve l’identifiant de la recette et porte `revision = previous_revision + 1`.

La liste de courses complète est distincte des ingrédients manquants de la réserve. Une présence ne garantit pas la quantité ; les quantités approximatives et les ingrédients non renseignés restent à vérifier.

Les illustrations du recueil sont des SVG locaux, régénérables par `python scripts/build-art.py`. Aucun service d’images distant n’est nécessaire.
