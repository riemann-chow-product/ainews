"""Sample published text rates from historical Models.dev archives (Python 3.11+)."""
import io
import json
import math
import re
import subprocess
import sys
import tarfile
import tomllib
from datetime import date
from pathlib import Path

source = "anomalyco/models.dev"
models = json.loads(Path("data/leaderboard.json").read_text())["models"]
targets = {"providers/{provider}/models/{modelId}.toml".format(**m): m["provider"] + "/" + m["modelId"]
           for m in models if m["provider"] and m["modelId"]}


def read(url):
    return subprocess.check_output(["curl", "-fsSL", "--retry", "2", "--max-time", "75",
                                    "--max-filesize", "50000000", url])


def observe(day):
    date.fromisoformat(day)
    url = f"https://api.github.com/repos/{source}/commits?until={day}T23%3A59%3A59Z&per_page=1"
    commit = json.loads(read(url))[0]
    sha = commit["sha"]
    if not re.fullmatch("[a-f0-9]{40}", sha):
        raise ValueError("Missing commit")
    data = read(f"https://codeload.github.com/{source}/tar.gz/{sha}")
    rates = {}
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
        for item in archive:
            ref = targets.get(item.name.partition("/")[2])
            if not ref or not item.isfile() or item.size > 150000:
                continue
            model = tomllib.loads(archive.extractfile(item).read().decode("utf-8"))
            cost = model.get("cost", {})
            text = cost.get("text", cost)
            rates_for_model = [text.get(k) for k in ("input", "output")]
            pair = [v.get("price") if isinstance(v, dict) else v for v in rates_for_model]
            if all(type(v) in (float, int) and math.isfinite(v) and v >= 0 for v in pair):
                rates[ref] = pair
    if not rates:
        raise ValueError("No verified input and output rates on " + day)
    return dict(day=commit["commit"]["committer"]["date"][:10], sha=sha, rates=rates)


if __name__ == "__main__":
    for sample_date in sys.argv[1:]:
        print(json.dumps(observe(sample_date), sort_keys=True, separators=(",", ":")), flush=True)
