import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { translateGameText, translatePublicGame } from '../shared/i18n';
import type { PublicRound } from '../shared/types';
import { act, addPlayer, createGame, handleDeadline, pickTile, playTopic, skipIntro, startGame, toPublicState, updateSettings } from '../game/rules';
import { SURVEY_TOPICS } from '../game/content/pointlessSurvey';
import { MODES } from '../game/modes';
import { createSeededRng } from '../game/util';
import { MODE_INTRO_TIPS } from '../shared/modeIntro';
import { RoundIntro } from './components/RoundIntro';
import { RoundStage } from './components/RoundStage';
import { setUiLanguage } from './i18n';
import { RoundControls } from './phone/RoundControls';

describe('Norwegian game screens', () => {
  it('renders translated introductions for every mode on both host and phone', () => {
    vi.stubGlobal('document', { documentElement: { lang: 'en' } });
    try {
      setUiLanguage('nb');
      const now = Date.now();
      for (const mode of MODES) {
        const state = createGame();
        addPlayer(state, { id: 'p1', name: 'One', avatar: '' });
        addPlayer(state, { id: 'p2', name: 'Two', avatar: '' });
        updateSettings(state, { language: 'nb' });
        startGame(state, createSeededRng(1));
        Object.assign(state.board[0], { modeId: mode.id, topicId: mode.topics[0].id, topicTitle: mode.topics[0].title });
        pickTile(state, null, state.board[0].id, createSeededRng(2), now);
        const intro = toPublicState(state, now).intro!;
        const tip = MODE_INTRO_TIPS[mode.id];
        if (!tip) throw new Error(`Missing introduction tip for ${mode.id}`);
        const translatedTip = translateGameText(tip, 'nb');
        expect(translatedTip, mode.id).not.toBe(tip);
        for (const compact of [false, true]) {
          const html = renderToStaticMarkup(createElement(RoundIntro, { intro, compact }));
          expect(html, mode.id).toContain('Slik spiller du');
          expect(html, mode.id).toContain(intro.modeName);
          expect(html, mode.id).toContain(translatedTip);
          expect(html, mode.id).toContain('Eksempel på oppsett');
          expect(html, mode.id).toContain('Verten starter runden når alle er klare.');
          expect(html, mode.id).not.toContain('Starter om');
          expect(html, mode.id).not.toContain('Example layout');
          expect(html, mode.id).not.toContain('Your answer');
          expect(html, mode.id).not.toContain('Item A');
          expect(html, mode.id).not.toContain('Item B');
        }
      }
    } finally {
      setUiLanguage('en');
      vi.unstubAllGlobals();
    }
  });

  it('does not retranslate song titles on the ranking line', () => {
    vi.stubGlobal('document', { documentElement: { lang: 'en' } });
    try {
      setUiLanguage('nb');
      const round: PublicRound = {
        number: 1, appeals: [], modeId: 'timeline', modeName: 'Timeline', description: '', topicTitle: '', category: 'history', doubledPlayerIds: [], doubleOpenUntil: 0, turnSeconds: 30,
        view: {
          kind: 'ranking', question: 'Timeline', lowLabel: 'Lowest', highLabel: 'Highest',
          turn: { activePlayerId: null, nextPlayerId: null, paused: false, closing: false, order: [], eliminated: [], correct: {}, deadline: null, lastEvent: null },
          line: [{ label: '2 Hearts', display: '2000' }],
          current: { label: 'Mystery song', audioId: '123' },
        },
      };
      const html = renderToStaticMarkup(createElement(RoundStage, {
        round: translatePublicGame(round, 'nb'), players: [], clockOffset: 0, turnMs: 30_000,
      }));
      expect(html).toContain('2 Hearts');
      expect(html).not.toContain('2 hjerter');
    } finally {
      setUiLanguage('en');
      vi.unstubAllGlobals();
    }
  });

  it('shows Norwegian Party Mode screens and preserves submitted answers', () => {
    vi.stubGlobal('document', { documentElement: { lang: 'en' } });
    try {
      setUiLanguage('nb');
      const state = createGame();
      for (let i = 1; i <= 6; i++) addPlayer(state, { id: `p${i}`, name: `Player ${i}`, avatar: '' });
      updateSettings(state, { language: 'nb', partyMode: true });
      startGame(state, createSeededRng(1));
      Object.assign(state.board[0], { modeId: 'grid', topicId: 'general' });
      pickTile(state, null, state.board[0].id, createSeededRng(2), 0);
      skipIntro(state, 0);
      let publicState = toPublicState(state, 0);
      const host = renderToStaticMarkup(createElement(RoundStage, {
        round: publicState.round!, players: publicState.players, clockOffset: 0, turnMs: 60_000,
      }));
      const phone = renderToStaticMarkup(createElement(RoundControls, {
        state: publicState, me: publicState.players[0], clockOffset: 0,
      }));
      expect(host).toContain('Fyll rutenettet sammen');
      expect(publicState.round?.description).toContain('Alle velger en rute samtidig');
      expect(phone).toContain('Trykk på en tom firkant.');
      for (let i = 1; i <= 6; i++) act(state, `p${i}`, { type: 'answer', text: 'norge', cell: 0 }, 1);
      publicState = toPublicState(state, 1);
      const view = publicState.round!.view;
      if (view.kind !== 'partyGrid' || !view.reveal) throw new Error('Expected party grid reveal');
      expect(view.reveal.answers.p1.text).toBe('norge');
      const reveal = renderToStaticMarkup(createElement(RoundStage, {
        round: publicState.round!, players: publicState.players, clockOffset: 0, turnMs: 60_000,
      }));
      expect(reveal).toContain('norge');
      expect(reveal).toContain('Rute');
    } finally {
      setUiLanguage('en');
      vi.unstubAllGlobals();
    }
  });

  // Skipped while Pointless is switched off (see game/modes/index.ts).
  it.skip('shows Norwegian survey instructions, results and unlisted answers for 11 players', () => {
    vi.stubGlobal('document', { documentElement: { lang: 'en' } });
    try {
      setUiLanguage('nb');
      const state = createGame();
      for (let i = 1; i <= 11; i++) addPlayer(state, { id: `p${i}`, name: `Player ${i}`, avatar: '' });
      updateSettings(state, { language: 'nb', partyMode: true, debug: true });
      startGame(state, createSeededRng(1));
      playTopic(state, 'pointless', 'survey-nature', createSeededRng(2), 0);
      skipIntro(state, 0);
      const initial = toPublicState(state, 0);
      const view = initial.round!.view;
      if (view.kind !== 'pointless') throw new Error('Expected survey question');
      const question = SURVEY_TOPICS.flatMap((topic) => topic.questions).find((entry) => translateGameText(entry.prompt, 'nb') === view.prompt)!;
      const rare = question.answers.find((answer) => answer.named === 0)!;
      const phone = renderToStaticMarkup(createElement(RoundControls, { state: initial, me: initial.players[0], clockOffset: 0 }));
      expect(phone).toContain('20 deltakere i Storbritannia');
      expect(phone).toContain('Bare svar som finnes i spillets svarliste');
      expect(phone).not.toContain('UK participants');

      act(state, 'p1', { type: 'answer', text: rare.labelNb }, 1);
      act(state, 'p2', { type: 'answer', text: 'NotAnAnimalXYZ' }, 1);
      handleDeadline(state, 30_000);
      const revealed = toPublicState(state, 30_000);
      const host = renderToStaticMarkup(createElement(RoundStage, {
        round: revealed.round!, players: revealed.players, clockOffset: 0, turnMs: 30_000,
      }));
      const winnerPhone = renderToStaticMarkup(createElement(RoundControls, { state: revealed, me: revealed.players[0], clockOffset: 0 }));
      const unlistedPhone = renderToStaticMarkup(createElement(RoundControls, { state: revealed, me: revealed.players[1], clockOffset: 0 }));
      expect(host).toContain('Player 11');
      expect(host).toContain('NotAnAnimalXYZ');
      expect(host).toContain('Ikke i listen');
      expect(winnerPhone).toContain('Sjeldent svar! 0%');
      expect(unlistedPhone).toContain('NotAnAnimalXYZ');
      expect(unlistedPhone).toContain('finnes ikke i svarlisten');
      expect(unlistedPhone).not.toContain('is not in the answer list');
    } finally {
      setUiLanguage('en');
      vi.unstubAllGlobals();
    }
  });
});
