"""Knowledge base of the RAG: Tunisian shops / keywords -> category *name*.

Category names must match the `categories` table (see migration 0002); they are resolved
to ids at runtime, so ids are never hard-coded. Each entry: (display name, aliases, category).
Aliases are what can actually be printed on a receipt (lowercase, accents optional).
Avoid aliases that are also product names or units (pain, orange, mg...): they would match item lines.
"""

MERCHANTS: list[tuple[str, list[str], str]] = [
    # Alimentation: supermarkets, grocers, bakeries
    ("Carrefour", ["carrefour", "carrefour market", "carrefour express"], "Alimentation"),
    ("Monoprix", ["monoprix"], "Alimentation"),
    ("Magasin Général", ["magasin general", "m.g."], "Alimentation"),
    ("Aziza", ["aziza"], "Alimentation"),
    ("Géant", ["geant", "geant casino"], "Alimentation"),
    ("Mazraa Market", ["mazraa market", "mazraa"], "Alimentation"),
    ("Promogros", ["promogros"], "Alimentation"),
    ("Boulangerie", ["boulangerie", "patisserie"], "Alimentation"),
    ("Épicerie", ["epicerie", "superette", "hanout", "fruits et legumes", "boucherie", "poissonnerie"], "Alimentation"),
    # Restaurants
    ("Baguette & Baguette", ["baguette & baguette", "baguette et baguette", "baguette baguette"], "Restaurants"),
    ("KFC", ["kfc"], "Restaurants"),
    ("Pizza Hut", ["pizza hut"], "Restaurants"),
    ("Restaurant", ["restaurant", "resto", "pizzeria", "snack", "fast food", "grill", "brasserie"], "Restaurants"),
    ("Café", ["cafe", "salon de the", "coffee"], "Restaurants"),
    # Transport. NB: no "total" alias — the word TOTAL is printed on every receipt.
    ("TotalEnergies", ["totalenergies"], "Transport"),
    ("Agil", ["agil", "station agil"], "Transport"),
    ("Shell", ["shell", "vivo energy"], "Transport"),
    ("OLA Energy", ["ola energy", "oilibya"], "Transport"),
    ("Station-service", ["station service", "carburant", "gasoil", "sans plomb"], "Transport"),
    ("SNCFT", ["sncft"], "Transport"),
    ("Transtu", ["transtu", "metro leger"], "Transport"),
    ("Taxi / VTC", ["taxi", "bolt", "yassir", "indrive"], "Transport"),
    ("Parking", ["parking", "autoroute", "peage", "tunisie autoroutes"], "Transport"),
    # Factures
    ("STEG", ["steg", "societe tunisienne de l electricite et du gaz"], "Factures"),
    ("SONEDE", ["sonede"], "Factures"),
    ("Tunisie Telecom", ["tunisie telecom"], "Factures"),
    ("Ooredoo", ["ooredoo"], "Factures"),
    ("Orange", ["orange tunisie", "orange tn"], "Factures"),
    ("Topnet", ["topnet"], "Factures"),
    ("GlobalNet", ["globalnet"], "Factures"),
    # Santé
    ("Pharmacie", ["pharmacie", "parapharmacie"], "Santé"),
    ("Clinique", ["clinique", "hopital", "cabinet medical", "docteur"], "Santé"),
    ("Laboratoire", ["laboratoire", "labo analyses"], "Santé"),
    # Shopping
    ("Mytek", ["mytek"], "Shopping"),
    ("Tunisianet", ["tunisianet"], "Shopping"),
    ("Batam", ["batam"], "Shopping"),
    ("Zen", ["zen"], "Shopping"),
    ("Decathlon", ["decathlon"], "Shopping"),
    ("Kiabi", ["kiabi"], "Shopping"),
    ("DeFacto", ["defacto"], "Shopping"),
    ("LC Waikiki", ["lc waikiki", "waikiki"], "Shopping"),
    ("Zara", ["zara"], "Shopping"),
    ("Pull&Bear", ["pull&bear", "pull and bear"], "Shopping"),
    ("Jumbo", ["jumbo"], "Shopping"),
    # Loisirs
    ("Pathé", ["pathe", "cinema"], "Loisirs"),
    ("Salle de sport", ["salle de sport", "gym", "fitness", "california gym"], "Loisirs"),
    # Éducation
    ("Librairie", ["librairie", "papeterie", "al kitab"], "Éducation"),
]

# Everyday words typed in a manual description ("essence", "loyer"...). Only used to suggest a
# category while typing (US6), never on a receipt: many are product names that appear on item
# lines ("pain", "lait") and would hide the shop name of the header.
KEYWORDS: list[tuple[str, list[str], str]] = [
    ("Courses", ["courses", "supermarche", "marche", "pain", "lait", "legumes", "fruits", "viande", "poulet",
                 "poisson", "oeufs", "eau minerale", "provisions", "alimentation"], "Alimentation"),
    ("Repas", ["dejeuner", "diner", "repas", "sandwich", "pizza", "burger", "plat", "lablebi", "kafteji",
               "chapati", "the", "glace", "jus"], "Restaurants"),
    ("Carburant", ["essence", "carburant", "plein", "diesel", "gasoil"], "Transport"),
    ("Transport", ["bus", "metro", "train", "louage", "uber", "billet", "ticket metro", "abonnement transport",
                   "vidange", "garage", "mecanicien", "pneus", "lavage voiture", "assurance voiture"], "Transport"),
    ("Logement", ["loyer", "location appartement", "appartement", "maison", "syndic", "foyer", "chambre",
                  "meubles", "travaux", "plombier", "electricien", "menage"], "Logement"),
    ("Factures", ["facture", "electricite", "gaz", "eau", "internet", "wifi", "telephone", "recharge",
                  "forfait", "abonnement", "fibre", "adsl"], "Factures"),
    ("Santé", ["medicament", "medicaments", "medecin", "dentiste", "analyse", "radio", "consultation",
               "lunettes", "opticien", "kine", "vaccin"], "Santé"),
    ("Shopping", ["vetements", "chaussures", "habits", "pantalon", "robe", "chemise", "veste", "sac",
                  "telephone portable", "ordinateur", "electromenager", "cadeau", "parfum", "cosmetiques"], "Shopping"),
    ("Loisirs", ["cinema", "concert", "sortie", "voyage", "hotel", "vacances", "jeu", "jeux video", "netflix",
                 "spotify", "match", "plage", "piscine", "sport", "abonnement salle"], "Loisirs"),
    ("Éducation", ["livre", "livres", "cours", "formation", "inscription", "frais scolaires", "fournitures",
                   "cahier", "stylo", "photocopie", "impression", "universite", "ecole"], "Éducation"),
]
