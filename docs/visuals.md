# Bibliothèque de visuels

Les illustrations sont intégrées au site. Les formes sont définies dans `shared/visual-renderer.mjs` et les paramètres autorisés dans `shared/visuals.mjs`. Le build publie 19 aperçus SVG dans `assets/visuals/` ainsi que le registre `visual-library.json`, à partir de ces sources uniques. Aucun service d’images ou appel d’IA n’est nécessaire au fonctionnement de l’app.

La page **Les visuels** montre les modèles et permet de copier leurs paramètres. La personnalisation s’effectue dans le fichier de recette, puis par import. Le dessin indique une typologie, pas une photographie du résultat.

## Fichier de recette

Une recette avec visuel utilise `schema_version: 2` dans son bundle. Ajouter `visual` dans l’objet recette :

```json
"visual": {
  "enabled": true,
  "template": "couscous",
  "palette": {
    "background": "#F5EBDD",
    "dish": "#FFFDFA",
    "food": "#E4C681",
    "accent": "#A94B37",
    "garnish": "#547C48"
  },
  "details": { "protein": "sausages", "garnish": "herbs" }
}
```

La palette est facultative et peut être partielle. Ses cinq clés sont fixes et les couleurs suivent le format `#RRGGBB`. Les détails sont propres au modèle et prennent leurs valeurs par défaut lorsqu’ils sont absents. Utiliser `protein: none` pour ne pas afficher de protéine, par exemple dans un couscous végétarien.

`"visual": { "enabled": false }` masque explicitement le dessin.

Une variante peut contenir son propre `visual` : ce descripteur remplace entièrement celui de la recette, sans fusion des palettes ou détails du parent. Les quantités et la méthode rapide ne changent pas le dessin.

## Modèles et détails

| Modèle | Identifiant |
| --- | --- |
| Couscous | `couscous` |
| Soupe et velouté | `soupe` |
| Salade | `salade` |
| Pâtes | `pates` |
| Gnocchis | `gnocchis` |
| Riz et céréales | `butternut` |
| Mijoté et curry | `mijote` |
| Gratin | `gratin` |
| Tarte et quiche | `tarte` |
| Vol-au-vent | `vol-au-vent` |
| Crêpes | `crepes` |
| Gaufres et galettes | `galettes` |
| Cookies et biscuits | `cookies` |
| Brioches roulées | `rolls` |
| Cake et gâteau | `cake` |
| Cocktail en coupe | `margarita` |
| Assiette générique | `generic-cuisine` |
| Dessert générique | `generic-douceur` |
| Boisson en verre | `generic-boisson` |

Le registre publié donne les options exactes de chaque modèle. `protein` peut proposer `none`, `sausages`, `chicken`, `fish`, `meatballs`, `tofu` ; les garnitures salées `none`, `herbs`, `seeds`, `cheese` ; le nappage sucré `none`, `chocolate`, `cream`, `fruit` ; les boissons `garnish: none` ou `citrus`. Toutes les options ne sont pas disponibles sur tous les modèles.

La validation refuse modèles ou détails inconnus, URL, SVG embarqué et CSS libre. Un modèle supplémentaire nécessite de modifier et tester le registre et le moteur graphique avant de le sélectionner dans une recette.

## Compatibilité et sauvegardes

L’app lit les bundles version 1 sans visuel et les bundles version 2. Un ancien fichier sans `visual` utilise le choix automatique, puis un dessin générique adapté à sa catégorie si aucune famille n’est reconnue. Le couscous dispose ainsi d’un aperçu même avec son ancien fichier.

Les paramètres sont conservés dans le catalogue local, les exports de recettes et la sauvegarde complète. L’import élève la version du catalogue si nécessaire ; un import ancien ne la rétrograde pas. La version du conteneur de sauvegarde et celle d’IndexedDB restent distinctes de la version des recettes. Les anciennes sauvegardes restent restaurables par la nouvelle app.

Une modification visuelle d’une recette existante suit les règles habituelles de révision : relire le catalogue cible, conserver l’identifiant, fournir `previous_revision` et incrémenter `revision`. Ne pas écraser une correction locale divergente. Un import identique reste sans effet.

Une ancienne app sans support du contrat 2 refusera un nouveau fichier enrichi : actualiser l’app avant de l’importer.
