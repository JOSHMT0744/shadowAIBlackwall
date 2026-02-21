"""
Generate synthetic medical reports in Markdown with randomly generated HIPAA-aligned PHI
and character-offset annotations for evaluation. Output matches backend/src/data/synthetic/
schema: id, text, annotations (value, type, start, end).
"""

import argparse
import json
import random
import string
from datetime import datetime, timedelta
from pathlib import Path

try:
    from faker import Faker
except ImportError:
    Faker = None  # type: ignore

# ---------------------------------------------------------------------------
# PHI annotation type codes (aligned with HIPAA Safe Harbor / config.py)
# ---------------------------------------------------------------------------
PHI_TYPE_NAME = "NAME"
PHI_TYPE_DATE = "DATE"
PHI_TYPE_GEOGRAPHIC = "GEOGRAPHIC"
PHI_TYPE_TELEPHONE = "TELEPHONE"
PHI_TYPE_FAX = "FAX"
PHI_TYPE_EMAIL = "EMAIL"
PHI_TYPE_SSN = "SSN"
PHI_TYPE_MRN = "MRN"
PHI_TYPE_ACCOUNT_NUMBER = "ACCOUNT_NUMBER"

# ---------------------------------------------------------------------------
# Stdlib fallback data (used when Faker is not installed)
# ---------------------------------------------------------------------------
_FIRST = ("James", "Mary", "John", "Patricia", "Robert", "Jennifer", "Michael", "Linda", "William", "Elizabeth")
_LAST = ("Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller", "Davis", "Rodriguez", "Martinez")
_CITIES = ("Springfield", "Durham", "Manchester", "Bristol", "Leeds", "Edinburgh", "Cardiff", "Birmingham")
_STREETS = ("Oak Lane", "High Street", "Church Road", "Station Road", "Mill Lane", "Park Avenue", "Victoria St")
_DOMAINS = ("example.com", "test.org", "demo.net")


def _rand_digits(n: int) -> str:
    return "".join(random.choices(string.digits, k=n))


# ---------------------------------------------------------------------------
# PHI value generators (return string value only). Accept fake: Faker | None.
# ---------------------------------------------------------------------------

def gen_name(fake: "Faker | None") -> str:
    if fake is not None:
        return fake.name()
    return f"{random.choice(_FIRST)} {random.choice(_LAST)}"


def gen_date(fake: "Faker | None", kind: str = "dob") -> str:
    """kind: dob, admission, discharge, report, death."""
    base = datetime.now()
    if kind == "dob":
        delta = timedelta(days=random.randint(365 * 18, 365 * 95))
        d = base - delta
    else:
        delta = timedelta(days=random.randint(0, 730))
        d = base - delta
    return d.strftime("%d/%m/%Y")


def gen_geographic_street(fake: "Faker | None") -> str:
    if fake is not None:
        return fake.street_address()
    return f"{random.randint(1, 199)} {random.choice(_STREETS)}"


def gen_geographic_city(fake: "Faker | None") -> str:
    if fake is not None:
        return fake.city()
    return random.choice(_CITIES)


def gen_geographic_zip(fake: "Faker | None") -> str:
    if fake is not None:
        return fake.postcode()
    return _rand_digits(2) + " " + _rand_digits(1) + _rand_digits(2)


def gen_telephone(fake: "Faker | None") -> str:
    return "555-" + _rand_digits(3) + "-" + _rand_digits(4)


def gen_fax(fake: "Faker | None") -> str:
    return "555-" + _rand_digits(3) + "-" + _rand_digits(4)


def gen_email(fake: "Faker | None", name: str | None = None) -> str:
    if name:
        local = name.replace(" ", ".").lower()
    else:
        local = "user" + _rand_digits(4)
    return f"{local}@{random.choice(_DOMAINS)}"


def gen_ssn(fake: "Faker | None") -> str:
    return _rand_digits(3) + "-" + _rand_digits(2) + "-" + _rand_digits(4)


def gen_mrn(fake: "Faker | None") -> str:
    return "MRN-" + _rand_digits(8)


def gen_account_number(fake: "Faker | None") -> str:
    return "HP-" + _rand_digits(8)


def gen_facility_name(fake: "Faker | None") -> str:
    if fake is not None:
        return fake.company() + " Hospital"
    return "General Hospital"


def gen_doctor_name(fake: "Faker | None") -> str:
    return "Dr " + gen_name(fake)


# ---------------------------------------------------------------------------
# Report builder: build Markdown and record (value, type, start, end)
# ---------------------------------------------------------------------------

def _append_phi(
    text_parts: list[str],
    annotations: list[dict],
    prefix: str,
    value: str,
    phi_type: str,
    suffix: str,
) -> None:
    """Append prefix + value + suffix to text_parts and record one annotation."""
    current_len = sum(len(p) for p in text_parts)
    text_parts.append(prefix)
    start = sum(len(p) for p in text_parts)
    text_parts.append(value)
    end = sum(len(p) for p in text_parts)
    text_parts.append(suffix)
    annotations.append({"value": value, "type": phi_type, "start": start, "end": end})


def build_report(report_index: int, fake: "Faker | None", seed: int) -> dict:
    """Build one synthetic medical report. Returns {"id", "text", "annotations"}."""
    random.seed(seed + report_index)
    # Faker uses its own RNG; we'll call random.choices for variants so report structure varies
    text_parts: list[str] = []
    annotations: list[dict] = []

    # Generate all PHI for this report up front so we can reuse (e.g. name in body)
    patient_name = gen_name(fake)
    dob = gen_date(fake, "dob")
    mrn = gen_mrn(fake)
    street = gen_geographic_street(fake)
    city = gen_geographic_city(fake)
    zip_code = gen_geographic_zip(fake)
    phone = gen_telephone(fake)
    fax = gen_fax(fake)
    email = gen_email(fake, patient_name)
    ssn = gen_ssn(fake)
    account = gen_account_number(fake)
    admission_date = gen_date(fake, "admission")
    discharge_date = gen_date(fake, "discharge")
    report_date = gen_date(fake, "report")
    facility = gen_facility_name(fake)
    doctor = gen_doctor_name(fake)

    report_types = ["Cardiology", "Orthopedic", "General Medicine", "Discharge Summary", "Consultation"]
    report_type = random.choice(report_types)

    # --- Title ---
    text_parts.append(f"# Clinical Report - {report_type}\n\n")
    text_parts.append(f"**Report date:** ")
    _append_phi(text_parts, annotations, "", report_date, PHI_TYPE_DATE, "\n\n")

    # --- Patient demographics ---
    text_parts.append("## Patient Demographics\n\n")
    text_parts.append("- **Name:** ")
    _append_phi(text_parts, annotations, "", patient_name, PHI_TYPE_NAME, "\n")
    text_parts.append("- **Date of birth:** ")
    _append_phi(text_parts, annotations, "", dob, PHI_TYPE_DATE, "\n")
    text_parts.append("- **MRN:** ")
    _append_phi(text_parts, annotations, "", mrn, PHI_TYPE_MRN, "\n")
    text_parts.append("- **Address:** ")
    _append_phi(text_parts, annotations, "", street, PHI_TYPE_GEOGRAPHIC, ", ")
    _append_phi(text_parts, annotations, "", city, PHI_TYPE_GEOGRAPHIC, ", ")
    _append_phi(text_parts, annotations, "", zip_code, PHI_TYPE_GEOGRAPHIC, "\n")
    text_parts.append("- **Phone:** ")
    _append_phi(text_parts, annotations, "", phone, PHI_TYPE_TELEPHONE, "\n")
    if random.random() > 0.3:
        text_parts.append("- **Fax:** ")
        _append_phi(text_parts, annotations, "", fax, PHI_TYPE_FAX, "\n")
    text_parts.append("- **Email:** ")
    _append_phi(text_parts, annotations, "", email, PHI_TYPE_EMAIL, "\n")
    if random.random() > 0.5:
        text_parts.append("- **SSN:** ")
        _append_phi(text_parts, annotations, "", ssn, PHI_TYPE_SSN, "\n")
    if random.random() > 0.4:
        text_parts.append("- **Health plan / Account:** ")
        _append_phi(text_parts, annotations, "", account, PHI_TYPE_ACCOUNT_NUMBER, "\n")
    text_parts.append("\n")

    # --- Clinical info ---
    text_parts.append("## Clinical Information\n\n")
    text_parts.append("- **Facility:** ")
    _append_phi(text_parts, annotations, "", facility, PHI_TYPE_NAME, "\n")
    text_parts.append("- **Referring physician:** ")
    _append_phi(text_parts, annotations, "", doctor, PHI_TYPE_NAME, "\n")
    text_parts.append("- **Admission date:** ")
    _append_phi(text_parts, annotations, "", admission_date, PHI_TYPE_DATE, "\n")
    text_parts.append("- **Discharge date:** ")
    _append_phi(text_parts, annotations, "", discharge_date, PHI_TYPE_DATE, "\n\n")

    # --- History / chief complaint ---
    text_parts.append("## History and Chief Complaint\n\n")
    text_parts.append("Patient ")
    _append_phi(text_parts, annotations, "", patient_name, PHI_TYPE_NAME, " was admitted on ")
    _append_phi(text_parts, annotations, "", admission_date, PHI_TYPE_DATE, " to ")
    _append_phi(text_parts, annotations, "", facility, PHI_TYPE_NAME, ". ")
    text_parts.append("Contact number on file: ")
    _append_phi(text_parts, annotations, "", phone, PHI_TYPE_TELEPHONE, ". ")
    text_parts.append("Chief complaint: routine follow-up and assessment.\n\n")

    # --- Examination / findings ---
    text_parts.append("## Examination and Findings\n\n")
    text_parts.append("Assessment performed at ")
    _append_phi(text_parts, annotations, "", facility, PHI_TYPE_NAME, " on ")
    _append_phi(text_parts, annotations, "", report_date, PHI_TYPE_DATE, ". ")
    text_parts.append("No acute findings. Patient stable.\n\n")

    # --- Assessment and plan ---
    text_parts.append("## Assessment and Plan\n\n")
    text_parts.append("Continue current management. Next review to be scheduled. ")
    text_parts.append("Report sent to ")
    _append_phi(text_parts, annotations, "", doctor, PHI_TYPE_NAME, ".\n")

    full_text = "".join(text_parts)
    report_id = f"sample_{report_index:02d}"
    return {
        "id": report_id,
        "text": full_text,
        "annotations": annotations,
    }


def validate_report(doc: dict) -> bool:
    """Ensure every annotation span matches the text."""
    text = doc["text"]
    for ann in doc.get("annotations", []):
        start, end = ann["start"], ann["end"]
        value = ann["value"]
        if text[start:end] != value:
            return False
    return True


def main() -> list[dict]:
    parser = argparse.ArgumentParser(description="Generate synthetic medical reports with PHI annotations.")
    parser.add_argument("--count", type=int, default=50, help="Number of reports to generate (default: 50)")
    parser.add_argument("--seed", type=int, default=42, help="Random seed for reproducibility")
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=None,
        help="Output directory for JSON files (default: backend/src/data/synthetic)",
    )
    parser.add_argument("--md", action="store_true", help="Also write .md files for each report")
    args = parser.parse_args()

    if args.out_dir is None:
        args.out_dir = Path(__file__).resolve().parent.parent / "src" / "data" / "synthetic"
    args.out_dir = args.out_dir.resolve()
    args.out_dir.mkdir(parents=True, exist_ok=True)

    random.seed(args.seed)
    documents: list[dict] = []
    for i in range(1, args.count + 1):
        fake = Faker() if Faker is not None else None
        if fake is not None:
            Faker.seed(args.seed + i)  # type: ignore[union-attr]
        doc = build_report(i, fake, args.seed)
        documents.append(doc)

        out_path = args.out_dir / f"{doc['id']}.json"
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(doc, f, indent=2, ensure_ascii=False)

        if args.md:
            md_path = args.out_dir / f"report_{i:02d}.md"
            with open(md_path, "w", encoding="utf-8") as f:
                f.write(doc["text"])

    # Validation
    for doc in documents:
        assert "id" in doc and "text" in doc and "annotations" in doc
        assert all("value" in a and "type" in a and "start" in a and "end" in a for a in doc["annotations"])
        assert validate_report(doc), f"Annotation span mismatch in {doc['id']}"

    assert len(documents) == args.count
    return documents


if __name__ == "__main__":
    docs = main()
    print(f"Generated {len(docs)} reports.")
    if docs:
        print(f"Example: {docs[0]['id']} with {len(docs[0]['annotations'])} PHI annotations.")
