# SmartBudget

Application intelligente de gestion et d'analyse du budget personnel.

| Dossier    | Stack                                                       | Responsable |
| ---------- | ----------------------------------------------------------- | ----------- |
| `mobile/`  | Expo SDK 58 (React Native, TypeScript, Expo Router), Victory Native | Zeineb      |
| `backend/` | FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 16, JWT + bcrypt, Tesseract + OpenCV, scikit-learn, Groq | Aziz        |

## Prérequis

- Node 20+, Docker + Docker Compose
- **Expo Go** installé sur l'iPhone (App Store)
- Le PC et l'iPhone sur **le même réseau Wi-Fi**

## Tout lancer en une commande

```bash
./dev.sh            # backend (Docker) + Expo ; Ctrl+C arrête tout
./dev.sh -c         # idem en vidant le cache Metro
./dev.sh --keep     # laisse le backend tourner après Ctrl+C
./dev.sh --help
```

## Lancer le backend (API + base de données)

```bash
cp .env.example .env        # une seule fois (mettre GROQ_API_KEY pour le scan IA, optionnel)
docker compose up -d --build
curl http://localhost:8000/health   # {"status":"ok","database":"ok"}
```

- Swagger : http://localhost:8000/docs
- Base de données (Adminer) : http://localhost:8080 — Système **PostgreSQL**, serveur `db`, utilisateur / mot de passe / base : `smartbudget`
- Les migrations Alembic s'appliquent au démarrage du conteneur `api`.
- Le code de `backend/` est monté dans le conteneur avec `--reload` : modifier un fichier recharge l'API.

Nouvelle table / colonne :

```bash
# 1. créer/modifier le modèle dans backend/app/models/ (et l'importer dans models/__init__.py)
docker compose exec api alembic revision --autogenerate -m "add transactions"
docker compose exec api alembic upgrade head
```

## Lancer l'application mobile

```bash
cd mobile
npm install
npx expo start
```

Scanner le QR code avec l'appareil photo de l'iPhone → s'ouvre dans Expo Go.
L'écran **Accueil** affiche une carte « Connexion au serveur » (en mode dev) : point vert = l'iPhone joint l'API et la base.

### L'URL de l'API

Par défaut l'app utilise automatiquement l'IP locale du PC (celle de Metro) sur le port 8000.
Pour forcer une autre URL : créer `mobile/.env` avec `EXPO_PUBLIC_API_URL=...` puis relancer `npx expo start -c`.

### Si l'iPhone n'arrive pas à joindre l'API (point rouge)

1. **Pare-feu** : `sudo ufw allow 8000/tcp` (et `8081/tcp` pour Metro).
2. **Wi-Fi de l'école** : souvent les appareils ne peuvent pas se voir entre eux. Solutions :
   - partage de connexion de l'iPhone → le PC s'y connecte (le plus simple le jour de la démo) ;
   - ou tunnels : `npx expo start --tunnel` (ne tunnelle **que** Metro) **+** un tunnel pour l'API,
     ex. `cloudflared tunnel --url http://localhost:8000`, puis mettre l'URL obtenue dans `EXPO_PUBLIC_API_URL`.
3. iOS demande l'autorisation « Réseau local » pour Expo Go la première fois : accepter.

## Structure

```
backend/
  app/
    main.py            # FastAPI app, CORS, routers
    core/config.py     # settings (variables d'environnement)
    core/security.py   # hash bcrypt, création/lecture JWT
    db/                # engine, session, Base
    models/            # modèles SQLAlchemy (User)
    api/routes/        # endpoints : health, auth, categories, transactions, scan, budgets, stats
    services/receipt/  # scan de ticket : ocr, parser (règles), merchants + retrieval (RAG), llm, pipeline
  tests/               # pytest : docker compose exec api python -m pytest -q tests
  alembic/             # migrations
mobile/
  src/app/             # écrans (Accueil, Transactions, Profil)
  src/lib/             # client API, URL, stockage sécurisé du token
  src/context/auth.tsx # état d'authentification
docker-compose.yml     # postgres + api
```

## Compte de démonstration

```bash
docker compose exec api python -m scripts.seed_demo   # recrée le compte, dates relatives à aujourd'hui
```

`demo@smartbudget.tn` / `Demo1234!` : 6 mois de revenus et dépenses, budgets, et un mois en cours qui déclenche
toutes les alertes (dépenses inhabituelles, pic Shopping, budgets dépassé / bientôt atteint), et 3 objectifs
d'épargne (en bonne voie, en retard, atteint).

## Avancement

- [x] **US1 — Authentification** : `POST /auth/register`, `POST /auth/login`, `GET /auth/me` (JWT, bcrypt) ;
      écrans Connexion / Inscription, session conservée (SecureStore), garde de navigation, déconnexion
- [x] **US2 / US3 — Revenus et dépenses** : table `transactions` (type `income` | `expense`, montants en DT à 3 décimales)
      et catégories par défaut ; `GET /categories`, CRUD `/transactions` (filtres `month=YYYY-MM`, `type`),
      `GET /transactions/summary` ; onglet Transactions (mois, filtre, solde), ajout / modification / suppression
- [x] **US4 — Budget par catégorie** : limite mensuelle par catégorie de dépense (table `budgets`) ;
      `GET /budgets?month=` (prévu / réel / écart, statut `ok` < 80 % ≤ `warning` ≤ 100 % < `exceeded`),
      `PUT` / `DELETE /budgets/{category_id}` ; onglet Budget avec barres de progression
- [x] **US5 — Tableau de bord et statistiques** : `GET /stats/by-category` (répartition par catégorie),
      `GET /stats/monthly` (revenus / dépenses sur N mois) ; Accueil avec solde du mois, comparaison au mois
      précédent, alertes budget, graphique en anneau (catégories) et barres (6 mois) via Victory Native + Skia,
      dernières transactions
- [x] **US11 — Scan de ticket intelligent** (à tester sur iPhone) — couvre aussi **US6** :
      `POST /transactions/scan` (photo → brouillon de dépense, rien n'est enregistré) :
      OpenCV (redressement EXIF, débruitage, seuillage) → Tesseract `fra+eng` → règles (total, date, montants
      TND à 3 décimales) + RAG (TF-IDF n-grammes de caractères sur un dictionnaire d'enseignes tunisiennes et
      l'historique de l'utilisateur) → LLM Groq (texte seulement, jamais la photo) → vérification (le total de
      l'IA doit figurer sur le ticket, date plausible, catégorie existante). Chaque champ indique sa source.
      L'app apprend des corrections : une dépense enregistrée rejoint l'historique utilisé par le RAG.
      `POST /transactions/suggest-category` (catégorie pour une description saisie, US6). Sans clé Groq, le scan
      fonctionne avec les règles et le RAG seuls.
      Mobile : bouton 📷 sur l'onglet Transactions → photo ou galerie (redimensionnée et convertie en JPEG,
      donc HEIC accepté) → écran d'analyse → formulaire pré-rempli avec la fiabilité, la source de chaque champ
      et les avertissements.
- [x] **US6 — Catégorisation automatique** : saisie manuelle d'une dépense → la catégorie est suggérée sous le
      champ Description pendant la frappe (enseignes + mots courants : « essence », « loyer », « médicaments »…,
      et l'historique de l'utilisateur). Appliquée d'office tant qu'aucune catégorie n'est choisie, sinon proposée
      (« ✨ Suggestion : … Appliquer »), jamais imposée.
- [x] **US7 — Alertes et dépenses inhabituelles** : `GET /stats/anomalies?month=`, comparé aux habitudes de
      l'utilisateur (`app/services/anomalies.py`) :
      dépense inhabituelle = montant ≥ moyenne + 2 écarts-types **et** ≥ 1,5 × la moyenne de la même catégorie
      sur 6 mois (au moins 4 dépenses passées) ; pic de catégorie = total du mois ≥ 1,5 × la moyenne des 3 mois
      précédents et au moins 20 DT de plus. Accueil : carte « Alertes » (budget dépassé, dépenses inhabituelles
      — touchez pour ouvrir la dépense —, pics de catégorie, budgets bientôt atteints).
- [x] **US8 — Objectifs d'épargne** : tables `savings_goals` et `savings_contributions` (versements, retraits
      négatifs) ; `GET/POST /savings`, `GET/PATCH/DELETE /savings/{id}`, `POST/DELETE /savings/{id}/contributions`.
      Calculs (`app/services/savings.py`) : épargné, reste, montant à mettre de côté par mois jusqu'à la date
      limite, statut (atteint, en bonne voie, en retard par rapport à un rythme régulier, date dépassée) et
      capacité d'épargne (revenus − dépenses moyens des 3 derniers mois) pour dire si l'objectif est faisable.
      Mobile : onglet Épargne (total, capacité, objectifs), fiche objectif (conseil, ajouter / retirer,
      historique), création / modification (icône, montant, date limite facultative).
