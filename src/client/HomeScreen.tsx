import { Smartphone, Tv, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { HomeGlobe } from './components/HomeGlobe';
import { PatchNotes } from './components/PatchNotes';
import { Backdrop, Logo } from './components/ui';
import { translateUiText } from './i18n';
import { HostLobbyButton, JoinCodeForm } from './LobbyGate';

function StartCard({ icon: Icon, accent, title, text, children }: { icon: LucideIcon; accent: string; title: string; text: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-3xl p-4 lg:flex-1 lg:p-5 xl:p-6" style={{ background: `color-mix(in srgb, ${accent} 13%, #1c2128)`, boxShadow: `inset 0 0 0 2px color-mix(in srgb, ${accent} 45%, transparent), 0 16px 40px rgba(0,0,0,.3)` }}>
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-ink 2xl:h-14 2xl:w-14" style={{ background: accent }}>
          <Icon className="h-6 w-6 2xl:h-8 2xl:w-8" strokeWidth={2.3} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold leading-tight 2xl:text-2xl">{title}</h2>
          <p className="text-sm leading-snug text-white/65 2xl:text-base">{text}</p>
        </div>
      </div>
      <div className="mt-auto flex flex-col gap-3">{children}</div>
    </section>
  );
}

export function HomeScreen() {
  return (
    <Backdrop>
      <main className="mx-auto flex min-h-dvh max-w-[110rem] flex-col gap-3 overflow-hidden px-4 py-4 lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:grid-rows-[1fr_auto_auto_1fr] lg:gap-x-10 lg:gap-y-6 lg:px-12 xl:gap-y-[4dvh]">
        <header className="text-center lg:row-start-2 lg:text-left">
          <Logo className="text-5xl lg:text-7xl xl:text-8xl 2xl:text-9xl" />
          <p className="mt-1 text-lg font-extrabold text-amber lg:mt-3 lg:text-2xl xl:text-3xl 2xl:text-4xl">{translateUiText('Think you know the world? Prove it.')}</p>
          <p className="mt-2 hidden text-xl text-white/65 lg:block 2xl:text-2xl">{translateUiText('15 games, over 500 topics and one winner.')}</p>
        </header>
        <HomeGlobe className="min-h-28 flex-1 lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:my-auto lg:aspect-square lg:max-h-[82dvh] lg:min-h-0 lg:w-full" />
        <div className="flex flex-col gap-3 lg:row-start-3 lg:flex-row lg:gap-5">
          <StartCard icon={Smartphone} accent="#8fdcc2" title={translateUiText('Join a lobby')} text={translateUiText('Type the code on the TV.')}>
            <JoinCodeForm />
          </StartCard>
          <StartCard icon={Tv} accent="#f6d37a" title={translateUiText('Host a lobby')} text={translateUiText('Show it on a TV or PC. Play on phones.')}>
            <HostLobbyButton label="Create lobby" />
          </StartCard>
        </div>
      </main>
      <PatchNotes />
    </Backdrop>
  );
}
