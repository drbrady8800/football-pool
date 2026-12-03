"use client"
import * as React from 'react';
import { format } from 'date-fns';
import { ArrowRight, Check, X } from 'lucide-react';

import { Card } from '@/components/ui/card';
import { PointsMarker } from '@/components/points-marker';
import { type GameWithTeams, type Team } from '@/db/types';
import { getTint, orderSides } from './card-logic';

// Common types
export type GameStatus = 'correct' | 'incorrect' | 'pending' | 'none';

export const genericTeam: Team = {
  id: 'N/A',
  abbreviation: 'TBD',
  conference: '',
  division: '',
  location: null,
  name: 'To be decided',
  mascot: '',
  logoUrl: '/placeholder-logo.svg',
  primaryColor: '#111111',
  secondaryColor: '#e2e2e2',
};

// Shared components
const PickIndicator = ({ status }: { status: GameStatus }) => {
  if (status === 'none') return null;
  
  const color = status === 'correct' ? '#22C55E' : status === 'incorrect' ? '#EF4444' : '#000000';
  const icon = status === 'incorrect' ? <X className="w-5 h-5 text-white" /> : <Check className="w-5 h-5 text-white" />;

  return (
    <div className="absolute -top-3 -left-3 z-20">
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
  const [failed, setFailed] = React.useState(false);
  const src = failed || !team.logoUrl ? PLACEHOLDER_LOGO : team.logoUrl;
  return <img src={src} alt={`${team.name} logo`} onError={() => setFailed(true)} className="w-12 h-12 object-contain" />;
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
  // Words for a side with no team yet (e.g. "Winner of Rose Bowl"); default "To be decided".
  undecidedLabels?: { home?: string; away?: string };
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
}: BaseGameCardProps) {
  const { homeTeam, awayTeam, gameDate, homeTeamScore, awayTeamScore, isComplete, name } = game;
  const showScore = isComplete || (game.liveStatus === 'in_progress' && homeTeamScore != null && awayTeamScore != null);
  const computedHomeTeam = homeTeam ?? (undecidedLabels?.home ? { ...genericTeam, name: undecidedLabels.home } : genericTeam);
  const computedAwayTeam = awayTeam ?? (undecidedLabels?.away ? { ...genericTeam, name: undecidedLabels.away } : genericTeam);
  
  const [leftTeam, rightTeam, swapped] = orderSides(computedHomeTeam, computedAwayTeam, selectedTeamId, selectable);
  const leftTeamScore = swapped ? awayTeamScore : homeTeamScore;
  const rightTeamScore = swapped ? homeTeamScore : awayTeamScore;

  const isGenericHomeTeam = !homeTeam;
  const isGenericAwayTeam = !awayTeam;

  // A TBD team has no real id, so it can never be picked
  const leftSelectable = selectable && leftTeam.id !== genericTeam.id;
  const rightSelectable = selectable && rightTeam.id !== genericTeam.id;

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

  const GameInfo = () => (
    <div className="flex flex-col items-center justify-center z-10">
      <p className="text-sm text-gray-600 mb-1">
        {format(new Date(gameDate), 'MMM d, yyyy')}
      </p>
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
      className={`relative w-full mb-4 ${className}`}
      onClick={onClick}
    >
      {/* Background gradients */}
      <div 
        className="absolute inset-0 opacity-20"
        style={{ background: leftGradient }}
      />
      <div 
        className="absolute inset-0 opacity-20"
        style={{ background: rightGradient }}
      />

      {status !== 'none' && <PickIndicator status={status} />}
      
      {selectable && (
        <>
          {leftSelectable && <SelectionCircle isSelected={selectedTeamId === leftTeam.id} position="left" />}
          {rightSelectable && <SelectionCircle isSelected={selectedTeamId === rightTeam.id} position="right" />}
        </>
      )}
      
      <div className="relative flex flex-col md:grid md:grid-cols-12 items-center p-6">
        <div className="w-full grid grid-cols-2 md:col-span-12 md:grid-cols-12 items-center">
          {/* Home Team */}
          <div 
            className={`col-span-1 md:col-span-4 flex flex-col md:flex-row md:items-center gap-4 z-10 ${leftSelectable ? 'cursor-pointer' : ''}`}
            onClick={leftSelectable ? (e) => handleTeamClick(leftTeam.id, e) : undefined}
          >
            <div className="relative w-16 h-16 rounded-full bg-white shadow-md flex items-center justify-center p-2">
              <TeamLogoImage team={leftTeam} />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-lg">{leftTeam.name}</h3>
              <p className="text-sm text-gray-600">{leftTeam.mascot}</p>
            </div>
          </div>

          {/* Game Info - Desktop */}
          <div className="hidden md:block md:col-span-4">
            <GameInfo />
          </div>

          {/* Away Team */}
          <div 
            className={`col-span-1 md:col-span-4 flex flex-col-reverse md:flex-row items-end md:items-center justify-end gap-4 z-10 ${rightSelectable ? 'cursor-pointer' : ''}`}
            onClick={rightSelectable ? (e) => handleTeamClick(rightTeam.id, e) : undefined}
          >
            <div className="text-right min-w-0">
              <h3 className="font-bold text-lg">{rightTeam.name}</h3>
              <p className="text-sm text-gray-600">{rightTeam.mascot}</p>
            </div>
            <div className="relative w-16 h-16 rounded-full bg-white shadow-md flex items-center justify-center p-2">
              <TeamLogoImage team={rightTeam} />
            </div>
          </div>
        </div>

        {/* Game Info - Mobile */}
        <div className="w-full mt-4 md:hidden">
          <GameInfo />
        </div>

        {/* Game Name Row */}
        <div className="w-full md:col-span-8 md:col-start-3 mt-2 flex items-center justify-center gap-2">
          {name && <h2 className="min-w-0 text-sm text-center text-gray-800">{name}</h2>}
          <PointsMarker value={game.pointValue} />
        </div>
      </div>

      {onClick && (
        <div className="absolute right-4 -translate-y-1/2 top-1/2 transition-all duration-300 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-4 z-50">
          <ArrowRight className="w-10 h-10 text-gray-600" />
        </div>
      )}
    </Card>
  );
}
