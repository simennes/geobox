import type { CategoryId } from '../../shared/types';

/** Hand-curated memberships, as of 2026. Country codes are ISO 3166-1 alpha-2. */
export interface CountrySet {
  id: string;
  category?: CategoryId;
  /** Shown as "Countries that ..." or similar prompts. */
  description: string;
  /** "the only one that is ..." phrase for odd-one-out explanations. */
  memberPhrase: string;
  nonMemberPhrase: string;
  codes: string[];
}

const words = (text: string) => text.trim().split(/\s+/);

export const COUNTRY_SETS: CountrySet[] = [
  {
    id: 'eu',
    description: 'Members of the European Union',
    memberPhrase: 'in the EU',
    nonMemberPhrase: 'not in the EU',
    codes: words('at be bg hr cy cz dk ee fi fr de gr hu ie it lv lt lu mt nl pl pt ro sk si es se'),
  },
  {
    id: 'nato',
    description: 'Members of NATO',
    memberPhrase: 'in NATO',
    nonMemberPhrase: 'not in NATO',
    codes: words('al be bg ca hr cz dk ee fi fr de gr hu is it lv lt lu me nl mk no pl pt ro sk si es se tr gb us'),
  },
  {
    id: 'schengen',
    description: 'Countries in the Schengen Area',
    memberPhrase: 'in Schengen',
    nonMemberPhrase: 'not in Schengen',
    codes: words('at be bg hr cz dk ee fi fr de gr hu is it lv li lt lu mt nl no pl pt ro sk si es se ch'),
  },
  {
    id: 'euro',
    description: 'Countries that use the euro',
    memberPhrase: 'using the euro',
    nonMemberPhrase: 'not using the euro',
    codes: words('at be bg hr cy ee fi fr de gr ie it lv lt lu mt nl pt sk si es me xk ad mc sm va'),
  },
  {
    id: 'commonwealth',
    description: 'Members of the Commonwealth',
    memberPhrase: 'in the Commonwealth',
    nonMemberPhrase: 'not in the Commonwealth',
    codes: words(
      'ag au bs bd bb bz bw bn cm ca cy dm sz fj ga gm gh gd gy in jm ke ki ls mw my mv mt mu mz na nr nz ng pk pg rw kn lc vc ws sc sl sg sb za lk tz tg to tt tv ug gb vu zm',
    ),
  },
  {
    id: 'monarchy',
    description: 'Countries with a king, queen or other monarch',
    memberPhrase: 'a monarchy',
    nonMemberPhrase: 'not a monarchy',
    codes: words(
      'ad bh be bt bn kh dk sz jp jo kw ls li lu my mc ma nl no om qa sa es se th to ae gb va ag au bs bz ca gd jm nz pg kn lc vc sb tv',
    ),
  },
  {
    id: 'nuclear',
    description: 'Countries with nuclear weapons',
    memberPhrase: 'a nuclear power',
    nonMemberPhrase: 'without nuclear weapons',
    codes: words('us ru gb fr cn in pk kp il'),
  },
  {
    id: 'driveLeft',
    description: 'Countries that drive on the left',
    memberPhrase: 'driving on the left',
    nonMemberPhrase: 'driving on the right',
    codes: words(
      'gb ie mt cy au nz jp in pk bd lk np bt mv id my sg bn th tl za bw ls sz na zw zm mw mz ke ug tz mu sc jm bs bb tt gy sr ag dm gd kn lc vc fj pg sb ki ws to tv nr',
    ),
  },
  {
    id: 'summerOlympics',
    category: 'sport',
    description: 'Countries that have hosted the Summer Olympics',
    memberPhrase: 'a Summer Olympics host',
    nonMemberPhrase: 'never a Summer Olympics host',
    codes: words('gr fr us gb se be nl de fi au it jp mx ca ru kr es cn br'),
  },
  {
    id: 'worldCup',
    category: 'sport',
    description: "Countries that have hosted the men's football World Cup",
    memberPhrase: 'a World Cup host',
    nonMemberPhrase: 'never a World Cup host',
    codes: words('uy it fr br ch se cl gb mx de ar es us kr jp za ru qa ca'),
  },
  {
    id: 'eurovision',
    category: 'music',
    description: 'Countries that have won Eurovision',
    memberPhrase: 'a Eurovision winner',
    nonMemberPhrase: 'never a Eurovision winner',
    codes: words('ch nl fr lu gb es mc il ie se de no dk ee lv tr ua gr fi rs ru az it pt at be'),
  },
  {
    id: 'opec',
    description: 'Members of OPEC',
    memberPhrase: 'in OPEC',
    nonMemberPhrase: 'not in OPEC',
    codes: words('dz cg gq ga ir iq kw ly ng sa ae ve'),
  },
  {
    id: 'g20',
    description: 'Countries in the G20',
    memberPhrase: 'in the G20',
    nonMemberPhrase: 'not in the G20',
    codes: words('ar au br ca cn fr de in id it jp kr mx ru sa za tr gb us'),
  },
];

export const COUNTRY_SET_BY_ID = new Map(COUNTRY_SETS.map((s) => [s.id, s]));
