/* === Firebase Konfiguration ===
 * HIER deine Werte aus der Firebase-Konsole eintragen.
 * (Übersichts-Seite > Symbol </> > App-Konfiguration)
 *
 * Hinweis: Diese Werte sind KEIN Geheimnis. Sicherheit kommt
 * aus den Firestore-Regeln (firestore.rules).
 */

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDIwSuSeBlvTOWoEN5QR8Pzb_zPm4zkejM",
  authDomain: "goaltracker-start.firebaseapp.com",
  projectId: "goaltracker-start",
  storageBucket: "goaltracker-start.firebasestorage.app",
  messagingSenderId: "1049633451961",
  appId: "1:1049633451961:web:bb24013ce97d7e28c9d068"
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
