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
| URL canonique | absente | oui |
| Aperçu lors d'un partage (WhatsApp, Facebook, X) | aucun | titre, description et image 1200×630 (69 Ko) |
| Données structurées | aucune | Organization, WebSite, et FAQPage (injectée avec les questions de la page) |
| `robots.txt` / sitemap | absents (toute adresse renvoyait la page d'accueil) | présents ; espaces privés exclus |
| Titres de page (h1, h2, h3) | aucun (texte sans structure) | un seul h1, des h2 et h3 |
| Liens du pied de page | boutons, invisibles pour les moteurs | vrais liens `<a href>` |
| Contenu sans JavaScript | message « activez JavaScript » | titre, texte et liens |

## 2. Ce qui est fait dans ce lot

SEO : modèle HTML (`public/index.html`), `robots.txt`, `sitemap.xml`, image de partage, données structurées, titres sémantiques, vrais liens.
Conversion : confiance affichée près de l'action (« Paiement sécurisé par Stripe »), section « Comment ça marche » en 3 étapes, FAQ de 5 questions
(vraies réponses, vérifiées sur le fonctionnement de la plateforme), barre d'action collée en bas sur téléphone, hero plus grand.
Transitions : apparition douce des sections (opacité et déplacement uniquement, donc sans saut de mise en page ; désactivée si l'appareil demande
« réduire les animations »).
Défauts corrigés au passage : la page d'accueil était limitée à 1 200 px de large alors que le code prévoyait toute la largeur (valeur ignorée par le
moteur de style) ; le titre de la carte « Afrique de l'Ouest » était illisible (texte sombre sur fond vert) ; la dernière rangée des régions avait un trou.
Vidéo : lecteur prêt (voir § 5) ; **aucune vidéo n'est encore publiée**, la page garde son image actuelle tant que `constants/heroVideo.js` est vide.

## 3. Ce qui reste, par ordre d'impact

1. **Pré-rendu du HTML (impact SEO fort).** Le site est une application à page unique : le contenu n'existe qu'après exécution du JavaScript. Google l'exécute,
   mais plus lentement et de façon moins fiable ; les autres moteurs et aperçus peu. Solution : export « static » d'Expo Router (une page HTML par route).
   Demande une modification de `vercel.json` et `app.json` : à valider avant de le faire.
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
9. **Pages inconnues** : toute adresse renvoie aujourd'hui la page d'accueil avec un code 200 (« soft 404 »). Une vraie page 404 demande `vercel.json`.

Pour se rapprocher d'Uber Eats côté conversion : recherche par adresse en premier (le champ existe, à rendre plus central), délai et frais affichés avant le panier,
filtres par cuisine, et surtout une offre vérifiable (plus de restaurants ouverts à la commande). Aucun habillage ne compense une offre vide.

## 4. Vérifications faites (navigateur Chromium, site compilé)

Vidéo lue et mise en pause hors écran ; aucune vidéo avec « réduire les animations » ; contenu de secours sans JavaScript ; barre d'action sur téléphone ;
décalage de mise en page (CLS) 0,007 pour une cible de 0,1 ; aucune erreur JavaScript ; plan des titres ; liens `<a href>` ; données structurées lues dans la page.
Non mesuré : les performances réelles sur réseau mobile et sur Safari/iPhone (non disponibles ici).

## 5. Vidéo d'accueil

Fonctionnement (`components/HeroVideo.web.js`) : plein écran derrière le texte actuel, voile dégradé pour garder le texte lisible, démarrage différé (la page s'affiche
d'abord), pause hors écran et onglet caché, aucune lecture en économie de données, connexion très lente ou « réduire les animations », **muette par défaut** (les navigateurs
bloquent le son automatique), bouton « son » de 48 px si la vidéo a une piste audio. Sans vidéo configurée, aucun octet n'est téléchargé.

Pour la publier : déposer `public/media/afroeat-hero.webm`, `afroeat-hero.mp4` et `afroeat-hero-poster.jpg`, puis les déclarer dans `constants/heroVideo.js`.
Un test refuse de passer si les fichiers manquent ou dépassent 6 Mo au total.

Cahier des charges de la vidéo (15 à 20 s, boucle, 16:9, 1080p ou 720p, moins de 4 Mo) :
1. Un livreur à moto avec un sac « AfroEat » traverse la ville au soleil couchant.
2. Un restaurateur souriant remet une commande emballée à un livreur.
3. Gros plan sur des plats africains (mafé, yassa, alloco) à la sortie de la cuisine.
4. Un client ouvre la porte, reçoit son sac et sourit.
5. Plan final : logo AfroEat et « Les saveurs de chez nous, chez vous ».
Ton : vivant, chaleureux, lumineux, sans texte superflu (le texte de la page fait déjà le travail).

**Musique : jamais un titre du commerce sans licence.** Un morceau afrobeat connu et actuel est protégé : l'utiliser sans licence sur un site commercial expose
AfroEat à un retrait et à des réclamations. Options légales : musique originale générée avec la vidéo, morceau sous licence commerciale (bibliothèque
payante, ou artiste indépendant qui signe une autorisation écrite), ou titre d'un artiste partenaire. Le site fonctionne très bien muet : la plupart des visiteurs ne
mettent pas le son, et le sous-titrage n'est pas nécessaire si la vidéo ne contient pas de parole.
Les personnages de la vidéo sont fictifs : ne pas les présenter comme de vrais livreurs, clients ou restaurateurs AfroEat.
