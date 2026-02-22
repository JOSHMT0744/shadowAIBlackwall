import json
import os
import random
import shutil
from pathlib import Path

BACKEND_DATA_DIR = Path("data/training_docs")
FRONTEND_DOCS_DIR = Path("../frontend/public/docs")
FRONTEND_VAULTS_FILE = Path("../frontend/data/vaults.json")

def main():
    if not FRONTEND_DOCS_DIR.exists():
        FRONTEND_DOCS_DIR.mkdir(parents=True)
        
    doc_files = []
    
    # search for json and txt
    for ext in ["*.json", "*.txt"]:
        for p in BACKEND_DATA_DIR.rglob(ext):
            if not p.is_file() or p.name == "generated_profiles.json":
                continue
            doc_files.append(p)
            
    # pick up to 30 docs
    random.shuffle(doc_files)
    selected_docs = doc_files[:30]
    
    vault_items = []
    for i, doc_path in enumerate(selected_docs):
        doc_category = doc_path.parent.name
        new_filename = f"synthetic_{i}_{doc_path.name}"
        dest_path = FRONTEND_DOCS_DIR / new_filename
        
        # Read and prepare for frontend
        content = doc_path.read_text(encoding="utf-8")
        if doc_path.suffix == ".txt":
            # the frontend expects a specific json structure mapping for pure text
            json_content = json.dumps([{"type": "p", "text": content}])
            dest_path = dest_path.with_suffix(".json")
            dest_path.write_text(json_content, encoding="utf-8")
        else:
            # just copy json
            shutil.copy2(doc_path, dest_path)
            
        vault_items.append({
            "name": doc_path.name.replace("_", " ").replace(".json", "").replace(".txt", ""),
            "category": doc_category.replace("_", " "),
            "code": random.randint(100, 999),
            "status": "unsecured",
            "docFile": dest_path.name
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
    print(f"Populated Vault 'synthetic' with {len(vault_items)} items.")

if __name__ == "__main__":
    main()
