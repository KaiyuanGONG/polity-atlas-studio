"""Closed-world checks on the delivery format. These cannot certify legal accuracy."""
from datetime import date
from graphlib import TopologicalSorter
from urllib.parse import urlparse
from . import facts
from .model import ONTO, documents, read, compile_atlas, evidence_status, flatten

# 这两个官方网站只开了 http，网址照实写
HTTP_ONLY = {"ips.pravo.gov.ru", "www.sgg.gov.ma"}


def need(ok, message):
    if not ok:
        raise ValueError(message)


def verify_inputs():
    from jsonschema import Draft202012Validator, FormatChecker
    raw = documents()
    schema = read(ONTO / "source.schema.json")
    Draft202012Validator.check_schema(schema)
    validator = Draft202012Validator(schema, format_checker=FormatChecker())
    for doc in raw[1]:
        validator.validate(doc)
    a = compile_atlas(raw)
    check(a)
    log, _ = facts.verify()
    need(not log.errors, "facts: " + "; ".join(log.errors[:20]))
    return a


def check(a):
    edition, claims, entities = a["edition"], a["claims"], a["entities"]
    ccodes = set(edition["countries"])
    need({c["country"] for c in claims.values()} == ccodes, "country registry mismatch")
    day = date.fromisoformat(edition["observedOn"])
    for sids in edition["workGroups"].values():
        need(set(sids) <= a["sources"].keys(), "missing source in a work group")
    for translation, original in edition["translations"].items():
        t, o = a["sources"][translation], a["sources"][original]
        need(t["work"] == o["work"] and t["lang"] != o["lang"] and t["grade"] != "A",
             translation + " invalid translation")
    for sid, source in a["sources"].items():
        url = urlparse(source["url"])
        need((url.scheme == "https" or url.scheme == "http" and url.netloc in HTTP_ONLY) and url.netloc and not url.username,
             sid + " source URL")
        need(source["grade"] in edition["grading"] and source["version"].strip(), sid + " provenance")
        need(date.fromisoformat(source["accessed"]) <= day, sid + " future observation")
    rules = a["constraints"]
    need(rules["parameters"].keys() <= claims.keys(), "orphan parameters")
    need(edition["joins"].keys() == {i for i, c in claims.items() if len(c["after"]) > 1}, "join rules")
    for key, action in a["actions"].items():
        need(action["zh"] and action["en"] and action["broader"], key + " action definition")
    tuple(TopologicalSorter({k: [v["broader"]] for k, v in a["actions"].items()}).static_order())
    for key, c in claims.items():
        cc = c["country"]
        need(key.startswith(cc + "-"), key + " namespace")
        need(c["action"] in a["actions"], key + " action")
        for role in ["subject", "object"]:
            eid = c[role]
            need(eid in entities and entities[eid]["country"] == cc, key + " " + role)
            need(entities[eid]["type"] in a["actions"][c["action"]][role+"s"], key + " role type")
        need(c["mode"] in edition["modes"] and c["layer"] in edition["layers"], key + " modality")
        need(evidence_status(a, c) != "missing", key + " missing evidence")
        need(all(a["sources"][e["source"]]["country"] == cc for e in c["evidence"]), key + " citation")
        need(not c["teachingReady"], key + " unaudited release")
        need(date.fromisoformat(c["observedOn"]) <= day, key + " review after snapshot")
        need(c["revision"] in {rev["version"] for rev in edition["revisions"]}, key + " revision")
        if c.get("threshold"):
            need(c["threshold"] in rules["thresholds"], key + " threshold")
        if c["layer"] == "event":
            need(c["from"] and c["to"] and c["mode"] == "fact", key + " bounded event")
        if c["layer"] == "classification":
            need(c.get("scheme") and c.get("positionGroup") and c["action"] == "classifiedAs", key + " framework")
        if c["action"] == "classifiedAs":
            need(c["layer"] == "classification", key + " not a legal rule")
        if c["from"]:
            need(date.fromisoformat(c["from"]) <= day, key + " starts after observation")
        if c["to"]:
            need(c["from"] and date.fromisoformat(c["from"]) < date.fromisoformat(c["to"]), key + " interval")
        if len(c["after"]) > 1:
            need(c["join"] in {"any", "all"}, key + " multiple predecessors")
        for dep in c["after"]:
            need(dep in claims and claims[dep]["country"] == cc, key + " predecessor")
            need(c["layer"] == claims[dep]["layer"], key + " cross-layer predecessor")
        for other in c.get("conflictsWith", []):
            need(other != key and other in claims and key in claims[other].get("conflictsWith", []),
                 key + " conflict must be symmetric")
    tuple(TopologicalSorter({k: c["after"] for k, c in claims.items()}).static_order())
    for series, ids in edition["series"].items():
        rows = [claims[i] for i in ids]
        need(all(c["country"] == series.split(".")[0] and c["layer"] == "law" and c["from"]
                 and c["object"] == rows[0]["object"] for c in rows), series + " invalid series")
        for before, after in zip(rows, rows[1:]):
            need(before["to"] == after["from"], series + " gap or overlap")
    checks = {(x["path"], x["route"]): x for x in rules["closedChoices"]}
    seen = set()
    for pid, proc in a["procedures"].items():
        conditions = set()
        need(proc["country"] == pid.split(".")[0] and proc["routes"], pid)
        need(len(proc["question"]) == 2 and all(proc["question"]), pid + " question")
        for route, r in proc["routes"].items():
            key = pid + "/" + route
            need(len(r["label"]) == 2 and all(r["label"]), key + " label")
            need(r["status"] in {"supported","qualified","unknown","barred","notApplicable",
                                  "choice","plural","conflict"}, key + " status")
            if "given" in r:
                combo = tuple(sorted(r["given"].items()))
                need(combo and combo not in conditions, key + " duplicated condition")
                conditions.add(combo)
            for step in r["sequence"]:
                if isinstance(step, str):
                    continue
                need(isinstance(step, dict) and list(step) in (["oneOf"], ["allOf"])
                     and len(next(iter(step.values()))) > 1, key + " invalid group")
                if "oneOf" in step:
                    spec = checks[(pid, route)]
                    need(spec["options"] == step["oneOf"] and spec["min"] == spec["max"] == 1
                         and all(claims[i]["mode"] == "option" for i in step["oneOf"])
                         and r["status"] == "choice", key + " invalid alternatives")
                    seen.add((pid, route))
            ids = flatten(r)
            need((not ids) == (r["status"] == "notApplicable"), key + " empty sequence")
            need(len(ids) == len(set(ids)) and not set(ids).intersection(r["context"]), key + " duplicate")
            for cid in ids + r["context"]:
                need(cid in claims and claims[cid]["country"] == proc["country"], key + " foreign step " + cid)
            for i, cid in enumerate(ids):
                need(not set(claims[cid]["after"]).intersection(ids[i:]), key + " reversed sequence")
            if r["status"] == "barred":
                need(any(claims[i]["mode"] == "bar" for i in ids), key + " ungrounded prohibition")
            if r["status"] == "plural":
                need(len({claims[i]["scheme"] for i in ids}) >= 2, key + " missing framework")
            for pair in rules["exclusions"]:
                need(set(pair) <= claims.keys() and not set(pair) <= set(ids), key + " incompatible rules")
    need(seen == set(checks), "unbound closed choice")
    for row in a["comparison"]["rows"]:
        pid, route = row["procedure"], row["route"]
        sequence = flatten(a["procedures"][pid]["routes"][route])
        need(row["selection"] + [row["appointment"]] == sequence, pid + " comparison path")
        need(set(sequence) <= set(row["basis"]) <= claims.keys(), pid + " comparison references")
        need(all(claims[i]["country"] == row["country"] for i in row["basis"]), pid + " scope")
        need(claims[row["appointment"]]["action"] in ("appoints", "formallyAppoints"),
             pid + " invalid appointment")

