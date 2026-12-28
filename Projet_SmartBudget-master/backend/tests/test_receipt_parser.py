import datetime as dt
from decimal import Decimal

import pytest

from app.services.receipt.parser import extract, find_amounts, find_date, parse_amount

TODAY = dt.date(2026, 11, 25)


@pytest.mark.parametrize(
    ("token", "expected"),
    [
        ("1,580", "1.580"),  # Tunisian millimes: comma is the decimal separator
        ("1.580", "1.580"),
        ("87", "87.000"),
        ("12,5", "12.500"),
        ("1 250,000", "1250.000"),
        ("1.250,500", "1250.500"),
    ],
)
def test_parse_amount(token, expected):
    assert parse_amount(token) == Decimal(expected)


@pytest.mark.parametrize("token", ["0", "0,000", "1,2345", "999999"])
def test_parse_amount_rejects_implausible(token):
    assert parse_amount(token) is None


def test_find_amounts_ignores_dates_and_times():
    assert find_amounts("12/11/2026 14:32 CAISSE 3") == [Decimal("3.000")]


def test_find_date_formats():
    assert find_date("Le 12/11/2026 a 14:32", TODAY) == dt.date(2026, 11, 12)
    assert find_date("2026-11-03", TODAY) == dt.date(2026, 11, 3)
    assert find_date("03.11.26", TODAY) == dt.date(2026, 11, 3)


def test_find_date_rejects_invalid_and_never_returns_a_future_date():
    assert find_date("31/02/2026", TODAY) is None
    # A future year is an OCR misread: corrected (and flagged), never returned as is
    assert extract("SHOP\n01/01/2027", TODAY).date == dt.date(2022, 1, 1)
    assert extract("SHOP\n01/01/2027", TODAY).date_quality == "corrigée"


RECEIPT = """CARREFOUR LA MARSA
MF 123456/A
12/11/2026 14:32
LAIT DELICE 1L 1,350
PAIN 0,230
YAOURT X4 2,900
SOUS-TOTAL 4,480
TVA 7% 0,293
TOTAL TTC 4,480
ESPECES 10,000
RENDU 5,520
"""


def test_extract_full_receipt():
    result = extract(RECEIPT, TODAY)
    assert result.total == Decimal("4.480")
    assert result.date == dt.date(2026, 11, 12)
    assert result.merchant == "CARREFOUR LA MARSA"


def test_extract_net_a_payer_beats_total_and_amount_on_next_line():
    text = "MONOPRIX\nTOTAL 20,000\nREMISE 2,000\nNET À PAYER\n18,000\nCB 18,000"
    assert extract(text, TODAY).total == Decimal("18.000")


def test_extract_without_keyword_takes_biggest_amount():
    assert extract("PHARMACIE CENTRALE\nDOLIPRANE 3,200\nVITAMINE C 12,750", TODAY).total == Decimal("12.750")


def test_codes_and_quantities_are_not_amounts():
    # MF code, 250G, X6, 1.5L, street number: none of them is a price
    text = "PHARMACIE MENZAH 6\nMF 0012345/A\nCAFE 250G\nEAU 1.5L X6\nDOLIPRANE 3,200\nVITAMINE C 12,750"
    result = extract(text, TODAY)
    assert result.total == Decimal("12.750")
    assert result.all_amounts == [Decimal("3.200"), Decimal("12.750")]


def test_amount_glued_to_currency():
    assert find_amounts("TOTAL 12,500DT") == [Decimal("12.500")]


# Real OCR output of a clear restaurant receipt photographed on a tray (Relais Odéon)
ODEON = """REL AIC ODEO,
TABLE 1
1 1/2 Em DE PERRIEp 5.3 £
1 COCA COLA 20CL 9.00 £
t ONGLET DE UEAy 16.80 C
| CHEESEBURGED 17.40 €
|
To TAL 44 . 50
HT TUR TTC
TOTAL REGLEMENT 44
To:047 Doc :56400 80002 (208R) NANFO1 0M
DIMANCHE 08-10-2017 12:58:04
"""


def test_ocr_split_total_keyword_and_amount():
    result = extract(ODEON, TODAY)
    assert result.total == Decimal("44.500")
    assert result.total_line is not None


def test_old_receipt_date_is_kept():
    assert find_date("DIMANCHE 08-10-2017 12:58:04", TODAY) == dt.date(2017, 10, 8)


@pytest.mark.parametrize("line", ["T0TAL 12,500", "TOTA1 12,500", "TO TAL 12 , 500", "TOTAL: 12.500"])
def test_total_keyword_ocr_variants(line):
    result = extract(f"SHOP\nPAIN 1,200\n{line}", TODAY)
    assert result.total == Decimal("12.500")
    assert result.total_line is not None  # found by the keyword, not by the "biggest amount" fallback


# Real OCR output of a Carrefour receipt with section subtotals (Total Alimentaire...)
CARREFOUR = """Carrefour {4 :
4 COQUILLE ST JACQUE 2,98
4 CDO CREME NOUGAT 3,39
Total Alimentaire 43,44 |
6 X6 RLX P.H CONF. 2,05
Total Soins Beauté Hygiène 2,05 \\
6 10 SACS POUB 100L 2,55
Total Non Alinentaire 2,55 !
17 ARTICLES TOTAL A PAYER 48,04 |
€ Bons Divers 48,04 :
"""


def test_total_a_payer_kept_even_with_article_count_on_the_line():
    result = extract(CARREFOUR, TODAY)
    assert result.total == Decimal("48.040")
    assert "PAYER" in result.total_line


def test_grand_total_beats_section_subtotals():
    text = "SHOP\nTotal Alimentaire 43,44\nTotal Non Alimentaire 2,55\nTOTAL 45,99"
    assert extract(text, TODAY).total == Decimal("45.990")
    shuffled = "SHOP\nTOTAL 45,99\nTotal Alimentaire 43,44\nTotal Non Alimentaire 2,55"
    assert extract(shuffled, TODAY).total == Decimal("45.990")


def test_total_line_with_tax_is_still_excluded():
    assert extract("SHOP\nPAIN 1,000\nTOTAL TVA 0,070", TODAY).total_line is None


def test_future_year_is_corrected_from_ocr_digit_confusion():
    # Dot-matrix "2" read as "7": 09/07/2025 -> "09/07/2075"
    result = extract("MONOPRIX\nTICKET: 972504 09/07/2075 12:29", TODAY)
    assert result.date == dt.date(2025, 7, 9)
    assert result.date_quality == "corrigée"


def test_exact_date_quality():
    assert extract("SHOP\n18/11/2026", TODAY).date_quality == "exacte"
    assert extract("SHOP\n18/11/26", TODAY).date_quality == "courte"


# Real OCR reading of a low-resolution photo (552 px wide): the total 1640,00 was read as 160,00
LOW_RES_MONOPRIX = """TIT: ST OO 1
PUHI
TOTAL |
, 2 EUILES CHIPS 60 7 pp er 60.300 |
{2 CHREA Sons 2 roo 105,09
FAC) jy CAKETTE 24 50,00 50,00
Dh vary 400 CR 85,00 85,00
AEH, LOU IKG 120,00 120,09
+ Cory DL A ZcRQ CANET Tp 85,00 510,09
ID HP] TOTAL 4 PAYER : 160,00
"""


def test_total_smaller_than_an_item_is_flagged():
    result = extract(LOW_RES_MONOPRIX, TODAY)
    assert result.total == Decimal("160.000")
    assert result.max_item == Decimal("510.090")
    assert not result.total_consistent


def test_total_bigger_than_every_item_is_consistent():
    result = extract(ODEON, TODAY)
    assert result.total == Decimal("44.500")
    assert result.total_consistent
