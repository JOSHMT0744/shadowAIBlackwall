import json
import os
import random
import shutil
from pathlib import Path

SYNTHETIC_DATA_DIR = Path("src/data/synthetic")
BACKEND_DATA_DIR = Path("data/training_docs")
FRONTEND_DOCS_DIR = Path("../frontend/public/docs")
FRONTEND_VAULTS_FILE = Path("../frontend/data/vaults.json")

def main():
    if not FRONTEND_DOCS_DIR.exists():
        FRONTEND_DOCS_DIR.mkdir(parents=True)

    vault_items = []

    # First, load synthetic JSON samples (preferred — proper markdown in 'text' field)
    synthetic_files = sorted(SYNTHETIC_DATA_DIR.glob("*.json"))
    for i, doc_path in enumerate(synthetic_files):
        raw = doc_path.read_text(encoding="utf-8")
        data = json.loads(raw)
        md_text = data.get("text", "")
        if not md_text:
            continue

        # Write the markdown content as a .md file for the frontend viewer
        md_name = f"synthetic_{i}_{doc_path.stem}.md"
        dest_path = FRONTEND_DOCS_DIR / md_name
        dest_path.write_text(md_text, encoding="utf-8")

        # Also keep the full JSON (annotations) as a separate file for backend use
        json_name = f"synthetic_{i}_{doc_path.name}"
        (FRONTEND_DOCS_DIR / json_name).write_text(raw, encoding="utf-8")

        title = doc_path.stem.replace("_", " ").title()
        # derive category from first heading in markdown
        first_line = md_text.splitlines()[0] if md_text else ""
        category = first_line.lstrip("# ").strip() if first_line.startswith("#") else "Medical Report"

        vault_items.append({
            "name": title,
            "category": category,
            "code": random.randint(100, 999),
            "status": "unsecured",
            "docFile": md_name,
        })

    # Fall back to training_docs if no synthetic data found
    if not vault_items and BACKEND_DATA_DIR.exists():
        doc_files = []
        for ext in ["*.json", "*.txt"]:
            for p in BACKEND_DATA_DIR.rglob(ext):
                if p.is_file() and p.name != "generated_profiles.json":
                    doc_files.append(p)
        random.shuffle(doc_files)
        for i, doc_path in enumerate(doc_files[:30]):
            content = doc_path.read_text(encoding="utf-8")
            if doc_path.suffix == ".txt":
                # Wrap plain text as markdown
                md_content = f"# {doc_path.stem.replace('_', ' ').title()}\n\n{content}"
                dest_name = f"training_{i}_{doc_path.stem}.md"
                dest_path = FRONTEND_DOCS_DIR / dest_name
                dest_path.write_text(md_content, encoding="utf-8")
            else:
                dest_name = f"training_{i}_{doc_path.name}"
                dest_path = FRONTEND_DOCS_DIR / dest_name
                shutil.copy2(doc_path, dest_path)

            vault_items.append({
                "name": doc_path.stem.replace("_", " ").title(),
                "category": doc_path.parent.name.replace("_", " "),
                "code": random.randint(100, 999),
                "status": "unsecured",
                "docFile": dest_name,
            })

    vaults_data = {
        "vaults": {
            "synthetic": {
                "name": "Synthetic Training Dataset",
                "code": 42,
                "items": vault_items,
                "pendingUploads": []
            }
        }
    }

    FRONTEND_VAULTS_FILE.parent.mkdir(parents=True, exist_ok=True)
    FRONTEND_VAULTS_FILE.write_text(json.dumps(vaults_data, indent=2), encoding="utf-8")
    print(f"Populated vault 'synthetic' with {len(vault_items)} items.")

if __name__ == "__main__":
    main()
