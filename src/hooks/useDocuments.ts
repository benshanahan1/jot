import { useState, useSyncExternalStore } from 'react';
import { createDocuments } from '../documents';

export function useDocuments() {
  const [session] = useState(createDocuments);
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);
  return { ...snapshot, ...session };
}
