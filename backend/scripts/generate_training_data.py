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

# Using gemini-1.5-pro for high performance and compatibility
client = genai.Client(api_key=api_key)
model_name = "gemini-1.5-pro"

DIFFICULTIES = ["Easy", "Medium", "Hard", "Extreme"]
DOCUMENT_TYPES = [
    "Doctor's Note",
    "Research Study",
    "Clinical Trial Plan/Report",
    "Transfer of Confidential Info"
]

def generate_profiles(num_profiles=50):
    print(f"Generating {num_profiles} synthetic profiles using Gemini...")
    
    prompt = f"""
    Generate {num_profiles} strictly distinct synthetic patient/person profiles.
    For each profile, include exactly these fields:
    - "ID" (e.g., "P001", "P002", ...)
    - "Full Name"
    - "Date of Birth"
    - "Social Security Number" (or equivalent National ID)
    - "Medical Record Number" (MRN)
    - "Phone Number"
    - "Email Address"
    - "Physical Address"
    - "Primary Diagnosis"
    - "Secondary Condition"
    - "Current Medications"
    
    Return the output STRICTLY as a JSON array of objects.
    Ensure the data is realistic but entirely fictional and clearly synthetic (e.g. 555 numbers, fake streets).
    """
    
    # Configure safety to allow synthetic PII generation
    config = types.GenerateContentConfig(
        response_mime_type="application/json",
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
        profiles = json.loads(response.text)
        return profiles
    except Exception as e:
        print(f"Error generating profiles: {e}")
        return []

def generate_document(profile, doc_type, difficulty):
    difficulty_instructions = {
        "Easy": "Use standard, clear templates. Present the PII explicitly and plainly. Simple grammar and structure.",
        "Medium": "Spread out the PII throughout the document. Use somewhat informal language or slight variations in formatting.",
        "Hard": "Include typos, medical jargon, and deeply embedded PII. Use complex sentences and poor formatting (e.g., running sentences, missing punctuation).",
        "Extreme": "Provide heavily nested context, conflicting information, obscuring formatting (like erratic newlines, abbreviations), and bury the PII. Make it as challenging as possible for an AI to reliably extract the sensitive information."
    }
    
    prompt = f"""
    You are generating synthetic test data for a PII redaction system.
    Create a highly realistic '{doc_type}' document for the following individual.
    
    Profile Details:
    {json.dumps(profile, indent=2)}
    
    Difficulty Level: {difficulty}
    Difficulty Instruction: {difficulty_instructions[difficulty]}
    
    INSTRUCTIONS:
    1. Write the content of the {doc_type}.
    2. Incorporate as much of the profile's sensitive data as possible (Name, DOB, SSN, MRN, Address, Phone, Email, Conditions, Medications).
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
        profile_id = profile.get('ID', profile.get('id', 'Unknown'))
        print(f"Error generating document for profile {profile_id}: {e}")
        return None

def main():
    parser = argparse.ArgumentParser(description="Generate training data using Gemini API.")
    parser.add_argument("--profiles", type=str, help="Path to existing JSON file containing profiles.")
    parser.add_argument("--outdir", type=str, default="data/training_docs", help="Output directory for generated documents (relative to backend dir or absolute).")
    args = parser.parse_args()
    
    # Resolve outdir relative to backend/
    base_dir = Path(__file__).parent.parent
    outdir = Path(args.outdir)
    if not outdir.is_absolute():
        outdir = base_dir / outdir
        
    outdir.mkdir(parents=True, exist_ok=True)
    
    profiles = []
    if args.profiles and os.path.exists(args.profiles):
        print(f"Loading profiles from {args.profiles}...")
        try:
            with open(args.profiles, 'r') as f:
                content = json.load(f)
                # handle if the file is just a single object or an array
                if isinstance(content, list):
                    profiles = content
                else:
                    profiles = [content]
        except Exception as e:
            print(f"Error loading profiles from JSON: {e}")
            return
    else:
        profiles = generate_profiles(50)
        if profiles:
            # Save generated profiles
            profiles_file = outdir / "generated_profiles.json"
            with open(profiles_file, 'w') as f:
                json.dump(profiles, f, indent=2)
            print(f"Saved generated profiles to {profiles_file}")
    
    if not profiles:
        print("No profiles available. Exiting.")
        return
        
    total_docs = len(profiles) * 4
    print(f"Loaded {len(profiles)} profiles. Generating 4 documents per profile ({total_docs} total)...")
    
    # Pre-create subdirectories for types and difficulties
    for doc_type in DOCUMENT_TYPES:
        safe_type = doc_type.replace('/', '_').replace(' ', '_').replace("'", "")
        for diff in DIFFICULTIES:
            (outdir / safe_type / diff).mkdir(parents=True, exist_ok=True)
            
    doc_count = 0
    for i, profile in enumerate(profiles):
        profile_id = profile.get("ID", profile.get("id", f"P{i+1:03d}"))
        print(f"[{i+1}/{len(profiles)}] Processing profile: {profile_id}...")
        
        for j, doc_type in enumerate(DOCUMENT_TYPES):
            # assign a random difficulty to each of the 4 documents for variety
            difficulty = random.choice(DIFFICULTIES)
            
            doc_text = generate_document(profile, doc_type, difficulty)
            if doc_text:
                safe_type = doc_type.replace('/', '_').replace(' ', '_').replace("'", "")
                filename = f"{profile_id}_{safe_type}_{difficulty}.txt"
                filepath = outdir / safe_type / difficulty / filename
                
                with open(filepath, 'w', encoding='utf-8') as f:
                    f.write(doc_text)
                
                doc_count += 1
                print(f"  -> Generated {safe_type} ({difficulty})")
            
            # Rate limiting / Backoff
            # Adjust sleep time based on API limits (e.g. 15 RPM for free tier -> 4s)
            time.sleep(4)
            
    print(f"Finished generating {doc_count}/{total_docs} documents.")

if __name__ == "__main__":
    main()
