import { geoGraticule10, geoPath } from 'd3-geo';
import { ArrowDown, ArrowRight, ArrowUp, Check, MapPin } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ModeId } from '../../shared/types';
import { translateUiText } from '../i18n';
import { createGlobeProjection, getInitialGlobeView, GLOBE_HEIGHT, MAP_WIDTH, useSourceFeatures } from '../map';
import { Flag, MODE_ACCENTS, MODE_ICONS } from './ui';

function AnswerField({ value }: { value?: string }) {
  return (
    <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/20 bg-ink/60 p-2">
      <span className={`min-w-0 flex-1 px-2 text-left ${value ? 'font-bold' : 'text-white/40'}`}>{value ?? translateUiText('Your answer')}</span>
      <span className="rounded-lg bg-teal px-3 py-2 font-bold text-ink">{translateUiText('Go')}</span>
    </div>
  );
}

function LinePreview({ timeline, accent }: { timeline: boolean; accent: string }) {
  return (
    <div className="py-3">
      <div className="mx-auto mb-3 w-fit rounded-xl border-2 px-4 py-2 text-center font-bold" style={{ borderColor: accent, background: `${accent}18` }}>
        {timeline ? translateUiText('First airplane') : translateUiText('New item')}
      </div>
      <ArrowDown className="mx-auto mb-3" style={{ color: accent }} aria-hidden="true" />
      <div className="relative grid grid-cols-[1fr_0.65fr_1fr] items-center gap-2">
        <div className="absolute inset-x-0 top-1/2 h-0.5 bg-white/20" />
        <div className="panel relative rounded-xl p-3 text-center">
          <div className="text-sm font-bold">{timeline ? translateUiText('Telephone') : translateUiText('Item A')}</div>
          <div className="mt-1 text-xl font-extrabold text-white/60">{timeline ? '1876' : '10'}</div>
        </div>
        <div className="relative rounded-xl border-2 border-dashed py-4 text-center text-xl font-bold" style={{ borderColor: accent, color: accent }}>?</div>
        <div className="panel relative rounded-xl p-3 text-center">
          <div className="text-sm font-bold">{timeline ? translateUiText('Moon landing') : translateUiText('Item B')}</div>
          <div className="mt-1 text-xl font-extrabold text-white/60">{timeline ? '1969' : '40'}</div>
        </div>
      </div>
      <div className="mt-3 flex justify-between text-xs font-bold uppercase tracking-wider text-white/50">
        <span>{translateUiText(timeline ? 'Earliest' : 'Lowest')}</span>
        <span>{translateUiText(timeline ? 'Latest' : 'Highest')}</span>
      </div>
    </div>
  );
}

function MapPreview({ modeId, accent }: { modeId: ModeId; accent: string }) {
  const features = useSourceFeatures('worldCoarse');
  const projection = createGlobeProjection(getInitialGlobeView('world'));
  const path = geoPath(projection);
  const pin = projection([12, 58]);
  return (
    <svg viewBox={`0 0 ${MAP_WIDTH} ${GLOBE_HEIGHT}`} className="mx-auto max-h-72 w-full" aria-label={translateUiText('Example map')}>
      <path d={path({ type: 'Sphere' }) ?? ''} fill="#24313f" stroke="#ffffff22" strokeWidth="3" />
      <path d={path(geoGraticule10()) ?? ''} fill="none" stroke="#ffffff10" strokeWidth="2" />
      {features?.map((feature) => (
        <path
          key={feature.id}
          d={path(feature.geometry) ?? ''}
          fill={modeId !== 'mapPin' && ['no', 'se'].includes(feature.id) ? '#8fdcc2' : modeId === 'minefield' && feature.id === 'fi' ? '#fb7185' : '#4a5868'}
          stroke="#1c2128"
          strokeWidth="1.5"
        />
      ))}
      {pin && (
        <g transform={`translate(${pin[0]}, ${pin[1]})`}>
          <circle r="20" fill={`${accent}33`} />
          <MapPin x="-30" y="-60" width="60" height="60" fill={accent} stroke="#1c2128" strokeWidth="2" />
        </g>
      )}
    </svg>
  );
}

export function RoundIntroPreview({ modeId }: { modeId: ModeId }) {
  const accent = MODE_ACCENTS[modeId];
  let preview: ReactNode;
  switch (modeId) {
    case 'top10':
      preview = (
        <div className="grid grid-flow-col grid-cols-2 grid-rows-5 gap-2">
          {Array.from({ length: 10 }, (_, index) => (
            <div key={index} className={`flex items-center gap-2 rounded-xl border p-3 ${index === 2 ? 'border-teal/60 bg-teal/15' : 'border-white/10 bg-white/5'}`}>
              <span className="w-5 font-extrabold text-white/50">{index + 1}</span>
              <span className="min-w-0 flex-1 text-sm font-bold">{index === 2 ? translateUiText('Answer') : '???'}</span>
              {index === 2 && <Check size={16} className="text-teal" aria-hidden="true" />}
            </div>
          ))}
        </div>
      );
      break;
    case 'timeline':
    case 'ranking':
      preview = <LinePreview timeline={modeId === 'timeline'} accent={accent} />;
      break;
    case 'mapPin':
    case 'findOnMap':
    case 'minefield':
      preview = <MapPreview modeId={modeId} accent={accent} />;
      break;
    case 'grid':
      preview = (
        <>
          <p className="mb-2 text-center text-xs font-bold text-white/50">{translateUiText('First letter')}</p>
          <div className="grid grid-cols-[auto_repeat(3,minmax(0,1fr))] gap-2 text-center text-sm">
            <span />
            {['N', 'S', 'K'].map((letter) => <span key={letter} className="p-2 font-extrabold">{letter}</span>)}
            {['Europe', 'Asia', 'Africa'].map((continent, row) => (
              <div key={continent} className="contents">
                <span className="self-center text-xs font-bold text-white/60">{translateUiText(continent)}</span>
                {[0, 1, 2].map((column) => (
                  <div key={column} className={`flex min-h-14 items-center justify-center rounded-lg border text-xs font-bold ${row === 0 && column === 0 ? 'border-teal/60 bg-teal/15 text-teal' : 'border-white/15 bg-white/5 text-white/30'}`}>
                    {row === 0 && column === 0 ? translateUiText('Norway') : '+'}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <AnswerField />
        </>
      );
      break;
    case 'higherLower':
      preview = (
        <>
          <div className="grid grid-cols-2 gap-3 text-center">
            {[['Item A', '10'], ['Item B', '?']].map(([label, value]) => (
              <div key={label} className="panel rounded-2xl p-5">
                <p className="text-sm font-bold text-white/60">{translateUiText(label)}</p>
                <p className="mt-3 text-4xl font-extrabold" style={{ color: accent }}>{value}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 font-bold">
            <div className="flex items-center justify-center gap-2 rounded-xl bg-teal/20 p-3 text-teal"><ArrowUp size={20} />{translateUiText('Higher')}</div>
            <div className="flex items-center justify-center gap-2 rounded-xl bg-coral/20 p-3 text-coral"><ArrowDown size={20} />{translateUiText('Lower')}</div>
          </div>
        </>
      );
      break;
    case 'pointless':
      preview = (
        <div className="space-y-4">
          {[0, 8, 35].map((percent, index) => (
            <div key={percent}>
              <div className="mb-1 flex justify-between text-sm font-bold">
                <span>{translateUiText('Answer')} {String.fromCharCode(65 + index)}</span>
                <span className={index === 0 ? 'text-teal' : 'text-white/60'}>{percent}%</span>
              </div>
              <div className="h-5 rounded-full bg-white/10">
                <div className="h-full rounded-full" style={{ width: `${Math.max(4, percent * 2)}%`, background: index === 0 ? accent : '#ffffff55' }} />
              </div>
            </div>
          ))}
          <p className="text-center text-sm font-bold text-teal">{translateUiText('The rarest answer wins')}</p>
          <AnswerField />
        </div>
      );
      break;
    case 'pickUntilWrong':
      preview = (
        <div className="grid grid-cols-2 gap-3">
          {['Norway', 'Sweden', 'Finland', 'Denmark'].map((country, index) => (
            <div key={country} className={`rounded-xl border p-4 text-center font-bold ${index === 0 ? 'border-coral bg-coral/15' : 'border-white/15 bg-white/5'}`}>
              {translateUiText(country)}
              {index === 0 && <div className="mt-2 flex justify-center gap-1"><span className="h-3 w-3 rounded-full bg-teal" /><span className="h-3 w-3 rounded-full bg-amber" /></div>}
            </div>
          ))}
        </div>
      );
      break;
    case 'nameIt':
      preview = <><Flag code="no" className="mx-auto h-24" /><AnswerField value={translateUiText('Norway')} /></>;
      break;
    case 'closestGuess':
      preview = (
        <>
          <div className="panel rounded-2xl p-4 text-center text-4xl font-extrabold" style={{ color: accent }}>42</div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center font-bold">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((number) => <span key={number} className="rounded-lg bg-white/10 p-2">{number}</span>)}
          </div>
          <AnswerField value="42" />
        </>
      );
      break;
    case 'listRace':
    case 'letterChallenge':
    case 'neighbourChain':
      preview = (
        <>
          {modeId === 'letterChallenge' && <p className="mb-4 text-center text-4xl font-extrabold" style={{ color: accent }}>N</p>}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {['Norway', modeId === 'letterChallenge' ? 'Nepal' : 'Sweden'].map((country, index) => (
              <div key={country} className="contents">
                {index > 0 && modeId === 'neighbourChain' && <ArrowRight size={20} className="text-white/50" />}
                <span className="rounded-full bg-teal/15 px-4 py-2 font-bold text-teal">{translateUiText(country)}</span>
              </div>
            ))}
          </div>
          <AnswerField />
        </>
      );
      break;
    default: {
      const Icon = MODE_ICONS[modeId];
      preview = <Icon size={100} className="mx-auto" style={{ color: accent }} />;
    }
  }
  return (
    <figure className="w-full rounded-3xl border bg-ink/60 p-5 text-left shadow-2xl" style={{ borderColor: `${accent}55` }}>
      <figcaption className="mb-5 text-xs font-bold uppercase tracking-widest text-white/50">{translateUiText('Example layout')}</figcaption>
      {preview}
    </figure>
  );
}
