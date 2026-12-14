/* === Goaltracker — Cloud-Modul ===
 * Auth, Sync, Soziales, Hall of Fame
 *
 * Datenmodell:
 *   users/{uid}/profile               { username, displayName, photoURL, createdAt, updatedAt }
 *   users/{uid}/data/{userData}       { plans, sessions, bodyWeights, updatedAt }
 *   users/{uid}/publicStats/{catId}   { categoryName, muscle, maxWeight, maxReps, lastSession, progress90d, updatedAt }
 *   usernames/{username_lower}        { uid }
 *   friendships/{pairId}              { users: [uidA, uidB], status, createdBy, createdAt }
 */

const cloud = {
  user: null,            // firebase user
  profile: null,         // { username, displayName, photoURL }
  unsubProfile: null,
  unsubFriendships: null,
  friendships: [],       // friend uid list with status
  syncTimer: null,
  enabled: false,
  pendingFriend: null    // uid aus URL ?friend=
};

// === Lifecycle ===
function cloudStart() {
  if (!initFirebase()) {
    console.warn('Firebase nicht initialisiert:', getFirebaseError());
    return;
  }
  cloud.enabled = true;

  // Friend-Param aus URL extrahieren
  const url = new URL(location.href);
  const fParam = url.searchParams.get('friend');
  if (fParam) {
    cloud.pendingFriend = fParam;
    url.searchParams.delete('friend');
    history.replaceState({}, '', url.toString());
  }

  firebase.auth().onAuthStateChanged(async (u) => {
    cloud.user = u || null;
    if (u) {
      await loadProfile();
      subscribeFriendships();
      // Friend-Anfrage aus Link?
      if (cloud.pendingFriend && cloud.pendingFriend !== u.uid) {
        await acceptFriendByLink(cloud.pendingFriend);
        cloud.pendingFriend = null;
      }
      // Initialer Sync nach Login
      await pullCloudData();
      schedulePush();
    } else {
      cloud.profile = null;
      cloud.friendships = [];
      if (cloud.unsubProfile) cloud.unsubProfile();
      if (cloud.unsubFriendships) cloud.unsubFriendships();
    }
    if (typeof onAuthChange === 'function') onAuthChange();
  });
}

// === Auth ===
async function googleSignIn() {
  if (!cloud.enabled) {
    if (typeof toast === 'function') toast('Firebase nicht konfiguriert', 'error');
    return;
  }
  const provider = new firebase.auth.GoogleAuthProvider();
  try {
    await firebase.auth().signInWithPopup(provider);
  } catch (e) {
    if (typeof toast === 'function') toast('Login fehlgeschlagen: ' + e.message, 'error');
  }
}

async function googleSignOut() {
  await firebase.auth().signOut();
  if (typeof toast === 'function') toast('Abgemeldet');
}

// === Profile ===
async function loadProfile() {
  if (!cloud.user) return;
  const ref = firebase.firestore().collection('users').doc(cloud.user.uid).collection('profile').doc('main');
  if (cloud.unsubProfile) cloud.unsubProfile();
  cloud.unsubProfile = ref.onSnapshot(snap => {
    cloud.profile = snap.exists ? snap.data() : null;
    if (typeof onProfileChange === 'function') onProfileChange();
  });
  // Falls noch keiner: Default mit Google-Daten
  const cur = await ref.get();
  if (!cur.exists) {
    await ref.set({
      username: null,
      displayName: cloud.user.displayName || 'Anonym',
      photoURL: cloud.user.photoURL || null,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  }
}

async function setUsername(username) {
  if (!cloud.user) throw new Error('Nicht angemeldet');
  const lower = username.toLowerCase().trim();
  if (!/^[a-z0-9_]{3,20}$/.test(lower)) {
    throw new Error('Nutzername: 3-20 Zeichen, a-z, 0-9, _');
  }
  const db = firebase.firestore();
  // Atomisch: prüfen + reservieren
  await db.runTransaction(async (tx) => {
    const usernameRef = db.collection('usernames').doc(lower);
    const existing = await tx.get(usernameRef);
    if (existing.exists && existing.data().uid !== cloud.user.uid) {
      throw new Error('Nutzername bereits vergeben');
    }
    // Falls user vorher anderen Namen hatte: alten freigeben
    if (cloud.profile && cloud.profile.username && cloud.profile.username !== lower) {
      const oldRef = db.collection('usernames').doc(cloud.profile.username);
      tx.delete(oldRef);
    }
    tx.set(usernameRef, { uid: cloud.user.uid });
    const profRef = db.collection('users').doc(cloud.user.uid).collection('profile').doc('main');
    tx.update(profRef, {
      username: lower,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  });
}

// === Cloud Sync ===
function schedulePush() {
  if (!cloud.user) return;
  if (cloud.syncTimer) clearTimeout(cloud.syncTimer);
  cloud.syncTimer = setTimeout(pushCloudData, 1500); // debounce
}

async function pushCloudData() {
  if (!cloud.user) return;
  try {
    const ref = firebase.firestore()
      .collection('users').doc(cloud.user.uid)
      .collection('data').doc('main');
    await ref.set({
      plans: state.plans,
      sessions: state.sessions,
      bodyWeights: state.bodyWeights,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    // Public Stats updaten (für Hall of Fame)
    await updatePublicStats();
  } catch (e) {
    console.warn('Push fehlgeschlagen:', e);
  }
}

async function pullCloudData() {
  if (!cloud.user) return;
  try {
    const snap = await firebase.firestore()
      .collection('users').doc(cloud.user.uid)
      .collection('data').doc('main').get();
    if (!snap.exists) return;
    const data = snap.data();
    const cloudUpdated = data.updatedAt?.toMillis() || 0;
    const localUpdated = (() => {
      const raw = localStorage.getItem('goaltracker.lastWrite');
      return raw ? +raw : 0;
    })();
    // Cloud aktueller? → übernehmen
    if (cloudUpdated > localUpdated) {
      state.plans = data.plans || [];
      state.sessions = data.sessions || [];
      state.bodyWeights = data.bodyWeights || [];
      save(); // schreibt localStorage
      if (typeof render === 'function') render();
      if (typeof toast === 'function') toast('☁ Daten von Cloud geladen', 'success');
    }
  } catch (e) {
    console.warn('Pull fehlgeschlagen:', e);
  }
}

// === Public Stats für Hall of Fame ===
async function updatePublicStats() {
  if (!cloud.user) return;
  const stats = computePublicStats();
  const db = firebase.firestore();
  const batch = db.batch();
  const baseRef = db.collection('users').doc(cloud.user.uid).collection('publicStats');

  // Vorhandene Stats holen, um obsolete zu löschen
  const existing = await baseRef.get();
  const existingIds = new Set();
  existing.forEach(doc => existingIds.add(doc.id));

  for (const [catId, s] of Object.entries(stats)) {
    batch.set(baseRef.doc(catId), {
      ...s,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    existingIds.delete(catId);
  }
  // Obsolete entfernen
  for (const id of existingIds) {
    batch.delete(baseRef.doc(id));
  }
  await batch.commit();
}

function computePublicStats() {
  const stats = {}; // categoryId → { categoryName, muscle, maxWeight, maxReps, maxDate, progress90d, sessions }
  if (!state.sessions || state.sessions.length === 0) return stats;
  const ninetyDaysAgo = Date.now() - 90 * 86400 * 1000;

  for (const session of state.sessions) {
    const sessTime = new Date(session.date).getTime();
    for (const entry of session.entries) {
      // Find exercise in plans
      let ex = null;
      for (const p of state.plans) {
        const e = p.exercises.find(x => x.id === entry.exerciseId);
        if (e) { ex = e; break; }
      }
      if (!ex) continue;
      const cat = categoryForExercise(ex);
      if (!cat) continue;

      const completed = entry.sets.filter(s => s.done && s.weight != null);
      if (completed.length === 0) continue;
      const sessMax = Math.max(...completed.map(s => s.weight));

      if (!stats[cat.id]) {
        stats[cat.id] = {
          categoryName: cat.name,
          muscle: cat.muscle,
          maxWeight: 0,
          maxDate: null,
          earliestRecent: null,    // erstes maxWeight innerhalb 90d
          earliestRecentDate: null,
          latestRecent: null,
          progress90d: 0
        };
      }
      const s = stats[cat.id];
      if (sessMax > s.maxWeight) {
        s.maxWeight = sessMax;
        s.maxDate = session.date;
      }
      // Progress in letzten 90 Tagen
      if (sessTime >= ninetyDaysAgo) {
        if (s.earliestRecent == null) {
          s.earliestRecent = sessMax;
          s.earliestRecentDate = session.date;
        }
        s.latestRecent = sessMax;
      }
    }
  }

  // Progress 90d berechnen
  for (const s of Object.values(stats)) {
    if (s.earliestRecent != null && s.latestRecent != null) {
      s.progress90d = +(s.latestRecent - s.earliestRecent).toFixed(2);
    }
    delete s.earliestRecent;
    delete s.earliestRecentDate;
    delete s.latestRecent;
  }
  return stats;
}

// === Freunde ===
function pairId(uidA, uidB) {
  return [uidA, uidB].sort().join('_');
}

function subscribeFriendships() {
  if (!cloud.user) return;
  const db = firebase.firestore();
  if (cloud.unsubFriendships) cloud.unsubFriendships();
  cloud.unsubFriendships = db.collection('friendships')
    .where('users', 'array-contains', cloud.user.uid)
    .onSnapshot(snap => {
      cloud.friendships = [];
      snap.forEach(doc => {
        const data = doc.data();
        cloud.friendships.push({ id: doc.id, ...data });
      });
      if (typeof onFriendsChange === 'function') onFriendsChange();
    });
}

async function sendFriendRequestByUsername(username) {
  if (!cloud.user) throw new Error('Nicht angemeldet');
  const lower = username.toLowerCase().trim();
  const db = firebase.firestore();
  const unameSnap = await db.collection('usernames').doc(lower).get();
  if (!unameSnap.exists) throw new Error('Nutzer nicht gefunden');
  const otherUid = unameSnap.data().uid;
  if (otherUid === cloud.user.uid) throw new Error('Sich selbst hinzufügen geht nicht 😄');

  const id = pairId(cloud.user.uid, otherUid);
  const ref = db.collection('friendships').doc(id);
  const existing = await ref.get();
  if (existing.exists) {
    if (existing.data().status === 'accepted') throw new Error('Bereits Gymbros');
    throw new Error('Anfrage läuft bereits');
  }
  await ref.set({
    users: [cloud.user.uid, otherUid].sort(),
    status: 'pending',
    createdBy: cloud.user.uid,
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  });
}

async function acceptFriendRequest(friendshipId) {
  if (!cloud.user) return;
  await firebase.firestore().collection('friendships').doc(friendshipId).update({
    status: 'accepted'
  });
}

async function declineFriendRequest(friendshipId) {
  if (!cloud.user) return;
  await firebase.firestore().collection('friendships').doc(friendshipId).delete();
}

async function removeFriend(friendshipId) {
  if (!cloud.user) return;
  await firebase.firestore().collection('friendships').doc(friendshipId).delete();
}

async function acceptFriendByLink(otherUid) {
  if (!cloud.user || otherUid === cloud.user.uid) return;
  const id = pairId(cloud.user.uid, otherUid);
  const db = firebase.firestore();
  const ref = db.collection('friendships').doc(id);
  const existing = await ref.get();
  if (existing.exists && existing.data().status === 'accepted') return;
  // Direkt akzeptiert (beide Klick-Konsens: A teilt Link, B klickt)
  await ref.set({
    users: [cloud.user.uid, otherUid].sort(),
    status: 'accepted',
    createdBy: otherUid,
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  }, { merge: true });
  if (typeof toast === 'function') toast('💪 Gymbro hinzugefügt', 'success');
}

function generateFriendLink() {
  if (!cloud.user) return null;
  return `${location.origin}${location.pathname}?friend=${cloud.user.uid}`;
}

async function getFriendProfile(uid) {
  const snap = await firebase.firestore()
    .collection('users').doc(uid).collection('profile').doc('main').get();
  return snap.exists ? snap.data() : null;
}

async function getFriendStats(uid) {
  const snap = await firebase.firestore()
    .collection('users').doc(uid).collection('publicStats').get();
  const stats = {};
  snap.forEach(doc => { stats[doc.id] = doc.data(); });
  return stats;
}

async function getFriendsWithStats() {
  if (!cloud.user) return [];
  const accepted = cloud.friendships.filter(f => f.status === 'accepted');
  const list = [];
  // Inklusive User selbst
  list.push({
    uid: cloud.user.uid,
    profile: cloud.profile,
    stats: await getFriendStats(cloud.user.uid),
    isMe: true
  });
  for (const f of accepted) {
    const otherUid = f.users.find(u => u !== cloud.user.uid);
    const [profile, stats] = await Promise.all([
      getFriendProfile(otherUid),
      getFriendStats(otherUid)
    ]);
    list.push({ uid: otherUid, profile, stats, isMe: false });
  }
  return list;
}

async function buildHallOfFame() {
  const friends = await getFriendsWithStats();
  if (friends.length === 0) return [];
  // Sammle alle Kategorien
  const allCategories = {};
  for (const f of friends) {
    for (const [catId, s] of Object.entries(f.stats || {})) {
      if (!allCategories[catId]) {
        allCategories[catId] = {
          id: catId,
          name: s.categoryName,
          muscle: s.muscle,
          entries: []
        };
      }
      allCategories[catId].entries.push({
        uid: f.uid,
        profile: f.profile,
        isMe: f.isMe,
        maxWeight: s.maxWeight || 0,
        progress90d: s.progress90d || 0,
        maxDate: s.maxDate
      });
    }
  }
  return Object.values(allCategories).sort((a, b) => a.name.localeCompare(b.name));
}

if (typeof window !== 'undefined') {
  window.cloud = cloud;
  window.cloudStart = cloudStart;
  window.googleSignIn = googleSignIn;
  window.googleSignOut = googleSignOut;
  window.setUsername = setUsername;
  window.schedulePush = schedulePush;
  window.pullCloudData = pullCloudData;
  window.sendFriendRequestByUsername = sendFriendRequestByUsername;
  window.acceptFriendRequest = acceptFriendRequest;
  window.declineFriendRequest = declineFriendRequest;
  window.removeFriend = removeFriend;
  window.generateFriendLink = generateFriendLink;
  window.getFriendsWithStats = getFriendsWithStats;
  window.buildHallOfFame = buildHallOfFame;
}
