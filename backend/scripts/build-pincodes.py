"""
Builds backend/data/india-pincodes.json from India Post's "All India Pincode Directory"
(data.gov.in, Government Open Data License - India; 157,126 post offices).

    python scripts/build-pincodes.py <pincode.csv>

Output (compact, loaded once by the backend):
    {"states": ["Andhra Pradesh", ...],
     "pincodes": {"515631": [stateIndex, "Anantapur", ["Peddakotla", "Pinnadhari", ...]], ...}}
Each pincode keeps its district (the city shown first) and the post-office localities it serves.
"""
import csv
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "india-pincodes.json"

# India Post writes some state names differently from the usual spelling.
STATE_FIXES = {
    "THE DADRA AND NAGAR HAVELI AND DAMAN AND DIU": "Dadra and Nagar Haveli and Daman and Diu",
    "DADRA AND NAGAR HAVELI": "Dadra and Nagar Haveli and Daman and Diu",
    "DAMAN AND DIU": "Dadra and Nagar Haveli and Daman and Diu",
    "ANDAMAN AND NICOBAR ISLANDS": "Andaman and Nicobar Islands",
    "JAMMU AND KASHMIR": "Jammu and Kashmir",
    "DELHI": "Delhi",
    "PONDICHERRY": "Puducherry",
    "ORISSA": "Odisha",
    "CHHATTISGARH": "Chhattisgarh",
}
SMALL = {"and", "of", "the"}


def title(text: str) -> str:
    words = re.sub(r"\s+", " ", text.strip()).lower().split(" ")
    out = []
    for i, w in enumerate(words):
        if i and w in SMALL:
            out.append(w)
        else:
            out.append("-".join(p[:1].upper() + p[1:] for p in w.split("-")))
    return " ".join(out)


def locality(office: str) -> str:
    name = re.sub(r"\s*\b(B\.?O|S\.?O|H\.?O|G\.?P\.?O|N\.?S\.?H\.?)\b\.?\s*$", "", office.strip(), flags=re.I)
    return title(name.strip(" .")) if name else ""


def main() -> None:
    src = Path(sys.argv[1])
    by_pin: dict[str, dict] = {}
    states: set[str] = set()
    with src.open(encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            pin = (row.get("Pincode") or "").strip()
            if not re.fullmatch(r"[1-9][0-9]{5}", pin):
                continue
            raw_state = (row.get("StateName") or "").strip().upper()
            if not raw_state or raw_state == "NA":
                continue
            state = STATE_FIXES.get(raw_state, title(raw_state))
            states.add(state)
            entry = by_pin.setdefault(pin, {"states": defaultdict(int), "districts": defaultdict(int), "places": set()})
            entry["states"][state] += 1
            district = title(row.get("District") or "")
            if district and district.upper() != "NA":
                entry["districts"][district] += 1
            place = locality(row.get("OfficeName") or "")
            if place:
                entry["places"].add(place)

    state_list = sorted(states)
    index = {s: i for i, s in enumerate(state_list)}
    pincodes = {}
    for pin in sorted(by_pin):
        e = by_pin[pin]
        state = max(e["states"], key=e["states"].get)
        district = max(e["districts"], key=e["districts"].get) if e["districts"] else ""
        places = sorted(p for p in e["places"] if p != district)
        pincodes[pin] = [index[state], district, places]

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"states": state_list, "pincodes": pincodes}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{OUT.name}: {len(state_list)} states, {len(pincodes)} pincodes, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
