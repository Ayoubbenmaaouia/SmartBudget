import datetime as dt
from decimal import Decimal

from app.services.receipt.pipeline import analyze
from app.services.receipt.retrieval import Retriever

TODAY = dt.date(2026, 11, 25)
CATEGORIES = {name: i for i, name in enumerate(
    ["Alimentation", "Restaurants", "Transport", "Logement", "Factures", "Santé", "Shopping", "Loisirs", "Éducation", "Autre"], 1
)}
RECEIPT = "CARREF0UR LA MARSA\n12/11/2026\nLAIT 1,350\nPAIN 0,230\nTOTAL TTC 1,580\nESPECES 2,000"


def test_retrieval_is_robust_to_ocr_typos():
    best = Retriever().search(["CARREF0UR LA MARSA"])[0]
    assert (best.label, best.category) == ("Carrefour", "Alimentation")


def test_retrieval_ignores_word_total():
    matches = Retriever().search(["TOTAL TTC 12,000"])
    assert all(m.label != "TotalEnergies" for m in matches)


def test_suggest_from_free_text():
    assert Retriever().suggest("facture steg novembre").category == "Factures"


def test_without_llm_rules_and_dictionary_are_enough():
    draft = analyze(RECEIPT, CATEGORIES, llm_fn=None, today=TODAY)
    assert draft.amount == Decimal("1.580")
    assert draft.date == dt.date(2026, 11, 12)
    assert draft.category_name == "Alimentation"
    assert draft.description == "Carrefour"
    assert draft.sources == {"amount": "règles", "date": "ticket", "category": "dictionnaire", "description": "correspondance"}
    assert not draft.llm_used


def test_llm_amount_not_on_receipt_is_rejected():
    # Real case: the LLM read "1,580" as 1580 DT
    fake_llm = lambda *_: {"merchant": "Carrefour", "total": 1580, "date": "2026-11-12", "category": "Alimentation"}
    draft = analyze(RECEIPT, CATEGORIES, llm_fn=fake_llm, today=TODAY)
    assert draft.amount == Decimal("1.580")
    assert draft.sources["amount"] == "règles"
    assert draft.warnings


def test_llm_amount_confirmed_by_receipt():
    fake_llm = lambda *_: {"total": "1,580", "category": "Alimentation"}
    draft = analyze(RECEIPT, CATEGORIES, llm_fn=fake_llm, today=TODAY)
    assert draft.amount == Decimal("1.580")
    assert draft.sources["amount"] == "ia+vérifié"


def test_llm_invented_category_is_ignored():
    fake_llm = lambda *_: {"category": "Courses"}  # not one of our categories
    draft = analyze("SHOP XYZ\nTOTAL 5,000", CATEGORIES, llm_fn=fake_llm, today=TODAY)
    assert draft.category_name == "Autre"


def test_llm_category_used_for_unknown_shop():
    fake_llm = lambda *_: {"merchant": "Chez Ali", "category": "Restaurants"}
    draft = analyze("CHEZ ALI\nCOUSCOUS 12,000\nTOTAL 12,000", CATEGORIES, llm_fn=fake_llm, today=TODAY)
    assert (draft.category_name, draft.sources["category"], draft.description) == ("Restaurants", "ia", "Chez Ali")


def test_user_history_overrides_dictionary():
    # The user once saved a Carrefour receipt as "Shopping": the app learns from that correction
    history = [("Carrefour", "Shopping")]
    draft = analyze(RECEIPT, CATEGORIES, history=history, llm_fn=None, today=TODAY)
    assert (draft.category_name, draft.sources["category"]) == ("Shopping", "historique")


def test_missing_date_falls_back_to_today():
    draft = analyze("AZIZA\nTOTAL 3,000", CATEGORIES, llm_fn=None, today=TODAY)
    assert draft.date == TODAY
    assert draft.sources["date"] == "aujourd'hui"


MONOPRIX = "MONOPRIX MENZAH 6\n18/11/2026\nCAFE BONDIN 250G 8,750\nEAU 4,200\nSOUS-TOTAL 19,650\nNET A PAYER 18,650\nESPECES 20,000"


def test_llm_cannot_override_keyword_total_with_another_printed_amount():
    fake_llm = lambda *_: {"total": "20,000"}  # the cash given, not the total
    draft = analyze(MONOPRIX, CATEGORIES, llm_fn=fake_llm, today=TODAY)
    assert draft.amount == Decimal("18.650")
    assert draft.sources["amount"] == "règles"


def test_generic_history_item_does_not_override_shop():
    # The user once typed "Café" -> Restaurants by hand; a Monoprix receipt with coffee stays Alimentation
    draft = analyze(MONOPRIX, CATEGORIES, history=[("Café", "Restaurants")], llm_fn=None, today=TODAY)
    assert draft.category_name == "Alimentation"


def test_vote_beats_the_most_confident_reading():
    # Real case: the most confident OCR reading dropped the comma ("18650"), two others read it right
    best = "MONOPRIX\n18/11/2026\nNETAPAYER 18650"
    others = ["MONOPRIX\nNET APAYER 18,650", "MONOPRIX\nNETA PAYER 18, 650"]
    draft = analyze(best, CATEGORIES, llm_fn=None, today=TODAY, alternatives=others)
    assert draft.amount == Decimal("18.650")


def test_llm_breaks_a_tie_between_readings():
    readings = ["RESTO\nTOTAL 44.50", "RESTO\nTOTAL 44.59"]
    fake_llm = lambda *_: {"total": "44.50", "category": "Restaurants"}
    draft = analyze(readings[1], CATEGORIES, llm_fn=fake_llm, today=TODAY, alternatives=readings[:1])
    assert draft.amount == Decimal("44.500")
    assert draft.sources["amount"] == "ia+vérifié"


def test_llm_receives_several_readings():
    received = []
    fake_llm = lambda texts, *_: received.append(texts) or {}
    analyze("A\nTOTAL 1,000", CATEGORIES, llm_fn=fake_llm, today=TODAY, alternatives=["B\nTOTAL 1,000", "C"])
    assert received == [["A\nTOTAL 1,000", "B\nTOTAL 1,000", "C"]]


def test_four_digit_date_beats_two_digit_year_reading():
    # Real case (Monoprix 09/07/2025): one reading "09/07/2075", another "09/07/05"
    best = "MONOPRIX\nTICKET: 972504 09/07/2075 12:29\nTOTAL A PAYER : 1640,00"
    other = "MONOPRIX\nTICE: 72504 09/07/05 12:99"
    draft = analyze(best, CATEGORIES, llm_fn=None, today=TODAY, alternatives=[other])
    assert draft.date == dt.date(2025, 7, 9)
    assert any("corrigée" in w for w in draft.warnings)
    draft = analyze(other, CATEGORIES, llm_fn=None, today=TODAY, alternatives=[best])  # order must not matter
    assert draft.date == dt.date(2025, 7, 9)


def test_inconsistent_total_lowers_confidence_and_warns():
    text = "MONOPRIX\n09/07/2025\nCOCA COLA 85,00 510,09\nTOTAL A PAYER : 160,00"
    draft = analyze(text, CATEGORIES, llm_fn=lambda *_: {"total": "160,00"}, today=TODAY)
    assert draft.amount == Decimal("160.000")  # kept, but the user is told to check it
    assert any("inférieur" in w for w in draft.warnings)
    assert draft.confidence < 0.75


def test_consistent_reading_wins_the_vote():
    bad = "MONOPRIX\nCOCA 510,00\nTOTAL A PAYER : 160,00"
    good = "MONOPRIX\nCOCA 510,00\nTOTAL A PAYER : 1640,00"
    draft = analyze(bad, CATEGORIES, llm_fn=None, today=TODAY, alternatives=[good])
    assert draft.amount == Decimal("1640.000")


def test_low_resolution_photo_warns():
    draft = analyze("AZIZA\nTOTAL 3,000", CATEGORIES, llm_fn=None, today=TODAY, image_width=552)
    assert any("résolution" in w for w in draft.warnings)
