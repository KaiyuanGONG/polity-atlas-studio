"""Local command line for Polity Atlas. Run with python -B -X utf8 atlas.py --help."""
import argparse
import json
import sys
from engine import derive, facts, model, paper
from engine.release import counts, query, release


def parser():
    p = argparse.ArgumentParser(description="Polity Atlas · local research queries")
    subs = p.add_subparsers(dest="command", required=True)
    for name in ("stats", "compare", "verify", "build", "test"):
        subs.add_parser(name)
    texts = subs.add_parser("paper", description="Check the paper-model copy against the country data, list open points")
    texts.add_argument("--seen", action="store_true", help="record that changed claims and articles have been reread")
    trace = subs.add_parser("trace")
    trace.add_argument("id")
    trace.add_argument("--at")
    table = subs.add_parser("facts", description="Check ontology/model.json and data/facts/, show what the rules derive")
    table.add_argument("country", nargs="*")
    table.add_argument("--at")
    series = subs.add_parser("series")
    series.add_argument("key")
    series.add_argument("date")
    route = subs.add_parser("route")
    route.add_argument("procedure")
    route.add_argument("route", nargs="?")
    route.add_argument("--given", nargs="+", metavar="key=value")
    ballot = subs.add_parser("ballot", description="German final ballot, leading tally known")
    ballot.add_argument("members", type=int)
    ballot.add_argument("votes", type=int)
    ballot.add_argument("--defence", choices=["yes","no","unknown"], default="unknown")
    ballot.add_argument("--tied", action="store_true")
    find = subs.add_parser("find")
    for flag in ["at","country","subject","object","action","layer","path","mode","branch"]:
        find.add_argument("--"+flag)
    sparql = subs.add_parser("sparql")
    sparql.add_argument("name", choices=["appointment","choice","terms","perspectives"])
    return p


def local_packages():
    sys.path.insert(0, str(model.ROOT / ".local" / "python"))


def execute(args):
    command = args.command
    if command in {"test", "build", "verify", "sparql"}:
        local_packages()
    if command == "test":
        import unittest
        suite = unittest.defaultTestLoader.discover(str(model.ROOT / "tests"))
        if not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful():
            raise SystemExit(1)
        return {"tests": "ok"}
    if command in ("build","verify"):
        return release(write=command == "build")
    if command == "sparql":
        from rdflib import Graph
        triples = model.ROOT / "exports" / "atlas.nt"
        if not triples.exists():
            raise ValueError("exports/atlas.nt is missing, run atlas.py build first")
        g = Graph().parse(triples, format="nt")
        return query(g, args.name)
    if command == "facts":
        log, rows = facts.verify(args.country, args.at)
        found, words = facts.derived(args.country, args.at), derive.load()
        for line in rows + [x for cc, xs in found["results"].items() for x in derive.show(cc, xs, words)] + ["提醒 " + w for w in log.warns]:
            print(line)
        if log.errors:
            raise ValueError("\n".join(log.errors))
        return {"countries": len(rows), "errors": 0, "asOf": found["asOf"]}
    a = model.compile_atlas()
    if command == "paper":
        changed = {"重新记下的依据": " ".join(paper.record(a))} if args.seen else {}
        return {**changed, **paper.report(paper.check(a))}
    if command == "stats":
        return counts(a)
    if command == "compare":
        return model.comparison(a)
    if command == "trace":
        return model.trace(a, args.id, args.at)
    if command == "series":
        return model.series_at(a, args.key, args.date)
    if command == "route":
        if args.given and args.route:
            raise ValueError("specify route name or --given, not both")
        given = dict(x.split("=", 1) for x in args.given) if args.given else None
        if given and len(given) != len(args.given):
            raise ValueError("duplicate condition")
        return model.resolve(a, args.procedure, args.route, given)
    if command == "ballot":
        return model.final_ballot(a, args.members, args.votes, args.defence, args.tied)
    if command == "find":
        return model.find(a, **{k:v for k,v in vars(args).items() if k != "command"})


if __name__ == "__main__":
    try:
        result = execute(parser().parse_args())
        print(json.dumps(result, indent=2, ensure_ascii=False))
    except ModuleNotFoundError as e:
        sys.exit(f"{e}. Install verification extras from requirements-verify.txt.")
    except (ValueError, KeyError) as e:
        sys.exit(f"Invalid atlas input or lookup: {e}")

