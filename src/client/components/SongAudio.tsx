import { translateUiText } from '../i18n';
import { Music, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

/** Plays a Deezer preview on the TV, restarting whenever playKey changes and stopping after maxSeconds. */
export function SongAudio({ audioId, playKey, maxSeconds }: { audioId: string; playKey: string; maxSeconds?: number }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);

  const play = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    audio
      .play()
      .then(() => setBlocked(false))
      .catch(() => setBlocked(true));
  };

  useEffect(play, [audioId, playKey]);
  useEffect(() => () => audioRef.current?.pause(), []);

  return (
    <div className="flex items-center gap-3">
      <audio
        ref={audioRef}
        src={`/api/preview/${audioId}`}
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => {
          if (maxSeconds !== undefined && e.currentTarget.currentTime >= maxSeconds) e.currentTarget.pause();
        }}
      />
      <div className={`flex h-28 w-28 items-center justify-center rounded-full bg-white/10 ${playing ? 'animate-pulse ring-4 ring-amber/60' : ''}`}>
        <Music size={56} className={playing ? 'text-amber' : 'text-white/50'} />
      </div>
      <button onClick={play} className="panel flex items-center gap-2 rounded-full px-4 py-2 font-bold text-white/80">
        <RotateCcw size={18} />
        {blocked ? translateUiText('Tap to play') : translateUiText('Replay')}
      </button>
    </div>
  );
}
