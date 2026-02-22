"""
Configuration file defining the compliance categories for the Scrambler and Descrambler agents.
Includes both HIPAA (18 Safe Harbor) and GDPR (PII) data categories.
"""

HIPAA_SAFE_HARBOR_CATEGORIES = [
    "Names",
    "Geographic data (below state)",
    "Dates (birth, admission, discharge, death; ages >89)",
    "Phone numbers",
    "Fax numbers",
    "Email addresses",
    "SSNs",
    "Medical record numbers",
    "Health plan beneficiary numbers",
    "Account numbers",
    "Certificate/license numbers",
    "Vehicle/device identifiers",
    "URLs",
    "IP addresses",
    "Biometric identifiers",
    "Photographic images",
    "Any other unique identifier or code",
]

GDPR_PII_CATEGORIES = [
    "Identity (name, age, address, email, phone)",
    "Government IDs (passport, driver's license, NI number)",
    "Online identifiers (IP, cookies, MAC)",
    "Health data (physical/mental, biometric, genetic)",
    "Demographics (race, religion, political opinions)",
    "Financial (bank details, cards, transactions)",
    "Employment (title, salary, employee ID)",
]

# Combined list for agents to reference depending on the compliance flag
ALL_SENSITIVE_CATEGORIES = {
    "HIPAA": HIPAA_SAFE_HARBOR_CATEGORIES,
    "GDPR": GDPR_PII_CATEGORIES
}
