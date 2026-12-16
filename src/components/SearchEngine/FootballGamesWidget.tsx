import React, { useState, useMemo } from 'react';
import { Trophy, ExternalLink, ChevronDown, ChevronUp } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useTranslation } from '../../hooks/useTranslation';

interface FootballGame {
  id: string;
  league_name: string;
  league_location: string;
  league_logo?: string;
  team_1_name: string;
  team_1_logo?: string;
  team_1_result?: number;
  team_2_name: string;
  team_2_logo?: string;
  team_2_result?: number;
  datetime_utc: number;
  date_play: string;
  is_played: boolean;
  is_live: boolean;
  prediction_team_1_winner?: string;
  prediction_team_2_winner?: string;
  prediction_draw?: string;
  polymarket_url?: string;
  winner?: string;
  period?: string;
}

interface FootballGamesWidgetProps {
  games: FootballGame[];
  userLang: string;
  openLinksInNewTab?: boolean;
}

const LEAGUE_LINKS: Record<string, Record<string, string>> = {
  'de': {
    'UEFA Champions League': 'https://www.kicker.de/champions-league/spieltag',
    'La Liga': 'https://www.kicker.de/la-liga/spieltag',
    'Bundesliga': 'https://www.kicker.de/bundesliga/spieltag',
    'Ligue 1': 'https://www.kicker.de/ligue-1/spieltag',
    'Eredivisie': 'https://www.kicker.de/eredivisie/spieltag',
    'Serie A': 'https://www.kicker.de/serie-a/spieltag',
  },
  'fr': {
    'UEFA Champions League': 'https://www.lequipe.fr/Football/ligue-des-champions/page-calendrier-resultats',
    'La Liga': 'https://www.lequipe.fr/Football/championnat-d-espagne/page-calendrier-resultats',
    'Bundesliga': 'https://www.lequipe.fr/Football/championnat-d-allemagne/page-calendrier-resultats',
    'Ligue 1': 'https://www.lequipe.fr/Football/championnat-de-france-de-football/page-calendrier-resultats',
    'Eredivisie': 'https://www.lequipe.fr/Football/championnat-des-pays-bas/page-calendrier-resultats',
    'Serie A': 'https://www.lequipe.fr/Football/championnat-d-italie/page-calendrier-resultats',
  },
  'en': {
    'UEFA Champions League': 'https://www.bbc.com/sport/football/champions-league/scores-fixtures',
    'La Liga': 'https://www.bbc.com/sport/football/spanish-la-liga/scores-fixtures',
    'Bundesliga': 'https://www.bbc.com/sport/football/german-bundesliga/scores-fixtures',
    'Ligue 1': 'https://www.bbc.com/sport/football/french-ligue-one/scores-fixtures',
    'Eredivisie': 'https://www.bbc.com/sport/football/dutch-eredivisie/scores-fixtures',
    'Serie A': 'https://www.bbc.com/sport/football/italian-serie-a/scores-fixtures',
  },
};

function getLeagueLink(leagueName: string, userLang: string): string | null {
  const langLinks = LEAGUE_LINKS[userLang] || LEAGUE_LINKS['en'];
  return langLinks[leagueName] || LEAGUE_LINKS['en'][leagueName] || null;
}

function formatTime(timestamp: number): string {
  const date = new Date(timestamp * 1000);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

function formatDate(dateStr: string): string {
  if (!dateStr) return '';
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  } catch {
    return dateStr;
  }
}

function isRecentOrUpcoming(timestamp: number): boolean {
  const now = Date.now() / 1000;
  const threeMonthsAgo = now - 90 * 24 * 60 * 60;
  const twoMonthsAhead = now + 60 * 24 * 60 * 60;
  return timestamp >= threeMonthsAgo && timestamp <= twoMonthsAhead;
}

function getWinner(game: FootballGame): 'team1' | 'team2' | 'draw' | null {
  if (!game.is_played) return null;
  const r1 = game.team_1_result;
  const r2 = game.team_2_result;
  if (r1 === undefined || r1 === null || r2 === undefined || r2 === null) return null;
  if (r1 > r2) return 'team1';
  if (r2 > r1) return 'team2';
  return 'draw';
}

function TeamRow({ logo, name, score, isWinner, isPlayed }: {
  logo?: string;
  name: string;
  score?: number | null;
  isWinner: boolean;
  isPlayed: boolean;
}) {
  const loserClass = isPlayed && !isWinner ? 'text-gray-400 dark:text-gray-500' : 'text-gray-900 dark:text-white';
  const scoreLoserClass = isPlayed && !isWinner ? 'text-gray-400 dark:text-gray-500' : 'text-gray-900 dark:text-white';

  return (
    <div className="flex items-center gap-2.5 py-2.5">
      <div className="w-7 h-7 flex-shrink-0 flex items-center justify-center">
        {logo ? (
          <img src={logo} alt="" className="w-7 h-7 object-contain" />
        ) : (
          <div className="w-7 h-7 rounded-full bg-gray-200 dark:bg-gray-600" />
        )}
      </div>
      <span className={`flex-1 text-[15px] leading-snug truncate ${isWinner ? 'font-bold ' + loserClass : 'font-normal ' + loserClass}`}>
        {name}
      </span>
      <span className={`text-[17px] font-bold flex-shrink-0 min-w-[20px] text-right ${scoreLoserClass}`}>
        {isPlayed ? (score ?? '-') : ''}
      </span>
    </div>
  );
}

function PredictionSection({ game, t }: { game: FootballGame; t: any }) {
  if (game.is_played) return null;

  const p1 = parseFloat(game.prediction_team_1_winner || '0');
  const p2 = parseFloat(game.prediction_team_2_winner || '0');
  const pd = parseFloat(game.prediction_draw || '0');

  if (!p1 && !p2 && !pd) return null;

  const segments = [
    { label: game.team_1_name, pct: p1, color: 'bg-blue-500' },
    { label: t('football_draw'), pct: pd, color: 'bg-gray-300 dark:bg-gray-500' },
    { label: game.team_2_name, pct: p2, color: 'bg-amber-500' },
  ].filter(s => s.pct > 0);

  const shortName = (n: string) => n.split(' ').slice(-1)[0];

  return (
    <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-700/70">
      <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-3">
        {t('football_win_probability')}
      </p>

      <div className="flex h-2 w-full rounded-full overflow-hidden gap-px mb-3">
        {segments.map(s => (
          <div
            key={s.label}
            className={`${s.color} transition-all`}
            style={{ width: `${s.pct}%` }}
          />
        ))}
      </div>

      <div className="flex justify-between gap-2">
        <div className="text-left min-w-0">
          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{shortName(game.team_1_name)}</p>
          <p className="text-sm font-bold text-blue-600 dark:text-blue-400">{game.prediction_team_1_winner || '—'}</p>
        </div>
        <div className="text-center">
          <p className="text-xs text-gray-500 dark:text-gray-400">{t('football_draw')}</p>
          <p className="text-sm font-bold text-gray-500 dark:text-gray-400">{game.prediction_draw || '—'}</p>
        </div>
        <div className="text-right min-w-0">
          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{shortName(game.team_2_name)}</p>
          <p className="text-sm font-bold text-amber-600 dark:text-amber-400">{game.prediction_team_2_winner || '—'}</p>
        </div>
      </div>

      <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-2.5 leading-snug">
        {t('football_disclaimer')}
      </p>
    </div>
  );
}

function MatchCard({ game, onClick, isSelected, t }: { game: FootballGame; onClick: () => void; isSelected: boolean; t: any }) {
  const winner = getWinner(game);

  const statusLabel = game.is_live
    ? t('football_live')
    : game.is_played
      ? t('football_ft')
      : formatTime(game.datetime_utc);

  return (
    <button
      onClick={onClick}
      className={`w-full text-left rounded-xl px-3.5 py-2.5 border transition-all ${
        isSelected
          ? 'border-blue-400 dark:border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
          : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600 bg-white dark:bg-gray-800/60'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="flex flex-col items-center gap-0.5 pt-0.5 flex-shrink-0 min-w-[34px]">
          <span className={`text-[11px] font-bold uppercase ${
            game.is_live ? 'text-red-500 animate-pulse' : 'text-gray-400 dark:text-gray-500'
          }`}>
            {statusLabel}
          </span>
          <span className="text-[10px] text-gray-400 dark:text-gray-500 whitespace-nowrap">
            {formatDate(game.date_play)}
          </span>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-1">
            {game.team_1_logo && <img src={game.team_1_logo} alt="" className="w-4 h-4 object-contain flex-shrink-0" />}
            <span className={`text-xs truncate flex-1 ${
              winner === 'team1' ? 'font-bold text-gray-900 dark:text-white' : 'font-normal text-gray-500 dark:text-gray-400'
            }`}>
              {game.team_1_name}
            </span>
            {game.is_played && (
              <span className={`text-xs font-bold flex-shrink-0 ${
                winner === 'team1' ? 'text-gray-900 dark:text-white' : 'text-gray-400 dark:text-gray-500'
              }`}>
                {game.team_1_result ?? '-'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {game.team_2_logo && <img src={game.team_2_logo} alt="" className="w-4 h-4 object-contain flex-shrink-0" />}
            <span className={`text-xs truncate flex-1 ${
              winner === 'team2' ? 'font-bold text-gray-900 dark:text-white' : 'font-normal text-gray-500 dark:text-gray-400'
            }`}>
              {game.team_2_name}
            </span>
            {game.is_played && (
              <span className={`text-xs font-bold flex-shrink-0 ${
                winner === 'team2' ? 'text-gray-900 dark:text-white' : 'text-gray-400 dark:text-gray-500'
              }`}>
                {game.team_2_result ?? '-'}
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}

export function FootballGamesWidget({ games, userLang, openLinksInNewTab = false }: FootballGamesWidgetProps) {
  const { t } = useTranslation();
  const [selectedLeague, setSelectedLeague] = useState<string | null>(null);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [showAllMatches, setShowAllMatches] = useState(false);

  const filteredGames = useMemo(() => {
    return games.filter(g => isRecentOrUpcoming(g.datetime_utc));
  }, [games]);

  const groupedGames = useMemo(() => {
    const grouped: Record<string, FootballGame[]> = {};
    filteredGames.forEach(g => {
      if (!grouped[g.league_name]) grouped[g.league_name] = [];
      grouped[g.league_name].push(g);
    });

    Object.keys(grouped).forEach(league => {
      grouped[league].sort((a, b) => {
        if (a.is_played && !b.is_played) return -1;
        if (!a.is_played && b.is_played) return 1;
        if (a.is_played && b.is_played) return b.datetime_utc - a.datetime_utc;
        return a.datetime_utc - b.datetime_utc;
      });
    });

    return grouped;
  }, [filteredGames]);

  const leagueNames = useMemo(() => Object.keys(groupedGames).sort(), [groupedGames]);

  if (leagueNames.length === 0) return null;

  const activeLeague = selectedLeague && groupedGames[selectedLeague] ? selectedLeague : leagueNames[0];
  const leagueGames = groupedGames[activeLeague] || [];
  const featuredGame = selectedGameId ? leagueGames.find(g => g.id === selectedGameId) ?? leagueGames[0] : leagueGames[0];

  if (!featuredGame) return null;

  const winner = getWinner(featuredGame);
  const leagueLink = getLeagueLink(featuredGame.league_name, userLang);
  const isNative = Capacitor.isNativePlatform();

  const openLink = (url: string, title: string) => {
    if (isNative) {
      window.dispatchEvent(new CustomEvent('openInBrowser', { detail: { url, title, description: '', favicon: '' } }));
    } else if (openLinksInNewTab) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = url;
    }
  };

  const otherMatches = leagueGames.filter(g => g.id !== featuredGame.id);
  const visibleOthers = showAllMatches ? otherMatches : otherMatches.slice(0, 3);

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden shadow-sm mt-4 mb-2">

      <div className="flex items-center gap-2.5 px-4 pt-3.5 pb-3 border-b border-gray-100 dark:border-gray-700/60">
        {featuredGame.league_logo ? (
          <img src={featuredGame.league_logo} alt="" className="w-7 h-7 object-contain flex-shrink-0" />
        ) : (
          <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center flex-shrink-0">
            <Trophy size={14} className="text-emerald-600 dark:text-emerald-400" />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <span className="text-sm font-semibold text-gray-900 dark:text-white leading-tight block truncate">
            {featuredGame.league_name}
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400">{featuredGame.league_location}</span>
        </div>
        {leagueLink && (
          <button
            onClick={() => openLink(leagueLink, featuredGame.league_name)}
            className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline flex-shrink-0"
          >
            <span className="hidden sm:inline">{t('football_all_matches')}</span>
            <ExternalLink size={12} />
          </button>
        )}
      </div>

      {leagueNames.length > 1 && (
        <div className="flex gap-1.5 px-4 py-2.5 overflow-x-auto border-b border-gray-100 dark:border-gray-700/60">
          {leagueNames.map(league => (
            <button
              key={league}
              onClick={() => { setSelectedLeague(league); setSelectedGameId(null); setShowAllMatches(false); }}
              className={`flex-shrink-0 px-3 py-1 text-xs font-medium rounded-full transition-all whitespace-nowrap ${
                activeLeague === league
                  ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900'
                  : 'text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600'
              }`}
            >
              {league}
            </button>
          ))}
        </div>
      )}

      <div className="px-4 pt-4 pb-2">
        <div className="flex items-center gap-2 mb-1">
          <span className={`text-[11px] font-bold uppercase tracking-wide ${
            featuredGame.is_live ? 'text-red-500 animate-pulse' : 'text-gray-400 dark:text-gray-500'
          }`}>
            {featuredGame.is_live ? t('football_live') : featuredGame.is_played ? t('football_full_time') : t('football_upcoming')}
          </span>
          <span className="text-[11px] text-gray-400 dark:text-gray-500">·</span>
          <span className="text-[11px] text-gray-400 dark:text-gray-500">
            {featuredGame.is_played ? formatDate(featuredGame.date_play) : `${formatDate(featuredGame.date_play)} · ${formatTime(featuredGame.datetime_utc)}`}
          </span>
        </div>

        <div className="hidden sm:block">
          <div className="flex items-center gap-3 py-2">
            <div className="w-10 h-10 flex-shrink-0 flex items-center justify-center">
              {featuredGame.team_1_logo
                ? <img src={featuredGame.team_1_logo} alt="" className="w-10 h-10 object-contain" />
                : <div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-600" />}
            </div>
            <span className={`flex-1 text-base truncate ${
              winner === 'team1' ? 'font-bold text-gray-900 dark:text-white' : 'font-normal text-gray-500 dark:text-gray-400'
            }`}>
              {featuredGame.team_1_name}
            </span>
            <div className="flex items-center gap-2 flex-shrink-0 border-l border-gray-200 dark:border-gray-600 pl-3">
              {featuredGame.is_played ? (
                <>
                  <span className={`text-xl font-bold min-w-[24px] text-right ${
                    winner === 'team1' ? 'text-gray-900 dark:text-white' : 'text-gray-400 dark:text-gray-500'
                  }`}>{featuredGame.team_1_result ?? '-'}</span>
                  <span className="text-gray-300 dark:text-gray-600 font-light">–</span>
                  <span className={`text-xl font-bold min-w-[24px] ${
                    winner === 'team2' ? 'text-gray-900 dark:text-white' : 'text-gray-400 dark:text-gray-500'
                  }`}>{featuredGame.team_2_result ?? '-'}</span>
                </>
              ) : (
                <span className="text-sm font-medium text-gray-500 dark:text-gray-400 px-1">
                  {formatTime(featuredGame.datetime_utc)}
                </span>
              )}
            </div>
            <span className={`flex-1 text-base truncate text-right ${
              winner === 'team2' ? 'font-bold text-gray-900 dark:text-white' : 'font-normal text-gray-500 dark:text-gray-400'
            }`}>
              {featuredGame.team_2_name}
            </span>
            <div className="w-10 h-10 flex-shrink-0 flex items-center justify-center">
              {featuredGame.team_2_logo
                ? <img src={featuredGame.team_2_logo} alt="" className="w-10 h-10 object-contain" />
                : <div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-600" />}
            </div>
          </div>
        </div>

        <div className="sm:hidden divide-y divide-gray-100 dark:divide-gray-700/60">
          <TeamRow
            logo={featuredGame.team_1_logo}
            name={featuredGame.team_1_name}
            score={featuredGame.team_1_result}
            isWinner={winner === 'team1'}
            isPlayed={featuredGame.is_played}
          />
          <TeamRow
            logo={featuredGame.team_2_logo}
            name={featuredGame.team_2_name}
            score={featuredGame.team_2_result}
            isWinner={winner === 'team2'}
            isPlayed={featuredGame.is_played}
          />
        </div>

        <PredictionSection game={featuredGame} t={t} />
      </div>

      {otherMatches.length > 0 && (
        <div className="px-4 pb-4 mt-2">
          <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">
            {featuredGame.is_played ? t('football_more_matches') : t('football_upcoming_matches')}
          </p>
          <div className="flex flex-col gap-1.5">
            {visibleOthers.map(game => (
              <MatchCard
                key={game.id}
                game={game}
                isSelected={selectedGameId === game.id}
                onClick={() => setSelectedGameId(game.id === selectedGameId ? null : game.id)}
                t={t}
              />
            ))}
          </div>
          {otherMatches.length > 3 && (
            <button
              onClick={() => setShowAllMatches(v => !v)}
              className="mt-2 w-full flex items-center justify-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 py-2 transition-colors"
            >
              {showAllMatches ? (
                <><ChevronUp size={14} /> {t('football_show_less')}</>
              ) : (
                <><ChevronDown size={14} /> {t('football_show_more', { count: otherMatches.length - 3 })}</>
              )}
            </button>
          )}
        </div>
      )}

      {leagueLink && (
        <button
          onClick={() => openLink(leagueLink, featuredGame.league_name)}
          className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700/40 hover:bg-gray-100 dark:hover:bg-gray-700/70 border-t border-gray-100 dark:border-gray-700/60 flex items-center justify-center gap-1.5 transition-colors"
        >
          <span className="text-sm font-medium text-gray-600 dark:text-gray-300">{t('football_view_full_schedule')}</span>
          <ExternalLink size={12} className="text-gray-400 dark:text-gray-500" />
        </button>
      )}
    </div>
  );
}