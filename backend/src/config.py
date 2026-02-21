"""
Configuration file defining the compliance categories for the Scrambler and Descrambler agents.
Includes both HIPAA (18 Safe Harbor) and GDPR (PII) data categories.
"""

HIPAA_SAFE_HARBOR_CATEGORIES = [
    "Names",
    "Geographic data (below state level)",
    "Dates (all elements directly related to an individual, including birth date, admission date, discharge date, date of death, and all ages over 89)",
    "Telephone numbers",
    "Fax numbers",
    "Email addresses",
    "Social Security numbers",
    "Medical record numbers",
    "Health plan beneficiary numbers",
    "Account numbers",
    "Certificate/license numbers",
    "Vehicle identifiers and serial numbers, including license plate numbers",
    "Device identifiers and serial numbers",
    "Web Universal Resource Locators (URLs)",
    "Internet Protocol (IP) address numbers",
    "Biometric identifiers, including finger and voice prints",
    "Full face photographic images and any comparable images",
    "Any other unique identifying number, characteristic, or code"
]

GDPR_PII_CATEGORIES = [
    "Basic Identity (Name, Age, Address, Email, Phone Number)",
    "Government Identifiers (National Insurance number, Passport number, Driver's License)",
    "Online Identifiers (IP address, Cookie identifiers, RFID tags, MAC address)",
    "Special Category Data - Health (Physical/mental health data, biometric data, genetic data)",
    "Special Category Data - Demographics (Race, ethnic origin, political opinions, religious beliefs)",
    "Financial Information (Bank details, credit card numbers, transaction history)",
    "Employment Data (Job title, salary, performance reviews, employee ID)"
]

# Combined list for agents to reference depending on the compliance flag
ALL_SENSITIVE_CATEGORIES = {
    "HIPAA": HIPAA_SAFE_HARBOR_CATEGORIES,
    "GDPR": GDPR_PII_CATEGORIES
}
