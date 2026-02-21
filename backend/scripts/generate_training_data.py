import os
import json
import time
import argparse
import random
from pathlib import Path

try:
    from google import genai
    from google.genai import types
except ImportError:
    print("Please install google-genai: pip install google-genai")
    exit(1)

# Configure Gemini Client
api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
if not api_key:
    try:
        from dotenv import load_dotenv
        # Look for .env in the backend folder
        env_path = Path(__file__).parent.parent / ".env"
        load_dotenv(env_path)
        api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    except ImportError:
        pass

if not api_key:
    print("Error: GEMINI_API_KEY or GOOGLE_API_KEY environment variable not set.")
    exit(1)

# Using gemini-2.5-pro for high performance and compatibility
client = genai.Client(api_key=api_key)
model_name = "gemini-2.5-pro"

DIFFICULTIES = ["Easy", "Medium", "Hard", "Extreme"]
DOCUMENT_TYPES = [
    "Doctor's Note",
    "Research Study",
    "Clinical Trial Plan/Report",
    "Transfer of Confidential Info"
]

def generate_document(profile_data, doc_type, difficulty):
    difficulty_instructions = {
        "Easy": "Use standard, clear templates. Present the PII explicitly and plainly. Simple grammar and structure.",
        "Medium": "Spread out the PII throughout the document. Use somewhat informal language or slight variations in formatting.",
        "Hard": "Include typos, medical jargon, and deeply embedded PII. Use complex sentences and poor formatting (e.g., running sentences, missing punctuation).",
        "Extreme": "Provide heavily nested context, conflicting information, obscuring formatting (like erratic newlines, abbreviations), and bury the PII. Make it as challenging as possible for an AI to reliably extract the sensitive information."
    }
    
    # Extract the PII values to ensure the LLM knows what to include
    pii_values = [ann['value'] for ann in profile_data.get('annotations', [])]
    
    prompt = f"""
    You are generating synthetic test data for a PII redaction system.
    Create a highly realistic '{doc_type}' document for the following individual based on their provided source report.
    
    Source Report:
    {profile_data.get('text', '')}
    
    Known PII to incorporate (you must include these exact values):
    {json.dumps(pii_values, indent=2)}
    
    Difficulty Level: {difficulty}
    Difficulty Instruction: {difficulty_instructions[difficulty]}
    
    INSTRUCTIONS:
    1. Write the content of the {doc_type}.
    2. Incorporate as much of the Known PII as possible. Do NOT make up new PII values, only use the ones provided.
    3. Strictly adhere to the Difficulty Instruction to vary the complexity of extracting this data.
    4. The output should ONLY contain the document text, no introduction, no conclusion, no markdown formatting if not appropriate for the document type.
    """
    
    config = types.GenerateContentConfig(
        safety_settings=[
            types.SafetySetting(category="HARM_CATEGORY_DANGEROUS_CONTENT", threshold="BLOCK_NONE"),
            types.SafetySetting(category="HARM_CATEGORY_HARASSMENT", threshold="BLOCK_NONE"),
            types.SafetySetting(category="HARM_CATEGORY_HATE_SPEECH", threshold="BLOCK_NONE"),
            types.SafetySetting(category="HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold="BLOCK_NONE"),
        ]
    )
    
    try:
        response = client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=config
        )
        return response.text
    except Exception as e:
        profile_id = profile_data.get('id', 'Unknown')
        print(f"Error generating document for profile {profile_id}: {e}")
        return None

def main():
    parser = argparse.ArgumentParser(description="Generate training data variants from existing synthetic profiles using Gemini API.")
    parser.add_argument("--profiles-dir", type=str, default="src/data/synthetic", help="Directory containing existing sample_XX.json profiles.")
    parser.add_argument("--outdir", type=str, default="data/training_docs", help="Output directory for generated documents.")
    args = parser.parse_args()
    
    base_dir = Path(__file__).parent.parent
    
    profiles_dir = Path(args.profiles_dir)
    if not profiles_dir.is_absolute():
        profiles_dir = base_dir / profiles_dir
        
    outdir = Path(args.outdir)
    if not outdir.is_absolute():
        outdir = base_dir / outdir
        
    outdir.mkdir(parents=True, exist_ok=True)
    
    if not profiles_dir.exists():
        print(f"Error: Profiles directory not found at {profiles_dir}")
        return

    # Load existing sample files
    profile_files = list(profiles_dir.glob("*.json"))
    if not profile_files:
        print(f"No .json files found in {profiles_dir}. Did you run generate_data.py first?")
        return
        
    print(f"Found {len(profile_files)} profile files. Generating 4 document variants per profile...")
    
    # Pre-create subdirectories for types and difficulties
    for doc_type in DOCUMENT_TYPES:
        safe_type = doc_type.replace('/', '_').replace(' ', '_').replace("'", "")
        for diff in DIFFICULTIES:
            (outdir / safe_type / diff).mkdir(parents=True, exist_ok=True)
            
    doc_count = 0
    total_docs = len(profile_files) * 4
    
    for i, p_file in enumerate(profile_files):
        print(f"[{i+1}/{len(profile_files)}] Processing file: {p_file.name}...")
        
        try:
            with open(p_file, 'r', encoding='utf-8') as f:
                profile_data = json.load(f)
        except Exception as e:
            print(f"  Error reading {p_file.name}: {e}")
            continue
            
        profile_id = profile_data.get("id", p_file.stem)
        
        for doc_type in DOCUMENT_TYPES:
            difficulty = random.choice(DIFFICULTIES)
            
            doc_text = generate_document(profile_data, doc_type, difficulty)
            if doc_text:
                safe_type = doc_type.replace('/', '_').replace(' ', '_').replace("'", "")
                filename = f"{profile_id}_{safe_type}_{difficulty}.txt"
                filepath = outdir / safe_type / difficulty / filename
                
                with open(filepath, 'w', encoding='utf-8') as f:
                    f.write(doc_text)
                
                doc_count += 1
                print(f"  -> Generated {safe_type} ({difficulty})")
            
            time.sleep(4) # Rate limit logic
            
    print(f"Finished generating {doc_count}/{total_docs} documents.")

if __name__ == "__main__":
    main()
