"use client"
import * as React from 'react';
import { format } from 'date-fns';
import { ArrowRight, Check, X } from 'lucide-react';

import { Card } from '@/components/ui/card';
import { PointsMarker } from '@/components/points-marker';
import { SeedSticker } from '@/components/ui/sticker';
import { type GameWithTeams, type Team } from '@/db/types';
import { getTint, orderSides, shouldShowScore } from './card-logic';

// Common types
export type GameStatus = 'correct' | 'incorrect' | 'pending' | 'none';

export const genericTeam: Team = {
  id: 'N/A',
  abbreviation: 'TBD',
  conference: '',
  division: '',
  location: null,
  name: 'TBD',
  mascot: 'TBD',
  logoUrl: '/placeholder-logo.svg',
  primaryColor: '#111111',
  secondaryColor: '#e2e2e2',
};

// Shared components
const PickIndicator = ({ status, position }: { status: GameStatus; position: 'left' | 'right' }) => {
  if (status === 'none') return null;
  
  const color = status === 'correct' ? '#22C55E' : status === 'incorrect' ? '#EF4444' : '#000000';
  const icon = status === 'incorrect' ? <X className="w-5 h-5 text-white" /> : <Check className="w-5 h-5 text-white" />;

  return (
    <div className={`absolute -top-3 ${position === 'left' ? '-left-3' : '-right-3'} z-20`}>
      <div className="relative w-8 h-8 rounded-full flex items-center justify-center" style={{ backgroundColor: color }}>
        {icon}
      </div>
    </div>
  );
};

const SelectionCircle = ({ isSelected, position }: { isSelected: boolean; position: 'left' | 'right' }) => (
  <div className={`absolute -top-3 ${position === 'left' ? '-left-3' : '-right-3'} z-20`}>
    <div className={`relative w-8 h-8 rounded-full border-2 flex items-center justify-center
      ${isSelected ? 'bg-black border-black' : 'border-gray-300 bg-white'}`}>
      {isSelected && <Check className="w-5 h-5 text-white" />}
    </div>
  </div>
);

// A missing or broken logo falls back to the placeholder instead of a broken image.
const PLACEHOLDER_LOGO = '/placeholder-logo.svg';
function TeamLogoImage({ team }: { team: Team }) {
  const [failedUrl, setFailedUrl] = React.useState<string | null>(null);
  // Logo URLs saved as http would be blocked as mixed content on the https site.
  const url = team.logoUrl?.replace(/^http:\/\//, 'https://');
  const src = !url || failedUrl === url ? PLACEHOLDER_LOGO : url;
  return <img src={src} alt={`${team.name} logo`} onError={() => setFailedUrl(url ?? null)} className="w-12 h-12 object-contain" />;
}

// Base Game Card
interface BaseGameCardProps {
  game: GameWithTeams;
  forceIncorrectPick?: boolean;
  status?: GameStatus;
  className?: string;
  onClick?: () => void;
  selectedTeamId?: string;
  selectable?: boolean;
  onTeamSelect?: (teamId: string) => void;
  // Words for a side with no team yet (e.g. "Winner of Rose Bowl"); default "TBD".
  undecidedLabels?: { home?: string; away?: string };
  // Keep home left / away right even when a team is selected (the bracket reads in tree order).
  keepOrder?: boolean;
  // Words that go with the red X on a pick that can no longer score, and a note for a pick that is alive.
  outLabel?: string;
  infoLabel?: string;
  // Playoff games only: team id -> CFP seed. A team with no entry (bowl teams, TBD) gets no sticker.
  seeds?: Record<string, number>;
}

export function BaseGameCard({
  game,
  forceIncorrectPick,
  status = 'none',
  className = '',
  onClick,
  selectedTeamId,
  selectable = false,
  onTeamSelect,
  undecidedLabels,
  keepOrder = false,
  outLabel,
  infoLabel,
  seeds,
}: BaseGameCardProps) {
  const { homeTeam, awayTeam, gameDate, homeTeamScore, awayTeamScore, isComplete, name } = game;
  const showScore = shouldShowScore(game);
  const computedHomeTeam = homeTeam ?? (undecidedLabels?.home ? { ...genericTeam, name: undecidedLabels.home, mascot: '' } : genericTeam);
  const computedAwayTeam = awayTeam ?? (undecidedLabels?.away ? { ...genericTeam, name: undecidedLabels.away, mascot: '' } : genericTeam);
  
  const [leftTeam, rightTeam, swapped] = orderSides(computedHomeTeam, computedAwayTeam, selectedTeamId, selectable || keepOrder);
  const leftTeamScore = swapped ? awayTeamScore : homeTeamScore;
  const rightTeamScore = swapped ? homeTeamScore : awayTeamScore;

  const isGenericHomeTeam = !homeTeam;
  const isGenericAwayTeam = !awayTeam;

  // A TBD team has no real id, so it can never be picked
  const leftSelectable = selectable && leftTeam.id !== genericTeam.id;
  const rightSelectable = selectable && rightTeam.id !== genericTeam.id;

  // A pickable side is a real control for keyboards and screen readers.
  const selectProps = (team: Team) => ({
    role: 'button' as const,
    tabIndex: 0,
    'aria-pressed': selectedTeamId === team.id,
    'aria-label': `Pick ${team.name}`,
    onKeyDown: (e: React.KeyboardEvent) => {
      if ((e.key === 'Enter' || e.key === ' ') && onTeamSelect) {
        e.preventDefault();
        e.stopPropagation();
        onTeamSelect(team.id);
      }
    },
  });

  const handleTeamClick = (teamId: string, e: React.MouseEvent) => {
    if (selectable && onTeamSelect) {
      e.stopPropagation();
      onTeamSelect(teamId);
    }
  };

  // Helper function to get team gradient based on conditions
  const getTeamGradient = (team: Team, isLeft: boolean) => {
    const direction = isLeft ? '135deg' : '-45deg';

    const whiteGradient = `linear-gradient(${direction}, #FFFFFF 0%, #FFFFFF 30%, transparent 70%)`;
    const correctGradient = `linear-gradient(${direction}, #22C55E 0%, #22C55E 30%, transparent 70%)`;
    const incorrectGradient = `linear-gradient(${direction}, #E41B17 0%, #E41B17 30%, transparent 70%)`;

    const tint = getTint({ game, teamId: team.id, isLeft, selectedTeamId, selectable, forceIncorrectPick });
    if (tint === 'forced-incorrect' || tint === 'incorrect') return incorrectGradient;
    if (tint === 'correct') return correctGradient;
    if (tint === 'white') return whiteGradient;
    if (tint === 'selected') {
      return `linear-gradient(${direction}, ${team.primaryColor} 0%, ${team.primaryColor} 30%, transparent 70%)`;
    }

    return isLeft
      ? `linear-gradient(${direction}, ${team.primaryColor} 0%, ${isGenericHomeTeam ? team.secondaryColor : team.primaryColor} 30%, transparent 70%)`
      : `linear-gradient(${direction}, ${team.primaryColor} 0%, ${isGenericAwayTeam ? team.secondaryColor : team.primaryColor} 30%, transparent 70%)`;
  };

  const leftGradient = getTeamGradient(leftTeam, true);
  const rightGradient = getTeamGradient(rightTeam, false);

  // A plain element, not a component made in render: that would be a new type each render, so
  // React would rebuild it in every card on every pick (and iPhones jump the page when that happens).
  const gameInfo = (
    <div className="flex flex-col items-center justify-center z-10">
      <p className="text-sm text-gray-600 mb-1">
        {format(new Date(gameDate), 'MMM d, yyyy')}
      </p>
      {game.liveStatus === 'in_progress' && !isComplete && (
        <p className="mb-1 flex items-center gap-1.5 text-sm font-bold text-gray-900">
          <span aria-hidden className="size-2 rounded-full bg-miss" />Live
        </p>
      )}
      {showScore ? (
        <div className="text-2xl font-bold">
          {leftTeamScore ?? '-'} - {rightTeamScore ?? '-'}
        </div>
      ) : (
        <p className="text-lg font-medium">
          {format(new Date(gameDate), 'h:mm a')}
        </p>
      )}
    </div>
  );

  return (
    <Card 
      className={`relative isolate w-full mb-4 @container ${className}`}
      onClick={onClick}
    >
      {/* Background gradients */}
      <div 
        className="absolute inset-0 rounded-card opacity-20"
        style={{ background: leftGradient }}
      />
      <div 
        className="absolute inset-0 rounded-card opacity-20"
        style={{ background: rightGradient }}
      />

      {status !== 'none' && <PickIndicator status={status} position={selectedTeamId === rightTeam.id ? 'right' : 'left'} />}
      
      {selectable && (
        <>
          {leftSelectable && <SelectionCircle isSelected={selectedTeamId === leftTeam.id} position="left" />}
          {rightSelectable && <SelectionCircle isSelected={selectedTeamId === rightTeam.id} position="right" />}
          {/* Tap areas: each whole half of the card picks its team, not just the logo and name.
              Pointer only; the team blocks below stay the keyboard and screen-reader buttons. */}
          {leftSelectable && (
            <div aria-hidden className="absolute inset-y-0 left-0 z-20 w-1/2 cursor-pointer" onClick={(e) => handleTeamClick(leftTeam.id, e)} />
          )}
          {rightSelectable && (
            <div aria-hidden className="absolute inset-y-0 right-0 z-20 w-1/2 cursor-pointer" onClick={(e) => handleTeamClick(rightTeam.id, e)} />
          )}
        </>
      )}
      
      <div className="relative flex flex-1 flex-col @lg:grid @lg:grid-cols-12 items-center p-6">
        <div className="w-full grid grid-cols-2 @lg:col-span-12 @lg:grid-cols-12 items-start @lg:items-center">
          {/* Home Team */}
          <div 
            className={`col-span-1 @lg:col-span-4 flex flex-col @lg:flex-row @lg:items-center gap-4 z-10 ${leftSelectable ? 'cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring' : ''}`}
            onClick={leftSelectable ? (e) => handleTeamClick(leftTeam.id, e) : undefined}
            {...(leftSelectable ? selectProps(leftTeam) : {})}
          >
            <div className="relative w-16 h-16 rounded-full bg-white shadow-md flex items-center justify-center p-2">
              <TeamLogoImage team={leftTeam} />
              {seeds?.[leftTeam.id] && <span className="absolute -bottom-2 -right-3 z-20"><SeedSticker seed={seeds[leftTeam.id]} /></span>}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-lg break-words hyphens-auto">{leftTeam.name}</h3>
              <p className="text-sm text-gray-600">{leftTeam.mascot}</p>
            </div>
          </div>

          {/* Game Info - Desktop */}
          <div className="hidden @lg:block @lg:col-span-4">
            {gameInfo}
          </div>

          {/* Away Team */}
          <div 
            className={`col-span-1 @lg:col-span-4 flex flex-col-reverse @lg:flex-row items-end @lg:items-center justify-end gap-4 z-10 ${rightSelectable ? 'cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring' : ''}`}
            onClick={rightSelectable ? (e) => handleTeamClick(rightTeam.id, e) : undefined}
            {...(rightSelectable ? selectProps(rightTeam) : {})}
          >
            <div className="text-right min-w-0">
              <h3 className="font-bold text-lg break-words hyphens-auto">{rightTeam.name}</h3>
              <p className="text-sm text-gray-600">{rightTeam.mascot}</p>
            </div>
            <div className="relative w-16 h-16 rounded-full bg-white shadow-md flex items-center justify-center p-2">
              <TeamLogoImage team={rightTeam} />
              {seeds?.[rightTeam.id] && <span className="absolute -bottom-2 -left-3 z-20"><SeedSticker seed={seeds[rightTeam.id]} /></span>}
            </div>
          </div>
        </div>

        {/* Game Info - Mobile */}
        <div className="relative w-full mt-4 @lg:hidden">
          {gameInfo}
          {onClick && (
            <div className="absolute right-0 top-1/2 -translate-y-1/2 transition-all duration-300 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-2">
              <ArrowRight className="w-10 h-10 text-gray-600" />
            </div>
          )}
        </div>

        {/* Game Name Row */}
        <div className="w-full @lg:col-span-8 @lg:col-start-3 mt-auto pt-2 flex items-center justify-center gap-2">
          {name && <h2 className="min-w-0 text-sm text-center text-gray-800">{name}</h2>}
          <PointsMarker value={game.pointValue} />
        </div>
        {outLabel && <p className="mt-2 w-full text-center text-sm font-bold text-miss">{outLabel}</p>}
        {infoLabel && <p className="mt-2 w-full text-center text-sm text-gray-800">{infoLabel}</p>}
      </div>

      {onClick && (
        <div className="absolute right-4 -translate-y-1/2 top-1/2 hidden @lg:block transition-all duration-300 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-4 z-50">
          <ArrowRight className="w-10 h-10 text-gray-600" />
        </div>
      )}
    </Card>
  );
}
