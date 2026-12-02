"use client"
import React from 'react';
import { Loader2 } from 'lucide-react';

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
import { useAdminMutation } from '@/lib/api/hooks/use-admin';

interface LoadingButtonProps<T extends { message: string }> {
  season: number;
  action: () => Promise<T>;
  text: string;
  loadingText?: string;
  disabled?: boolean;
}

const LoadingButton = <T extends { message: string }>({ season, action, text, loadingText, disabled = false }: LoadingButtonProps<T>) => {
  const { mutate, isPending } = useAdminMutation(season, action);

  return (
    <Button 
      onClick={() => mutate()} 
      disabled={isPending || disabled}
      className="w-full sm:w-auto m-0"
    >
      {isPending && <Loader2 className='w-4 h-4 mr-2 animate-spin'/>}
      {isPending ? loadingText || `${text}ing...` : text}
    </Button>
  );
};

export default function AdminPage() {
  const { year } = useYear();
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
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
        <div className="flex grow gap-4 align-center">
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
        <div className="flex grow gap-4 align-center">
          <LoadingButton 
            season={year}
            action={() => ingestGames(year)}
            text="Ingest Games"
            loadingText="Ingesting Games"
          />
          <LoadingButton 
            season={year}
            action={() => updateGames(year)}
            text="Update Games"
            loadingText="Updating Games"
          />
        </div>
        <h2 className="text-lg font-semibold">Picks</h2>
        <div className="flex grow gap-4 align-center">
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
            text="Ingest Picks"
            loadingText="Ingesting Picks"
            disabled={!selectedFile}
          />
        </div>
      </CardContent>
    </Card>
  );
}
