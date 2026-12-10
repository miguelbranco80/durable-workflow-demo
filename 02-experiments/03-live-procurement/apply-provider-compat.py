"""Local compatibility fix: protected API sentinels are not ChatGPT OAuth tokens."""
from pathlib import Path
p = Path(__file__).resolve().parents[2] / "node_modules/@earendil-works/pi-ai.published/dist/api/openai-responses.js"
old = '!apiKey.startsWith("sk-"));'
new = '!apiKey.startsWith("sk-") && !apiKey.startsWith("oc-sent-v2"));'
source = p.read_text()
if new in source:
    print("Provider sentinel compatibility already applied")
elif source.count(old) == 1:
    p.write_text(source.replace(old, new))
    print("Applied provider sentinel compatibility")
else:
    raise SystemExit("Provider changed; inspect authentication routing before patching")
