"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState } from "react";

import { ApiError } from "@/lib/api/client";
import { saveEasyMode } from "@/lib/api/easy-mode";
import { easyCookie } from "@/lib/easy-mode";
import { toast } from "@/hooks/use-toast";

type EasyModeContextValue = { easy: boolean; setEasy: (on: boolean) => void; pending: boolean };

const EasyModeContext = createContext<EasyModeContextValue | undefined>(undefined);

// The server renders data-easy from the account or cookie; this keeps the page,
// the cookie and the account in step after a switch.
function apply(on: boolean) {
  document.documentElement.toggleAttribute("data-easy", on);
  document.cookie = easyCookie(on);
}

export function EasyModeProvider({
  initial,
  canSave,
  children
}: {
  initial: boolean;
  canSave: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [easy, setEasyState] = useState(initial);
  // The server's answer changes on sign-in, sign-out and refresh: follow it
  // (adjusting state during render, not in an effect).
  const [seenInitial, setSeenInitial] = useState(initial);
  if (seenInitial !== initial) {
    setSeenInitial(initial);
    setEasyState(initial);
  }
  const mutation = useMutation({ mutationFn: saveEasyMode });

  const setEasy = useCallback(
    (on: boolean) => {
      const previous = easy;
      apply(on);
      setEasyState(on);
      const saved = () => {
        toast({ title: `Saved. Bigger text and buttons is ${on ? "on" : "off"}.`, variant: "success" });
        router.refresh();
      };
      if (!canSave) {
        saved();
        return;
      }
      mutation.mutate(on, {
        onSuccess: saved,
        onError: (error) => {
          apply(previous);
          setEasyState(previous);
          toast({
            title: error instanceof ApiError && error.status === 401 ? error.message : "Couldn't save your text size. Check your connection and try again.",
            variant: "destructive"
          });
        }
      });
    },
    [easy, canSave, mutation, router]
  );

  const value = useMemo(() => ({ easy, setEasy, pending: mutation.isPending }), [easy, setEasy, mutation.isPending]);
  return <EasyModeContext.Provider value={value}>{children}</EasyModeContext.Provider>;
}

export function useEasyMode(): EasyModeContextValue {
  const value = useContext(EasyModeContext);
  if (!value) throw new Error("useEasyMode must be used inside EasyModeProvider");
  return value;
}
