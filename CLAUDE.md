# CLAUDE.md — contexte du projet qbitiny

Interface web alternative (« alternative Web UI ») pour **qBittorrent**, en React 19 + Vite 7 + TypeScript + Tailwind v4 + shadcn/ui.
Fork de [qbitwebber](https://github.com/ksuaning-au/qbitwebber) (d'où le préfixe `qbitwebber_` des clés localStorage).
Repo GitHub : `nicolettijason/qbitiny`. Version actuelle dans `package.json` (`1.8.0`).

## Commandes

```bash
npm install
npm run dev          # serveur Vite, proxy /api -> backend qBittorrent (voir vite.config.ts)
npm run build        # tsc -b && vite build  -> release/qbitiny/public
npm run lint         # eslint
npm run demo         # mode démo sans backend (VITE_DEMO_MODE=true)
npm run demo:build
```

- Le mode démo passe par `vite --mode demo`, qui charge `.env.demo` (`VITE_DEMO_MODE=true`) — multiplateforme.
- `demo:build` écrit aussi dans `release/qbitiny/public` (dossier ignoré par git).
- Pas de tests automatisés. Vérifier avec `npm run build` (inclut le typecheck) et `npm run lint`.
- Proxy dev : `vite.config.ts` → `server.proxy['/api'].target` (actuellement une IP LAN perso `http://192.168.0.196:30024`).

## Build / release

- Sortie dans `release/qbitiny/public/`, **ignorée par git** (depuis 1.4.0) : les utilisateurs installent le zip des releases GitHub et pointent le Web UI alternatif de qBittorrent vers le dossier `qbitiny` extrait.
- `base: "./"` → chemins relatifs, nécessaire pour être servi par qBittorrent.
- Bundle initial ~480 kB JS (dont ~30 kB de dictionnaires i18n) / ~75 kB CSS grâce au lazy-loading (voir Architecture) : garder les nouvelles vues/dialogs lourds en `React.lazy`.
- Plugin Vite maison `stripUnusedFlagVariant` : retire les drapeaux carrés (`.fis`) de `flag-icons` pour diviser par 2 les SVG embarqués.
- `VITE_APP_VERSION` est injecté depuis `package.json` (`define`). Pour publier : bumper la version dans `package.json` (`npm version X.Y.Z --no-git-tag-version`, via une PR), puis, une fois fusionné, `git tag vX.Y.Z && git push origin vX.Y.Z`. Le workflow `.github/workflows/release.yml` vérifie que le tag = version du `package.json`, build, zippe `release/qbitiny` en `qbitiny-vX.Y.Z.zip` et crée la release (ou ajoute le zip si elle existe déjà). Le vérificateur de MAJ (`lib/github.ts`) pointe vers ce `.zip`.
- **Image `qbitiny-updater`** (`updater/` : `Dockerfile` Alpine + `qbitiny-updater.sh` POSIX sh) : conteneur à côté de qBittorrent qui lit la release GitHub (`latest` ou `QBITINY_VERSION`), télécharge `qbitiny-<tag>.zip` et remplace `public/` par renommage dans `QBITINY_PATH` (obligatoire, chemin **dans le conteneur** du dossier pointé par « alternative WebUI »). Refuse de démarrer si le chemin manque, est relatif, système, non monté, non inscriptible, ou non vide sans `public/` ni marqueur `.qbitiny-version` (sauf `FORCE=true`). Publiée par `.github/workflows/updater-image.yml` (build seul sur PR, `:latest` + `:sha-…` sur `main`, amd64/arm64, `shellcheck` d'abord). Tester le script sans Docker : `GITHUB_API_URL` vers un faux serveur + `CHECK_INTERVAL=0`. Garder le nom d'asset `qbitiny-<tag>.zip` et la structure `qbitiny/public/` du zip de release, dont l'updater dépend.
- CI (`.github/workflows/ci.yml`) sur chaque PR et push sur `main` : `npm ci` + `npm run build` (bloquant) + `npm run lint` (non bloquant tant que la dette de lint existe).

## Architecture (`src/`)

```
main.tsx                 ThemeProvider (next-themes, classe "dark")
App.tsx                  QueryClientProvider > StorageProvider > AuthProvider > AppContent
                         Onglet actif lu dans l'URL via lib/router.ts (hash router maison).
                         Onglets : torrents | add | rss | search | logs | settings
                         TorrentsView est chargé directement ; les autres vues via React.lazy + Suspense
lib/api.ts               QBittorrentClient : wrapper fetch de l'API WebUI v2 (/api/v2/...), gère la
                         session (checkSession, re-login auto sur 401/403)
                         export `qbitClient` = demoClient si VITE_DEMO_MODE=true
lib/demoClient.ts        Faux client avec données mockées (même interface que l'API)
lib/router.ts            Hash router : `#/<onglet>` et `#/torrents/<hash>` (dialog de détail ouvert).
                         useRoute() (useSyncExternalStore), navigate(route, { replace }),
                         closeRoute() = history.back() si l'entrée a été poussée par l'app
                         (fermer = bouton Retour), sinon replace (lien direct). Type `Tab` + TABS.
lib/github.ts            getLatestRelease() + compareVersions() (API GitHub releases/latest)
hooks/useApi.ts          Hooks React Query (queries + mutations) autour de qbitClient ;
                         useTorrents() = synchro incrémentale via /sync/maindata
hooks/useAuth.tsx        AuthContext : restauration de session au démarrage, login/logout, « Remember me »
contexts/StorageContext  Unique point d'accès à localStorage (user, pass mémorisé, préférences UI)
hooks/useStoragePreferences.ts  Façade simplifiée de StorageContext (colonnes, titre onglet) ;
                                `sizeUnit` = symbole de l'octet selon la langue (clé i18n `units.byte` :
                                « B » en anglais, « o » en français), plus un réglage
hooks/useSettingsPreferences.ts Chargement/sauvegarde des préférences qBittorrent par section
hooks/useTorrentListState.ts    Sélection, recherche, filtres (état/catégorie/tracker), tri, pagination
                                de la liste de torrents (utilisé par TorrentsView). L'état initial
                                (tri + filtres) vient des « defaults » sauvegardés (TorrentListDefaults)
helpers/index.ts         formatSize, formatTime, formatDate, labels/couleurs d'état & tracker, couleur de tag
constants/index.ts       defaultPreferences (dont colonnes par défaut), columnsDictionary, locales qBittorrent
types/index.ts           Types API (Torrent, TorrentFile, TorrentTracker, Peers, RSS, Search, Log, Preferences…)
components/
  Layout.tsx             Header (vitesses DL/UP, menu thème clair/sombre/système), sidebar desktop,
                         bottom nav mobile (4 onglets + « Plus » : Logs, Settings, thème, logout),
                         titre d'onglet dynamique "DL: x | UP: y" (option)
  LoginForm.tsx
  VersionCheckDialog.tsx Popup de nouvelle version (l'UI est entièrement en anglais)
  torrents/TorrentsView.tsx        (~1000 l.) rendu de la liste (table desktop + cartes mobile),
                                   colonnes configurables, menu de filtres, actions groupées
  torrents/TorrentDetailDialog.tsx (~1000 l.) stats, arbre de fichiers + priorités, trackers, peers (drapeaux).
                                   Lazy-loadé à la 1re ouverture (puis reste monté) ; c'est lui qui importe
                                   le CSS flag-icons (~210 kB), donc hors du bundle initial
  torrents/TorrentActionItems.tsx  actions d'un ou plusieurs torrents, partagées par le menu ⋮ et le clic droit
  torrents/TorrentEditItems.tsx    modifs rapides : catégorie, étiquettes, gestion auto, séquentiel. En sous-menus
                                   dans le ⋮ / clic droit, à plat (`flat`) dans « Edit » de la barre de sélection.
                                   Logique dans useTorrentEditActions.tsx (dialogs dans TorrentEditDialogs.tsx)
  torrents/edit/                   dialog « Edit… » (touche E, lazy-loadé), un ou plusieurs torrents :
                                   editPlan.ts = moteur pur (EditChanges → liste d'opérations, runEditPlan) ;
                                   editForm.ts = valeurs brutes du formulaire → EditChanges + erreurs ;
                                   EditTorrentsDialog (formulaire → récap → résultats), EditFields, EditReview,
                                   TrackerEditor (URL d'annonce, un seul torrent), BulkTrackerFields +
                                   trackers.ts (plusieurs torrents : rechercher/remplacer, ajouter, retirer)
  torrents/AddTorrentForm.tsx      formulaire d'ajout : liens (un par ligne) + fichiers .torrent multiples en une
                                   requête (`addTorrents`), catégorie (datalist de /torrents/categories),
                                   chemin, démarrer / gestion auto (défauts = préférences serveur)
  torrents/AddTorrentView.tsx      onglet Add (carte autour d'AddTorrentForm)
  torrents/GlobalAddTorrent.tsx    coller un magnet hors champ texte ou déposer des .torrent n'importe où
                                   → dialog d'ajout pré-rempli (désactivé sur l'onglet Add)
  search/SearchView.tsx            recherche via plugins qBittorrent (polling manuel 1 s), ajout du résultat
  rss/RSSView.tsx
  logs/LogsView.tsx      100 entrées les plus récentes en haut, filtre par niveau (Normal/Info/Warning/Critical)
  settings/              SettingsView = Tabs (General, Queueing, Speed, Connection, About)
                         GeneralTab regroupe GeneralSettingsTab + TableViewSettingsCard
                         + TorrentListDefaultsCard (tri/filtres par défaut) + AppearanceSettingsCard
                         + DefaultWebUICard (revenir à l'UI officielle)
  ui/                    Composants shadcn (style new-york) — générés, éviter de les modifier à la main
```

Alias d'import : `@/` → `src/`.

## Points importants / pièges

- **Auth** : la session repose sur le cookie de session de qBittorrent (`SID`, `QBT_SID_<port>` depuis 5.2), géré par le navigateur (même origine, aucun header à poser).
  - `login()` : qBittorrent < 5.2 répond **200 `Fails.`** sur mauvais identifiants et 200 `Ok.` en cas de succès ; **5.2+ répond 204 (corps vide)** en cas de succès → succès = `204` ou corps `Ok.`, jamais `response.ok` seul.
  - `login()` du contexte ne touche pas à `isLoading` (réservé à la restauration de session au démarrage) : sinon `App` remplace le `LoginForm` par le spinner et le remonte, ce qui perd le message d'erreur. Le formulaire gère son propre état « en cours ».
  - **Bypass d'auth** (qBittorrent → « Bypass authentication for clients on localhost / in whitelisted IP subnets ») : le serveur accepte toute requête **et crée lui-même un cookie de session** (HttpOnly) même sans cookie, et `auth/login` réussit avec n'importe quels identifiants. Au démarrage, `checkAuthBypass()` teste `/app/version` avec `credentials: "omit"` ; si 200 → `authBypassed` (contexte d'auth) et le bouton Logout est masqué dans `Layout` (une déconnexion serait annulée au rechargement).
  - Settings → General → `AuthenticationSettingsCard` : identifiant, nouveau mot de passe (`web_ui_password`, **jamais renvoyé** par l'API → champ en écriture seule, passé en `extra` à `handleSave("authentication", extra)`), bypass localhost / sous-réseaux (`bypass_auth_subnet_whitelist` = sous-réseaux séparés par `\n`). Désactiver un bypass dont on profite sans définir de mot de passe → dialog de confirmation (risque de se bloquer dehors). Après sauvegarde : `updateCredentials()` (client + mot de passe mémorisé) et `refreshAuthBypass()` (réaffiche Logout).
  - Au démarrage (`useAuth`), hors bypass : `checkSession()` (GET `/app/version`) réutilise une session valide (marche aussi si qBittorrent bypasse l'auth pour localhost/whitelist) ; sinon login avec le mot de passe mémorisé s'il existe.
  - Le mot de passe reste en mémoire dans le client : sur 401/403 en cours d'utilisation, `request()` refait un login (partagé entre requêtes concurrentes) puis rejoue la requête une fois.
  - `isConfigured()` = « authentifié » ; sert de `enabled` à toutes les queries React Query.
  - **Remember me** (coché par défaut dans `LoginForm`) : seul cas où le mot de passe est stocké, **en clair** dans `qbit_pass` (localStorage). Décoché ou logout → clé supprimée. Choix assumé : app destinée à un serveur, il ne faut pas devoir se reconnecter souvent.
- **Traductions (i18n maison, sans dépendance)** : `src/i18n/`.
  - `en.ts` est le dictionnaire source (`TranslationKey = keyof typeof en`, clés plates `zone.element`, triées) ; `fr.ts` est typé `Record<TranslationKey, string>` → une traduction manquante casse le build. Toute nouvelle chaîne visible = une clé dans **les deux** fichiers.
  - Dans un composant : `const { t, tp } = useTranslation()` ; `t("clé", { param })` interpole `{param}` ; `tp("base", count)` choisit `base.one` / `base.other` (règle FR : 0 et 1 au singulier).
  - Hors composant (helpers comme `getStateLabel`, `getTrackerStatusLabel`, `getStateFilterLabel`, `formatNextAnnounce`) : passer `t` en paramètre — ne pas appeler le hook.
  - Libellés de colonnes : `t(\`columns.${field}\`)` (`columnsDictionary` ne sert plus qu'à lister les colonnes).
  - Langue : préférence `auto | en | fr` (clé `qbitiny_language`, Settings → General → Appearance) ; `auto` = langue du navigateur. `I18nProvider` (dans `App.tsx`, sous `StorageProvider`) met aussi à jour `<html lang>`.
  - Ajouter une langue : un fichier `xx.ts` typé comme `fr.ts`, puis l'ajouter à `Language`, `LANGUAGES` et `dictionaries` dans `i18n/index.ts` (et à `pluralForm` si sa règle de pluriel diffère).
- **localStorage** : toujours passer par `StorageContext` / `useStoragePreferences`. Seule exception : `VersionCheckDialog` (clé `qbitiny_dismissed_version`). Ajouter une clé = la déclarer dans `types/storage.ts`, `STORAGE_KEYS` et le contexte.
- **Tri/filtres par défaut** : clé `qbitiny_torrentListDefaults` (`{ sortField, sortDirection, states, categories, trackers }`, défaut dans `constants.defaultTorrentListDefaults`). Modifiables dans Settings → General ou via « Save sort & filters as default » dans le menu Filters de la liste. Appliqués au chargement de la page et réappliqués dès qu'ils sont modifiés.
- **`TorrentsView` reste monté** (masqué via `hidden`) quand un autre onglet est actif : recherche, filtres, page, sélection et scroll sont conservés, et le polling des torrents continue en arrière-plan.
- **Préférences UI vs serveur** : `columns` et les tri/filtres par défaut sont locaux (localStorage) ; le reste de `Preferences` vient de `/api/v2/app/preferences`. `useSettingsPreferences.handleSave(section)` n'envoie que les champs de la section (`general`, `queueing`, `speed`, `connection`).
- **Limites de vitesse** : l'API est en octets/s, l'UI en KiB/s → conversion ×/÷ 1024 au chargement et à la sauvegarde.
- **États de torrent** : qBittorrent ≥ 5 utilise `stoppedDL/stoppedUP` (start/stop) ; les anciens `pausedDL/pausedUP` sont aussi gérés. Les endpoints utilisés sont `torrents/stop` et `torrents/start` (API v5) même si les méthodes s'appellent `pauseTorrents`/`resumeTorrents`.
- **Modifier des torrents** : n'envoyer que les torrents qui n'ont pas déjà la valeur choisie (`useTorrentEditActions`). `toggleSequentialDownload` est une **bascule** (l'envoyer à un torrent déjà dans l'état voulu l'inverse). Changer la catégorie d'un torrent en gestion auto, ou activer la gestion auto, **déplace les fichiers** → confirmation. Une case à cocher de menu à l'état `"indeterminate"` affiche « – » (valeur différente selon les torrents) : `dropdown-menu.tsx` et `context-menu.tsx` ont été retouchés pour ça.
- **Dialog « Edit… »** : une clé absente de `EditForm` / `EditChanges` = champ non touché, jamais envoyé. Le récap (`EditReview`) affiche le plan de `buildEditPlan` et « Apply » l'exécute (recalculé sur les valeurs à jour) : ce qui est montré est ce qui est envoyé. Récap obligatoire si plusieurs torrents ou si des fichiers vont être déplacés. `setShareLimits` exige les 3 limites → torrents regroupés par limites résultantes. `editTracker` envoie `url` (qBittorrent ≥ 5) **et** `origUrl` (< 5). L'emplacement n'est modifiable que gestion auto désactivée (`setLocation` la coupe de toute façon). Gestion auto désactivée **avant** le changement de catégorie, pour ne pas déplacer les fichiers. Le formulaire reste monté (masqué) pendant le récap : `TrackerEditor` garde ses lignes dans son propre état.
- **Trackers en masse** (plusieurs torrents) : pas de liste de trackers dans `/torrents/info` → lue torrent par torrent (`useTorrentsTrackers`, 4 requêtes max en parallèle) dès qu'un changement est saisi, puis relue à « Apply ». `planTorrentTrackers` : retraits, puis remplacement de texte brut (pas de regex) via `editTracker` (garde le tier), puis ajouts ; une URL résultante déjà présente ou invalide est ignorée et signalée dans le récap (`editTracker` répondrait 409). Les pseudo-trackers DHT/PeX/LSD ne sont jamais touchés. Une erreur sur un torrent n'arrête pas les autres (`PartialFailure`, détail par torrent dans les résultats).
- **Polling React Query** : torrents/trackers/peers/logs 5 s, transfer info 3 s (en arrière-plan seulement si le titre d'onglet dynamique est activé). `staleTime` 5 s, `retry` 1.
- **Liste des torrents** : `useTorrents()` interroge `/sync/maindata?rid=N` et fusionne les diffs dans une `Map` au niveau module (`full_update` → reset, `torrents_removed` → suppression ; le hash n'est pas dans l'objet torrent, c'est la clé). Les synchros sont sérialisées (une mutation qui invalide `["torrents"]` ne part pas en parallèle du polling). En cas d'erreur, `rid` revient à 0 ; un `rid` inconnu du serveur renvoie de toute façon une mise à jour complète.
- **Logs** : `/log/main` renvoie le niveau en **entier** (`LogType` : 1 Normal, 2 Info, 4 Warning, 8 Critical), du plus ancien au plus récent.
- Le **demoClient** doit garder la même interface publique que `QBittorrentClient` : toute nouvelle méthode dans `api.ts` doit être ajoutée aussi dans `demoClient.ts`.
- `formatDate` affiche au format `jj/mm/aaaa hh:mm:ss`.
- Polices custom (`src/assets/fonts`, woff2 sous-ensemble latin) : Silkscreen (logo « qbitiny » du header et du login), Doto (police à points, classe `font-dot`) pour les chiffres « LED » : vitesses globales du header (`SpeedReadout`, avec sparkline de la dernière minute) et chiffres live du dialog de détail, via `DotMatrixValue`. Sous-ensemble regénéré avec `pyftsubset` si un glyphe manque.
- Couleurs d'état : tokens `--state-downloading|seeding|completed|paused` (+ `--destructive`) dans `index.css`, contraste ≥ 4.5:1 en clair et en sombre ; `getStateColor` / `getStateBarColor` renvoient les classes `text-state-*` / `bg-state-*` (noms littéraux, Tailwind ne génère que ce qu'il trouve).

## Dette technique connue

- `TorrentsView.tsx` et `TorrentDetailDialog.tsx` sont très gros ; candidats au découpage.
- `npm run lint` remonte ~28 erreurs préexistantes (params `_x` inutilisés dans `demoClient`, `react-refresh/only-export-components` sur les contextes et composants shadcn, imports inutilisés…). Vérifier qu'une modif n'en ajoute pas, plutôt que viser 0.
- Indentation mixte (tabs majoritaires, quelques fichiers en 2 espaces / quotes simples comme `RSSView`, `LogsView`, `main.tsx`). Suivre le style du fichier modifié.

## Conventions de travail

- Une branche par sujet depuis `main`, une PR par branche. Le préfixe de branche pose automatiquement le label de la PR (workflow `labeler.yml`, config `.github/labeler.yml`) : `feature/` → `feature`, `fix/` → `bug`, `perf/` → `performance`, `refactor/`, `docs/`, `ci/`, `build/` → label du même nom, `release/` → `skip-changelog`.
- Ces labels classent les notes de release générées (`.github/release.yml`). `breaking-change` n'est jamais automatique : l'ajouter à la main (`gh pr edit <n> --add-label breaking-change`) quand une PR casse une installation ou un comportement existant.
- `main` est protégée : PR obligatoire (0 approbation requise) et check CI `build` vert. Fusion normale avec `gh pr merge <n> --merge` (plus besoin de `--admin`) — **uniquement quand l'utilisateur le demande**.

## Environnement (poste Windows de l'utilisateur)

- `gh` est installé mais pas dans le PATH de Git Bash : l'appeler via `"/c/Program Files/GitHub CLI/gh.exe"` et toujours passer `--repo nicolettijason/qbitiny` (sinon il cible le remote `upstream`, le repo d'origine qbitwebber).
- Pas de Python : utiliser Node pour les scripts ponctuels.
- Le repo est en CRLF (`.gitattributes` : `text=auto`).
