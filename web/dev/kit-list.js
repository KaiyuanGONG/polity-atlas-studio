/* 陈列页的清单：[名字, 怎么做, 大约多宽, 活动件怎么动] */
const doc3 = (k, K) => { const p = k.part('papers'); p.put(K.doc(k.t('任命', 'Appoint')), { name: 'a' }); p.on.a.skin = 1; p.on.a.m = K.T(-1.5, 0, 0); p.put(K.doc(k.t('提案', 'Motion'), { band: '#A599B9' }), { name: 'b' }); p.put(K.envelope(), { name: 'c' }); p.on.c.m = K.T(1.4, 0, 0); p.put(K.ballot({ s: 0.6, mark: true }), { name: 'd' }); p.on.d.m = K.T(-0.7, 0, 1); p.put(K.ballot({ s: 0.6, shape: 'round' }), { name: 'e' }); p.on.e.m = K.T(0.1, 0, 1); p.put(K.ballot({ s: 0.6, shape: 'square', mark: true }), { name: 'f' }); p.on.f.m = K.T(0.9, 0, 1); p.put(K.board(k.t('批准', 'Approve')), { name: 'g' }); p.on.g.m = K.T(0, 1, -0.6); return p; };
const blocs = [{ n: 230, coat: '#96636A' }, { n: 180, coat: '#5D7488' }, { n: 90, coat: '#8A8450' }];
export const GROUPS = {
  '房子一': [
    ['house', (k, K) => K.house(k, {}), 4], ['house 四坡', (k, K) => K.house(k, { kind: 'hip', wall: 'cream', roof: 'rust' }), 4], ['office', (k, K) => K.office(k, {}), 4], ['office 竖板', (k, K) => K.office(k, { fins: true, wall: 'sage' }), 4],
    ['tower', (k, K) => K.tower(k, {}), 6], ['tower 亭子顶', (k, K) => K.tower(k, { top: 'lantern', wall: 'cream' }), 6], ['tower 尖顶', (k, K) => K.tower(k, { top: 'pyramid', wall: 'sand' }), 6], ['pavilion', (k, K) => K.pavilion(k, {}), 4],
    ['pavilion 六柱', (k, K) => K.pavilion(k, { sides: 6, roof: 'teal' }), 4], ['blankBoard', (k, K) => K.blankBoard(k, { text: k.t('还没核实', 'Not checked yet') }), 3.4],
  ],
  '房子二': [
    ['plinth', (k, K) => K.plinth(k, { tiers: 3, stairs: 2 }), 6], ['plinth 圆', (k, K) => K.plinth(k, { round: true, tiers: 3 }), 6], ['colonnade', (k, K) => K.colonnade(k, { pediment: true }), 6], ['colonnade 圆', (k, K) => K.colonnade(k, { round: true }), 6],
    ['hall', (k, K) => K.hall(k, {}), 7], ['hall 玻璃', (k, K) => K.hall(k, { glass: true }), 7], ['dome', (k, K) => K.dome(k, { porch: true }), 6], ['dome 圆座', (k, K) => K.dome(k, { round: true, roof: 'teal' }), 6],
    ['court', (k, K) => K.court(k, { gate: true }), 6], ['lawcourt', (k, K) => K.lawcourt(k, {}), 5.4], ['hamlet', (k, K) => K.hamlet(k, { n: 7 }), 6], ['hamlet 空白', (k, K) => K.hamlet(k, { n: 5, blank: true }), 6],
  ],
  '人和席位': [
    ['person', (k, K) => K.person(k, {}), 3], ['crowd', (k, K) => K.crowd(k, [[-1.2, 0], [-0.4, 0.3], [0.4, 0], [1.2, 0.3], [0, -0.7]]), 3.6], ['plate', (k, K) => K.plate(k, { text: k.t('总理', 'Chancellor') }), 3.2], ['plate 空白', (k, K) => K.plate(k, {}), 3.2],
    ['hemicycle', (k, K) => K.hemicycle(k, { seats: blocs, limit: 120 }), 8, (p, u) => p.fill(u)], ['hemicycle 一整圈', (k, K) => K.hemicycle(k, { seats: 200, limit: 90, arc: 360 }), 8, (p, u) => p.fill(u, 1)], ['facing', (k, K) => K.facing(k, { seats: blocs, limit: 90 }), 8, (p, u) => p.fill(u, 3)],
    ['grid', (k, K) => K.grid(k, { seats: 300, limit: 70 }), 7, (p, u) => p.fill(u)], ['roundTable', (k, K) => K.roundTable(k, { seats: 7 }), 4.4, (p, u) => p.fill(u)], ['bench', (k, K) => K.bench(k, { seats: 9 }), 5, (p, u) => p.fill(u, 1)],
  ],
  '机关一': [
    ['lever', (k, K) => K.lever(k, {}), 9, (p, u) => p.set(u)], ['ballotBox', (k, K) => K.ballotBox(k, {}), 3], ['ballotBox 圆记号', (k, K) => K.ballotBox(k, { mark: 'round', m: 'mauve' }), 3], ['doc envelope ballot board', doc3, 4.6],
    ['stamp', (k, K) => K.stamp(k, {}), 4, (p, u) => p.press(u)], ['stamp 两个印', (k, K) => K.stamp(k, { faces: 2 }), 4, (p, u) => p.press(u)], ['scroll', (k, K) => K.scroll(k, { text: k.t('族谱', 'Lineage') }), 4, (p, u) => p.open(u)], ['folder', (k, K) => K.folder(k, { text: k.t('法律', 'Laws') }), 3.2, (p, u) => p.open(u)],
    ['lawBook', (k, K) => K.lawBook(k, { text: k.t('法律', 'Law'), pen: true }), 3.6],
  ],
  '机关二': [
    ['calendar', (k, K) => K.calendar(k, { n: 24, text: '48' }), 5, (p, u) => p.turn(u)], ['tally', (k, K) => K.tally(k, { mark: 0.5 }), 7.4, (p, u) => p.set(u)], ['pusher', (k, K) => K.pusher(k, { len: 4 }), 6, (p, u) => p.set(u)], ['wheel', (k, K) => K.wheel(k, {}), 4, (p, u) => p.turn(u * 90)],
    ['wheel 平放', (k, K) => K.wheel(k, { flat: true }), 4, (p, u) => p.turn(u * 90)], ['tag', (k, K) => K.tag(k, { texts: [k.t('不签', 'No'), k.t('批准', 'Yes')] }), 4, (p, u) => p.swing(u * 0.3)], ['tube', (k, K) => K.tube(k, [[-2.4, 0, 0], [-2.4, 3, 0], [2.4, 3, 0], [2.4, 0.2, 0]]), 6, (p, u) => p.run(u)], ['bellows', (k, K) => K.bellows(k, {}), 4.4, (p, u) => p.set(0.14 + u * 2.6)],
    ['riser', (k, K) => K.riser(k, [-2.2, 0, 0], [2.2, 0.6, 0], 3.4), 6, (p, u) => { p.set(0, u * 0.8, u * 0.4); p.run(u); }], ['aim strut', (k, K) => { const p = k.part('rod'); p.put(K.ball([-1.6, 0.4, 0], 0.2, 'ochre')); p.joint('end').put(K.ball([0, 0, 0], 0.2, 'ochre')); p.joint('rod').put(K.strut(0.18, 'blue')); return p; }, 4.4, (p, u, K) => { const b = [1.6, 0.4 + u * 1.8, 0]; p.on.end.m = K.T(...b); p.on.rod.m = K.aim([-1.6, 0.4, 0], b); }],
  ],
  '场景': [
    ['patch 水', (k, K) => K.patch(k, K.ngon(0, 0, 2.4, 20)), 6], ['stairs', (k, K) => K.stairs(k, {}), 3.4], ['bridge', (k, K) => K.bridge(k, {}), 6],
    ['tree 纸锥', (k, K) => K.tree(k, {}), 3.6], ['tree 圆球', (k, K) => K.tree(k, { kind: 'round', m: 'moss' }), 3.6], ['tree 叶片', (k, K) => K.tree(k, { kind: 'leaf', m: 'ochre' }), 3.6], ['lamp', (k, K) => K.lamp(k, {}), 3],
    ['poster', (k, K) => K.poster(k, K.circ(0, 0, 1.4, 40), { m: 'clay' }), 8], ['screen', (k, K) => K.screen(k, {}), 12], ['pebbles', (k, K) => K.pebbles(k, [[-0.7, 0], [0, 0.4], [0.6, -0.2], [0.9, 0.5]]), 3],
  ],
  '转盘': [['turntable', (k, K) => { K.turntable(k, {}); return k.part('disc'); }, 5]],
};
