import json
import os

import requests

RAPIDAPI_KEY = os.environ["RAPIDAPI_KEY"]

url = "https://jsearch.p.rapidapi.com/search-v2"
headers = {
    "x-rapidapi-key": RAPIDAPI_KEY,
    "x-rapidapi-host": "jsearch.p.rapidapi.com",
}
params = {
    "query": "software developer",
    "num_pages": "1",
    "country": "us",
    "date_posted": "all",
}

response = requests.get(url, headers=headers, params=params, timeout=30)
response.raise_for_status()
raw = response.json()

print("Top-level keys in response:")
print(list(raw.keys()))

jobs = raw.get("data", {}).get("jobs", [])
print(f"\nGot {len(jobs)} job results.\n")

if jobs:
    first = jobs[0]
    print("Field names in this one job result:")
    print(list(first.keys()))
    desc = first.get("job_description", "")
    print(f"\njob_description length: {len(desc)} characters")
    print("\nFirst 1000 characters of job_description:")
    print(desc[:1000])
else:
    print("No jobs found under data.jobs - full raw response below:")
    print(json.dumps(raw, indent=2)[:3000])