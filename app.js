/* === Goaltracker — App-Logik === */
/* Single-File-State + Views. Persistenz via localStorage. */

// === Konstanten ===
const DAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const DAYS_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const STORAGE_KEY = 'goaltracker.v2';
const LEGACY_KEY  = 'goaltracker.v1';

// === State ===
let state = {
  plans: [],
  sessions: [],
  bodyWeights: [],   // [{ date, kg, note }]
  activeSession: null,
  currentView: 'home',
  ui: { selectedPlanId: null, selectedExerciseId: null, pickerMuscle: null }
};

// === Persistenz ===
function save() {
  try {
    const persisted = {
      plans: state.plans,
      sessions: state.sessions,
      bodyWeights: state.bodyWeights
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    localStorage.setItem('goaltracker.lastWrite', String(Date.now()));
    // Cloud-Sync (debounced)
    if (typeof schedulePush === 'function') schedulePush();
  } catch (e) {
    toast('Speichern fehlgeschlagen', 'error');
  }
}

function load() {
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      raw = localStorage.getItem(LEGACY_KEY);
      if (!raw) return false;
    }
    const data = JSON.parse(raw);
    state.plans = data.plans || [];
    state.sessions = data.sessions || [];
    state.bodyWeights = data.bodyWeights || [];
    return true;
  } catch (e) {
    return false;
  }
}

// === Helper ===
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function todayISO() { return new Date().toISOString().slice(0, 10); }
function fmtDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
function fmtRelative(iso) {
  const d = new Date(iso); const today = new Date();
  today.setHours(0, 0, 0, 0); d.setHours(0, 0, 0, 0);
  const diff = Math.round((today - d) / 86400000);
  if (diff === 0) return 'heute';
  if (diff === 1) return 'gestern';
  if (diff < 7) return `vor ${diff} Tagen`;
  if (diff < 14) return 'letzte Woche';
  return fmtDate(iso);
}

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return e;
}

function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

function toast(msg, kind = '') {
  const root = document.getElementById('toast-root');
  const t = el('div', { class: `toast ${kind}` }, msg);
  root.appendChild(t);
  setTimeout(() => t.remove(), 2500);
}

// === Übung: Helpers ===
function muscleLabel(key) {
  return (typeof MUSCLE_GROUPS !== 'undefined' && MUSCLE_GROUPS[key]) ? MUSCLE_GROUPS[key].de : key;
}
function recoveryHoursFor(key) {
  return (typeof RECOVERY_HOURS !== 'undefined' && RECOVERY_HOURS[key]) ? RECOVERY_HOURS[key] : 36;
}
function isGym80(equipment) { return equipment === 'gym80'; }

// === Double Progression Engine ===
function suggestNext(exercise) {
  const lastSession = findLastSessionForExercise(exercise.id);
  if (!lastSession) {
    return { weight: exercise.weight, reps: exercise.repMin, reason: 'Erste Session — Startgewicht' };
  }
  const entry = lastSession.entries.find(e => e.exerciseId === exercise.id);
  if (!entry || entry.sets.length === 0) {
    return { weight: exercise.weight, reps: exercise.repMin, reason: 'Keine Daten in letzter Session' };
  }
  const completedSets = entry.sets.filter(s => s.done && s.reps != null && s.weight != null);
  if (completedSets.length === 0) {
    return { weight: exercise.weight, reps: exercise.repMin, reason: 'Letzte Session unvollständig' };
  }
  const lastWeight = completedSets[0].weight;
  const allHitTop = completedSets.length >= exercise.sets &&
    completedSets.every(s => s.reps >= exercise.repMax);
  const allBelowMin = completedSets.every(s => s.reps < exercise.repMin);
  if (allHitTop) {
    return {
      weight: lastWeight + exercise.increment,
      reps: exercise.repMin,
      reason: `🚀 Alle Sätze ${exercise.repMax} Wdh. erreicht — Gewicht +${exercise.increment} ${exercise.unit}`
    };
  }
  if (allBelowMin) {
    return {
      weight: Math.max(0, lastWeight - exercise.increment),
      reps: exercise.repMin,
      reason: `⚠️ Letzte Session unter Min — Gewicht reduzieren`
    };
  }
  const targetReps = Math.min(exercise.repMax, Math.max(...completedSets.map(s => s.reps)) + 1);
  return { weight: lastWeight, reps: targetReps, reason: `Gleiche Last — Ziel: ${targetReps} Wdh.` };
}

function findLastSessionForExercise(exerciseId) {
  for (let i = state.sessions.length - 1; i >= 0; i--) {
    const s = state.sessions[i];
    if (s.entries.some(e => e.exerciseId === exerciseId)) return s;
  }
  return null;
}

function getExerciseHistory(exerciseId) {
  const history = [];
  for (const session of state.sessions) {
    const entry = session.entries.find(e => e.exerciseId === exerciseId);
    if (!entry) continue;
    const completed = entry.sets.filter(s => s.done);
    if (completed.length === 0) continue;
    const maxWeight = Math.max(...completed.map(s => s.weight || 0));
    const totalReps = completed.reduce((sum, s) => sum + (s.reps || 0), 0);
    const volume = completed.reduce((sum, s) => sum + (s.weight || 0) * (s.reps || 0), 0);
    history.push({ date: session.date, sets: completed, maxWeight, totalReps, volume });
  }
  return history;
}

// === Streak-Logik ===
function computeStreak() {
  if (state.sessions.length === 0) return 0;
  const dates = new Set(state.sessions.map(s => s.date));
  let streak = 0;
  let cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  // Heute zählt nur wenn trainiert; sonst gestern als Startpunkt zulassen
  if (!dates.has(cursor.toISOString().slice(0, 10))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!dates.has(cursor.toISOString().slice(0, 10))) return 0;
  }
  while (dates.has(cursor.toISOString().slice(0, 10))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// === Recovery-Logik ===
function getMusclesTrainedSince(hoursAgo) {
  const cutoff = Date.now() - hoursAgo * 3600 * 1000;
  const muscles = {};
  for (const session of state.sessions) {
    const sessTime = new Date(session.date).getTime();
    if (sessTime < cutoff) continue;
    for (const entry of session.entries) {
      if (entry.sets.filter(s => s.done).length === 0) continue;
      const ex = findExerciseInPlans(entry.exerciseId);
      if (!ex) continue;
      const allMuscles = [ex.muscle, ...(ex.secondary || [])].filter(Boolean);
      for (const m of allMuscles) {
        if (!muscles[m] || sessTime > muscles[m]) muscles[m] = sessTime;
      }
    }
  }
  return muscles; // { muscleKey: timestamp_of_last_session }
}

function findExerciseInPlans(exId) {
  for (const p of state.plans) {
    const e = p.exercises.find(x => x.id === exId);
    if (e) return e;
  }
  return null;
}

function recoveryWarningsFor(planExercises) {
  // Welche Muskelgruppen werden im geplanten Workout trainiert?
  const planned = new Set();
  for (const e of planExercises) {
    if (e.muscle) planned.add(e.muscle);
    (e.secondary || []).forEach(m => planned.add(m));
  }
  const trained72 = getMusclesTrainedSince(72);
  const warnings = [];
  for (const m of planned) {
    if (!trained72[m]) continue;
    const hoursAgo = Math.round((Date.now() - trained72[m]) / 3600000);
    const need = recoveryHoursFor(m);
    if (hoursAgo < need) {
      warnings.push({ muscle: m, hoursAgo, need });
    }
  }
  return warnings;
}

// === Wochentag-Logik ===
function todayDayIdx() { return new Date().getDay(); }
function plansForDay(dayIdx) {
  return state.plans.filter(p => (p.days || []).includes(dayIdx));
}
function plansForToday() { return plansForDay(todayDayIdx()); }

// === Router ===
function navigate(view, params = {}) {
  state.currentView = view;
  Object.assign(state.ui, params);
  document.querySelectorAll('.nav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.view === view);
  });
  render();
  window.scrollTo(0, 0);
}

function render() {
  const root = document.getElementById('view-root');
  clear(root);
  updateStreakBadge();
  switch (state.currentView) {
    case 'home': renderHome(root); break;
    case 'body': renderBody(root); break;
    case 'plans': renderPlans(root); break;
    case 'plan': renderPlanEdit(root); break;
    case 'workout': renderWorkout(root); break;
    case 'progress': renderProgress(root); break;
    case 'exerciseHistory': renderExerciseHistory(root); break;
    case 'weight': renderBodyWeight(root); break;
    case 'muscleExercises': renderMuscleExercises(root); break;
    case 'hof': renderHallOfFame(root); break;
    case 'friends': renderFriends(root); break;
    default: renderHome(root);
  }
}

function updateStreakBadge() {
  const s = computeStreak();
  const badge = document.getElementById('streakBadge');
  if (s > 0) {
    badge.textContent = `🔥 ${s}`;
    badge.classList.add('show');
  } else {
    badge.classList.remove('show');
  }
}

// === View: Home ===
function renderHome(root) {
  const today = todayDayIdx();
  const todaysPlans = plansForToday();
  const recentSessions = state.sessions.slice(-5).reverse();
  const streak = computeStreak();

  root.appendChild(el('h2', { class: 'view-title' }, 'Heute'));
  root.appendChild(el('div', { class: 'view-subtitle' },
    DAYS_LONG[today] + ', ' + new Date().toLocaleDateString('de-DE', { day: '2-digit', month: 'long' })));

  // Stats-Karte
  const totalSessions = state.sessions.length;
  const totalVolume = computeTotalVolume();
  root.appendChild(el('div', { class: 'stat-card' },
    el('div', {},
      el('div', { class: 'stat-num text-accent' }, '🔥 ' + streak),
      el('div', { class: 'stat-label' }, 'Streak Tage')
    ),
    el('div', {},
      el('div', { class: 'stat-num' }, String(totalSessions)),
      el('div', { class: 'stat-label' }, 'Sessions')
    ),
    el('div', {},
      el('div', { class: 'stat-num' }, Math.round(totalVolume / 1000) + 't'),
      el('div', { class: 'stat-label' }, 'Volumen')
    )
  ));

  if (state.activeSession) {
    const plan = state.plans.find(p => p.id === state.activeSession.planId);
    root.appendChild(el('div', { class: 'card' },
      el('div', { class: 'card-header' },
        el('h3', { class: 'card-title' }, '🔥 Workout läuft'),
        el('span', { class: 'tag accent' }, 'aktiv')
      ),
      el('div', { class: 'card-body' }, plan ? plan.name : 'Workout'),
      el('div', { class: 'mt-12' },
        el('button', {
          class: 'btn btn-primary btn-block',
          onclick: () => navigate('workout')
        }, 'Workout fortsetzen →')
      )
    ));
  }

  // Pläne für heute
  if (todaysPlans.length > 0) {
    root.appendChild(el('h3', { class: 'mt-20 mb-12' }, 'Pläne für heute'));
    for (const plan of todaysPlans) {
      root.appendChild(planSummaryCard(plan, true));
    }
  } else if (!state.activeSession) {
    if (state.plans.length === 0) {
      root.appendChild(emptyState(
        '💪', 'Noch kein Plan',
        'Erstelle deinen ersten Trainingsplan, um loszulegen.',
        'Plan erstellen', () => navigate('plans')
      ));
    } else {
      root.appendChild(el('div', { class: 'card' },
        el('div', { class: 'card-body' }, 'Heute (' + DAYS_LONG[today] + ') ist kein Plan eingetragen.'),
        el('div', { class: 'mt-12' },
          el('button', {
            class: 'btn btn-primary btn-block',
            onclick: () => openStartWorkoutPicker()
          }, '▶ Anderen Plan starten')
        )
      ));
    }
  }

  // Letzte Sessions
  if (recentSessions.length > 0) {
    root.appendChild(el('h3', { class: 'mt-20 mb-12' }, 'Letzte Sessions'));
    for (const session of recentSessions) {
      const plan = state.plans.find(p => p.id === session.planId);
      const totalSets = session.entries.reduce((sum, e) => sum + e.sets.filter(s => s.done).length, 0);
      const totalVol = session.entries.reduce((sum, e) =>
        sum + e.sets.filter(s => s.done).reduce((v, s) => v + (s.weight || 0) * (s.reps || 0), 0), 0);
      root.appendChild(el('div', { class: 'card' },
        el('div', { class: 'card-header' },
          el('h3', { class: 'card-title' }, plan ? plan.name : 'Session'),
          el('span', { class: 'card-meta' }, fmtRelative(session.date))
        ),
        el('div', { class: 'card-body' },
          totalSets + ' Sätze · ' + totalVol.toLocaleString('de-DE') + ' kg Volumen'
        )
      ));
    }
  }
}

function computeTotalVolume() {
  return state.sessions.reduce((sum, s) =>
    sum + s.entries.reduce((es, e) =>
      es + e.sets.filter(x => x.done).reduce((ss, x) => ss + (x.weight || 0) * (x.reps || 0), 0), 0), 0);
}

function planSummaryCard(plan, withStartBtn) {
  const exCount = plan.exercises.length;
  const card = el('div', { class: 'card' },
    el('div', { class: 'card-header' },
      el('h3', { class: 'card-title' }, plan.name),
      el('span', { class: 'card-meta' }, exCount + ' Übungen')
    ),
    el('div', { class: 'day-pills' },
      ...DAYS.map((d, i) => el('span', {
        class: 'day-pill ' + ((plan.days || []).includes(i) ? 'active' : '')
      }, d))
    )
  );
  // Recovery-Warnings
  const warnings = recoveryWarningsFor(plan.exercises);
  if (warnings.length > 0) {
    card.classList.add('warn');
    const warnEl = el('div', { class: 'mt-12', style: 'font-size: 12px; color: var(--warn);' },
      '⚠️ ' + warnings.map(w =>
        `${muscleLabel(w.muscle)} vor ${w.hoursAgo}h trainiert (empf. ${w.need}h Pause)`
      ).join(' · ')
    );
    card.appendChild(warnEl);
  }
  if (withStartBtn) {
    card.appendChild(el('div', { class: 'mt-12', style: 'display: flex; gap: 8px;' },
      el('button', {
        class: 'btn btn-primary btn-block',
        onclick: () => startWorkout(plan.id)
      }, '▶ Workout starten')
    ));
  }
  return card;
}

function openStartWorkoutPicker() {
  showModal('Plan wählen', body => {
    if (state.plans.length === 0) {
      body.appendChild(el('div', { class: 'card-body' }, 'Keine Pläne vorhanden.'));
      return;
    }
    for (const p of state.plans) {
      body.appendChild(el('button', {
        class: 'btn btn-block mb-12',
        onclick: () => { closeModal(); startWorkout(p.id); }
      }, p.name + ' · ' + p.exercises.length + ' Übungen'));
    }
  });
}

function emptyState(icon, title, text, btnLabel, onBtn) {
  return el('div', { class: 'empty' },
    el('div', { class: 'empty-icon' }, icon),
    el('div', { class: 'empty-title' }, title),
    el('div', { class: 'empty-text' }, text),
    btnLabel ? el('button', { class: 'btn btn-primary', onclick: onBtn }, btnLabel) : null
  );
}

// === View: Body Map ===
function renderBody(root) {
  root.appendChild(el('h2', { class: 'view-title' }, 'Muskelgruppen'));
  root.appendChild(el('div', { class: 'view-subtitle' }, 'Tippe auf eine Muskelgruppe, um Übungen anzuzeigen'));

  // Highlights für zuletzt trainierte Muskeln
  const trained72 = getMusclesTrainedSince(72);
  const highlights = {};
  for (const m of Object.keys(trained72)) {
    const hoursAgo = (Date.now() - trained72[m]) / 3600000;
    const need = recoveryHoursFor(m);
    if (hoursAgo < 12) highlights[m] = 'today';
    else if (hoursAgo < need) highlights[m] = 'warn';
    else if (hoursAgo < 72) highlights[m] = 'recent';
  }

  const map = buildBodyMap({
    highlights,
    onSelect: (muscleKey) => {
      state.ui.pickerMuscle = muscleKey;
      navigate('muscleExercises');
    }
  });
  root.appendChild(map);

  // Legende
  root.appendChild(el('div', { class: 'mt-20', style: 'display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; font-size: 12px;' },
    el('span', { style: 'display: inline-flex; align-items: center; gap: 4px;' },
      el('span', { style: 'width: 12px; height: 12px; background: #34d399; border-radius: 3px; display: inline-block;' }), 'heute'),
    el('span', { style: 'display: inline-flex; align-items: center; gap: 4px;' },
      el('span', { style: 'width: 12px; height: 12px; background: #fbbf24; border-radius: 3px; display: inline-block;' }), 'noch in Erholung'),
    el('span', { style: 'display: inline-flex; align-items: center; gap: 4px;' },
      el('span', { style: 'width: 12px; height: 12px; background: #ff7a1a; border-radius: 3px; display: inline-block;' }), 'kürzlich')
  ));
}

// === View: Übungen pro Muskel ===
function renderMuscleExercises(root) {
  const muscle = state.ui.pickerMuscle;
  if (!muscle) { navigate('body'); return; }
  const exercises = exercisesByMuscle(muscle);

  root.appendChild(el('button', {
    class: 'btn btn-ghost btn-sm',
    onclick: () => navigate('body'),
    style: 'padding-left: 0;'
  }, '← Körper'));

  root.appendChild(el('h2', { class: 'view-title mt-12' }, muscleLabel(muscle)));
  root.appendChild(el('div', { class: 'view-subtitle' }, exercises.length + ' Übungen'));

  if (exercises.length === 0) {
    root.appendChild(emptyState('🏋️', 'Keine Übungen', 'Für diese Muskelgruppe sind keine Übungen hinterlegt.', null, null));
    return;
  }

  const list = el('div', { class: 'picker-result' });
  for (const ex of exercises) {
    list.appendChild(exercisePickerItem(ex, () => {
      // Optionen: Detail oder zu Plan hinzufügen
      openCatalogExerciseDetail(ex);
    }));
  }
  root.appendChild(list);
}

function exercisePickerItem(ex, onClick) {
  const tags = [];
  if (isGym80(ex.equipment)) {
    tags.push(el('span', { class: 'tag gym80' }, 'Gym80'));
  } else {
    tags.push(el('span', { class: 'tag' }, equipmentLabel(ex.equipment)));
  }
  if (ex.unilateral) tags.push(el('span', { class: 'tag' }, 'unilateral'));
  return el('div', { class: 'picker-item', onclick: onClick },
    el('div', { class: 'picker-item-name' }, ex.name),
    el('div', { class: 'picker-item-meta' },
      el('span', {}, muscleLabel(ex.muscle)),
      ...tags
    )
  );
}

function equipmentLabel(eq) {
  return ({
    gym80: 'Gym80', machine: 'Maschine', cable: 'Kabel',
    barbell: 'Langhantel', dumbbell: 'Kurzhantel',
    bw: 'Körpergewicht', kb: 'Kettlebell',
    smith: 'Smith', other: 'Sonstige'
  })[eq] || eq;
}

function openCatalogExerciseDetail(catalogEx) {
  showModal(catalogEx.name, body => {
    const tags = el('div', { style: 'display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px;' });
    if (isGym80(catalogEx.equipment)) tags.appendChild(el('span', { class: 'tag gym80' }, 'Gym80'));
    tags.appendChild(el('span', { class: 'tag' }, equipmentLabel(catalogEx.equipment)));
    tags.appendChild(el('span', { class: 'tag accent' }, muscleLabel(catalogEx.muscle)));
    if (catalogEx.unilateral) tags.appendChild(el('span', { class: 'tag warn' }, 'unilateral'));
    for (const m of catalogEx.secondary || []) {
      tags.appendChild(el('span', { class: 'tag' }, muscleLabel(m)));
    }
    body.appendChild(tags);

    body.appendChild(el('div', { class: 'card-body mb-12' },
      'Sekundäre Muskeln: ' + (catalogEx.secondary?.length ? catalogEx.secondary.map(muscleLabel).join(', ') : 'keine')
    ));

    if (state.plans.length === 0) {
      body.appendChild(el('div', { class: 'card-body' }, 'Erstelle zuerst einen Trainingsplan.'));
      return;
    }

    body.appendChild(el('h4', { style: 'margin: 16px 0 10px;' }, 'Zu Plan hinzufügen'));
    for (const plan of state.plans) {
      body.appendChild(el('button', {
        class: 'btn btn-block mb-12',
        onclick: () => {
          closeModal();
          openExerciseForm(plan, null, catalogEx);
        }
      }, '+ ' + plan.name));
    }
  });
}

// === View: Pläne ===
function renderPlans(root) {
  root.appendChild(el('h2', { class: 'view-title' }, 'Trainingspläne'));
  root.appendChild(el('div', { class: 'view-subtitle' }, 'Verwalte deine Splits und Übungen'));

  if (state.plans.length === 0) {
    root.appendChild(emptyState('📋', 'Keine Pläne', 'Erstelle deinen ersten Trainingsplan.', null, null));
  } else {
    for (const plan of state.plans) {
      const card = el('div', { class: 'card clickable', onclick: () => openPlan(plan.id) },
        el('div', { class: 'card-header' },
          el('h3', { class: 'card-title' }, plan.name),
          el('span', { class: 'card-meta' }, plan.exercises.length + ' Übungen')
        ),
        el('div', { class: 'day-pills' },
          ...DAYS.map((d, i) => el('span', {
            class: 'day-pill ' + ((plan.days || []).includes(i) ? 'active' : '')
          }, d))
        )
      );
      root.appendChild(card);
    }
  }

  const fab = el('button', { class: 'fab', onclick: createPlan, title: 'Neuer Plan' }, '+');
  root.appendChild(fab);
}

function createPlan() { openPlanForm(); }
function openPlan(planId) { state.ui.selectedPlanId = planId; navigate('plan'); }

function openPlanForm(plan = null) {
  const isNew = !plan;
  const editing = plan ? { ...plan, days: [...(plan.days || [])] } : { name: '', days: [] };

  showModal(isNew ? 'Neuer Plan' : 'Plan bearbeiten', body => {
    body.appendChild(el('div', { class: 'form-group' },
      el('label', {}, 'Name'),
      el('input', { id: 'pf-name', type: 'text', value: editing.name, placeholder: 'z. B. Push Day' })
    ));
    body.appendChild(el('div', { class: 'form-group' },
      el('label', {}, 'Wochentage'),
      el('div', { class: 'day-pills', id: 'pf-days' },
        ...DAYS.map((d, i) => el('span', {
          class: 'day-pill ' + (editing.days.includes(i) ? 'active' : ''),
          'data-day': i,
          style: 'cursor:pointer; padding:8px 14px; font-size:13px;',
          onclick: (ev) => {
            const idx = +ev.target.dataset.day;
            const at = editing.days.indexOf(idx);
            if (at >= 0) editing.days.splice(at, 1); else editing.days.push(idx);
            ev.target.classList.toggle('active');
          }
        }, d))
      )
    ));

    body.appendChild(el('div', { class: 'mt-20', style: 'display:flex; gap:8px;' },
      el('button', { class: 'btn btn-block', onclick: closeModal }, 'Abbrechen'),
      el('button', {
        class: 'btn btn-primary btn-block',
        onclick: () => {
          const name = document.getElementById('pf-name').value.trim();
          if (!name) { toast('Name fehlt', 'error'); return; }
          if (isNew) {
            const newPlan = { id: uid(), name, days: editing.days, exercises: [] };
            state.plans.push(newPlan);
            save(); closeModal(); openPlan(newPlan.id);
          } else {
            plan.name = name; plan.days = editing.days;
            save(); closeModal(); render();
          }
        }
      }, 'Speichern')
    ));
  });
}

// === View: Plan-Detail/Edit ===
function renderPlanEdit(root) {
  const plan = state.plans.find(p => p.id === state.ui.selectedPlanId);
  if (!plan) { navigate('plans'); return; }

  root.appendChild(el('button', {
    class: 'btn btn-ghost btn-sm',
    onclick: () => navigate('plans'),
    style: 'padding-left:0;'
  }, '← Pläne'));

  root.appendChild(el('div', { class: 'flex-between mt-12' },
    el('h2', { class: 'view-title', style: 'margin:0;' }, plan.name),
    el('button', { class: 'btn btn-sm', onclick: () => openPlanForm(plan) }, '✎')
  ));
  root.appendChild(el('div', { class: 'day-pills mb-12' },
    ...DAYS.map((d, i) => el('span', {
      class: 'day-pill ' + ((plan.days || []).includes(i) ? 'active' : '')
    }, d))
  ));

  // Recovery-Warnung
  if (plan.exercises.length > 0) {
    const warnings = recoveryWarningsFor(plan.exercises);
    if (warnings.length > 0) {
      root.appendChild(el('div', { class: 'card warn mb-12' },
        el('div', { style: 'font-size: 13px; color: var(--warn); font-weight: 600;' },
          '⚠️ Regenerations-Warnung'
        ),
        el('div', { class: 'card-body mt-12' },
          warnings.map(w => `${muscleLabel(w.muscle)}: vor ${w.hoursAgo}h trainiert (empfohlen: ${w.need}h Pause)`).join('\n')
        )
      ));
    }
    root.appendChild(el('button', {
      class: 'btn btn-primary btn-block mb-12',
      onclick: () => startWorkout(plan.id)
    }, '▶ Workout starten'));
  }

  // Übungen
  if (plan.exercises.length === 0) {
    root.appendChild(emptyState('🏋️', 'Noch keine Übungen', 'Füge Übungen aus dem Katalog hinzu.', null, null));
  } else {
    const card = el('div', { class: 'card' });
    for (const ex of plan.exercises) {
      const last = findLastSessionForExercise(ex.id);
      const lastInfo = last ? '· ' + fmtRelative(last.date) : '· neu';
      const tags = [];
      if (isGym80(ex.equipment)) tags.push(el('span', { class: 'tag gym80' }, 'Gym80'));
      if (ex.unilateral) tags.push(el('span', { class: 'tag warn' }, 'unilateral'));
      const row = el('div', { class: 'exercise-row' },
        el('div', { style: 'flex: 1; min-width: 0;' },
          el('div', { class: 'exercise-name' }, ex.name),
          el('div', { class: 'exercise-target' },
            `${ex.sets} × ${ex.repMin}–${ex.repMax} @ ${ex.weight} ${ex.unit} ${lastInfo}`
          ),
          tags.length ? el('div', { class: 'exercise-tags' }, ...tags) : null,
          ex.notes ? el('div', { class: 'notes-block' }, '📝 ' + ex.notes) : null
        ),
        el('div', { style: 'display:flex; gap:6px; flex-shrink: 0;' },
          el('button', {
            class: 'btn btn-sm btn-ghost',
            onclick: (ev) => { ev.stopPropagation(); openExerciseForm(plan, ex); }
          }, '✎'),
          el('button', {
            class: 'btn btn-sm btn-ghost',
            style: 'color:var(--danger);',
            onclick: (ev) => {
              ev.stopPropagation();
              if (confirm(`Übung "${ex.name}" entfernen?`)) {
                plan.exercises = plan.exercises.filter(e => e.id !== ex.id);
                save(); render();
              }
            }
          }, '✕')
        )
      );
      card.appendChild(row);
    }
    root.appendChild(card);
  }

  // Übung hinzufügen — Auswahl: Katalog oder Manuell
  root.appendChild(el('div', { style: 'display: flex; gap: 8px;' },
    el('button', {
      class: 'btn btn-primary btn-block mt-12',
      onclick: () => openExercisePicker(plan)
    }, '+ Aus Katalog'),
    el('button', {
      class: 'btn btn-block mt-12',
      onclick: () => openExerciseForm(plan, null)
    }, 'Manuell')
  ));

  root.appendChild(el('button', {
    class: 'btn btn-danger btn-block mt-20',
    onclick: () => {
      if (confirm(`Plan "${plan.name}" wirklich löschen?`)) {
        state.plans = state.plans.filter(p => p.id !== plan.id);
        save(); navigate('plans'); toast('Plan gelöscht');
      }
    }
  }, 'Plan löschen'));
}

// === Übungs-Picker (Katalog) ===
function openExercisePicker(plan) {
  let activeFilter = 'all'; // 'all' | 'gym80' | muscleKey
  let query = '';

  showModal('Übung aus Katalog', body => {
    const search = el('div', { class: 'picker-search' },
      el('input', {
        type: 'text',
        placeholder: '🔎 Suche (Name, Muskel, Equipment)…',
        oninput: (ev) => { query = ev.target.value; refresh(); }
      })
    );
    body.appendChild(search);

    const filters = el('div', { class: 'picker-filter' });
    const muscles = ['all', 'gym80', ...Object.keys(MUSCLE_GROUPS)];
    for (const f of muscles) {
      const label = f === 'all' ? 'Alle' : f === 'gym80' ? 'Gym80' : MUSCLE_GROUPS[f].de;
      const chip = el('button', {
        class: 'picker-chip ' + (activeFilter === f ? 'active' : ''),
        'data-filter': f,
        onclick: () => {
          activeFilter = f;
          filters.querySelectorAll('.picker-chip').forEach(c =>
            c.classList.toggle('active', c.dataset.filter === f));
          refresh();
        }
      }, label);
      filters.appendChild(chip);
    }
    body.appendChild(filters);

    const result = el('div', { class: 'picker-result' });
    body.appendChild(result);

    function refresh() {
      clear(result);
      let list = searchExercises(query);
      if (activeFilter === 'gym80') list = list.filter(e => isGym80(e.equipment));
      else if (activeFilter !== 'all') list = list.filter(e =>
        e.muscle === activeFilter || (e.secondary || []).includes(activeFilter));
      if (list.length === 0) {
        result.appendChild(el('div', { class: 'card-body', style: 'text-align: center; padding: 20px;' }, 'Keine Treffer'));
        return;
      }
      // begrenze Anzeige für Performance
      list.slice(0, 100).forEach(catEx => {
        result.appendChild(exercisePickerItem(catEx, () => {
          closeModal();
          openExerciseForm(plan, null, catEx);
        }));
      });
      if (list.length > 100) {
        result.appendChild(el('div', { class: 'card-body', style: 'text-align: center; padding: 12px;' },
          `+${list.length - 100} weitere — Suche verfeinern`));
      }
    }
    refresh();
  });
}

function openExerciseForm(plan, exercise, catalogEx = null) {
  const isNew = !exercise;
  const data = exercise ? { ...exercise } : {
    name: catalogEx ? catalogEx.name : '',
    sets: 3, repMin: 8, repMax: 12, weight: 20, increment: 2.5, unit: 'kg',
    notes: '',
    unilateral: catalogEx ? !!catalogEx.unilateral : false,
    muscle: catalogEx ? catalogEx.muscle : null,
    secondary: catalogEx ? [...(catalogEx.secondary || [])] : [],
    equipment: catalogEx ? catalogEx.equipment : null,
    catalogId: catalogEx ? catalogEx.id : null
  };

  showModal(isNew ? 'Neue Übung' : 'Übung bearbeiten', body => {
    body.appendChild(el('div', { class: 'form-group' },
      el('label', {}, 'Name'),
      el('input', { id: 'ef-name', type: 'text', value: data.name, placeholder: 'z. B. Bankdrücken' })
    ));

    body.appendChild(el('div', { class: 'form-row' },
      el('div', { class: 'form-group' },
        el('label', {}, 'Sätze'),
        el('input', { id: 'ef-sets', type: 'number', value: data.sets, min: '1', max: '10', step: '1' })
      ),
      el('div', { class: 'form-group' },
        el('label', {}, 'Einheit'),
        el('select', { id: 'ef-unit' },
          el('option', { value: 'kg', selected: data.unit === 'kg' }, 'kg'),
          el('option', { value: 'lb', selected: data.unit === 'lb' }, 'lb'),
          el('option', { value: 'bw', selected: data.unit === 'bw' }, 'KG (Körper)')
        )
      )
    ));

    body.appendChild(el('div', { class: 'form-row' },
      el('div', { class: 'form-group' },
        el('label', {}, 'Wdh. min'),
        el('input', { id: 'ef-min', type: 'number', value: data.repMin, min: '1', step: '1' })
      ),
      el('div', { class: 'form-group' },
        el('label', {}, 'Wdh. max'),
        el('input', { id: 'ef-max', type: 'number', value: data.repMax, min: '1', step: '1' })
      )
    ));

    body.appendChild(el('div', { class: 'form-row' },
      el('div', { class: 'form-group' },
        el('label', {}, 'Startgewicht'),
        el('input', { id: 'ef-weight', type: 'number', value: data.weight, min: '0', step: '0.5' })
      ),
      el('div', { class: 'form-group' },
        el('label', {}, 'Steigerung'),
        el('input', { id: 'ef-inc', type: 'number', value: data.increment, min: '0.5', step: '0.5' })
      )
    ));

    body.appendChild(el('div', { class: 'form-group' },
      el('label', {}, 'Ausführung'),
      el('div', { class: 'toggle-group' },
        el('button', {
          class: 'toggle-btn ' + (!data.unilateral ? 'active' : ''),
          'data-uni': '0',
          onclick: (ev) => {
            data.unilateral = false;
            body.querySelectorAll('[data-uni]').forEach(b => b.classList.toggle('active', b.dataset.uni === '0'));
          }
        }, 'Bilateral'),
        el('button', {
          class: 'toggle-btn ' + (data.unilateral ? 'active' : ''),
          'data-uni': '1',
          onclick: (ev) => {
            data.unilateral = true;
            body.querySelectorAll('[data-uni]').forEach(b => b.classList.toggle('active', b.dataset.uni === '1'));
          }
        }, 'Unilateral (L/R)')
      )
    ));

    body.appendChild(el('div', { class: 'form-group' },
      el('label', {}, 'Anmerkungen (optional)'),
      el('textarea', {
        id: 'ef-notes',
        placeholder: 'z. B. langsame Negative · Pause-Reps · Maschine #3'
      }, data.notes || '')
    ));

    body.appendChild(el('div', { class: 'card-body mt-12' },
      el('strong', { class: 'text-accent' }, 'Double Progression: '),
      `Wenn alle Sätze die obere Wdh.-Grenze erreichen, steigt das Gewicht beim nächsten Mal automatisch um die Steigerungsstufe.`
    ));

    body.appendChild(el('div', { class: 'mt-20', style: 'display:flex; gap:8px;' },
      el('button', { class: 'btn btn-block', onclick: closeModal }, 'Abbrechen'),
      el('button', {
        class: 'btn btn-primary btn-block',
        onclick: () => {
          const name = document.getElementById('ef-name').value.trim();
          if (!name) { toast('Name fehlt', 'error'); return; }
          const repMin = +document.getElementById('ef-min').value;
          const repMax = +document.getElementById('ef-max').value;
          if (repMax < repMin) { toast('Max muss ≥ Min sein', 'error'); return; }
          const payload = {
            name,
            sets: +document.getElementById('ef-sets').value,
            repMin, repMax,
            weight: +document.getElementById('ef-weight').value,
            increment: +document.getElementById('ef-inc').value,
            unit: document.getElementById('ef-unit').value,
            notes: document.getElementById('ef-notes').value.trim(),
            unilateral: data.unilateral,
            muscle: data.muscle,
            secondary: data.secondary || [],
            equipment: data.equipment,
            catalogId: data.catalogId
          };
          if (isNew) {
            plan.exercises.push({ id: uid(), ...payload });
          } else {
            Object.assign(exercise, payload);
          }
          save(); closeModal(); render();
        }
      }, 'Speichern')
    ));
  });
}

// === Workout starten / loggen ===
function startWorkout(planId) {
  if (state.activeSession) {
    if (!confirm('Es läuft bereits ein Workout. Verwerfen und neues starten?')) return;
  }
  const plan = state.plans.find(p => p.id === planId);
  if (!plan) return;

  // Recovery-Warning vor Start
  const warnings = recoveryWarningsFor(plan.exercises);
  if (warnings.length > 0) {
    const warnText = warnings.map(w =>
      `${muscleLabel(w.muscle)} (vor ${w.hoursAgo}h, empf. ${w.need}h)`
    ).join('\n');
    if (!confirm(`⚠️ Regeneration nicht abgeschlossen:\n\n${warnText}\n\nTrotzdem starten?`)) return;
  }

  const entries = plan.exercises.map(ex => {
    const sug = suggestNext(ex);
    return {
      exerciseId: ex.id,
      sets: Array.from({ length: ex.sets }, () => ({
        weight: sug.weight,
        reps: null,
        repsLeft: null,
        repsRight: null,
        done: false
      })),
      targetReps: sug.reps,
      targetWeight: sug.weight,
      reason: sug.reason
    };
  });

  state.activeSession = {
    id: uid(),
    planId: plan.id,
    date: todayISO(),
    entries
  };
  save();
  navigate('workout');
}

function renderWorkout(root) {
  const session = state.activeSession;
  if (!session) {
    root.appendChild(emptyState('🏋️', 'Kein aktives Workout', 'Starte ein Workout über "Heute" oder "Pläne".',
      'Zur Übersicht', () => navigate('home')));
    return;
  }
  const plan = state.plans.find(p => p.id === session.planId);
  if (!plan) { state.activeSession = null; navigate('home'); return; }

  root.appendChild(el('div', { class: 'flex-between' },
    el('div', {},
      el('h2', { class: 'view-title', style: 'margin:0;' }, plan.name),
      el('div', { style: 'display: flex; gap: 8px; align-items: center; margin-top: 4px;' },
        el('input', {
          type: 'date',
          id: 'wo-date',
          value: session.date,
          style: 'width: auto; padding: 6px 10px; font-size: 13px;',
          onchange: (ev) => { session.date = ev.target.value; save(); }
        })
      )
    ),
    el('button', {
      class: 'btn btn-sm',
      style: 'color:var(--danger); border-color:var(--danger);',
      onclick: () => {
        if (confirm('Workout verwerfen?')) {
          state.activeSession = null;
          save();
          navigate('home');
          toast('Verworfen');
        }
      }
    }, '✕')
  ));

  // Fortschritt
  const total = session.entries.reduce((s, e) => s + e.sets.length, 0);
  const done = session.entries.reduce((s, e) => s + e.sets.filter(x => x.done).length, 0);
  root.appendChild(el('div', { class: 'mt-12 mb-12' },
    el('div', { class: 'flex-between mb-12' },
      el('span', { class: 'text-dim' }, `Fortschritt: ${done}/${total} Sätze`),
      el('span', { class: 'text-accent bold' }, total > 0 ? Math.round(done / total * 100) + '%' : '0%')
    ),
    el('div', { class: 'progress-bar' },
      el('div', { class: 'progress-fill', style: `width:${total > 0 ? done / total * 100 : 0}%` })
    )
  ));

  // Übungen
  for (const entry of session.entries) {
    const ex = plan.exercises.find(e => e.id === entry.exerciseId);
    if (!ex) continue;
    root.appendChild(workoutExerciseCard(ex, entry));
  }

  root.appendChild(el('button', {
    class: 'btn btn-primary btn-block mt-20',
    onclick: finishWorkout
  }, '✓ Workout beenden'));
}

function workoutExerciseCard(ex, entry) {
  const card = el('div', { class: 'card' });
  const tags = [];
  if (isGym80(ex.equipment)) tags.push(el('span', { class: 'tag gym80' }, 'Gym80'));
  if (ex.unilateral) tags.push(el('span', { class: 'tag warn' }, 'unilateral'));
  card.appendChild(el('div', { class: 'card-header' },
    el('h3', { class: 'card-title' }, ex.name),
    el('span', { class: 'tag accent' }, `Ziel: ${entry.targetWeight} ${ex.unit} × ${entry.targetReps}`)
  ));
  if (tags.length) card.appendChild(el('div', { class: 'exercise-tags mb-12' }, ...tags));
  card.appendChild(el('div', { class: 'card-body mb-12', style: 'font-size:12px;' }, entry.reason));
  if (ex.notes) {
    card.appendChild(el('div', { class: 'notes-block mb-12' }, '📝 ' + ex.notes));
  }

  // Sätze
  entry.sets.forEach((set, i) => {
    if (ex.unilateral) {
      const row = el('div', { class: 'set-row unilateral' },
        el('div', { class: 'set-num' }, '#' + (i + 1)),
        el('input', {
          type: 'number', class: 'set-input',
          placeholder: String(entry.targetWeight),
          value: set.weight != null ? set.weight : '',
          step: ex.increment || 0.5,
          oninput: (ev) => { set.weight = ev.target.value === '' ? null : +ev.target.value; }
        }),
        el('input', {
          type: 'number', class: 'set-input',
          placeholder: 'L: ' + entry.targetReps,
          value: set.repsLeft != null ? set.repsLeft : '',
          step: '1',
          oninput: (ev) => { set.repsLeft = ev.target.value === '' ? null : +ev.target.value; }
        }),
        el('input', {
          type: 'number', class: 'set-input',
          placeholder: 'R: ' + entry.targetReps,
          value: set.repsRight != null ? set.repsRight : '',
          step: '1',
          oninput: (ev) => { set.repsRight = ev.target.value === '' ? null : +ev.target.value; }
        }),
        el('button', {
          class: 'set-done ' + (set.done ? 'done' : ''),
          onclick: () => {
            if (!set.done) {
              if (set.weight == null) set.weight = entry.targetWeight;
              if (set.repsLeft == null) set.repsLeft = entry.targetReps;
              if (set.repsRight == null) set.repsRight = entry.targetReps;
              set.reps = Math.min(set.repsLeft, set.repsRight); // schwächere Seite zählt
            }
            set.done = !set.done;
            save(); render();
          }
        }, '✓')
      );
      card.appendChild(row);
    } else {
      const row = el('div', { class: 'set-row' },
        el('div', { class: 'set-num' }, '#' + (i + 1)),
        el('input', {
          type: 'number', class: 'set-input',
          placeholder: String(entry.targetWeight),
          value: set.weight != null ? set.weight : '',
          step: ex.increment || 0.5,
          oninput: (ev) => { set.weight = ev.target.value === '' ? null : +ev.target.value; }
        }),
        el('input', {
          type: 'number', class: 'set-input',
          placeholder: String(entry.targetReps),
          value: set.reps != null ? set.reps : '',
          step: '1',
          oninput: (ev) => { set.reps = ev.target.value === '' ? null : +ev.target.value; }
        }),
        el('button', {
          class: 'set-done ' + (set.done ? 'done' : ''),
          onclick: () => {
            if (!set.done) {
              if (set.weight == null) set.weight = entry.targetWeight;
              if (set.reps == null) set.reps = entry.targetReps;
            }
            set.done = !set.done;
            save(); render();
          }
        }, '✓')
      );
      card.appendChild(row);
    }
  });

  // Hinweis-Zeile
  if (ex.unilateral) {
    card.appendChild(el('div', { class: 'set-row unilateral' },
      el('div'),
      el('div', { class: 'set-target' }, ex.unit),
      el('div', { class: 'set-target' }, 'Links'),
      el('div', { class: 'set-target' }, 'Rechts'),
      el('div')
    ));
  } else {
    card.appendChild(el('div', { class: 'set-row' },
      el('div'),
      el('div', { class: 'set-target' }, ex.unit),
      el('div', { class: 'set-target' }, `Wdh. (${ex.repMin}-${ex.repMax})`),
      el('div')
    ));
  }
  return card;
}

function finishWorkout() {
  const session = state.activeSession;
  if (!session) return;
  const completed = session.entries.reduce((s, e) => s + e.sets.filter(x => x.done).length, 0);
  if (completed === 0) {
    if (!confirm('Keine Sätze geloggt. Trotzdem speichern?')) return;
  }
  state.sessions.push({ ...session });
  state.activeSession = null;
  save();
  toast('💪 Workout gespeichert', 'success');
  navigate('home');
}

// === View: Fortschritt ===
function renderProgress(root) {
  root.appendChild(el('h2', { class: 'view-title' }, 'Fortschritt'));
  root.appendChild(el('div', { class: 'view-subtitle' }, 'Verlauf pro Übung'));

  const allExercises = [];
  for (const plan of state.plans) {
    for (const ex of plan.exercises) {
      allExercises.push({ ex, plan });
    }
  }

  if (allExercises.length === 0) {
    root.appendChild(emptyState('📈', 'Noch keine Daten', 'Lege Pläne mit Übungen an und absolviere ein Workout.',
      'Zu den Plänen', () => navigate('plans')));
    return;
  }

  const totalSessions = state.sessions.length;
  const totalVolume = computeTotalVolume();
  root.appendChild(el('div', { class: 'card' },
    el('div', { class: 'flex-between' },
      el('div', {},
        el('div', { class: 'card-meta' }, 'Sessions gesamt'),
        el('div', { style: 'font-size:24px; font-weight:800;' }, String(totalSessions))
      ),
      el('div', { style: 'text-align:right;' },
        el('div', { class: 'card-meta' }, 'Volumen gesamt'),
        el('div', { style: 'font-size:24px; font-weight:800;' }, totalVolume.toLocaleString('de-DE') + ' kg')
      )
    )
  ));

  root.appendChild(el('h3', { class: 'mt-20 mb-12' }, 'Übungen'));

  for (const { ex, plan } of allExercises) {
    const history = getExerciseHistory(ex.id);
    const lastEntry = history[history.length - 1];
    const firstEntry = history[0];

    const card = el('div', {
      class: 'card clickable',
      onclick: () => { state.ui.selectedExerciseId = ex.id; navigate('exerciseHistory'); }
    });
    card.appendChild(el('div', { class: 'card-header' },
      el('h3', { class: 'card-title' }, ex.name),
      el('span', { class: 'card-meta' }, plan.name)
    ));

    if (history.length === 0) {
      card.appendChild(el('div', { class: 'card-body' }, 'Noch keine Daten'));
    } else {
      const delta = lastEntry.maxWeight - firstEntry.maxWeight;
      const deltaStr = delta > 0 ? `+${delta} ${ex.unit}` : delta < 0 ? `${delta} ${ex.unit}` : '±0';
      card.appendChild(el('div', { class: 'flex-between' },
        el('span', {},
          el('span', { class: 'mono bold' }, `${lastEntry.maxWeight} ${ex.unit}`),
          el('span', { class: 'text-dim' }, ` · ${history.length} Sessions`)
        ),
        el('span', { class: delta > 0 ? 'text-success bold' : 'text-dim' }, deltaStr)
      ));
      card.appendChild(renderMiniChart(history.map(h => h.maxWeight)));
    }
    root.appendChild(card);
  }
}

function renderMiniChart(values, opts = {}) {
  const w = 280, h = 80, pad = 6;
  if (values.length === 0) return el('div');
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const stepX = values.length > 1 ? (w - pad * 2) / (values.length - 1) : 0;
  let path = '';
  values.forEach((v, i) => {
    const x = pad + i * stepX;
    const yPos = pad + (1 - (v - min) / range) * (h - pad * 2);
    path += (i === 0 ? 'M' : 'L') + x + ',' + yPos + ' ';
  });
  let points = '';
  values.forEach((v, i) => {
    const x = pad + i * stepX;
    const yPos = pad + (1 - (v - min) / range) * (h - pad * 2);
    points += `<circle cx="${x}" cy="${yPos}" r="2.5" fill="#ff7a1a" />`;
  });
  return el('div', {
    class: 'mt-12',
    html: `<svg class="chart${opts.large ? ' chart-large' : ''}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path d="${path}" fill="none" stroke="#ff7a1a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${points}</svg>`
  });
}

// === View: Übungs-Historie ===
function renderExerciseHistory(root) {
  const exId = state.ui.selectedExerciseId;
  let exercise = null, plan = null;
  for (const p of state.plans) {
    const e = p.exercises.find(x => x.id === exId);
    if (e) { exercise = e; plan = p; break; }
  }
  if (!exercise) { navigate('progress'); return; }
  const history = getExerciseHistory(exId);

  root.appendChild(el('button', {
    class: 'btn btn-ghost btn-sm',
    onclick: () => navigate('progress'),
    style: 'padding-left:0;'
  }, '← Fortschritt'));

  root.appendChild(el('h2', { class: 'view-title mt-12' }, exercise.name));
  root.appendChild(el('div', { class: 'view-subtitle' },
    `${plan.name} · ${exercise.sets} × ${exercise.repMin}-${exercise.repMax} @ ${exercise.weight} ${exercise.unit}`
  ));

  if (exercise.notes) {
    root.appendChild(el('div', { class: 'notes-block mb-12' }, '📝 ' + exercise.notes));
  }

  const sug = suggestNext(exercise);
  root.appendChild(el('div', { class: 'card' },
    el('div', { class: 'card-meta' }, 'Nächstes Ziel'),
    el('div', { style: 'font-size:22px; font-weight:800; margin-top:4px;' },
      `${sug.weight} ${exercise.unit} × ${sug.reps} Wdh.`
    ),
    el('div', { class: 'card-body mt-12' }, sug.reason)
  ));

  if (history.length === 0) {
    root.appendChild(emptyState('📊', 'Keine History', 'Sobald du Sätze loggst, erscheint hier dein Fortschritt.', null, null));
    return;
  }

  // Großes Chart
  root.appendChild(renderMiniChart(history.map(h => h.maxWeight), { large: true }));

  // Verlauf
  root.appendChild(el('h3', { class: 'mt-20 mb-12' }, 'Verlauf'));
  const card = el('div', { class: 'card' });
  const maxWeight = Math.max(...history.map(x => x.maxWeight));
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i];
    const setsStr = h.sets.map(s => {
      if (s.repsLeft != null && s.repsRight != null) {
        return `${s.weight}×${s.repsLeft}/${s.repsRight}`;
      }
      return `${s.weight}×${s.reps}`;
    }).join(' · ');
    const row = el('div', { class: 'history-row' },
      el('div', {},
        el('div', { class: 'history-date' }, fmtDate(h.date)),
        el('div', { class: 'mono', style: 'font-size:12px; margin-top:2px;' }, setsStr)
      ),
      el('div', { class: 'history-perf' },
        `${h.maxWeight} ${exercise.unit}`,
        h.maxWeight === maxWeight
          ? el('span', { class: 'history-pr' }, 'PR')
          : null
      )
    );
    card.appendChild(row);
  }
  root.appendChild(card);
}

// === View: Körpergewicht ===
function renderBodyWeight(root) {
  root.appendChild(el('h2', { class: 'view-title' }, 'Körpergewicht'));
  root.appendChild(el('div', { class: 'view-subtitle' }, 'Verlauf deines Körpergewichts'));

  const sorted = [...state.bodyWeights].sort((a, b) => a.date.localeCompare(b.date));

  if (sorted.length > 0) {
    const last = sorted[sorted.length - 1];
    const first = sorted[0];
    const delta = last.kg - first.kg;
    const deltaStr = delta > 0 ? `+${delta.toFixed(1)} kg` : delta < 0 ? `${delta.toFixed(1)} kg` : '±0';
    root.appendChild(el('div', { class: 'card' },
      el('div', { class: 'flex-between mb-12' },
        el('div', {},
          el('div', { class: 'card-meta' }, 'Aktuell'),
          el('div', { style: 'font-size:32px; font-weight:800;' }, last.kg.toFixed(1) + ' kg')
        ),
        el('div', { style: 'text-align:right;' },
          el('div', { class: 'card-meta' }, `Seit ${fmtDate(first.date)}`),
          el('div', { class: delta > 0 ? 'text-success bold' : delta < 0 ? 'text-warn bold' : 'text-dim',
                      style: 'font-size:18px;' }, deltaStr)
        )
      ),
      sorted.length > 1 ? renderMiniChart(sorted.map(s => s.kg), { large: true }) : null
    ));
  } else {
    root.appendChild(emptyState('⚖️', 'Noch keine Einträge', 'Trage dein Körpergewicht ein, um den Verlauf zu sehen.', null, null));
  }

  root.appendChild(el('button', {
    class: 'btn btn-primary btn-block mb-12',
    onclick: () => openBodyWeightForm()
  }, '+ Eintrag hinzufügen'));

  if (sorted.length > 0) {
    root.appendChild(el('h3', { class: 'mt-20 mb-12' }, 'Einträge'));
    const card = el('div', { class: 'card' });
    for (let i = sorted.length - 1; i >= 0; i--) {
      const w = sorted[i];
      const row = el('div', { class: 'history-row' },
        el('div', {},
          el('div', { class: 'history-date' }, fmtDate(w.date)),
          w.note ? el('div', { class: 'mono', style: 'font-size:12px; margin-top:2px;' }, w.note) : null
        ),
        el('div', { style: 'display: flex; align-items: center; gap: 8px;' },
          el('div', { class: 'history-perf' }, w.kg.toFixed(1) + ' kg'),
          el('button', {
            class: 'btn btn-sm btn-ghost',
            style: 'color:var(--danger);',
            onclick: () => {
              if (confirm('Eintrag löschen?')) {
                state.bodyWeights = state.bodyWeights.filter(x => x !== w);
                save(); render();
              }
            }
          }, '✕')
        )
      );
      card.appendChild(row);
    }
    root.appendChild(card);
  }
}

function openBodyWeightForm() {
  const last = state.bodyWeights.length > 0
    ? state.bodyWeights[state.bodyWeights.length - 1].kg
    : 75;
  showModal('Körpergewicht eintragen', body => {
    body.appendChild(el('div', { class: 'form-row' },
      el('div', { class: 'form-group' },
        el('label', {}, 'Datum'),
        el('input', { id: 'bw-date', type: 'date', value: todayISO() })
      ),
      el('div', { class: 'form-group' },
        el('label', {}, 'Gewicht (kg)'),
        el('input', { id: 'bw-kg', type: 'number', step: '0.1', value: last })
      )
    ));
    body.appendChild(el('div', { class: 'form-group' },
      el('label', {}, 'Notiz (optional)'),
      el('input', { id: 'bw-note', type: 'text', placeholder: 'z. B. nüchtern morgens' })
    ));
    body.appendChild(el('div', { class: 'mt-20', style: 'display:flex; gap:8px;' },
      el('button', { class: 'btn btn-block', onclick: closeModal }, 'Abbrechen'),
      el('button', {
        class: 'btn btn-primary btn-block',
        onclick: () => {
          const date = document.getElementById('bw-date').value;
          const kg = +document.getElementById('bw-kg').value;
          const note = document.getElementById('bw-note').value.trim();
          if (!date || !kg) { toast('Datum + Gewicht nötig', 'error'); return; }
          // Falls Datum existiert: ersetzen
          state.bodyWeights = state.bodyWeights.filter(x => x.date !== date);
          state.bodyWeights.push({ date, kg, note });
          save(); closeModal(); render();
          toast('Gespeichert', 'success');
        }
      }, 'Speichern')
    ));
  });
}

// === Modal ===
function showModal(title, builder) {
  const root = document.getElementById('modal-root');
  clear(root);
  const modal = el('div', { class: 'modal' },
    el('div', { class: 'modal-header' },
      el('h2', { class: 'modal-title' }, title),
      el('button', { class: 'modal-close', onclick: closeModal }, '✕')
    )
  );
  const body = el('div', {});
  modal.appendChild(body);
  builder(body);
  const backdrop = el('div', {
    class: 'modal-backdrop',
    onclick: (ev) => { if (ev.target === backdrop) closeModal(); }
  }, modal);
  root.appendChild(backdrop);
}

function closeModal() {
  const root = document.getElementById('modal-root');
  clear(root);
}

// === Import / Export ===
function exportData() {
  const blob = new Blob([JSON.stringify({
    plans: state.plans,
    sessions: state.sessions,
    bodyWeights: state.bodyWeights
  }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `goaltracker-${todayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast('Exportiert', 'success');
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      if (!data.plans || !Array.isArray(data.plans)) throw new Error('Invalid');
      if (!confirm('Aktuelle Daten überschreiben?')) return;
      state.plans = data.plans;
      state.sessions = data.sessions || [];
      state.bodyWeights = data.bodyWeights || [];
      save(); render();
      toast('Importiert', 'success');
    } catch (err) {
      toast('Import fehlgeschlagen', 'error');
    }
  };
  reader.readAsText(file);
}

// === Seed-Daten ===
function seedIfEmpty() {
  if (state.plans.length > 0) return;
  // Beispiele aus Katalog
  const findCat = name => EXERCISES.find(e => e.name === name);
  function fromCatalog(catName, opts) {
    const c = findCat(catName);
    return {
      id: uid(),
      name: c.name,
      sets: opts.sets, repMin: opts.repMin, repMax: opts.repMax,
      weight: opts.weight, increment: opts.inc || 2.5, unit: 'kg',
      notes: '',
      unilateral: !!c.unilateral,
      muscle: c.muscle, secondary: c.secondary,
      equipment: c.equipment, catalogId: c.id
    };
  }
  state.plans = [
    {
      id: uid(), name: 'Push Day', days: [1, 4],
      exercises: [
        fromCatalog('Bankdrücken (Langhantel)', { sets: 3, repMin: 6, repMax: 10, weight: 60 }),
        fromCatalog('Shoulder Press (Gym80)',   { sets: 3, repMin: 8, repMax: 12, weight: 30 }),
        fromCatalog('Pec Fly (Gym80)',          { sets: 3, repMin: 10, repMax: 15, weight: 30 }),
        fromCatalog('Trizeps Pushdown (Seil)',  { sets: 3, repMin: 10, repMax: 15, weight: 25 })
      ]
    },
    {
      id: uid(), name: 'Pull Day', days: [2, 5],
      exercises: [
        fromCatalog('Klimmzüge (Obergriff)',         { sets: 3, repMin: 5, repMax: 10, weight: 0 }),
        fromCatalog('Seated Row (Gym80)',            { sets: 3, repMin: 8, repMax: 12, weight: 50 }),
        fromCatalog('Lat Pulldown breit (Gym80)',    { sets: 3, repMin: 8, repMax: 12, weight: 40 }),
        fromCatalog('Bicep Curl (Gym80)',            { sets: 3, repMin: 10, repMax: 12, weight: 20 })
      ]
    },
    {
      id: uid(), name: 'Beine', days: [3, 6],
      exercises: [
        fromCatalog('Kniebeugen (Langhantel)',       { sets: 4, repMin: 6, repMax: 10, weight: 80 }),
        fromCatalog('Leg Press 45° (Gym80)',         { sets: 3, repMin: 8, repMax: 12, weight: 100 }),
        fromCatalog('Leg Curl liegend (Gym80)',      { sets: 3, repMin: 10, repMax: 15, weight: 30 }),
        fromCatalog('Wadenheben sitzend (Gym80)',    { sets: 4, repMin: 10, repMax: 15, weight: 40 })
      ]
    }
  ];
  save();
}

// === View: Hall of Fame ===
function renderHallOfFame(root) {
  root.appendChild(el('h2', { class: 'view-title' }, 'Hall of Fame 🏆'));
  root.appendChild(el('div', { class: 'view-subtitle' }, 'Wer ist der stärkste Gymbro?'));

  if (!cloud.enabled) {
    root.appendChild(el('div', { class: 'card' },
      el('div', { class: 'card-body' }, '☁️ Cloud nicht konfiguriert. Bitte firebase-config.js befüllen.')
    ));
    return;
  }
  if (!cloud.user) {
    root.appendChild(emptyState('🏆', 'Login erforderlich',
      'Melde dich mit Google an, um die Hall of Fame zu sehen.',
      'Mit Google anmelden', googleSignIn));
    return;
  }

  // Tabs: Stärkster vs. Größter Fortschritt (90 Tage)
  let mode = state.ui.hofMode || 'strongest';
  const tabs = el('div', { class: 'hof-tabs' });
  function tabBtn(id, label) {
    return el('button', {
      class: 'hof-tab ' + (mode === id ? 'active' : ''),
      onclick: () => { state.ui.hofMode = id; navigate('hof'); }
    }, label);
  }
  tabs.appendChild(tabBtn('strongest', '💪 Stärkster'));
  tabs.appendChild(tabBtn('progress', '🚀 90-Tage-Progress'));
  root.appendChild(tabs);

  const loadingEl = el('div', { class: 'card-body', style: 'text-align: center; padding: 30px;' }, 'Lade…');
  root.appendChild(loadingEl);

  buildHallOfFame().then(categories => {
    loadingEl.remove();
    if (categories.length === 0) {
      root.appendChild(emptyState('🏆', 'Noch keine Daten',
        'Logge ein paar Workouts und füge Gymbros hinzu, um die Hall of Fame zu füllen.',
        'Gymbros verwalten', () => navigate('friends')));
      return;
    }

    for (const cat of categories) {
      const sortFn = mode === 'strongest'
        ? (a, b) => b.maxWeight - a.maxWeight
        : (a, b) => b.progress90d - a.progress90d;
      const ranked = [...cat.entries].sort(sortFn);
      // Filtern: nur Einträge mit relevantem Wert
      const filtered = mode === 'strongest'
        ? ranked.filter(e => e.maxWeight > 0)
        : ranked.filter(e => e.progress90d !== 0);
      if (filtered.length === 0) continue;

      const card = el('div', { class: 'hof-card' });
      card.appendChild(el('div', { class: 'flex-between mb-12' },
        el('strong', { style: 'font-size: 16px;' }, cat.name),
        el('span', { class: 'tag' }, muscleLabel(cat.muscle))
      ));

      filtered.forEach((entry, i) => {
        const rank = i + 1;
        const rankClass = rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : '';
        const value = mode === 'strongest'
          ? `${entry.maxWeight} kg`
          : (entry.progress90d > 0 ? `+${entry.progress90d}` : entry.progress90d) + ' kg';
        const name = entry.profile?.username || entry.profile?.displayName || 'Anonym';
        card.appendChild(el('div', { class: 'hof-entry ' + (entry.isMe ? 'me' : '') },
          el('span', { class: 'hof-rank ' + rankClass },
            rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`),
          el('span', { class: 'hof-entry-name' }, name + (entry.isMe ? ' (du)' : '')),
          el('span', { class: 'hof-entry-value' }, value)
        ));
      });
      root.appendChild(card);
    }
  }).catch(err => {
    loadingEl.remove();
    root.appendChild(el('div', { class: 'card' },
      el('div', { class: 'card-body', style: 'color: var(--danger);' }, 'Fehler: ' + err.message)
    ));
  });
}

// === View: Freunde ===
function renderFriends(root) {
  root.appendChild(el('button', {
    class: 'btn btn-ghost btn-sm',
    onclick: () => navigate('home'),
    style: 'padding-left: 0;'
  }, '← Zurück'));

  root.appendChild(el('h2', { class: 'view-title mt-12' }, 'Gymbros'));
  root.appendChild(el('div', { class: 'view-subtitle' }, 'Deine Trainings-Crew'));

  if (!cloud.user) {
    root.appendChild(emptyState('🤝', 'Login erforderlich',
      'Melde dich mit Google an, um Gymbros hinzuzufügen.',
      'Mit Google anmelden', googleSignIn));
    return;
  }
  if (!cloud.profile?.username) {
    root.appendChild(el('div', { class: 'card' },
      el('div', { class: 'card-body' }, 'Du brauchst einen Nutzernamen, damit andere dich finden können.'),
      el('button', {
        class: 'btn btn-primary btn-block mt-12',
        onclick: openUsernameForm
      }, 'Nutzernamen vergeben')
    ));
    return;
  }

  // Aktionen
  root.appendChild(el('div', { style: 'display: flex; gap: 8px; margin-bottom: 16px;' },
    el('button', {
      class: 'btn btn-primary btn-block',
      onclick: openAddFriendForm
    }, '+ Per Nutzername'),
    el('button', {
      class: 'btn btn-block',
      onclick: shareFriendLink
    }, '🔗 Link teilen')
  ));

  // Pending (eingehend)
  const pending = cloud.friendships.filter(f => f.status === 'pending' && f.createdBy !== cloud.user.uid);
  if (pending.length > 0) {
    root.appendChild(el('h3', { class: 'mb-12' }, 'Anfragen'));
    const card = el('div', { class: 'card' });
    pending.forEach(f => {
      const otherUid = f.users.find(u => u !== cloud.user.uid);
      const row = el('div', { class: 'friend-row' },
        el('div', { class: 'profile-avatar' }, '👤'),
        el('div', { style: 'flex: 1;', id: `pending-${otherUid}` },
          el('div', { class: 'profile-name' }, 'Lade…')
        ),
        el('button', {
          class: 'btn btn-sm btn-primary',
          onclick: async () => {
            await acceptFriendRequest(f.id);
            toast('Angenommen', 'success');
          }
        }, '✓'),
        el('button', {
          class: 'btn btn-sm btn-ghost',
          style: 'color: var(--danger);',
          onclick: async () => {
            await declineFriendRequest(f.id);
            toast('Abgelehnt');
          }
        }, '✕')
      );
      card.appendChild(row);
      // Async Profil laden
      getFriendProfile(otherUid).then(p => {
        const slot = document.getElementById(`pending-${otherUid}`);
        if (slot && p) {
          clear(slot);
          slot.appendChild(el('div', { class: 'profile-name' }, p.displayName || 'Anonym'));
          slot.appendChild(el('div', { class: 'profile-username' }, '@' + (p.username || '?')));
        }
      });
    });
    root.appendChild(card);
  }

  // Gymbros (akzeptiert)
  const accepted = cloud.friendships.filter(f => f.status === 'accepted');
  // Outgoing pending
  const outgoing = cloud.friendships.filter(f => f.status === 'pending' && f.createdBy === cloud.user.uid);

  root.appendChild(el('h3', { class: 'mt-20 mb-12' }, `Gymbros (${accepted.length})`));
  if (accepted.length === 0 && outgoing.length === 0) {
    root.appendChild(el('div', { class: 'empty' },
      el('div', { class: 'empty-icon' }, '🤝'),
      el('div', { class: 'empty-text' }, 'Noch keine Gymbros — füge welche hinzu, um die Hall of Fame zu starten.')
    ));
  } else {
    const card = el('div', { class: 'card' });
    [...accepted, ...outgoing].forEach(f => {
      const otherUid = f.users.find(u => u !== cloud.user.uid);
      const isPending = f.status === 'pending';
      const slotId = 'friend-' + otherUid;
      const row = el('div', { class: 'friend-row' },
        el('div', { class: 'profile-avatar' }, '👤'),
        el('div', { style: 'flex: 1;', id: slotId },
          el('div', { class: 'profile-name' }, 'Lade…')
        ),
        isPending ? el('span', { class: 'tag warn' }, 'wartend') : null,
        el('button', {
          class: 'btn btn-sm btn-ghost',
          style: 'color: var(--danger);',
          onclick: async () => {
            if (confirm(isPending ? 'Anfrage zurückziehen?' : 'Gymbro entfernen?')) {
              await removeFriend(f.id);
              toast('Entfernt');
            }
          }
        }, '✕')
      );
      card.appendChild(row);
      getFriendProfile(otherUid).then(p => {
        const slot = document.getElementById(slotId);
        if (slot && p) {
          clear(slot);
          slot.appendChild(el('div', { class: 'profile-name' }, p.displayName || 'Anonym'));
          slot.appendChild(el('div', { class: 'profile-username' }, '@' + (p.username || '?')));
        }
      });
    });
    root.appendChild(card);
  }
}

function openAddFriendForm() {
  showModal('Gymbro hinzufügen', body => {
    body.appendChild(el('div', { class: 'form-group' },
      el('label', {}, 'Nutzername'),
      el('input', { id: 'add-friend-name', type: 'text', placeholder: 'z. B. soren99', autocomplete: 'off' })
    ));
    body.appendChild(el('div', { class: 'card-body mt-12' },
      'Sucht nach dem Nutzernamen und sendet eine Anfrage. Der andere muss bestätigen.'
    ));
    body.appendChild(el('div', { class: 'mt-20', style: 'display:flex; gap:8px;' },
      el('button', { class: 'btn btn-block', onclick: closeModal }, 'Abbrechen'),
      el('button', {
        class: 'btn btn-primary btn-block',
        onclick: async () => {
          const name = document.getElementById('add-friend-name').value.trim();
          if (!name) { toast('Name fehlt', 'error'); return; }
          try {
            await sendFriendRequestByUsername(name);
            closeModal();
            toast('Anfrage gesendet', 'success');
          } catch (e) {
            toast(e.message, 'error');
          }
        }
      }, 'Anfrage senden')
    ));
  });
}

async function shareFriendLink() {
  const link = generateFriendLink();
  if (!link) { toast('Login erforderlich', 'error'); return; }
  try {
    if (navigator.share) {
      await navigator.share({
        title: 'Goaltracker Gymbro',
        text: 'Werde mein Gymbro auf Goaltracker!',
        url: link
      });
    } else {
      await navigator.clipboard.writeText(link);
      toast('Link kopiert', 'success');
    }
  } catch (e) {
    toast('Konnte nicht teilen', 'error');
  }
}

function openUsernameForm() {
  showModal('Nutzernamen vergeben', body => {
    body.appendChild(el('div', { class: 'form-group' },
      el('label', {}, 'Nutzername (3-20 Zeichen, a-z, 0-9, _)'),
      el('input', {
        id: 'uname-input',
        type: 'text',
        value: cloud.profile?.username || '',
        placeholder: 'z. B. soren99',
        autocomplete: 'off'
      })
    ));
    body.appendChild(el('div', { class: 'card-body mt-12' },
      'Andere können dich darüber als Gymbro hinzufügen.'
    ));
    body.appendChild(el('div', { class: 'mt-20', style: 'display:flex; gap:8px;' },
      el('button', { class: 'btn btn-block', onclick: closeModal }, 'Abbrechen'),
      el('button', {
        class: 'btn btn-primary btn-block',
        onclick: async () => {
          const name = document.getElementById('uname-input').value.trim();
          try {
            await setUsername(name);
            closeModal();
            toast('Nutzername gesetzt', 'success');
          } catch (e) {
            toast(e.message, 'error');
          }
        }
      }, 'Speichern')
    ));
  });
}

function openProfileSheet() {
  showModal('Profil', body => {
    if (!cloud.enabled) {
      body.appendChild(el('div', { class: 'card-body' },
        '☁️ Cloud-Sync nicht konfiguriert. Bitte firebase-config.js befüllen.'
      ));
      return;
    }

    if (!cloud.user) {
      body.appendChild(el('div', { class: 'card-body' },
        'Melde dich an, um deine Daten zu syncen, Gymbros hinzuzufügen und an der Hall of Fame teilzunehmen.'
      ));
      body.appendChild(el('button', {
        class: 'btn btn-primary btn-block mt-20',
        onclick: () => { closeModal(); googleSignIn(); }
      }, '🔐 Mit Google anmelden'));
      return;
    }

    // Eingeloggt
    const profileCard = el('div', { class: 'profile-card' },
      el('div', { class: 'profile-avatar' },
        cloud.user.photoURL
          ? el('img', { src: cloud.user.photoURL, alt: '' })
          : '👤'
      ),
      el('div', { style: 'flex: 1;' },
        el('div', { class: 'profile-name' }, cloud.user.displayName || 'Anonym'),
        el('div', { class: 'profile-username' },
          cloud.profile?.username ? '@' + cloud.profile.username : 'Kein Nutzername')
      )
    );
    body.appendChild(profileCard);

    body.appendChild(el('button', {
      class: 'btn btn-block mb-12',
      onclick: () => { closeModal(); openUsernameForm(); }
    }, cloud.profile?.username ? '✎ Nutzername ändern' : '+ Nutzername vergeben'));

    body.appendChild(el('button', {
      class: 'btn btn-block mb-12',
      onclick: () => { closeModal(); navigate('friends'); }
    }, '🤝 Gymbros verwalten'));

    body.appendChild(el('div', { class: 'sync-status online mt-20' },
      '☁ Cloud-Sync aktiv'));

    body.appendChild(el('button', {
      class: 'btn btn-danger btn-block mt-20',
      onclick: async () => { closeModal(); await googleSignOut(); }
    }, 'Abmelden'));
  });
}

// === Auth-Callbacks (von cloud.js aufgerufen) ===
function onAuthChange() {
  // Re-render aktuelle View damit Login-Status sichtbar wird
  if (state.currentView === 'hof' || state.currentView === 'friends' || state.currentView === 'home') {
    render();
  }
}
function onProfileChange() {
  if (state.currentView === 'friends' || state.currentView === 'home') render();
}
function onFriendsChange() {
  if (state.currentView === 'friends' || state.currentView === 'hof') render();
}

// === Init ===
function init() {
  load();
  seedIfEmpty();

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => navigate(btn.dataset.view));
  });

  document.getElementById('exportBtn').addEventListener('click', exportData);
  document.getElementById('importBtn').addEventListener('click', () => {
    document.getElementById('importFile').click();
  });
  document.getElementById('importFile').addEventListener('change', e => {
    if (e.target.files[0]) importData(e.target.files[0]);
    e.target.value = '';
  });

  document.getElementById('profileBtn').addEventListener('click', openProfileSheet);

  // Cloud starten (falls Firebase konfiguriert)
  if (typeof cloudStart === 'function') cloudStart();

  render();
}

document.addEventListener('DOMContentLoaded', init);
