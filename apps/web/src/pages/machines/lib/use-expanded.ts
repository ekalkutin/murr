import { useState } from 'react';

const COLLAPSED = 'collapsed';

const storageKey = (machineId: string) => `murr-machine-${machineId}`;

const readExpanded = (machineId: string) => {
  try {
    return localStorage.getItem(storageKey(machineId)) !== COLLAPSED;
  } catch {
    return true;
  }
};

const saveExpanded = (machineId: string, isExpanded: boolean) => {
  try {
    if (isExpanded) localStorage.removeItem(storageKey(machineId));
    else localStorage.setItem(storageKey(machineId), COLLAPSED);
  } catch {
    // Without storage the choice lasts until the page is left.
  }
};

/** Whether the runtimes of the machine are shown, remembered in the browser. */
export const useExpanded = (machineId: string) => {
  const [isExpanded, setIsExpanded] = useState(() => readExpanded(machineId));

  const changeExpanded = (next: boolean) => {
    setIsExpanded(next);
    saveExpanded(machineId, next);
  };

  return [isExpanded, changeExpanded] as const;
};
