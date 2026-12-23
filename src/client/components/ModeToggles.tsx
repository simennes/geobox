import { translateUiText } from '../i18n';
import type { ModeId, PublicState, Settings } from '../../shared/types';
import { MODE_ACCENTS, MODE_ICONS } from './ui';

/** Lets the host switch modes off before the game starts; at least one stays on. */
export function ModeToggles({ settings, modes, onChange }: { settings: Settings; modes: PublicState['modes']; onChange: (disabledModes: ModeId[]) => void }) {
  const enabledCount = modes.length - settings.disabledModes.length;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-white/80">{translateUiText("Modes")}</span>
      <div className="flex flex-wrap gap-1.5">
        {modes.map(({ id, modeName }) => {
          const Icon = MODE_ICONS[id];
          const on = !settings.disabledModes.includes(id);
          return (
            <button
              key={id}
              onClick={() => onChange(on ? [...settings.disabledModes, id] : settings.disabledModes.filter((m) => m !== id))}
              disabled={on && enabledCount === 1}
              aria-pressed={on}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-bold ${on ? 'text-ink' : 'bg-white/10 text-white/40 line-through'}`}
              style={on ? { background: MODE_ACCENTS[id] } : undefined}
            >
              <Icon size={16} strokeWidth={2.5} />
              {modeName}
            </button>
          );
        })}
      </div>
    </div>
  );
}
