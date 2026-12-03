"use client"
import React from 'react';
import { Loader2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@clerk/nextjs';
import { formatDistanceToNowStrict } from 'date-fns';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useYear } from '@/lib/contexts/year-context';
import { ingestTeams, updateTeams } from '@/lib/api/teams';
import { ingestGames, updateGames } from '@/lib/api/games';
import { ingestPicks } from '@/lib/api/picks';
import { PlayersSection } from '@/components/admin/players-section';
import { ImportError, ImportReport } from '@/components/import-report';
import { type GameSyncReport, type PicksImportReport } from '@/lib/admin-report';
import { seasonConfigs } from '@/config/seasons';
import { getSyncStatus, type SyncStatusView } from '@/lib/api/scoreboard';
import { useAdminMutation } from '@/lib/api/hooks/use-admin';

interface LoadingButtonProps<T extends { message: string }> {
  season: number;
  action: () => Promise<T>;
  text: string;
  loadingText?: string;
  successTitle?: string;
  disabled?: boolean;
  onStart?: () => void;
  onResult?: (result: T) => void;
  onFailure?: (message: string) => void;
}

const LoadingButton = <T extends { message: string }>({
  season, action, text, loadingText, successTitle, disabled = false, onStart, onResult, onFailure
}: LoadingButtonProps<T>) => {
  const { mutate, isPending } = useAdminMutation(season, action, successTitle);

  return (
    <Button 
      onClick={() => {
        onStart?.();
        mutate(undefined, {
          onSuccess: (result) => onResult?.(result),
          onError: (error) => onFailure?.(error.message)
        });
      }}
      disabled={isPending || disabled}
      className="w-full sm:w-auto m-0"
    >
      {isPending && <Loader2 className='w-4 h-4 mr-2 animate-spin'/>}
      {isPending ? loadingText || `${text}ing...` : text}
    </Button>
  );
};

function syncLine(s: SyncStatusView, closed: boolean): string {
  const ago = (iso: string) => formatDistanceToNowStrict(new Date(iso), { addSuffix: true });
  if (closed) return 'This season is closed, so it is not auto-updated. Update Games still works.';
  if (!s.enabled) return 'Auto-update is off here (AUTO_SYNC).';
  if (s.lastError && s.lastErrorAt) {
    return `Auto-update failed ${ago(s.lastErrorAt)}: ${s.lastError}. It tries again in 10 minutes.`;
  }
  const last = s.lastFullAt ?? s.lastLiveAt;
  const used = `${s.callsThisMonth} of ${s.autoLimit} calls used this month`;
  return last ? `Auto-update: last run ${ago(last)}, ${used}` : `Auto-update: no run yet, ${used}`;
}

function AutoUpdateStatus({ season }: { season: number }) {
  const { isLoaded, isSignedIn } = useAuth();
  const { data, isError } = useQuery({
    queryKey: ['admin-sync-status', season],
    queryFn: () => getSyncStatus(season),
    enabled: isLoaded && !!isSignedIn
  });
  if (isError) return <p className="text-sm text-muted-foreground">Could not load the auto-update status. Reload the page to try again.</p>;
  if (!data) return null;
  return <p className="text-sm text-muted-foreground">{syncLine(data, !!seasonConfigs.find((c) => c.season === season)?.closed)}</p>;
}

export default function AdminPage() {
  const { year } = useYear();
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);

  const [gamesReport, setGamesReport] = React.useState<GameSyncReport | null>(null);
  const [picksReport, setPicksReport] = React.useState<PicksImportReport | null>(null);
  const [picksError, setPicksError] = React.useState<string | null>(null);
  const gamesMessage = React.useRef<HTMLParagraphElement>(null);
  const picksMessage = React.useRef<HTMLParagraphElement>(null);

  // A report belongs to the year it was made for.
  React.useEffect(() => {
    setGamesReport(null);
    setPicksReport(null);
    setPicksError(null);
  }, [year]);
  React.useEffect(() => {
    if (gamesReport) gamesMessage.current?.focus();
  }, [gamesReport]);
  React.useEffect(() => {
    if (picksReport) picksMessage.current?.focus();
  }, [picksReport]);

  const clearGames = () => setGamesReport(null);
  const clearPicks = () => {
    setPicksReport(null);
    setPicksError(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      clearPicks();
    }
  };

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader>
        <CardTitle>Admin Actions</CardTitle>
        <CardDescription>Manage system data and operations for {year}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 align-center">
        <PlayersSection />
        <h2 className="text-lg font-semibold">Teams</h2>
        <div className="flex grow flex-col gap-4 sm:flex-row">
          <LoadingButton 
            season={year}
            action={() => ingestTeams(year)}
            text="Ingest Teams"
            loadingText="Ingesting Teams"
          />
          <LoadingButton 
            season={year}
            action={() => updateTeams(year)}
            text="Update Teams"
            loadingText="Updating Teams"
          />
        </div>
        <h2 className="text-lg font-semibold">Games</h2>
        <div className="flex grow flex-col gap-4 sm:flex-row">
          <LoadingButton 
            season={year}
            action={() => ingestGames(year)}
            onStart={clearGames}
            onResult={setGamesReport}
            text="Ingest Games"
            loadingText="Ingesting Games"
          />
          <LoadingButton 
            season={year}
            action={() => updateGames(year)}
            onStart={clearGames}
            onResult={setGamesReport}
            text="Update Games"
            loadingText="Updating Games"
          />
        </div>
        <AutoUpdateStatus season={year} />
        {gamesReport && <ImportReport report={gamesReport} ref={gamesMessage} />}
        <h2 className="text-lg font-semibold">Picks</h2>
        <div className="flex grow flex-col gap-4 sm:flex-row">
          <Input 
            type="file" 
            accept=".csv" 
            onChange={handleFileChange}
          />
          <LoadingButton 
            season={year}
            action={async () => {
              if (!selectedFile) {
                throw new Error("Please select a CSV file first");
              }
              return ingestPicks(selectedFile, year);
            }}
            text="Import picks"
            loadingText="Importing picks"
            successTitle="Picks imported"
            disabled={!selectedFile}
            onStart={clearPicks}
            onResult={setPicksReport}
            onFailure={setPicksError}
          />
        </div>
        {picksReport && <ImportReport report={picksReport} ref={picksMessage} />}
        {picksError && <ImportError message={picksError} />}
      </CardContent>
    </Card>
  );
}
