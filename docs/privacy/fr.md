# MultiMessageCopy: Politique de confidentialité

Version 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Ce document explique avec quelles données MultiMessageCopy travaille, où elles vont et comment tu les supprimes. Il décrit ce que fait le code source publié.

## Ce que couvre ce document

MultiMessageCopy est un projet open source publié par Eiris sur GitHub. Il comprend deux parties : le plugin, qui fonctionne dans Discord, Vesktop, Equibop ou ton navigateur, et l'installateur pour Windows avec ses scripts PowerShell.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git et le registre npm appartiennent à d'autres. Ils traitent les données selon leurs propres règles, et ce document ne parle pas en leur nom.

MultiMessageCopy n'a ni serveur ni compte propre. Il ne contient ni publicité, ni mesure d'audience, ni pistage, et il n'envoie au projet ni tes messages ni tes paramètres.

## Ce que le plugin lit dans Discord

Le plugin ne travaille qu'avec les messages que ton compte Discord peut déjà voir. Il les lit quand tu sélectionnes, copies, enregistres comme image ou exportes, ou quand tu ouvres l'une de ces fenêtres. Cela peut inclure :

- le texte des messages, leur heure, les modifications, les réponses, les messages transférés, les messages épinglés et les liens
- les noms, noms d'affichage, pseudos de serveur, identifiants et avatars des personnes du chat
- les noms et identifiants du chat ou du salon, du serveur et des rôles mentionnés
- les pièces jointes, images, vidéos, autocollants, émojis et aperçus de liens
- les réactions avec leur nombre, et les sondages avec leurs réponses et le nombre de votes. Le plugin ne lit pas qui a réagi ou voté.
- ton propre identifiant, pour marquer tes messages dans un export

Les messages plus anciens sont chargés par l'application Discord avec ta connexion Discord normale. Le plugin ne lit ni n'enregistre ton mot de passe ou ton jeton de connexion.

Le but est toujours la fonction que tu as lancée. Les messages sélectionnés restent en mémoire jusqu'à ce que tu quittes la sélection, fermes la fenêtre ou arrêtes l'application.

## Ce qui est enregistré sur ton appareil

- Paramètres du plugin : tes choix, par exemple le format, les couleurs, la langue et le masquage des noms. Le mod client, Vencord ou Equicord, les enregistre avec ses autres paramètres. Les mots que tu saisis pour les masquer ne sont pas enregistrés.
- Dernier export : pour chaque chat exporté en entier, l'identifiant du salon, l'identifiant du message le plus récent et l'heure. C'est ce qui permet « Nouveau depuis ». Aucun texte de message n'y est enregistré.
- Presse-papiers : ce que tu copies va dans le presse-papiers de ton système. Windows peut en conserver un historique ou le synchroniser si tu as activé cette option.
- Fichiers exportés : ils sont enregistrés à l'endroit que tu choisis. MultiMessageCopy n'en garde aucune liste et ne les supprime jamais.
- Fichiers temporaires sur ordinateur : chaque export est d'abord écrit dans un dossier dont le nom commence par mmc-work-export. Il peut contenir les messages, les médias et les fichiers terminés de cet export sous forme lisible. Il est supprimé quand tu fermes l'export terminé, quand tu annules et quand l'export échoue. Après un plantage, l'export suivant le supprime. Les données supprimées peuvent rester sur un disque jusqu'à ce qu'elles soient écrasées. L'ancien outil de mise à jour PowerShell utilise un dossier qui commence par mmc-update.

## Quand des données quittent ton appareil

Tout n'est pas local. Ces connexions existent :

- Discord (discord.com) : chargement des messages plus anciens pour « Tout sélectionner » et pour les exports. Discord voit quel salon est demandé, comme lorsque tu remontes dans un chat.
- Serveurs de médias de Discord (cdn.discordapp.com, media.discordapp.net et similaires) : téléchargement des fichiers si tu actives le téléchargement des médias, et des images pour la création de PDF et d'images.
- GitHub (github.com, api.github.com, raw.githubusercontent.com et ses serveurs de téléchargement) : la recherche de mises à jour au démarrage de l'application, si elle est activée, et toujours quand tu ouvres les paramètres du plugin ou recherches des mises à jour. Les mises à jour et l'installateur sont aussi téléchargés de là.

Chaque serveur auquel tu te connectes voit ton adresse IP, l'heure et des détails techniques comme le nom du programme. MultiMessageCopy n'ajoute aux requêtes vers GitHub ni nom, ni contenu de message, ni identifiant propre. GitHub indique au projet combien de fois un fichier a été téléchargé, mais pas par qui.

Un fichier HTML exporté peut aussi contacter Discord : si tu n'as pas téléchargé les médias, ton navigateur charge les images depuis les serveurs de Discord quand quelqu'un ouvre le fichier. Les fichiers PDF, Word et Excel et les exports avec médias téléchargés contiennent leurs images ou seulement des liens.

## Messages d'autres personnes

Un export ou une copie contient en général des données personnelles d'autres personnes. Tu décides de ce que tu enregistres, de l'endroit où tu le gardes et à qui tu le donnes, et tu en es responsable. Selon ton lieu de résidence et ton usage, la protection des données, le droit d'auteur, la confidentialité et les conditions de Discord peuvent s'appliquer.

- N'exporte que ce dont tu as besoin et supprime-le quand tu n'en as plus besoin.
- Demande aux personnes concernées avant de transmettre ou de publier leurs messages.
- Les exports ne sont pas protégés par un mot de passe. Les fichiers HTML sont chiffrés pour que les modifications se remarquent, mais la clé est dans le fichier. Toute personne qui possède un fichier peut le lire.

## Masquer les noms

« Masquer les noms » remplace les noms connus, les identifiants, les avatars, les liens Discord et les noms de fichiers, ainsi que les mots que tu ajoutes. Cela se fait sur ton appareil, avant toute copie ou tout enregistrement.

C'est une aide, pas une garantie d'anonymat. Des surnoms que le plugin ne connaît pas, des noms très courts, le style d'écriture, les heures, les images, d'autres liens et le contenu lui-même peuvent encore révéler qui est quelqu'un. Vérifie toujours le résultat avant de le partager.

## Installateur et mises à jour

L'installateur et les scripts ne lisent aucun message Discord. Ils cherchent Discord, Vesktop, Equibop, les navigateurs, les dossiers source et les outils de compilation sur ton ordinateur : dans des dossiers connus, parmi les programmes en cours d'exécution et dans la liste des programmes installés de Windows. Le résultat reste sur ton ordinateur.

- GitHub : la version la plus récente de MultiMessageCopy et ses fichiers, le code source de Vencord ou d'Equicord, aussi quand tu demandes à l'installateur de récupérer leur dernière version, et le programme avec lequel ces projets relient Discord à leur compilation.
- Registre npm (registry.npmjs.org) : pnpm et les paquets dont Vencord ou Equicord ont besoin pour leur compilation. La compilation elle-même peut charger d'autres fichiers demandés par ces projets.
- nodejs.org et GitHub : des copies privées de Node.js et de Git, uniquement s'ils manquent ou ne conviennent pas, et seulement après ton accord.
- GitHub et nodejs.org : les versions les plus récentes de Vencord, Equicord, Vesktop, Equibop, Git et Node.js, au démarrage de l'installateur, quand tu relances la recherche ou ajoutes un dossier, et après chaque tâche terminée, par exemple après une mise à jour réussie. Il ne recherche que ce qu'il a trouvé sur cet ordinateur.

L'installateur conserve ses données dans le dossier MultiMessageCopy de %APPDATA% et %LOCALAPPDATA% :

- les dossiers source, les cibles et les versions qu'il a installés, ainsi que tes paramètres de l'installateur
- le navigateur que tu as confirmé dans la configuration du navigateur, avec une somme de contrôle de ce build. Le programme d'installation ne lit aucune donnée du navigateur
- les journaux avec les étapes, les chemins de dossiers et les messages des outils de compilation. Les chemins peuvent contenir ton nom d'utilisateur Windows. Les journaux de plus de 30 jours sont supprimés au lancement suivant de l'installateur.
- des sauvegardes du dossier du plugin et du fichier de paramètres dans lequel Vesktop ou Equibop gardent le dossier choisi. Par défaut, les 10 sauvegardes du plugin les plus récentes de chaque installation sont conservées.
- des copies des fichiers que tu as modifiés toi-même dans un dossier Vencord ou Equicord, faites avant une mise à jour de ce dossier. Par défaut, les 10 copies les plus récentes de chaque dossier sont conservées.
- un journal de chaque modification : le dossier, les commits ainsi que les noms et sommes de contrôle des fichiers modifiés. Avec une copie de la compilation précédente, il sert à annuler une modification interrompue. La copie de la compilation est supprimée quand la modification est terminée ou annulée. Pour les modifications terminées, les 20 journaux les plus récents sont conservés par défaut.
- des rapports de diagnostic, seulement si tu en enregistres un. Les noms d'utilisateur, chemins de dossiers, adresses et noms des fichiers que tu as modifiés sont omis. Un diagnostic demande à GitHub la dernière version et n'envoie rien d'autre.
- une copie de l'installateur, pour que le plugin puisse le lancer, et les outils de compilation privés

Les journaux et les sauvegardes ne contiennent aucun message Discord, et rien de tout cela n'est envoyé.

## Ordinateur et navigateur

Sur ordinateur, le téléchargement des médias, les PDF, les images et l'installateur utilisent un module auxiliaire qui fonctionne en dehors de la page Discord. Il n'accepte comme adresses que les serveurs de médias de Discord et GitHub.

Dans le navigateur, ce module n'existe pas. Les paramètres et le dernier export sont conservés dans le stockage du navigateur pour discord.com ou par l'extension, les fichiers sont enregistrés comme des téléchargements normaux, et les PDF, la création d'images et l'installateur ne sont pas disponibles. Effacer les données du navigateur pour discord.com supprime ce stockage.

## Combien de temps les données restent et comment les supprimer

- « Confidentialité et données » dans les paramètres du plugin montre ce qui est enregistré. Tu peux y supprimer les derniers exports, les journaux, les sauvegardes et les fichiers temporaires.
- « Confidentialité et données » dans l'installateur fait de même pour les journaux, les sauvegardes, les fichiers temporaires et les outils de compilation privés.
- Les journaux des modifications et les rapports de diagnostic peuvent aussi être supprimés dans l'installateur. Les journaux et sauvegardes d'une modification non terminée restent jusqu'à ta décision.
- Les fichiers exportés, le presse-papiers et les téléchargements restent jusqu'à ce que tu les supprimes.
- La désinstallation supprime le dossier du plugin et compile le mod client sans lui. Les paramètres du plugin, les derniers exports, les données de l'installateur et le dossier source restent, pour que tu puisses revenir en arrière. Tu peux ensuite supprimer %APPDATA%\MultiMessageCopy et %LOCALAPPDATA%\MultiMessageCopy.
- Si tu as activé une synchronisation cloud dans Vencord ou Equicord, les paramètres du plugin peuvent en faire partie. Tu contrôles cela dans le mod client.

## Questions et modifications

Le projet ne reçoit ni tes messages, ni tes paramètres, ni tes exports ; il ne peut donc pas les consulter, les corriger ou les supprimer pour toi. Pour les données détenues par Discord, GitHub ou d'autres, adresse-toi à eux.

Les questions sur MultiMessageCopy peuvent être posées sur la page des tickets du projet sur GitHub. Cette page est publique : n'y publie donc ni données privées ni messages.

Ce document fait partie du plugin et évolue avec lui. La version et la date sont indiquées en haut, et les versions antérieures peuvent être lues dans l'historique du dépôt.

---

Ce fichier est généré à partir de `privacy/fr.json`. Le même texte fait partie du plugin et de l'installateur et peut y être lu sans internet.
