# Kelo Studio

Kelo Studio est un éditeur vidéo web indépendant. Le montage et le rendu se font dans le navigateur. Les médias et projets sont sauvegardés localement dans IndexedDB et ne sont pas envoyés vers une base de données distante.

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
- Export local WebM ou MP4, avec choix de résolution (720p, 1080p, 4K) et fréquence (24, 30 ou 60 FPS), selon les capacités du navigateur.
- Sauvegarde automatique du projet et des médias dans IndexedDB.
- Historique Annuler / Rétablir (Ctrl+Z / Ctrl+Y), magnétisme de timeline et contrôles de verrouillage, visibilité et mute des pistes.
- Manipulation directe des éléments sur l’aperçu, redimensionnement, guides d’alignement, recadrage et effets colorimétriques par clip.
- Bibliothèque de fonds unis et dégradés, enregistrement vocal local, mixage des clips audio superposés, fondus audio et détection de marqueurs rythmiques.
- Navigation latérale par catégories : médias, audio, texte, transitions, effets et stickers.
- Connexion AT Protocol avec mot de passe d'application ; session gardée uniquement en mémoire de l'onglet.
- Publication vidéo via le service vidéo AT Protocol puis création d'un post sur le compte connecté.

## Publication AT Protocol

La connexion utilise les identifiants AT Protocol saisis par l’utilisateur. Le mot de passe n’est pas sauvegardé par Kelo Studio. Aucun parcours Kelo ID n’est intégré. Le PDS est configurable. Le transfert vidéo utilise par défaut `https://video.bsky.app`. Les PDS ou services vidéo tiers doivent autoriser les requêtes CORS du domaine de Kelo Studio et accepter les jetons émis par le PDS choisi. La publication doit être testée avec le PDS et le service vidéo réels avant mise en production.

## Confidentialité

Aucun compte Kelo Studio et aucune base de données distante. Le projet et les médias importés sont sauvegardés localement dans IndexedDB sur cet appareil. La session AT Protocol n'est pas persistée dans localStorage, IndexedDB ou cookies par l'application.

## Limites à valider avant production

Le moteur utilise les API médias du navigateur. Les transitions avancées, les sous-titres automatiques, la suppression de fond par IA, la réduction du bruit, les effets accélérés par GPU, les courbes de vitesse et les tests multi-navigateurs restent à compléter. Le navigateur doit rester ouvert pendant l'export.
