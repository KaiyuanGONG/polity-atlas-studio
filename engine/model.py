"""Read the editorial corpus into a portable, ID-addressed snapshot. Standard library only."""
import json
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
ONTO = ROOT / "ontology"


def unique_pairs(items):
    result = {}
    for key, value in items:
        if key in result:
            raise ValueError(f"duplicate JSON key {key}")
        result[key] = value
    return result


def read(path):
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_pairs)


def documents():
    edition = read(DATA / "edition.json")
    docs = [read(DATA / f"{key}.json") for key in edition["countries"]]
    docs.append(read(DATA / "perspectives.json"))
    return edition, docs


def put(mapping, key, value):
    if key in mapping:
        raise ValueError(f"duplicate id {key}")
    mapping[key] = value


def compile_atlas(inputs=None):
    edition, docs = documents() if inputs is None else inputs
    entities, sources, claims = {}, {}, {}
    actions = read(ONTO / "actions.json")
    rules = read(ONTO / "constraints.json")
    groups = {}
    for work, ids in edition["workGroups"].items():
        for sid in ids:
            put(groups, sid, work)
    for cc, (zh, en, local, lang, m49) in edition["countries"].items():
        entities[cc + ".state"] = dict(country=cc, type="State", zh=zh, en=en,
                                        original=local, language=lang, m49=m49)
    for doc in docs:
        cc = doc["country"]
        prefix = cc + "."
        for key, (kind, zh, en, local) in doc["entities"].items():
            put(entities, prefix + key, dict(country=cc, type=kind, zh=zh, en=en, original=local))
        for key, source in doc["sources"].items():
            sid = prefix + key
            put(sources, sid, dict(source, country=cc,
                                   work=groups.get(sid, sid), translationOf=edition["translations"].get(sid),
                                   reuse="link-only"))
        for raw in doc["claims"]:
            c = dict(raw)
            cid = c.pop("id")
            c.update(subject=prefix + c.pop("s"), object=prefix + c.pop("o"),
                     action=c.pop("v"), country=cc)
            c["evidence"] = [dict(source=prefix + k, locator=loc) for k, loc in c.pop("refs")]
            c["requiredCitations"] = len(c["evidence"])
            c.setdefault("layer", "law")
            c.setdefault("from", None)
            c.setdefault("to", None)
            c.setdefault("after", [])
            c["join"] = edition["joins"].get(cid, "single" if c["after"] else None)
            c["parameters"] = rules["parameters"].get(cid, {})
            c["timePrecision"] = edition["precision"].get(cid, "day" if c["from"] else "unknown")
            c["teachingReady"] = False
            put(claims, cid, c)
    return dict(edition=edition, actions=actions, constraints=rules, entities=entities,
                comparison=read(DATA / "comparison.json"),
                sources=sources, claims=claims, procedures=read(DATA / "procedures.json"))


def evidence_status(a, c):
    if not c or not c.get("evidence") or len(c["evidence"]) != c["requiredCitations"]:
        return "missing"
    grades = set()
    for ref in c["evidence"]:
        src = a["sources"].get(ref["source"])
        if not src or not ref.get("locator", "").strip() or not src.get("url"):
            return "missing"
        grades.add(src["grade"])
    if grades == {"D"} or (c["layer"] == "law" and "A" not in grades):
        return "provisional"
    return "linked"


def temporal(c, at):
    """Validity of a documented text/event, never a guess about undated practice."""
    if not at:
        return "unfiltered"
    if date.fromisoformat(at).isoformat() != at:
        raise ValueError("use YYYY-MM-DD")
    if at > c["observedOn"]:
        return "unknown"
    if (c["from"] and at < c["from"]) or (c["to"] and at >= c["to"]):
        return "outside"
    return "within" if c["from"] else "unknown"


def trace(a, cid, at=None):
    claim = a["claims"].get(cid)
    ev = evidence_status(a, claim)
    if ev == "missing":
        return {"id": cid, "status": "unknown", "reason": "missingEvidence"}
    timing = temporal(claim, at)
    state = "supported"
    if timing == "outside":
        state = "outside"
    elif timing == "unknown" or claim["mode"] == "unknown":
        state = "unknown"
    elif claim.get("conflictsWith"):
        state = "conflict"
    elif ev == "provisional":
        state = "provisional"
    elif claim["mode"] == "bar":
        state = "barred"
    return dict(id=cid, status=state, time=timing, evidenceStatus=ev, claim=claim,
                subject=a["entities"][claim["subject"]], object=a["entities"][claim["object"]],
                action=a["actions"][claim["action"]],
                citations=[dict(r, **a["sources"][r["source"]]) for r in claim["evidence"]])


def find(a, at=None, **filters):
    result = {"matches": [], "uncertain": []}
    for cid, c in a["claims"].items():
        if not all(c.get(k) == v for k, v in filters.items() if v is not None):
            continue
        row = trace(a, cid, at)
        if row["status"] == "outside":
            continue
        field = "uncertain" if row["status"] in ("unknown", "provisional", "conflict") else "matches"
        result[field].append(row)
    result["status"] = "results" if result["matches"] else "unknown"
    return result


def flatten(route):
    return [cid for step in route["sequence"]
            for cid in ([step] if isinstance(step, str) else next(iter(step.values())))]


def resolve(a, procedure, route=None, given=None):
    """Resolve a declared branch. No default branch when evidence or inputs are missing."""
    p = a["procedures"][procedure]
    if given is not None:
        matches = [k for k, r in p["routes"].items() if r.get("given") == given]
        if len(matches) != 1:
            return dict(status="unknown", reason="unmappedConditions", given=given)
        route = matches[0]
    if not route:
        return dict(procedure=procedure, question=p["question"], routes=p["routes"])
    r = p["routes"][route]
    steps = flatten(r)
    refs = {cid: trace(a, cid) for cid in steps + r["context"]}
    status = r["status"]
    if any(x.get("reason") == "missingEvidence" for x in refs.values()):
        return dict(status="unknown", reason="missingEvidence",
                    missing=[i for i, t in refs.items() if t.get("reason")])
    for state in ("unknown", "provisional", "conflict"):
        if any(refs[i]["status"] == state for i in steps):
            status = state
    return dict(procedure=procedure, question=p["question"], route=route,
                **{**r, "status": status}, records=refs)


def series_at(a, key, at):
    rows = [trace(a, i, at) for i in a["edition"]["series"][key]]
    hits = [r for r in rows if r.get("time") == "within"]
    if len(hits) > 1:
        return dict(status="conflict", candidates=hits)
    if len(hits) != 1 or any(r["status"] == "unknown" for r in rows):
        return dict(status="unknown", reason="unresolvedVersion")
    return hits[0]


def minimum(a, threshold, base):
    if type(base) is not int or base < 1:
        raise ValueError("positive integer denominator required")
    op = a["constraints"]["thresholds"][threshold]["test"]
    # Highest-tally and negative conditions cannot be reduced to a minimum.
    return {"overHalf": base // 2 + 1, "atLeastTwoThirds": (2 * base + 2) // 3,
            "atLeastQuarter": (base + 3) // 4, "atLeastThreeFifths": (3 * base + 4) // 5}.get(op)


def comparison(a):
    results = []
    for row in a["comparison"]["rows"]:
        evidence = {i: trace(a, i) for i in row["basis"]}
        if any(t["status"] in ("unknown", "conflict", "provisional") for t in evidence.values()):
            results.append(dict(country=row["country"], choice="unknown"))
        else:
            results.append(dict(row, records=evidence))
    return dict(question=a["comparison"]["question"], rows=results)


def final_ballot(a, members, winner_votes, defence, tied=False):
    """The caller supplies the unique leading candidate's tally, not a fictional election."""
    if type(members) is not int or type(winner_votes) is not int or not 1 <= winner_votes <= members:
        raise ValueError("leading tally must be between 1 and statutory membership")
    if tied:
        if winner_votes * 2 > members:
            raise ValueError("tie incompatible with this tally")
        return dict(status="unknown", reason="tieNotModelled")
    if defence == "yes":
        return dict(status="unknown", reason="specialProcedure",
                    restriction=resolve(a, "DE.entry", "defence"))
    if defence != "no":
        return dict(status="unknown", reason="defenceStatusRequired")
    need = minimum(a, "majorityOfMembers", members)
    answer = resolve(a, "DE.entry", given={"stage": "final", "defence": "no",
                                          "result": "majority" if winner_votes >= need else "plurality"})
    if answer.get("records"):
        answer.update(statutoryMembership=members, winnerVotes=winner_votes, majority=need)
    return answer

