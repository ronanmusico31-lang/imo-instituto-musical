import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

function canUsePersistentStorage(): boolean {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return false;
  }
  if ((window as Window & { __IMO_STORAGE_POLYFILLED__?: boolean }).__IMO_STORAGE_POLYFILLED__) {
    return false;
  }
  try {
    // Embedded/cross-origin preview iframes can stall on IndexedDB/multi-tab leases;
    // keep persistent multi-tab cache for top-level browser tabs and installed PWAs.
    if (window.self !== window.top) {
      return false;
    }
  } catch {
    return false;
  }
  try {
    const testKey = '__imo_fb_storage_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

function createFirestoreInstance() {
  if (canUsePersistentStorage()) {
    try {
      return initializeFirestore(
        app,
        {
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
          experimentalAutoDetectLongPolling: true,
          ignoreUndefinedProperties: true,
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch (err) {
      console.warn('Persistent Firestore cache unavailable, falling back to memory cache:', err);
    }
  }

  try {
    return initializeFirestore(
      app,
      {
        localCache: memoryLocalCache(),
        experimentalAutoDetectLongPolling: true,
        ignoreUndefinedProperties: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);

export default app;
