import React from 'react';
import { Download } from 'lucide-react';
import { Language } from '../types/editor';
import { TRANSLATIONS } from '../utils/i18n';
import { PWAInstallButton } from './PWAInstallButton';

export type ActiveModal =
  | 'none'
  | 'templates'
  | 'media'
  | 'projects'
  | 'export'
  | 'transitions';

interface HeaderBarProps {
  lang: Language;
  activeView: ActiveModal;
  onSelectView: (view: ActiveModal) => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  lang,
  activeView,
  onSelectView,
}) => {
  const t = TRANSLATIONS[lang];

  const navItems: { id: ActiveModal; label: string }[] = [
    { id: 'none', label: t.navEditor },
    { id: 'templates', label: t.navTemplates },
    { id: 'media', label: t.navMedia },
    { id: 'projects', label: t.navProjects },
  ];

  return (
    <header className="h-[48px] bg-[#141417] border-b border-white/[0.08] px-4 lg:px-5 flex items-center justify-between gap-8 shrink-0 z-30">
      {/* Zone 1: Single text element wordmark */}
      <button
        type="button"
        onClick={() => onSelectView('none')}
        className="text-[16px] font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0 hover:text-[#00D2CC] transition-colors cursor-pointer"
      >
        ChobiMotion
      </button>

      {/* Zone 2: 4 single-line nav links */}
      <nav className="hidden md:flex items-center gap-6 text-[13px] font-medium">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'border-[#00D2CC] text-white'
                  : 'border-transparent text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: PWA Install + Export button (CapCut Cyan) */}
      <div className="flex items-center gap-2 shrink-0">
        <PWAInstallButton lang={lang} />
        <button
          type="button"
          onClick={() => onSelectView('export')}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-[#00C2CB] hover:bg-[#00D6DF] active:scale-[0.98] text-[#091214] text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{t.exportVideo}</span>
        </button>
      </div>
    </header>
  );
};
