/* === Firebase Konfiguration ===
 * HIER deine Werte aus der Firebase-Konsole eintragen.
 * (Übersichts-Seite > Symbol </> > App-Konfiguration)
 *
 * Hinweis: Diese Werte sind KEIN Geheimnis. Sicherheit kommt
 * aus den Firestore-Regeln (firestore.rules).
 */

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyACo4_--UsTMLSSwXJEjHKL8SuUm174cAk",
  authDomain: "goaltracker-sst.firebaseapp.com",
  projectId: "goaltracker-sst",
  storageBucket: "goaltracker-sst.firebasestorage.app",
  messagingSenderId: "289634689649",
  appId: "1:289634689649:web:895d2a989817eb782e31d0",
  measurementId: "G-4D5QV0WF76"
};

// === Firebase Initialisierung ===
let firebaseReady = false;
let firebaseError = null;

function initFirebase() {
  if (firebaseReady) return true;

  if (FIREBASE_CONFIG.apiKey.startsWith('PASTE_')) {
    firebaseError = 'Firebase nicht konfiguriert — siehe firebase-config.js';
    return false;
  }

  if (typeof firebase === 'undefined') {
    firebaseError = 'Firebase SDK nicht geladen';
    return false;
  }

  try {
    if (!firebase.apps.length) {
      firebase.initializeApp(FIREBASE_CONFIG);
    }
    // Persistenz: Browser-Session
    firebase.auth().setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});
    // Firestore: offline persistence
    firebase.firestore().enablePersistence({ synchronizeTabs: true }).catch(() => {});
    firebaseReady = true;
    return true;
  } catch (e) {
    firebaseError = e.message || String(e);
    return false;
  }
}

if (typeof window !== 'undefined') {
  window.FIREBASE_CONFIG = FIREBASE_CONFIG;
  window.initFirebase = initFirebase;
  window.isFirebaseReady = () => firebaseReady;
  window.getFirebaseError = () => firebaseError;
}
