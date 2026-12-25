"""Lossless citation paths, qualified claims and ordered route steps. No network imports."""
import json
from rdflib import Graph, Namespace, Literal, URIRef
from rdflib.namespace import RDF, RDFS, SKOS, PROV, XSD
from .model import ONTO

P = Namespace("urn:polity-atlas:vocab:")
D = Namespace("urn:polity-atlas:data:")


def graph(a):
    g = Graph()
    ed = a["edition"]
    edition = D["edition." + ed["version"]]

    def edge(node, predicate, end):
        g.add((node, predicate, end))

    def attr(node, key, value):
        if value is not None:
            if isinstance(value, (dict, list)):
                value = Literal(json.dumps(value, ensure_ascii=False, sort_keys=True), datatype=RDF.JSON)
            edge(node, P[key], value if isinstance(value, Literal) else Literal(value))

    def date_attr(node, key, value):
        if value:
            edge(node, P[key], Literal(value, datatype=XSD.date))

    def pair(node, pred, texts):
        for lang, text in zip(("zh", "en"), texts):
            edge(node, pred, Literal(text, lang=lang))

    def scoped(node, cc):
        edge(node, P.jurisdiction, D["entity." + cc + ".state"])

    edge(edition, RDF.type, P.Edition)
    date_attr(edition, "observedOn", ed["observedOn"])
    attr(edition, "version", ed["version"])
    for key, e in a["entities"].items():
        node = D["entity." + key]
        edge(node, RDF.type, P.Entity)
        edge(node, RDF.type, P[e["type"]])
        scoped(node, e["country"])
        pair(node, RDFS.label, (e["zh"], e["en"]))
        attr(node, "original", e["original"])
        attr(node, "m49", e.get("m49"))
    for name, act in a["actions"].items():
        node = D["action." + name]
        edge(node, RDF.type, P.Action)
        pair(node, SKOS.prefLabel, (act["zh"], act["en"]))
        broader = D["action." + act["broader"]]
        edge(node, SKOS.broader, broader)
        edge(broader, RDF.type, SKOS.Concept)
        for key in ("subjects", "objects"):
            for kind in act[key]:
                edge(node, P[key], P[kind])
    for key, rule in a["constraints"]["thresholds"].items():
        node = D["threshold." + key]
        edge(node, RDF.type, P.Threshold)
        attr(node, "test", rule["test"])
        pair(node, P.denominator, rule["base"])
    for sid, s in a["sources"].items():
        node = D["source." + sid]
        edge(node, RDF.type, P.SourceVersion)
        edge(node, P.work, D["work." + s["work"]])
        if s["translationOf"]:
            edge(node, P.translationOf, D["source." + s["translationOf"]])
        edge(node, P.url, URIRef(s["url"]))
        edge(node, RDFS.label, Literal(s["title"]))
        for key in ("lang", "version", "grade", "reuse"):
            attr(node, key, s[key])
        date_attr(node, "accessed", s["accessed"])
    for cid, c in a["claims"].items():
        node = D["claim." + cid]
        edge(node, RDF.type, P.Claim)
        edge(node, RDF.type, P[c["layer"].title() + "Claim"])
        scoped(node, c["country"])
        edge(edition, PROV.hadMember, node)
        pair(node, P.summary, (c["zh"], c["en"]))
        if "when" in c:
            pair(node, P.condition, c["when"])
        for role in ("subject", "object"):
            edge(node, P[role], D["entity." + c[role]])
        edge(node, P.action, D["action." + c["action"]])
        if "threshold" in c:
            edge(node, P.threshold, D["threshold." + c["threshold"]])
        for key in ("layer","path","mode","scheme","positionGroup","days","years","branch",
                    "join","review","revision","teachingReady","timePrecision","requiredCitations"):
            attr(node, key, c.get(key))
        for key, value in c["parameters"].items():
            attr(node, key, value)
        for k, pred in (("from","validFrom"),("to","validTo"),("observedOn","observedOn")):
            date_attr(node, pred, c[k])
        for rel in ("after", "conflictsWith"):
            for other in c.get(rel, []):
                edge(node, P[rel], D["claim." + other])
        for index, ref in enumerate(c["evidence"], 1):
            cite = D[f"citation.{cid}.{index}"]
            source = D["source." + ref["source"]]
            edge(node, P.cites, cite)
            edge(node, PROV.wasDerivedFrom, source)
            edge(cite, RDF.type, P.Citation)
            edge(cite, P.source, source)
            attr(cite, "locator", ref["locator"])
    for pid, proc in a["procedures"].items():
        node = D["procedure." + pid]
        edge(node, RDF.type, P.Procedure)
        edge(node, RDF.type, P.Entity)
        scoped(node, proc["country"])
        pair(node, RDFS.label, proc["question"])
        for key, r in proc["routes"].items():
            rid = D["route." + pid + "." + key]
            edge(node, P.hasRoute, rid)
            edge(rid, RDF.type, P.Route)
            pair(rid, RDFS.label, r["label"])
            attr(rid, "status", r["status"])
            attr(rid, "given", r.get("given"))
            for context in r["context"]:
                edge(rid, P.context, D["claim." + context])
            for i, stage in enumerate(r["sequence"], 1):
                step = D[f"step.{pid}.{key}.{i}"]
                edge(rid, P.step, step)
                edge(step, RDF.type, P.Step)
                attr(step, "position", i)
                op, ids = ("single", [stage]) if isinstance(stage, str) else next(iter(stage.items()))
                attr(step, "operator", op)
                for cid in ids:
                    edge(step, P.member, D["claim." + cid])
    return g


def validate_graph(g):
    from pyshacl import validate
    ok, _, report = validate(g, shacl_graph=Graph().parse(ONTO / "shapes.ttl"),
                             ont_graph=Graph().parse(ONTO / "atlas.ttl"),
                             inference="none", do_owl_imports=False, inplace=False)
    if not ok:
        raise ValueError(report)


def nt(g):
    return "".join(line + "\n" for line in sorted(g.serialize(format="nt").splitlines()) if line)

