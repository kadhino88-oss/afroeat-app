# AfroEat web : audit SEO, SEO local et conversion (CRO)

Verdict honnête : **avant ce travail, le site n'était pas optimisé** pour le référencement, et la page d'accueil, solide visuellement,
n'était pas « parfaite » (aucune page ne l'est : on la mesure puis on l'améliore). Ce document dit ce qui a été constaté, ce qui est corrigé,
et ce qui reste, par ordre d'impact.

## 1. Constat (mesuré sur le site compilé)

| Point | Avant | Après (ce lot) |
|---|---|---|
| Titre de la page | `Afroeat` (un mot) | Titre descriptif de 62 caractères |
| Description (Google, partages) | absente | 156 caractères, dans la limite d'affichage |
| Langue déclarée | `en` (le site est en français) | `fr` |
| URL canonique | absente | non posée globalement (le modèle est partagé par toutes les pages : une canonique unique les ferait toutes pointer vers l'accueil) |
| Aperçu lors d'un partage (WhatsApp, Facebook, X) | aucun | titre, description et image 1200×630 (69 Ko) |
| Données structurées | aucune | Organization, WebSite, et FAQPage (injectée avec les questions de la page) |
| `robots.txt` / sitemap | absents (toute adresse renvoyait la page d'accueil) | présents ; espaces privés exclus |
| Titres de page (h1, h2, h3) | aucun (texte sans structure) | un seul h1, des h2 et h3 |
| Liens du pied de page | boutons, invisibles pour les moteurs | vrais liens `<a href>` |
| Contenu sans JavaScript | message « activez JavaScript » | **page pré-rendue** : titre, texte, FAQ et liens dans le HTML livré |

## 2. Ce qui est fait dans ce lot

SEO : modèle HTML (`app/+html.js`, appliqué à chaque page pré-rendue), `robots.txt`, `sitemap.xml`, image de partage, données structurées, titres sémantiques, vrais liens.
Conversion : confiance affichée près de l'action (« Paiement sécurisé par Stripe »), section « Comment ça marche » en 3 étapes, FAQ de 5 questions
(vraies réponses, vérifiées sur le fonctionnement de la plateforme), barre d'action collée en bas sur téléphone, hero plus grand.
Transitions : apparition douce des sections (opacité et déplacement uniquement, donc sans saut de mise en page ; désactivée si l'appareil demande
« réduire les animations »).
Défauts corrigés au passage : la page d'accueil était limitée à 1 200 px de large alors que le code prévoyait toute la largeur (valeur ignorée par le
moteur de style) ; le titre de la carte « Afrique de l'Ouest » était illisible (texte sombre sur fond vert) ; la dernière rangée des régions avait un trou.
Vidéo : lecteur prêt (voir § 5) ; **aucune vidéo n'est encore publiée**, la page garde son image actuelle tant que `constants/heroVideo.js` est vide.

## 3. Ce qui reste, par ordre d'impact

1. **Pré-rendu : fait.** Export « static » d'Expo Router : une page HTML par route, 404 réelle (`404.html`), routes dynamiques réécrites vers leur gabarit
   (`vercel.json`), accueil lisible sans JavaScript. Limites connues : (a) titre et description propres à chaque page sont posés côté navigateur
   seulement (`expo-router/head` n'écrit pas dans le HTML statique avec cette version) : toutes les pages partagent le titre par défaut dans le HTML brut ;
   (b) pas de canonique par page pour la même raison ; (c) la page est masquée une fraction de seconde jusqu'à l'hydratation (pas de saut de mise en page, CLS 0,000 mesuré).
   (d) **Routes dynamiques sur Vercel** : une destination de réécriture avec crochets (`/restaurant/[id].html`) ne correspond pas au fichier et renvoie 404 en production (constaté après la mise en ligne de #217). Le build copie donc chaque `[id].html` vers `__id.html` (`scripts/prepare-web-dist.cjs`) et `vercel.json` vise `/restaurant/__id`.
   (e) **Décalages d'hydratation (erreur React #418)** : le HTML pré-rendu suppose une largeur d'écran de 1440 px et le français. La barre de navigation et la grille utilisent maintenant `useHydratedWindowWidth` (corrigé, vérifié sans erreur à 1380, 1100, 768 et 390 px sur l'accueil, l'exploration, les pages légales, une fiche restaurant et la 404).
   Restent : `/partner-apply` (cause non isolée) et les visiteurs dont le navigateur n'est pas en français sans langue enregistrée (le HTML est en français, le premier rendu navigateur dans leur langue). Dans les deux cas React refait simplement le rendu côté navigateur : la page s'affiche correctement, sans impact fonctionnel mesuré, mais avec une erreur dans la console.
   Pour des titres statiques par page (restaurants, villes) : migrer vers une version d'expo-router qui les émet, ou générer ces pages à part.
2. **Pages par ville et par cuisine** (SEO local) : « restaurants africains à Genève », « à Annemasse », « à Thonon-les-Bains »… Elles ne valent que si elles listent de
   vrais commerces. Aujourd'hui un seul restaurant est ouvert à la commande ; des pages vides seraient du contenu pauvre, pénalisé par Google. À lancer quand l'offre existe.
3. **Une page par restaurant** (`/restaurant/<id>`) avec son titre, sa description et des données structurées « Restaurant » tirées de vraies données
   (adresse, cuisine, horaires). Ajouter ces adresses au sitemap, généré par l'API.
4. **Fiche Google Business Profile** de la société et de chaque restaurant partenaire, avec nom, adresse et téléphone identiques partout. Cela se fait hors du code.
5. **Vrais avis clients** une fois les premières commandes livrées ; ne jamais publier d'avis ou de note fictifs (risque légal et pénalité Google).
6. **Traduire tout l'accueil.** Le texte historique de l'accueil est écrit en dur en français (contraire à la règle du projet « tout passe par i18n »). Les nouveaux
   textes sont déjà traduits en six langues (`landing.*`) mais volontairement affichés en français pour ne pas mélanger deux langues sur la page.
7. **Image d'accueil hébergée par AfroEat** : l'image actuelle vient d'un site tiers (Unsplash), ce qui coûte du temps de chargement.
8. **Mesure** : Search Console (indexation, requêtes), Lighthouse avant/après, événements (clic « Voir les restaurants », inscription, première commande).
9. ~~Pages inconnues~~ : fait, une adresse inconnue renvoie une vraie 404.

Pour se rapprocher d'Uber Eats côté conversion : recherche par adresse en premier (le champ existe, à rendre plus central), délai et frais affichés avant le panier,
filtres par cuisine, et surtout une offre vérifiable (plus de restaurants ouverts à la commande). Aucun habillage ne compense une offre vide.

## 4. Vérifications faites (navigateur Chromium, site compilé)

Vidéo lue et mise en pause hors écran ; aucune vidéo avec « réduire les animations » ; contenu de secours sans JavaScript ; barre d'action sur téléphone ;
décalage de mise en page (CLS) 0,007 pour une cible de 0,1 ; aucune erreur JavaScript ; plan des titres ; liens `<a href>` ; données structurées lues dans la page.
Pré-rendu vérifié (serveur émulant `vercel.json`, Chromium) : hydratation sans erreur à 1380, 1100 et 390 px, rendu identique à la version précédente, compte connecté correct,
routes `/restaurant/<id>` et `/order/<id>` servies, 404 réelle, CLS 0,000. Corrigé au passage : champ de recherche illisible sur téléphone (texte gris sur fond vert).
Non mesuré : les performances réelles sur réseau mobile et sur Safari/iPhone (non disponibles ici).

## 5. Vidéo d'accueil

**Publiée, en deux versions.** Film de 15 secondes généré avec Canva : la restauratrice remet la commande au livreur, il la range dans sa caisse verte et dorée,
traverse une rue animée au soleil couchant, la remet au client qui sourit en la découvrant.
- **Horizontale 16:9** (ordinateur, tablette) : `public/media/afroeat-hero.webm` 2,3 Mo et `.mp4` 2,1 Mo, image d'attente 58 Ko.
- **Verticale 9:16** (téléphone) : `afroeat-hero-v.webm` 1,4 Mo et `.mp4` 1,3 Mo, 540 px de large, image d'attente 34 Ko. Un visiteur ne télécharge qu'une version ;
  le budget testé est de 6 Mo par version.

Fonctionnement (`components/HeroVideo.web.js`) : plein écran derrière le texte actuel, voile dégradé pour garder le texte lisible (voile vertical plus couvrant sur téléphone, où le texte
occupe toute la hauteur), démarrage différé (la page s'affiche d'abord), pause hors écran et onglet caché, aucune lecture en économie de données, connexion très lente ou « réduire les animations »,
**muette par défaut** (les navigateurs bloquent le son automatique), bouton « son » de 48 px (en haut à droite sur téléphone, pour ne pas chevaucher la barre d'action).
Vérifié dans Chromium à 390×780 et 1380×900 : bonne version choisie, lecture, aucune erreur. Non testé : Safari/iPhone et réseau mobile réel.

À savoir, honnêtement :
- Les personnages sont **fictifs** (générés par IA) : ne pas les présenter comme de vrais livreurs, clients ou restaurateurs AfroEat.
- Le modèle ne sait pas écrire « AfroEat » de façon fiable : les sacs et la caisse sont verts et dorés, sans texte. Le logo peut être ajouté en surimpression.
- De faux textes illisibles apparaissent en arrière-plan (ardoise du restaurant, plaque, enseigne). Ils ne sont pas lisibles, mais à surveiller.
- Le film montre un quartier européen et un repas qui arrive ; il ne dit pas « cuisine africaine » à l'image, c'est le texte de la page qui le dit.
- La **musique** est une composition originale d'inspiration afrobeat produite avec la vidéo, pas un titre existant : un morceau connu et actuel est protégé et ne peut pas être utilisé sans licence sur un site commercial.
  Elle n'a pas pu être écoutée dans la session (niveau mesuré : -20 dB en moyenne, crête -2,9 dB, sans clipping) : à écouter avant de promouvoir le bouton « son ».
- Les fichiers sont servis avec la durée de cache par défaut de Vercel (revalidation à chaque visite). Une durée longue demande de modifier `vercel.json` : à valider.

Pour remplacer la vidéo : déposer les nouveaux fichiers dans `public/media/` et ajuster `constants/heroVideo.js` ; un test refuse de passer si les fichiers manquent,
si l'image d'attente manque, ou si le total dépasse 6 Mo.

Cahier des charges utilisé (15 s, 16:9 puis 9:16) :
1. 0-3 s : la restauratrice remet un sac scellé au livreur par la fenêtre de la cuisine.
2. 3-6 s : le livreur range le sac dans la caisse verte et dorée et démarre.
3. 6-9 s : il traverse une rue animée de marché au soleil couchant.
4. 9-12 s : il remet le sac au client sur le pas de la porte.
5. 12-15 s : gros plan sur le client qui sourit.
