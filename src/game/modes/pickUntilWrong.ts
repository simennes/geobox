import type { CategoryId, PartyPickView } from '../../shared/types';
import { COUNTRIES, COUNTRY_BY_CODE, isWellKnownCountry, speaksLanguage, type Country } from '../content/countries';
import { COUNTRY_SETS } from '../content/sets';
import type { Mode } from '../mode';
import { addPartyPlayer, advancePartyRound, createPartyRound, finishPartyRound, recordPartyAnswer, revealPartyAnswers, settlePartyReveal, toPartyView, type PartyRound } from './party';
import { pickRandom, RuleError, sample, shuffle, type Rng } from '../util';

const OPTION_COUNT = 16;
const MAX_CORRECT = 9;

interface PickOption {
  country: Country;
  correct: boolean;
  state: 'open' | 'correct' | 'wrong';
  pickedBy: string[];
}

interface PickTopic {
  id: string;
  title: string;
  category?: CategoryId;
  /** Returns the question and the countries that are correct answers. */
  build(rng: Rng): { question: string; members: Country[] };
}

const byPredicate = (id: string, title: string, question: string, test: (c: Country) => boolean): PickTopic => ({
  id,
  title,
  build: () => ({ question, members: COUNTRIES.filter(test) }),
});

const PICK_TOPICS: PickTopic[] = [
  {
    id: 'neighbours',
    title: 'Neighbours',
    build(rng) {
      const country = pickRandom(
        COUNTRIES.filter((c) => c.borders.length >= 4 && isWellKnownCountry(c)),
        rng,
      );
      return { question: `Which countries border ${country.name}?`, members: country.borders.map((b) => COUNTRY_BY_CODE.get(b)!).filter(Boolean) };
    },
  },
  ...COUNTRY_SETS.map((set) => ({
    id: set.id,
    title: set.description,
    category: set.category,
    build: () => ({ question: `${set.description}?`, members: set.codes.map((c) => COUNTRY_BY_CODE.get(c)!).filter(Boolean) }),
  })),
  byPredicate('landlocked', 'Landlocked countries', 'Which countries are landlocked?', (c) => c.landlocked),
  byPredicate('spanish', 'Spanish-speaking countries', 'Where is Spanish an official language?', (c) => speaksLanguage(c, 'Spanish')),
  byPredicate('french', 'French-speaking countries', 'Where is French an official language?', (c) => speaksLanguage(c, 'French')),
  byPredicate('arabic', 'Arabic-speaking countries', 'Where is Arabic an official language?', (c) => speaksLanguage(c, 'Arabic')),
  byPredicate('noBorders', 'Countries without land borders', 'Which countries have no land borders?', (c) => c.borders.length === 0 && isWellKnownCountry(c)),
];

const TOPIC_BY_ID = new Map(PICK_TOPICS.map((t) => [t.id, t]));

/** Wrong options come from the same continents as the right ones, so the grid isn't trivial. */
function buildOptions(members: Country[], rng: Rng): PickOption[] {
  const memberCodes = new Set(members.map((m) => m.code));
  const correct = sample(members, Math.min(MAX_CORRECT, members.length, OPTION_COUNT - 4), rng);
  const continents = new Set(correct.map((c) => c.continent));
  const decoys = shuffle(
    COUNTRIES.filter((c) => !memberCodes.has(c.code) && isWellKnownCountry(c)),
    rng,
  ).sort((a, b) => Number(continents.has(b.continent)) - Number(continents.has(a.continent)));
  const wrong = decoys.slice(0, OPTION_COUNT - correct.length);
  return shuffle(
    [...correct.map((country) => ({ country, correct: true })), ...wrong.map((country) => ({ country, correct: false }))],
    rng,
  ).map((o) => ({ ...o, state: 'open' as const, pickedBy: [] }));
}

interface PickRound {
  question: string;
  options: PickOption[];
  party: PartyRound<number>;
}

function revealPicks(round: PickRound): void {
  if (round.party.stage !== 'answer') return;
  revealPartyAnswers(round.party, (index) => {
    const option = round.options[index];
    return { correct: option.correct, text: option.country.name };
  });
  for (const [playerId, index] of Object.entries(round.party.answers)) {
    const option = round.options[index];
    option.state = option.correct ? 'correct' : 'wrong';
    option.pickedBy.push(playerId);
  }
  settlePartyReveal(round.party, round.options.every((o) => !o.correct || o.state === 'correct'));
}

export const pickUntilWrongMode: Mode<PickRound> = {
  id: 'pickUntilWrong',
  name: 'Pick until wrong',
  description: 'Everyone picks a right answer from the grid at once. A wrong pick knocks you out.',
  metricLabel: 'correct picks',
  topics: PICK_TOPICS.map((t) => ({ id: t.id, title: t.title, category: t.category })),
  start(topicId, ctx) {
    const topic = TOPIC_BY_ID.get(topicId);
    if (!topic) throw new RuleError('Unknown topic');
    const { question, members } = topic.build(ctx.rng);
    return { question, options: buildOptions(members, ctx.rng), party: createPartyRound(ctx) };
  },
  act(round, playerId, action, now) {
    if (action.type !== 'pick') throw new RuleError('Pick an option');
    if (round.options[action.index]?.state !== 'open') throw new RuleError('That one is taken');
    recordPartyAnswer(round.party, playerId, action.index, now, () => revealPicks(round));
  },
  timeout: (round) => revealPicks(round),
  deadline: (round) => round.party.deadline,
  advance: (round, now) => advancePartyRound(round.party, now),
  isFinished: (round) => round.party.stage === 'done',
  finish: (round) => finishPartyRound(round.party),
  addPlayer: (round, playerId) => addPartyPlayer(round.party, playerId),
  metrics: (round) => round.party.scores,
  view(round): PartyPickView {
    const showMissed = round.party.closing || round.party.stage === 'done';
    return {
      kind: 'partyPick',
      ...toPartyView(round.party),
      question: round.question,
      options: round.options.map((o) => ({
        label: o.country.name,
        flagCode: o.country.code,
        state: showMissed && o.correct && o.state === 'open' ? 'missed' : o.state,
        pickedBy: o.pickedBy[0],
        pickers: o.pickedBy,
      })),
    };
  },
  missed: (round) => round.options.filter((o) => o.correct && o.state === 'open').map((o) => o.country.name),
};
