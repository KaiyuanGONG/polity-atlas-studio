"""Only verified snapshots go into exports/. This module does not publish anything."""
from collections import Counter
import hashlib
import json
from . import facts, paper
from .model import ROOT, compile_atlas, evidence_status
from .checks import verify_inputs

# Too big for the repository, written by atlas.py build. manifest.json keeps its hash, so it is still checked.
REBUILT = {"exports/atlas.nt"}


def counts(a):
    rows = a["claims"].values()
    return dict(countries=len(a["edition"]["countries"]), claims=len(rows), sources=len(a["sources"]),
                entities=len(a["entities"]), actions=len(a["actions"]), procedures=len(a["procedures"]),
                routes=sum(len(p["routes"]) for p in a["procedures"].values()),
                layers=dict(Counter(c["layer"] for c in rows)),
                byCountry=dict(Counter(c["country"] for c in rows)),
                knownStart=sum(bool(c["from"]) for c in rows),
                unknownStart=sum(not c["from"] for c in rows),
                provisional=[k for k,c in a["claims"].items() if evidence_status(a,c) == "provisional"],
                teachingReady=sum(c["teachingReady"] for c in rows))


def as_json(obj):
    return (json.dumps(obj, indent=2, sort_keys=True, ensure_ascii=False) + "\n").encode()


def query(g, name):
    if name not in ("choice", "terms", "appointment", "perspectives"):
        raise ValueError("unregistered query")
    text = (ROOT / "queries" / (name + ".rq")).read_text(encoding="utf-8")
    return [{str(k): str(v) for k,v in row.asdict().items()} for row in g.query(text)]


def artifacts():
    from .rdf import graph, nt, validate_graph
    a = verify_inputs()
    g = graph(a)
    validate_graph(g)
    samples = {key: query(g, key) for key in ("choice", "terms", "appointment", "perspectives")}
    expected = {"choice": 2, "terms": 4, "appointment": 6, "perspectives": 2}
    for key, n in expected.items():
        if len(samples[key]) != n:
            raise ValueError(f"{key} expected {n}, got {samples[key]}")
    out = {"atlas.json": as_json(a), "atlas.nt": nt(g).encode(), "examples.json": as_json(samples),
           "derived.json": (json.dumps(facts.derived(), ensure_ascii=False, indent=1) + "\n").encode()}
    digest = {name: hashlib.sha256(raw).hexdigest() for name,raw in out.items()}
    manifest = dict(version=a["edition"]["version"], observedOn=a["edition"]["observedOn"],
                    status=a["edition"]["status"], counts=counts(a), triples=len(g), sha256=digest)
    out["manifest.json"] = as_json(manifest)
    return manifest, out


def release(write):
    copy = paper.check(compile_atlas())
    manifest, snapshot = artifacts()
    settle({"exports/" + name: raw for name, raw in snapshot.items()}, write)
    return dict(manifest, paperWithoutBasis=copy.notes["没有依据的句子"])


def settle(files, write):
    """Write the files, or check that the ones on disk are identical."""
    for name, raw in files.items():
        dest = ROOT / name
        if write:
            dest.parent.mkdir(exist_ok=True)
            dest.write_bytes(raw)
        elif name in REBUILT and not dest.exists():
            continue
        elif not dest.exists() or dest.read_bytes() != raw:
            raise ValueError(f"snapshot out of date: {name} (run atlas.py build)")
