import requests

data = {
    "text": "Acme Corp is a company. John Doe is the CEO. They made $1M on Jan 1st 2024.",
    "mode": "executive",
    "doc_name": "test.txt",
    "audience": "C-suite"
}

try:
    res = requests.post("http://localhost:8000/ai/summarize/text", json=data)
    print("STATUS:", res.status_code)
    resp_json = res.json()
    entities = resp_json.get("key_entities", {})
    print("key_entities:", {
        "people": entities.get("people", []),
        "dates": entities.get("dates", []),
        "amounts": entities.get("amounts", []),
        "organizations": entities.get("organizations", [])
    })
    print("sentiment:", resp_json.get("sentiment"))
    print("confidence:", resp_json.get("confidence_score"))
except Exception as e:
    print("ERROR:", e)
