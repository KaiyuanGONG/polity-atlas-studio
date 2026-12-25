/* 自动拼的场景。位置固定，换的是每一处放什么零件；拉杆演的动作照剧本的步骤编号来，句子和动作用同一份数据。
   每一帧都只看步骤走了几成，来回拉都对得上。 */
import {
  type Kit, type Part, type Spot, type V2, type V3, COAT, D2R, FACE, I, Node, RX, RY, RZ, S, S3, T, at, ballot, blankBoard, board, box, card, circ, clamp, crowd, doc, easeBack, easeIn, easeInOut, envelope, figure, folder, inv, lerp, lerp3, lever, mul, nameplate, ngon, paint, pavilion, person, poster, prism,
  pusher, rod, screen, seen, smooth, stamp, tally, textPaint, thin, trees, turntable, R4,
} from "../kit";
import { type Built, type Grip, type Show } from "../play/types";
import { type Look } from "./look";
import { amendment, assembly, ballots, bare, gate, govHouse, headHouse, localUnits, origin, review, rim, LEAN, SIGN, signpost, spot } from "./parts";
import { type AutoData } from "./types";

const { ln, fillP, ring } = paint;
const hop = (a: V3, b: V3, u: number, h = 1.6): V3 => { const p = lerp3(a, b, u); p[1] += Math.sin(u * Math.PI) * h; return p; };
const face = (p: V3, s = 1, tilt = 0, turn = FACE) => mul(T(...p), RY(turn * D2R), RZ(tilt), S(s));

export const scene = (L: Look) => (k: Kit, d: AutoData): Built => {
  const A = d.auto, two = !!A.senate, up = A.up.id, down = A.down.id, w = (key: string) => k.say(A.words[key]), has = (id: string) => A.up.steps.includes(id), dn = (id: string) => A.down.steps.includes(id);
  /* ── 位置 ── */
  const SLOT: [number, number] = [3.4, 3.7], HP: [number, number] = A.merged ? [-2.3, -2.6] : [-1.7, -2.8], HEAD: [number, number] = [-7.5, -3.1], ORI: [number, number] = A.merged ? [-6.8, 1] : [-7.5, 2], VB: [number, number] = [-2.9, 7.6], AM: [number, number] = [1.9, 8.7], STAMP: [number, number] = [-3.2, 4.5];
  const PB0 = -1, slot = spot(...SLOT, 0.38), away = spot(8.9, 5.2, 0.02), poll = up === "directBallot";

  /* ── 台面：图样，上面印着谁到谁的几条路 ── */
  const lane = (x: CanvasRenderingContext2D, P: [number, number][], dash = false) => { const Q = P.map((p) => seen(...p)); x.save(); if (dash) x.setLineDash([0.34, 0.26]); for (let i = 1; i < Q.length; i++) { ln(x, Q[i - 1], Q[i], 0.5, 0.9, "#FBF8F0"); ln(x, Q[i - 1], Q[i], 0.07, 0.6); } x.restore(); };
  turntable(k, { m: L.disc, rim: L.a, band: L.page.tint[2], marks: (["bar", "dot", "tri", "arch"] as const).map((shape, i) => ({ shape, c: L.page.tint[(i + L.seed) % 3] })), draw: (x) => {
    L.ground(x); const house: [number, number] = [HP[0] + 1.5, 1.2]; lane(x, [house, [PB0, SLOT[1]], [2.1, SLOT[1]]], down === "resultNotWritten" || down === "open" || dn("neither")); if (A.from && !A.merged) lane(x, [[HEAD[0] + 1.6, HEAD[1] + 2.4], [-3.4, 4.9], [2.1, 4.3]]); lane(x, [[-6.6, 6.9], [VB[0] - 1.6, VB[1]]]); lane(x, [VB, [HP[0], 2]]); if (poll) lane(x, [[-6.2, 5.4], [ORI[0] + 0.6, ORI[1] + 1.4]]); if (down === "eitherLeaveOrDissolve") lane(x, [[1.5, 1.9], [HP[0] + 2.2, -0.6]]);
  } });

  /* ── 议会 ── */
  const turnH = 13, H = assembly(k, L, A.house, { org: "house", at: HP, scale: two ? 0.95 : 1, limit: 118, turn: turnH, back: true, sign: k.say(A.signs.house) }); if (A.senate) assembly(k, L, A.senate, { org: "senate", at: [4.4, -6.3], scale: 0.55, limit: 56, turn: 4, back: false, sign: k.say(A.signs.senate!) });
  const dais = (y = 0) => H.to(0, 1.08 + y, 0.2), front = (x: number, y: number) => H.to(x, y, 4.35);
  const T0 = [...new Set([A.voteDown, A.voteUp].filter((v): v is number => v !== null))], bar = tally(k, { w: 5, marks: T0, ticks: 20, fill: L.c, y: 0.25 }); k.place(bar, { m: mul(T(...front(0.4, 0)), RY(turnH * D2R)), rise: 0.7 }); k.tie("bar", bar.node, "house");

  /* ── 元首、政府 ── */
  const head = A.merged ? govHouse(k, L) : headHouse(k, L); if (!A.merged) k.place(head, { org: "head", at: seen(...HEAD), turn: 8 });
  const gov = A.merged ? head : govHouse(k, L); k.place(gov, { org: A.merged ? "head" : "gov", at: seen(3.8, 0.9), turn: 8 });
  const door = k.place(gate(k, L), { org: A.merged ? undefined : "hog", at: seen(...SLOT), turn: FACE }); if (A.merged) k.tie("door", door.node, "head", "gov");
  const man = (n: Node, i: number) => { n.put(prism(ngon(0, 0, 0.42, 12), 0, 0.03, "card")); n.sub("fig", figure(COAT[(i + L.seed) % COAT.length], (i * 5 + L.seed) % 6)); };
  /* 元首：一个人就一个纸人，几个人并列就几个一样高的 */
  const many = A.holders.n || 1, heads = k.part("heads"); if (!A.merged || many > 1) { for (let i = 0; i < many; i++) { const n = heads.joint("m" + i, { how: "drop" }); n.m = mul(T((i - (many - 1) / 2) * 0.86, 0, 0), S(0.66)); man(n, i + 1); } k.place(heads, { at: seen(...(A.merged ? [6.4, 1.2] as V2 : [HEAD[0] + 0.9, HEAD[1] + 2.1] as V2)), turn: FACE, rise: 0.7 }); k.belong("head", heads.node); }
  /* 部长：四个人，座次相同 */
  const team = k.part("team"), MIN = Array.from({ length: 4 }, (_, i) => { const p = spot(5.1 + (i % 2) * 0.78 + (i >> 1) * 0.12, 2.5 + (i >> 1) * 1.05), n = team.joint("m" + i, { how: "drop" }); n.m = face(p, 0.6); man(n, i + 3); return { n, p }; }); k.place(team, { rise: 0.74 }); team.label = [MIN[1].p[0], 1.9, MIN[1].p[2]]; team.line = [MIN[1].p[0], 2.1, MIN[1].p[2]];
  k.belong("gov", team.node, A.merged ? { label: { node: team.node, p: team.label }, line: { node: team.node, p: team.line } } : undefined);
  let from: V3 = spot(HEAD[0] + 1.9, HEAD[1] + 2.9, 0.02);
  if (d.nodes.rep) { const r = pavilion(k, { w: 1.6, h: 2, roof: L.c, wall: L.wall, trim: L.b, lift: "side" }), m = person(k, { coat: COAT[(L.seed + 2) % 8], hair: 3, s: 0.62 }); k.place(r, { org: "rep", at: seen(-4.7, 1.1), turn: 20 }); k.place(m, { to: r.node, m: T(0, 0.24, 0) }); if (A.from === "rep") from = spot(-3.4, 2.4, 0.02); }
  if (A.from === "house") from = dais();

  /* ── 产生办法、选举、修宪、审查、地方 ── */
  const O = origin(k, L, A, ORI); k.belong("head", O.part.node); if (O.table && d.nodes.college) k.belong("college", O.part.node, { label: { node: O.part.node, p: [0, 1.5, 0] } }); signpost(k, k.say(A.signs.head), poll ? [ORI[0] + 2.35, ORI[1] + 2.5] : [ORI[0] + 1.6, ORI[1] + 2.15], { w: 2.3, h: 0.16, to: "head" });
  ballots(k, L, A, VB); signpost(k, k.say(A.signs.ballot), [VB[0] + 0.1, VB[1] + 1.55], { w: 2.5, h: 0.16, to: "ballot" }); const law = amendment(k, L, A, AM); signpost(k, k.say(A.signs.amend), [AM[0] + 0.1, AM[1] + 1.4], { w: 2.4, h: 0.14, to: "amend" });
  review(k, L, A, H.to(-3.1, 0.42, 1.7)); const RV = A.review.length > 1; A.signs.review.forEach((t, i) => signpost(k, k.say(t), [9.3 - (i ? 0.1 : 0), RV ? 0.55 + i * 0.95 : -0.65], { w: 2.2, h: 0.16, to: "court" }));
  localUnits(k, L, A, [-132, -121, -110, -99, -88, -77]); signpost(k, k.say(A.signs.local), [-9.1, 4], { w: 2.3, h: 0.3, to: "local" }); if (!d.nodes.local) k.orgs.delete("local");
  if (!A.merged) signpost(k, k.say(A.signs.lead), [SLOT[0] - 0.1, SLOT[1] + 1.35], { w: 2.4, h: 0.14, to: "hog" }); signpost(k, k.say(A.signs.exit), [-0.1, 5.2], { w: 2.3, h: 0.16, to: undefined, m: "white" });
  const PV = [-55, -50, -45, -40.5, -36].map((a, i) => rim(a, i % 2 ? 9.6 : 10.2)), folk = crowd(k, PV, { s: 0.58, seed: L.seed % 7 }); k.place(folk, { org: "voters" });

  /* ── 机关 ── */
  const mech = (n: Node, ...by: string[]) => k.tie("m" + n.name + k.count++, n, ...(by.length ? by : [A.lead, "gov", "house"])), hidden = (name: string, ...M: Parameters<Node["put"]>) => { const n = k.table.sub(name, ...M); n.hidden = true; mech(n); return n; };
  const push = pusher(k, { len: 3, n: 5, m: L.c }), PB: [number, number] = [-1, SLOT[1]]; if (down !== "open") { k.place(push, { at: seen(...PB), turn: 180 + FACE, rise: 0.8 }); mech(push.node); }
  const needStamp = has("appoint") || dn("mark"), press = needStamp ? stamp(k, { w: 1.3, h: 1.15, m: L.b }) : null; if (press) { k.place(press, { at: seen(...STAMP), turn: FACE, rise: 0.8 }); mech(press.node, A.from || "head", A.lead, "house"); }
  const lead = hidden("lead", nameplate(k.say(A.leadName), COAT[(L.seed + 1) % 8], 1)), next = hidden("next", nameplate(w("next"), COAT[(L.seed + 4) % 8], 2)); lead.hidden = false;
  const paper = hidden("doc", doc(w("appoint"), { w: 1.4, h: 0.95, band: L.page.tint[1] })), mail = hidden("mail", envelope({ w: 1.15, h: 0.76, m: "cream" })), motion = hidden("motion", rod([0, 0, -0.05], [0, 1.3, -0.05], 0.1, "slate")); motion.sub("b", card(R4(-1.05, 1.1, 2.1, 0.86), "white", [textPaint, { t: w(down === "censureOnly" ? "censure" : "motion") }, { den: 1.4 }]));
  const note = hidden("note", board(w(has("noVote") ? "noVote" : "unknown"), { w: 2.2, h: 0.8, m: "cream" }));
  const file = has("programme") || has("how") || dn("note") ? folder(k, { m: L.b, text: w(has("programme") ? "programme" : dn("note") ? "note" : "how") }) : null; if (file) { k.place(file, { rise: 0.8 }); mech(file.node); }
  const stop = down === "resultNotWritten" || down === "open" || up === "open" ? blankBoard(k, { w: 2.4, h: 1.5, text: k.say(A.signs.exit) }) : null; if (stop) { k.place(stop, { rise: 0.8 }); mech(stop.node); }
  /* 三根计票柱：选民直接选的国家才有。过半的规则画一根横线 */
  const PX = [-1.3, 0, 1.3], over = /half|Half|majority|Majority/.test(A.winning) || has("again"), pillars = poll ? PX.map((x, i) => { const p = k.part("pillar" + i), n = p.joint("bar", { how: "grow" }), t = p.joint("top", { how: "drop" }); n.put(bare(box(-0.46, 0.46, 0, 1, -0.3, 0.3, [L.b, L.c, L.a][i], { cap: "white" }))); if (i !== 1) t.sub("p", nameplate("", COAT[(L.seed + i * 3 + 2) % 8], i * 2)).m = S(0.6); k.place(p, { at: seen(ORI[0] + 0.55 + x, ORI[1]), turn: FACE, rise: 0.72 }); k.belong("head", p.node); return { n, t }; }) : [];
  const base = spot(ORI[0] + 0.55, ORI[1]); if (poll) { const n = k.table.sub("half", ...(over ? [thin(box(-2.1, 2.1, -0.03, 0.03, 0.34, 0.38, "ball")), rod([-2.1, -1.5, 0.34], [-2.1, 0.06, 0.34], 0.09, "ball"), rod([2.1, -1.5, 0.34], [2.1, 0.06, 0.34], 0.09, "ball")] : [])); n.m = mul(T(base[0], 1.5, base[2]), RY(FACE * D2R)); k.belong("head", n); O.part.node.m = mul(T(...spot(ORI[0] + 0.5, ORI[1] + 1.75)), RY(FACE * D2R)); }
  /* 飞着的选票 */
  const flies = Array.from({ length: 6 }, (_, i) => hidden("fly", ballot({ s: 0.5, shape: i % 2 ? "sheet" : "round" }))), BOX = spot(ORI[0] + 0.5, ORI[1] + 1.75, 1.2), VBOX = spot(VB[0], VB[1], 1);
  const throwIn = (u: number, to: V3) => flies.forEach((n, i) => { const v = inv(i * 0.11, i * 0.11 + 0.4, u), s = PV[i % PV.length]; n.hidden = v <= 0 || v >= 1; if (!n.hidden) n.m = face(hop([s[0], 1.1, s[1]], to, easeInOut(v), 1.5), 1 - inv(0.85, 1, v) * 0.6, Math.sin(v * 9 + i) * 0.4); });
  /* 指给人看的红针：没有不信任表决时，谁还能让其离任 */
  const pin = hidden("pin", prism(ngon(0, 0, 0.02, 8), 0, 0.7, "ball", { top: ngon(0, 0, 0.3, 8) }), prism(ngon(0, 0, 0.3, 8), 0.7, 0.86, "ball")), WHO: Record<string, V3> = { byHeadOfState: spot(HEAD[0], HEAD[1], 6.3), byFirstChamber: dais(2.4), byBothChambers: dais(2.4), byParliament: dais(2.4), byVoters: [PV[2][0], 2, PV[2][1]], byCourt: spot(9.1, -2.6, 3.2) };
  const PIN = dn("other") ? WHO[A.removal.find((x) => WHO[x]) || "byFirstChamber"] : A.from ? spot(HEAD[0], HEAD[1], 6.3) : dais(2.4);
  /* 岔口：一支箭头，转向哪边就是走哪条路 */
  const fork = down === "eitherLeaveOrDissolve" ? k.part("fork") : null; let needle: Node | null = null; if (fork) { fork.put([prism(ngon(0, 0, 0.4, 14), 0, 0.14, "slate"), rod([0, 0, 0], [0, 1.5, 0], 0.12, "slate")]); needle = fork.joint("needle", { how: "grow" }); needle.put(card([[-0.7, -0.2], [0.6, -0.2], [0.6, -0.46], [1.25, 0.04], [0.6, 0.54], [0.6, 0.28], [-0.7, 0.28]], L.c, [paintArrow])); needle.m = T(0, 1.62, 0); k.place(fork, { at: seen(1.15, 2), turn: FACE, rise: 0.82 }); mech(fork.node); }

  /* ── 后面立着的几何纸片和树：每国挑的不同 ── */
  backdrop(k, L, two); trees(k, [[144, 10.1, 0.5, 1.9], [156, 10.3, 0.42, 1.5], [203, 10.2, 0.5, 2], [215, 9.9, 0.4, 1.5], [96, 10.3, 0.4, 1.3], [-26, 10.4, 0.36, 1.2], [38, 10.5, 0.34, 1.1]].slice(0, 5 + (L.seed % 3)).map(([a, r, x, h]) => [a + FACE, r, x, h] as [number, number, number, number]), { kind: L.tree, m: L.c === "ochre" || L.c === "clay" ? "sage" : L.c });
  const arm = k.place(lever(k, { side: L.b, base: "slate" }), { at: at(71, 9.7), turn: 71, rise: 0.84 });
  const glow = { node: gov.node, p: [0, 1.6, 1.2] as V3, r: 3, a: 0.16 }; k.glows.push(glow, { node: head.node, p: [0, 2.2, 1] as V3, r: 2.6, a: 0.2 }, { node: H.root.node, p: [0, 1.2, 0] as V3, r: 4.2, a: 0.16 }, { node: door.node, p: [0, 1.6, 0.4] as V3, r: 1.8, a: 0.14 });

  /* ── 每一帧 ── */
  const st = { seats: "", stamped: false, seated: false, ch: "", t: 0 }, tableAt = spot(ORI[0], ORI[1], 0.75), PL = 0.76;
  const votes = (u: number, goal: number, split = false) => { const key = [Math.round(u * 400), split].join(); if (key === st.seats) return; st.seats = key; const n = H.C.list.length; H.C.list.forEach((_, i) => { const r = (i + 0.5) / n, v = clamp((u * (goal + 0.03) - r) / 0.03), o = split ? clamp((u * 1.03 - (r - goal) / (1 - goal)) / 0.05) : 0; if (r <= goal) H.C.set(i, v, v > 0.4 ? 2 : 0); else H.C.set(i, split ? o * 0.4 : 0, split && o > 0.4 ? 3 : 0); }); };
  const update = (s: Show) => {
    const u = (id: string) => (has(id) ? s.p("u_" + id) : 0), v = (id: string) => (dn(id) ? s.p("d_" + id) : 0), clear = 1 - inv(0.1, 0.7, s.p("pause")), jig = s.jam >= 0 && s.jamT < 0.5 && !s.reduced ? Math.sin(s.jamT * 55) * 0.05 * Math.exp(-6 * s.jamT) : 0;
    lead.hidden = next.hidden = paper.hidden = mail.hidden = motion.hidden = note.hidden = pin.hidden = true; flies.forEach((n) => { n.hidden = true; });
    /* 上任：名牌从哪里来，几时走 */
    let p: V3 = slot, show = 1, tilt = 0; const go = (a: V3, b: V3, t: number, h = 1.8) => { p = hop(a, b, easeInOut(t), h); }, office = u("office");
    switch (up) {
      case "directBallot": { const c = u("count"), a = u("again"), h1 = [0.36, 0.44, 0.2], h2 = [0.4, 0.6, 0], w3 = has("again") ? h1 : over ? [0.28, 0.56, 0.16] : [0.32, 0.42, 0.26]; const hs = PX.map((_, i) => 0.14 + lerp(w3[i] * easeInOut(c), h2[i], has("again") ? easeInOut(a) : 0) * 2.72); throwIn(a > 0 ? a : u("vote"), BOX); pillars.forEach((q, i) => { q.n.m = S3(1, hs[i], 1); q.t.m = mul(T(0, hs[i], 0), RX(i === 2 && a > 0 ? -easeIn(inv(0, 0.35, a)) * 1.5 : 0)); }); const top: V3 = spot(ORI[0] + 0.55, ORI[1], hs[1]); go(top, slot, office, 2.4); show = lerp(0.6 / PL, 1, office); break; }
      case "withParliamentBallot": case "electedInParliament": case "approvedBefore": case "criterionBound": { const r = up === "electedInParliament" ? u("name") : up === "approvedBefore" ? inv(0.6, 1, u("propose")) : up === "criterionBound" ? inv(0.55, 1, u("seats")) : u("count"); show = easeBack(r); go(dais(), slot, office); if (up === "withParliamentBallot") throwIn(u("vote"), VBOX); break; }
      case "votedAfter": { const half: V3 = spot(SLOT[0] - 1.6, SLOT[1] + 0.5, 0.02), a = inv(0.55, 1, u("appoint")); show = easeBack(inv(0, 0.25, u("appoint"))); go(from, half, a); if (u("confirmed") > 0) go(half, slot, u("confirmed"), 0.5); break; }
      case "consentNeeded": { const r = u("pick"); show = easeBack(inv(0, 0.3, r)); go(from, tableAt, inv(0.3, 1, r)); if (office > 0) go(tableAt, slot, office); break; }
      case "specialElectors": case "specialBodyVote": { show = easeBack(up === "specialElectors" ? inv(0, 0.3, u("electors")) : inv(0, 0.3, u("vote"))); go(tableAt, slot, office); if (up === "specialElectors") throwIn(u("vote"), spot(ORI[0], ORI[1], 1)); break; }
      case "peerVote": show = 1; go(tableAt, slot, u("together")); break;
      case "heredity": show = easeBack(inv(0.6, 1, u("line"))); go(spot(ORI[0] + 1.8, ORI[1] + 0.6), slot, office, 2.4); break;
      case "byOffice": show = easeBack(inv(0, 0.4, u("first"))); go(spot(ORI[0] + 1.6, ORI[1] + 0.8), slot, u("second"), 2.4); break;
      case "otherRoute": show = easeBack(inv(0.5, 1, u("how"))); go(from, slot, office); break;
      case "open": show = 0; break;
      default: show = easeBack(up === "appointmentBy" ? u("pick") : inv(0.1, 0.5, u("appoint"))); go(from, slot, office); /* boundByProposal hereditaryHead appointmentBy */
    }
    /* 提名的信封、施政纲领、写着办法的文件夹 */
    if (has("propose")) { const e = u("propose"), a = up === "boundByProposal" ? spot(-1.6, 6.2, 0.4) : [from[0], 0.9, from[2]] as V3, b = up === "boundByProposal" ? [from[0], 0.05, from[2]] as V3 : dais(0.05), q = easeInOut(inv(0.05, 0.6, e)), gone = up === "boundByProposal" ? inv(0.05, 0.3, u("appoint")) : inv(0.62, 0.9, e); mail.hidden = e <= 0 || gone >= 1; mail.m = face(hop(a, b, q, 1.6), 1 - gone * 0.98); }
    if (file) { const g = has("programme") ? u("programme") : 0, a = spot(3.8, 2.4, 0.05), b = H.to(0.9, 0.44, 3), q = has("programme") ? hop(a, b, easeInOut(inv(0, 0.7, g)), 1.8) : spot(-1.4, 6, 0.02); file.node.m = mul(T(...q), RY(FACE * D2R)); file.open(has("programme") ? inv(0.7, 1, g) : Math.max(u("how"), inv(0, 0.4, v("note")))); }
    if (O.scroll) O.scroll.open(up === "hereditaryHead" || up === "heredity" ? lerp(0.34, 1, easeInOut(u("line"))) : 1);
    if (O.table) { const t = up === "consentNeeded" ? u("consent") : Math.max(u("electors"), up === "specialBodyVote" ? u("vote") : 0); O.table.fill(t, 2, 0.2); }
    /* 任命书：盖章，飞到名牌上 */
    const ap = u("appoint"), mk = v("mark"); if (press) { const z = has("appoint") ? ap : 0, q = z > 0 ? Math.sin(Math.PI * inv(0.22, 0.52, z)) : Math.sin(Math.PI * inv(0.35, 0.65, mk)); press.press(smooth(q)); if (has("appoint") && z > 0) { const c = spot(STAMP[0], STAMP[1], 0.14), e = easeInOut(inv(0.55, 1, z)), to: V3 = up === "votedAfter" ? [p[0], p[1] + 0.8, p[2]] : [p[0], p[1] + 0.7, p[2]], f = 1 - inv(0, 0.3, e); paper.hidden = z >= 1 || (up === "votedAfter" && z > 0.85); paper.skin = z > 0.37 ? 1 : 0; const o = hop(c, to, e, 1.7); paper.m = mul(T(...o), RY(FACE * D2R), RX((-Math.PI / 2) * f), S(Math.min(1, z * 8) * (1 - inv(0.85, 1, z) * 0.9)), T(0, -0.42 * f, 0)); if (z > 0.37 !== st.stamped) { st.stamped = z > 0.37; if (st.stamped) s.kick(0.45); } } }
    /* 离任 */
    const swap = v("swap"), leave = s.run === "dissolve" ? 0 : Math.max(v("leave"), v("fork")), dis = s.run === "dissolve" ? v("fork") : 0, tryIt = v("try"), back = Math.max(v("other"), v("dismiss"), v("neither")), all = down === "ministerLeaves" ? 0 : 1, hit = inv(0, 0.45, Math.max(swap, leave)), gone = inv(0.35, 1, Math.max(swap, leave));
    const reach = tryIt > 0 ? 0.55 * easeInOut(tryIt) * (1 - easeInOut(inv(0, 0.5, back))) : easeInOut(hit) * (down === "allMinistersLeave" || down === "ministerLeaves" ? 0.62 : 0.94); push.set(reach + Math.abs(jig) * 0.3); if (down === "censureOnly") push.set(0.2 * inv(0, 0.5, mk) + Math.abs(jig));
    if (gone > 0 && down !== "allMinistersLeave" && all) { const e = easeInOut(gone); p = hop(slot, away, e, 0.5); tilt = -e * 1.45; }
    MIN.forEach((m, i) => { const who = down !== "ministerLeaves" || i === 2, e = who ? easeInOut(clamp((Math.max(leave, swap) - 0.3 - i * 0.05) / 0.5)) : 0, bob = e > 0 && e < 1 ? Math.abs(Math.sin(e * 16)) * 0.12 : 0, q = lerp3(m.p, spot(9.6 + (i % 2) * 0.4, 4.9 + (i >> 1) * 0.5), e); m.n.m = mul(T(q[0], q[1] + bob, q[2]), RY(FACE * D2R), S(0.6 * Math.max(0.001, 1 - inv(0.72, 1, e)))); });
    if (dn("successor")) { const r = v("successor"); next.hidden = r <= 0; const q = swap > 0 ? hop(dais(), slot, easeInOut(inv(0.12, 0.85, swap)), 1.6) : dais(); next.m = face(q, PL * Math.max(0.001, easeBack(r))); }
    const mo = v("motion"); if (mo > 0) { const ppl = v("people"), one = down === "ministerLeaves", from0: V3 = one ? MIN[2].p : H.to(dn("successor") ? 1.7 : 0, 1.04, dn("successor") ? 0.6 : 0.4), drop = Math.max(inv(0, 0.25, v("leave")), inv(0, 0.25, v("fork")), inv(0, 0.3, swap)), q = down === "censureOnly" && mk > 0 ? hop(from0, spot(SLOT[0] + 1.9, SLOT[1] + 0.7), easeInOut(inv(0.5, 1, mk)), 1.4) : ppl > 0 ? hop(from0, spot(VB[0] + 1.9, VB[1] - 0.4), easeInOut(inv(0, 0.35, ppl)), 1.6) : from0; motion.hidden = drop >= 1; motion.m = mul(T(q[0], q[1] - (1 - easeBack(mo)) * 1.7 + (one ? 1 : 0), q[2]), RY(SIGN * D2R), RX(-0.3), S(0.95 * (1 - drop * 0.98))); if (ppl > 0) throwIn(inv(0.35, 1, ppl), VBOX); }
    /* 岔口、解散：议席清空，再等下一次选举 */
    if (needle) needle.m = mul(T(0, 1.62, 0), RZ(lerp(Math.sin(s.jam === A.down.gate ? s.jamT * 2 : 0) * 0.25 + 1.2, s.run === "dissolve" ? 2.7 : -0.12, easeInOut(s.gate(A.down.gate))))); if (fork && s.jam === A.down.gate && s.jam >= 0 && !s.reduced) s.awake();
    if (H.known) { const z = 1 - easeIn(inv(0.05, 0.75, dis)); if (dis > 0 || st.seated) { st.seats = ""; H.C.list.forEach((q, i) => { const t = clamp(z * 1.4 - (i / H.C.list.length) * 0.4); q.up = -1; q.node.m = mul(q.m, S(Math.max(0.001, t))); q.node.skin = 0; }); st.seated = dis > 0; if (dis > 0.8) throwIn(inv(0.8, 1, dis) * 0.7, VBOX); } }
    /* 表决 */
    const vu = Math.max(u("vote"), 0), pv = /electedInParliament|approvedBefore|votedAfter/.test(up) ? vu : 0, seatsU = up === "criterionBound" ? u("seats") : up === "withParliamentBallot" ? u("count") : 0, vd = v("vote"), goalU = Math.min(0.96, (A.voteUp ?? 0.5) + 0.08), goalD = Math.min(0.96, (A.voteDown ?? 0.5) + 0.08);
    if (!(dis > 0)) { if (vd > 0) votes(vd * (1 - inv(0.6, 1, swap)), goalD); else if (seatsU > 0) votes(seatsU * clear, 0.56, true); else votes(pv * clear, goalU); } bar.set(vd > 0 ? vd * goalD : (seatsU ? seatsU * 0.56 : pv * goalU) * clear);
    /* 立牌：条文没写、还没核实、不经表决 */
    const nt = Math.max(u("noVote"), u("voteUnknown")) * (1 - inv(0.2, 0.9, s.p("pause"))); note.hidden = nt <= 0; note.m = mul(face(H.to(0, 0.9 - (1 - easeBack(nt)) * 1.2, 1), 1, 0, SIGN), LEAN());
    if (stop) { const z = up === "open" ? u("blank") : v("blank"); stop.node.m = mul(T(...spot(1.2, 2.3, lerp(-1.9, 0.02, easeBack(inv(0, 0.5, z))))), RY(FACE * D2R)); stop.node.hidden = z <= 0; }
    if (back > 0 && !dn("neither")) { pin.hidden = false; const z = easeBack(inv(0.35, 0.8, back)); pin.m = mul(T(PIN[0], PIN[1] + (1 - z) * 2 + (s.reduced ? 0 : Math.abs(Math.sin(s.time * 2.4)) * 0.22 * z), PIN[2]), S(Math.max(0.001, z))); if (!s.reduced && s.latched === false) s.awake(); if (dn("dismiss") || dn("other")) { const e = easeInOut(inv(0.6, 1, back)); p = [slot[0], slot[1] + e * 0.5, slot[2]]; tilt = -e * 0.16; } }
    lead.hidden = show <= 0; lead.m = face([p[0] + jig, p[1], p[2]], PL * Math.max(0.001, show), tilt); glow.a = 0.1 + 0.2 * Math.max(office, u("confirmed"), u("second")) * (1 - gone);
    /* 点进某一章：选票飞进票箱，笔在法书上动几下 */
    if (st.ch !== (s.chapter || "")) { st.ch = s.chapter || ""; st.t = 0; } if (st.ch && !s.reduced && st.t < 5) { st.t += s.dt; s.awake(); if (st.ch === "elec") throwIn((st.t * 0.4) % 1, VBOX); } if (law.on.pen) law.on.pen.m = st.ch === "party" && st.t < 5 ? T(Math.sin(st.t * 4) * 0.2 * (1 - st.t / 5), 0, 0) : I();
  };

  /* ── 能点的地方：关顶住时，句子叫人点哪里，那里就能点 ── */
  const grips: Grip[] = [], tapAt = (id: string): [Spot, Spot] => { const n = k.table, q = (p: V3): Spot => ({ node: n, p }); if (/specialElectors|consentNeeded|specialBody/.test(id)) return [q(tableAt), q([tableAt[0], 2.2, tableAt[2]])]; if (id === "boundByProposal") return [q([from[0], 0.4, from[2]]), q(spot(STAMP[0], STAMP[1], 0.4))]; if (id === "heredity") return [q(spot(ORI[0], ORI[1], 1.6)), q(slot)]; if (id === "referendumAfterVote") return [q(dais(0.6)), q(VBOX)]; return [q(dais(0.4)), q(front(0.4, 0.7))]; };
  for (const z of [A.up, A.down]) { const g = d.auto.lever.runs[Object.keys(d.auto.lever.runs)[0]].gates?.[z.gate]; if (z.tap && g?.name) { const [a, b] = tapAt(z.id); grips.push({ gate: z.gate, name: g.name, from: a, to: b }); } }
  return { lever: arm, update, grips };
};
const paintArrow = (x: CanvasRenderingContext2D, _w: number, _h: number, P: V2[]) => { paint.pl(x, P, 0.05, 0.7); };

/* 后面的几何纸片：六种搭配 */
const discP = (x: CanvasRenderingContext2D, W: number, H: number, P: V2[], _r: () => number, o: Record<string, unknown>) => { const c = W / 2; for (let i = 0; i < 4; i++) ring(x, c, H / 2, c * (0.86 - i * 0.2), 0.05, "#FFFFFF", 0.55); if (o.h) fillP(x, [[0, H / 2], [W, H / 2], [W, H], [0, H]], "#FFFFFF", 0.24); paint.pl(x, P, 0.05, 0.6); };
const barsP = (x: CanvasRenderingContext2D, W: number, H: number, P: V2[], _r: () => number, o: Record<string, unknown>) => { const n = o.n as number; for (let i = 0; i < n; i++) if (i % 2) fillP(x, [[(W * i) / n, 0], [(W * (i + 1)) / n, 0], [(W * (i + 1)) / n, H], [(W * i) / n, H]], "#FFFFFF", 0.3); paint.pl(x, P, 0.05, 0.6); };
const backdrop = (k: Kit, L: Look, two: boolean) => {
  const put = (p: Part, x: number, z: number, t = 0) => k.place(p, { at: seen(x, z), turn: FACE + t, rise: 0.5 }), disc = (r: number, y: number, m: string, h = 0) => poster(k, circ(0, 0, r, 44), { y, m, paint: discP, opt: { h } }), sq = (a: number, y: number, m: string, n = 5) => poster(k, R4(-a, -a, 2 * a, 2 * a), { y, m, paint: barsP, opt: { n } }), tri = (a: number, y: number, m: string) => poster(k, [[-a, -a * 0.8], [a, -a * 0.8], [0, a]], { y, m, paint: barsP, opt: { n: 7 } }), dia = (a: number, y: number, m: string) => poster(k, [[-a, 0], [0, -a * 1.3], [a, 0], [0, a * 1.3]], { y, m, paint: discP, opt: { h: 1 } });
  const X = two ? 2.4 : 4.4, { a, b, c } = L; switch (L.back) {
    case 0: put(disc(1.5, 8, b, 1), X, -8.6); put(sq(1, 5.6, c), X + 2.6, -8.2, 8); break; case 1: put(tri(1.6, 7.6, c), X, -8.7); put(disc(1.05, 5.6, a), X + 2.7, -8.2, -8); break; case 2: put(screen(k, { w: 4.4, n: 8, h0: 4.6, h1: 8, m: "white", m2: b }), X + 0.8, -8.6, -4); break;
    case 3: put(dia(1.3, 7.7, b), X, -8.7); put(dia(0.9, 5.4, c), X + 2.4, -8.3, 6); break; case 4: put(sq(1.35, 7.8, c, 7), X, -8.7, -5); put(tri(1.15, 5.4, b), X + 2.6, -8.2, 6); break; default: put(disc(1.2, 8.2, c), X - 0.2, -8.8); put(disc(1.2, 6.2, b, 1), X + 2.3, -8.3, 8); put(disc(0.8, 4.6, a), X + 4, -7.8, 10);
  }
};
