# Kelo Studio

Kelo Studio est un éditeur vidéo web indépendant. Le montage se fait dans le navigateur : les médias importés et les projets ne sont pas envoyés vers une base de données et ne sont pas sauvegardés sur un serveur.

## Démarrer

```bash
npm install
npm run dev
```

Build de production : `npm run build`.

## Fonctionnalités du socle

- Import local de vidéos, images et sons.
- Timeline séparée vidéo / audio / texte.
- Positionnement, sélection, suppression, déplacement par permutation et découpage d'un clip.
- Réglage des points d'entrée/sortie, durée, volume et texte.
- Prévisualisation, formats paysage 16:9 et portrait 9:16.
- Export local WebM par MediaRecorder, sans envoyer les médias sur un serveur.
- Connexion AT Protocol avec mot de passe d'application ; session gardée uniquement en mémoire de l'onglet.
- Publication vidéo via le service vidéo AT Protocol puis création d'un post sur le compte connecté.

## Publication AT Protocol

La connexion utilise un mot de passe d'application AT Protocol, jamais le mot de passe principal. Le PDS est configurable. Le transfert vidéo utilise par défaut `https://video.bsky.app`. Les PDS ou services vidéo tiers doivent autoriser les requêtes CORS du domaine de Kelo Studio et accepter les jetons émis par le PDS choisi. La publication doit être testée avec le PDS et le service vidéo réels avant mise en production.

## Confidentialité

Aucune base de données, aucun compte Kelo Studio, aucune sauvegarde de projet. Les fichiers restent dans la mémoire du navigateur jusqu'à fermeture ou rechargement de l'onglet. La session AT Protocol n'est pas persistée dans localStorage, IndexedDB ou cookies par l'application.

## Limites à valider avant production

Le premier moteur utilise les API médias du navigateur et exporte en WebM et convertit en MP4 côté navigateur au moment de publier. Les transitions avancées, les sous-titres automatiques, les effets accélérés par GPU et les tests multi-navigateurs restent à compléter. Le navigateur doit rester ouvert pendant l'export.
