import os
import google.generativeai as genai

google_api_key = "AIzaSyCpWJVBpffI5-3YtHsiYqi7tuzYETP5_ng"
genai.configure(api_key=google_api_key)

print("Listing available models:")
for m in genai.list_models():
    if 'generateContent' in m.supported_generation_methods:
        print(f"Model: {m.name}")
