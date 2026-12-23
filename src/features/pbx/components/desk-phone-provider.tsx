'use client';

import { createContext, useContext } from 'react';

const DeskPhoneContext = createContext(false);

/** Whether the signed-in user has a desk phone to dial from (mig 267). */
export function DeskPhoneProvider({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  return <DeskPhoneContext.Provider value={enabled}>{children}</DeskPhoneContext.Provider>;
}

export function useHasDeskPhone(): boolean {
  return useContext(DeskPhoneContext);
}
