/* 对比开始页上现成的几对。每对写一句看什么，只写事实；fact 是这句话说到的分类，tests/compare.mjs 会拿它和资料核对。 */
import type { Bi } from '../types';

/** up、down 是拉杆的分型，其余的键是分簇项 */
type Fact = Record<string, string>;
export interface Pair { a: string; b: string; say: Bi; fact: [Fact, Fact] }
export const PAIRS: Pair[] = [
  { a: 'DE', b: 'ES', fact: [{ down: 'constructiveVote' }, { down: 'constructiveVote' }], say: { zh: '两国的议会要让政府离任，都得同时定下接任的人。看接任的人在哪一步定下来。', en: 'In both countries parliament must settle on a successor to remove the government. Look for the step where that happens.' } },
  { a: 'GB', b: 'JP', fact: [{ up: 'criterionBound', headOrigin: 'hereditaryHead' }, { up: 'electedInParliament', headOrigin: 'hereditaryHead' }], say: { zh: '英国的首相按惯例由君主任命，人选要得到议会多数支持；日本的首相由国会投票指名。', en: 'By convention the British monarch appoints a Prime Minister who has majority support in parliament. In Japan the Diet votes on who it will be.' } },
  { a: 'US', b: 'FR', fact: [{ up: 'specialElectors', officeRole: 'headOfGovernmentRole' }, { up: 'appointmentBy', headOrigin: 'voterChosenHead' }], say: { zh: '美国的总统自己领导政府；法国有总统，也有总统任命的总理。', en: 'In the United States the President leads the government. France has a President and also a Prime Minister, whom the President appoints.' } },
  { a: 'NO', b: 'SE', fact: [{ up: 'criterionBound', headOrigin: 'hereditaryHead' }, { up: 'electedInParliament', headOrigin: 'hereditaryHead' }], say: { zh: '两国的国家元首都是世袭的。挪威的首相由国王或女王任命，瑞典的首相由议会投票选出。', en: 'In both countries the head of state inherits the office. Norway’s Prime Minister is appointed by the King or Queen, and Sweden’s is chosen by a vote in parliament.' } },
  { a: 'CN', b: 'VN', fact: [{ up: 'electedInParliament' }, { up: 'electedInParliament' }], say: { zh: '两国的总理都由国家主席提名，再由议会投票决定。看投票以后还有哪几步。', en: 'In both countries the President nominates the head of government and parliament decides by vote. Look for the steps that follow.' } },
  { a: 'ZA', b: 'BW', fact: [{ up: 'electedInParliament' }, { up: 'withParliamentBallot' }], say: { zh: '两国的选民都不单独投总统的票。南非的总统由议会选出，博茨瓦纳的总统由议会选举的结果决定。', en: 'In neither country do voters cast a separate ballot for President. South Africa’s parliament elects one, and in Botswana the vote for parliament decides.' } },
];
