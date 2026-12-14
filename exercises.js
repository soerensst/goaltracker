/* === Goaltracker — Übungs-Datenbank === */
/* Quellen: Standard-Hypertrophie-Repertoire + Gym80 Sygnum/Pure Kraft Maschinen-Linie */
/* Kategorisiert nach primärer und sekundärer Muskulatur. */

const MUSCLE_GROUPS = {
  // Oberkörper
  chest:     { name: 'Brust',          de: 'Brust',          side: 'front', color: '#ef4444' },
  shoulders: { name: 'Schultern',      de: 'Schultern',      side: 'front', color: '#f59e0b' },
  rear_delt: { name: 'Hintere Schulter', de: 'Hintere Schulter', side: 'back', color: '#f97316' },
  biceps:    { name: 'Bizeps',         de: 'Bizeps',         side: 'front', color: '#3b82f6' },
  triceps:   { name: 'Trizeps',        de: 'Trizeps',        side: 'back',  color: '#06b6d4' },
  forearms:  { name: 'Unterarme',      de: 'Unterarme',      side: 'front', color: '#0ea5e9' },
  // Rücken
  lats:      { name: 'Latissimus',     de: 'Latissimus',     side: 'back',  color: '#8b5cf6' },
  upper_back:{ name: 'Oberer Rücken',  de: 'Oberer Rücken',  side: 'back',  color: '#a855f7' },
  lower_back:{ name: 'Unterer Rücken', de: 'Unterer Rücken', side: 'back',  color: '#7c3aed' },
  traps:     { name: 'Trapezius',      de: 'Trapezius',      side: 'back',  color: '#9333ea' },
  // Core
  abs:       { name: 'Bauch',          de: 'Bauch',          side: 'front', color: '#14b8a6' },
  obliques:  { name: 'Seitlicher Bauch', de: 'Seitlicher Bauch', side: 'front', color: '#10b981' },
  // Beine
  quads:     { name: 'Oberschenkel-Vorderseite', de: 'Quadrizeps', side: 'front', color: '#22c55e' },
  hamstrings:{ name: 'Beinbeuger',     de: 'Beinbeuger',     side: 'back',  color: '#84cc16' },
  glutes:    { name: 'Gesäß',          de: 'Gesäß',          side: 'back',  color: '#eab308' },
  calves:    { name: 'Waden',          de: 'Waden',          side: 'back',  color: '#facc15' },
  adductors: { name: 'Adduktoren',     de: 'Adduktoren',     side: 'front', color: '#65a30d' },
  abductors: { name: 'Abduktoren',     de: 'Abduktoren',     side: 'back',  color: '#a3e635' }
};

// Erholungszeit empfohlen (Stunden) — für Recovery-Warning
const RECOVERY_HOURS = {
  chest: 48, shoulders: 48, rear_delt: 36, biceps: 36, triceps: 36, forearms: 24,
  lats: 48, upper_back: 48, lower_back: 72, traps: 36,
  abs: 24, obliques: 24,
  quads: 48, hamstrings: 48, glutes: 48, calves: 24, adductors: 36, abductors: 36
};

// Equipment-Tags
const EQ = {
  GYM80: 'gym80',          // Gym80 Maschine
  MACHINE: 'machine',       // Andere Maschine
  CABLE: 'cable',           // Kabelzug
  BARBELL: 'barbell',       // Langhantel
  DUMBBELL: 'dumbbell',     // Kurzhantel
  BODYWEIGHT: 'bw',         // Körpergewicht
  KETTLEBELL: 'kb',         // Kettlebell
  SMITH: 'smith',           // Smith-Maschine
  OTHER: 'other'
};

// Helper für Datendefinition
function ex(name, primary, secondary, equipment, opts = {}) {
  const id = name.toLowerCase()
    .replace(/[äöüß]/g, c => ({ä:'ae',ö:'oe',ü:'ue',ß:'ss'})[c])
    .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return {
    id,
    name,
    muscle: primary,
    secondary: secondary || [],
    equipment,
    unilateral: !!opts.unilateral,
    notes: opts.notes || ''
  };
}

const EXERCISES = [
  // === BRUST (Pectoralis) ===
  ex('Bankdrücken (Langhantel)',         'chest', ['triceps','shoulders'], EQ.BARBELL),
  ex('Schrägbankdrücken (Langhantel)',   'chest', ['triceps','shoulders'], EQ.BARBELL),
  ex('Negativbankdrücken (Langhantel)',  'chest', ['triceps'], EQ.BARBELL),
  ex('Bankdrücken (Kurzhantel)',         'chest', ['triceps','shoulders'], EQ.DUMBBELL),
  ex('Schrägbankdrücken (Kurzhantel)',   'chest', ['triceps','shoulders'], EQ.DUMBBELL),
  ex('Negativbankdrücken (Kurzhantel)',  'chest', ['triceps'], EQ.DUMBBELL),
  ex('Bankdrücken (Smith)',              'chest', ['triceps','shoulders'], EQ.SMITH),
  ex('Schrägbankdrücken (Smith)',        'chest', ['triceps','shoulders'], EQ.SMITH),
  ex('Chest Press (Gym80)',              'chest', ['triceps','shoulders'], EQ.GYM80),
  ex('Chest Press Sygnum (Gym80)',       'chest', ['triceps','shoulders'], EQ.GYM80),
  ex('Incline Chest Press (Gym80)',      'chest', ['triceps','shoulders'], EQ.GYM80),
  ex('Decline Chest Press (Gym80)',      'chest', ['triceps'], EQ.GYM80),
  ex('Pec Deck / Butterfly (Gym80)',     'chest', [], EQ.GYM80),
  ex('Pec Fly (Gym80)',                  'chest', [], EQ.GYM80),
  ex('Pec Fly Reverse (Gym80)',          'rear_delt', ['upper_back'], EQ.GYM80),
  ex('Vertical Cable Cross (Gym80)',     'chest', [], EQ.GYM80),
  ex('Cable Crossover (oben)',           'chest', [], EQ.CABLE),
  ex('Cable Crossover (mitte)',          'chest', [], EQ.CABLE),
  ex('Cable Crossover (unten)',          'chest', [], EQ.CABLE),
  ex('Kurzhantel Fly (flach)',           'chest', [], EQ.DUMBBELL),
  ex('Kurzhantel Fly (Schrägbank)',      'chest', [], EQ.DUMBBELL),
  ex('Pullover (Kurzhantel)',            'chest', ['lats'], EQ.DUMBBELL),
  ex('Pullover (Gym80)',                 'lats',  ['chest'], EQ.GYM80),
  ex('Liegestütze',                      'chest', ['triceps','shoulders'], EQ.BODYWEIGHT),
  ex('Liegestütze (eng)',                'triceps',['chest'], EQ.BODYWEIGHT),
  ex('Liegestütze (Schräg, Füße erhöht)','chest',['triceps','shoulders'], EQ.BODYWEIGHT),
  ex('Dips (Brust-Variante, vorgeneigt)','chest', ['triceps'], EQ.BODYWEIGHT),
  ex('Svend Press',                       'chest', [], EQ.DUMBBELL),

  // === RÜCKEN: LATISSIMUS ===
  ex('Klimmzüge (im Untergriff)',        'biceps', ['lats'], EQ.BODYWEIGHT),
  ex('Klimmzüge (Obergriff)',            'lats',   ['biceps','upper_back'], EQ.BODYWEIGHT),
  ex('Klimmzüge (neutraler Griff)',      'lats',   ['biceps'], EQ.BODYWEIGHT),
  ex('Klimmzüge (breit, Obergriff)',     'lats',   ['upper_back'], EQ.BODYWEIGHT),
  ex('Lat Pulldown breit (Gym80)',       'lats',   ['biceps'], EQ.GYM80),
  ex('Lat Pulldown eng (Gym80)',         'lats',   ['biceps'], EQ.GYM80),
  ex('Lat Pulldown neutral (Gym80)',     'lats',   ['biceps'], EQ.GYM80),
  ex('Lat Pulldown Untergriff',          'biceps', ['lats'], EQ.CABLE),
  ex('Lat Pulldown einarmig',            'lats',   ['biceps'], EQ.CABLE, { unilateral: true }),
  ex('Pullover am Kabel',                'lats',   ['chest'], EQ.CABLE),
  ex('Straight-Arm Pulldown',            'lats',   [], EQ.CABLE),
  ex('Assisted Pull-up (Gym80)',         'lats',   ['biceps'], EQ.GYM80),

  // === RÜCKEN: OBERER RÜCKEN / RUDERN ===
  ex('Seated Row (Gym80)',               'upper_back', ['lats','biceps'], EQ.GYM80),
  ex('Seated Row eng (Gym80)',           'upper_back', ['biceps','lats'], EQ.GYM80),
  ex('Seated Row breit (Gym80)',         'upper_back', ['lats','rear_delt'], EQ.GYM80),
  ex('Low Row (Gym80)',                  'lats',       ['upper_back'], EQ.GYM80),
  ex('High Row (Gym80)',                 'upper_back', ['lats'], EQ.GYM80),
  ex('T-Bar Row',                        'upper_back', ['lats','biceps'], EQ.OTHER),
  ex('Vorgebeugtes Rudern (Langhantel)', 'upper_back', ['lats','biceps'], EQ.BARBELL),
  ex('Pendlay Row',                      'upper_back', ['lats'], EQ.BARBELL),
  ex('Yates Row',                        'upper_back', ['biceps'], EQ.BARBELL),
  ex('Vorgebeugtes Rudern (Kurzhantel)', 'upper_back', ['lats','biceps'], EQ.DUMBBELL),
  ex('Einarmiges Rudern (Kurzhantel)',   'lats',       ['upper_back','biceps'], EQ.DUMBBELL, { unilateral: true }),
  ex('Kabelrudern sitzend',              'upper_back', ['lats','biceps'], EQ.CABLE),
  ex('Kabelrudern einarmig',             'lats',       ['biceps'], EQ.CABLE, { unilateral: true }),
  ex('Inverted Row',                     'upper_back', ['lats','biceps'], EQ.BODYWEIGHT),
  ex('Meadows Row',                      'lats',       ['upper_back'], EQ.BARBELL, { unilateral: true }),

  // === HINTERE SCHULTER & TRAPEZ ===
  ex('Reverse Pec Deck (Gym80)',         'rear_delt', ['upper_back'], EQ.GYM80),
  ex('Face Pull am Kabel',               'rear_delt', ['traps'], EQ.CABLE),
  ex('Reverse Fly (Kurzhantel)',         'rear_delt', ['upper_back'], EQ.DUMBBELL),
  ex('Bent-Over Reverse Fly',            'rear_delt', ['upper_back'], EQ.DUMBBELL),
  ex('Cable Reverse Fly',                'rear_delt', [], EQ.CABLE),
  ex('Shrugs (Langhantel)',              'traps', [], EQ.BARBELL),
  ex('Shrugs (Kurzhantel)',              'traps', [], EQ.DUMBBELL),
  ex('Shrugs (Smith)',                   'traps', [], EQ.SMITH),
  ex('Shrugs am Kabel',                  'traps', [], EQ.CABLE),
  ex('Shrugs (Gym80)',                   'traps', [], EQ.GYM80),
  ex('Upright Row (Langhantel)',         'traps', ['shoulders'], EQ.BARBELL),
  ex('Upright Row am Kabel',             'traps', ['shoulders'], EQ.CABLE),
  ex('Y-Raise',                          'rear_delt', ['traps'], EQ.DUMBBELL),

  // === SCHULTERN ===
  ex('Schulterdrücken (Langhantel, sitzend)', 'shoulders', ['triceps'], EQ.BARBELL),
  ex('Schulterdrücken (Langhantel, stehend)', 'shoulders', ['triceps','abs'], EQ.BARBELL),
  ex('Schulterdrücken (Kurzhantel, sitzend)', 'shoulders', ['triceps'], EQ.DUMBBELL),
  ex('Schulterdrücken (Kurzhantel, stehend)', 'shoulders', ['triceps','abs'], EQ.DUMBBELL),
  ex('Arnold Press',                          'shoulders', ['triceps'], EQ.DUMBBELL),
  ex('Schulterdrücken (Smith)',               'shoulders', ['triceps'], EQ.SMITH),
  ex('Shoulder Press (Gym80)',                'shoulders', ['triceps'], EQ.GYM80),
  ex('Shoulder Press Sygnum (Gym80)',         'shoulders', ['triceps'], EQ.GYM80),
  ex('Push Press',                            'shoulders', ['triceps','quads'], EQ.BARBELL),
  ex('Seitheben (Kurzhantel)',                'shoulders', [], EQ.DUMBBELL),
  ex('Seitheben (Kabel)',                     'shoulders', [], EQ.CABLE, { unilateral: true }),
  ex('Seitheben (Maschine)',                  'shoulders', [], EQ.MACHINE),
  ex('Lateral Raise (Gym80)',                 'shoulders', [], EQ.GYM80),
  ex('Frontheben (Kurzhantel)',               'shoulders', ['chest'], EQ.DUMBBELL),
  ex('Frontheben (Langhantel)',               'shoulders', ['chest'], EQ.BARBELL),
  ex('Frontheben (Kabel)',                    'shoulders', [], EQ.CABLE),
  ex('Frontheben (Hantelscheibe)',            'shoulders', [], EQ.OTHER),
  ex('Cuban Press',                           'shoulders', ['rear_delt'], EQ.DUMBBELL),
  ex('Landmine Press',                        'shoulders', ['triceps'], EQ.BARBELL, { unilateral: true }),
  ex('Pike Push-up',                          'shoulders', ['triceps'], EQ.BODYWEIGHT),

  // === BIZEPS ===
  ex('Langhantelcurls',                  'biceps', ['forearms'], EQ.BARBELL),
  ex('Langhantelcurls (eng)',            'biceps', [], EQ.BARBELL),
  ex('Langhantelcurls (breit)',          'biceps', [], EQ.BARBELL),
  ex('SZ-Curls',                         'biceps', ['forearms'], EQ.BARBELL),
  ex('Kurzhantelcurls (sitzend)',        'biceps', [], EQ.DUMBBELL),
  ex('Kurzhantelcurls (stehend)',        'biceps', [], EQ.DUMBBELL),
  ex('Wechselcurls (Kurzhantel)',        'biceps', [], EQ.DUMBBELL, { unilateral: true }),
  ex('Hammer Curls',                     'biceps', ['forearms'], EQ.DUMBBELL),
  ex('Konzentrationscurls',              'biceps', [], EQ.DUMBBELL, { unilateral: true }),
  ex('Schrägbank-Curls',                 'biceps', [], EQ.DUMBBELL),
  ex('Spider Curls',                     'biceps', [], EQ.DUMBBELL),
  ex('Scott-Curls (Langhantel)',         'biceps', [], EQ.BARBELL),
  ex('Scott-Curls (Kurzhantel)',         'biceps', [], EQ.DUMBBELL, { unilateral: true }),
  ex('Preacher Curl (Gym80)',            'biceps', [], EQ.GYM80),
  ex('Bicep Curl (Gym80)',               'biceps', [], EQ.GYM80),
  ex('Kabelcurls',                       'biceps', [], EQ.CABLE),
  ex('Kabelcurls einarmig',              'biceps', [], EQ.CABLE, { unilateral: true }),
  ex('Cross-Body Hammer Curls',          'biceps', ['forearms'], EQ.DUMBBELL),
  ex('Drag Curls',                       'biceps', [], EQ.BARBELL),
  ex('Zottmann Curls',                   'biceps', ['forearms'], EQ.DUMBBELL),

  // === TRIZEPS ===
  ex('Engbankdrücken',                   'triceps', ['chest'], EQ.BARBELL),
  ex('Engbankdrücken (Smith)',           'triceps', ['chest'], EQ.SMITH),
  ex('Dips (parallel)',                  'triceps', ['chest'], EQ.BODYWEIGHT),
  ex('Dips (Maschine)',                  'triceps', ['chest'], EQ.MACHINE),
  ex('Bankdips',                         'triceps', [], EQ.BODYWEIGHT),
  ex('Trizeps Pushdown (Stange)',        'triceps', [], EQ.CABLE),
  ex('Trizeps Pushdown (Seil)',          'triceps', [], EQ.CABLE),
  ex('Trizeps Pushdown einarmig',        'triceps', [], EQ.CABLE, { unilateral: true }),
  ex('Trizeps Extension (Gym80)',        'triceps', [], EQ.GYM80),
  ex('Trizeps Press (Gym80)',            'triceps', [], EQ.GYM80),
  ex('French Press (Langhantel)',        'triceps', [], EQ.BARBELL),
  ex('Skullcrusher (SZ)',                'triceps', [], EQ.BARBELL),
  ex('Overhead Trizeps (Kurzhantel)',    'triceps', [], EQ.DUMBBELL),
  ex('Overhead Trizeps (Seil)',          'triceps', [], EQ.CABLE),
  ex('Kickbacks (Kurzhantel)',           'triceps', [], EQ.DUMBBELL, { unilateral: true }),
  ex('Kickbacks (Kabel)',                'triceps', [], EQ.CABLE, { unilateral: true }),
  ex('Liegestütze (Diamant)',            'triceps', ['chest'], EQ.BODYWEIGHT),
  ex('JM Press',                         'triceps', ['chest'], EQ.BARBELL),

  // === UNTERARME ===
  ex('Wrist Curls',                      'forearms', [], EQ.BARBELL),
  ex('Reverse Wrist Curls',              'forearms', [], EQ.BARBELL),
  ex('Reverse Curls',                    'forearms', ['biceps'], EQ.BARBELL),
  ex('Farmer Walks',                     'forearms', ['traps','abs'], EQ.DUMBBELL),
  ex('Wrist Roller',                     'forearms', [], EQ.OTHER),
  ex('Plate Pinch',                      'forearms', [], EQ.OTHER),
  ex('Dead Hang',                        'forearms', ['lats'], EQ.BODYWEIGHT),

  // === BAUCH (Rectus + Obliques) ===
  ex('Crunches',                         'abs', [], EQ.BODYWEIGHT),
  ex('Sit-ups',                          'abs', ['quads'], EQ.BODYWEIGHT),
  ex('Bauchpresse (Gym80)',              'abs', [], EQ.GYM80),
  ex('Crunch Maschine',                  'abs', [], EQ.MACHINE),
  ex('Cable Crunch',                     'abs', [], EQ.CABLE),
  ex('Hanging Leg Raise',                'abs', ['hip'], EQ.BODYWEIGHT),
  ex('Hanging Knee Raise',               'abs', [], EQ.BODYWEIGHT),
  ex('Captain\'s Chair Knee Raise',      'abs', [], EQ.OTHER),
  ex('Reverse Crunch',                   'abs', [], EQ.BODYWEIGHT),
  ex('Toes-to-Bar',                      'abs', [], EQ.BODYWEIGHT),
  ex('V-Ups',                            'abs', [], EQ.BODYWEIGHT),
  ex('Plank',                            'abs', ['shoulders'], EQ.BODYWEIGHT),
  ex('Side Plank',                       'obliques', [], EQ.BODYWEIGHT, { unilateral: true }),
  ex('Russian Twists',                   'obliques', [], EQ.BODYWEIGHT),
  ex('Wood Choppers (Kabel)',            'obliques', ['abs'], EQ.CABLE, { unilateral: true }),
  ex('Pallof Press',                     'obliques', ['abs'], EQ.CABLE, { unilateral: true }),
  ex('Side Bends (Kurzhantel)',          'obliques', [], EQ.DUMBBELL, { unilateral: true }),
  ex('Rotary Torso (Gym80)',             'obliques', [], EQ.GYM80),
  ex('Dragon Flag',                      'abs', [], EQ.BODYWEIGHT),
  ex('Ab Wheel Rollout',                 'abs', ['shoulders'], EQ.OTHER),
  ex('Decline Sit-up',                   'abs', [], EQ.BODYWEIGHT),
  ex('Hollow Hold',                      'abs', [], EQ.BODYWEIGHT),
  ex('Mountain Climbers',                'abs', ['shoulders'], EQ.BODYWEIGHT),
  ex('Dead Bug',                         'abs', [], EQ.BODYWEIGHT),
  ex('Bird Dog',                         'lower_back', ['abs','glutes'], EQ.BODYWEIGHT),

  // === UNTERER RÜCKEN ===
  ex('Hyperextensions (Gym80)',          'lower_back', ['glutes','hamstrings'], EQ.GYM80),
  ex('Reverse Hyperextensions',          'lower_back', ['glutes'], EQ.MACHINE),
  ex('Good Mornings (Langhantel)',       'lower_back', ['hamstrings','glutes'], EQ.BARBELL),
  ex('Superman',                         'lower_back', ['glutes'], EQ.BODYWEIGHT),
  ex('Back Extension (Gym80)',           'lower_back', ['glutes'], EQ.GYM80),
  ex('Jefferson Curl',                   'lower_back', ['hamstrings'], EQ.BARBELL),

  // === QUADRIZEPS ===
  ex('Kniebeugen (Langhantel)',          'quads', ['glutes','lower_back'], EQ.BARBELL),
  ex('Frontkniebeugen',                  'quads', ['glutes','abs'], EQ.BARBELL),
  ex('Goblet Squat',                     'quads', ['glutes'], EQ.DUMBBELL),
  ex('Hack Squat (Gym80)',               'quads', ['glutes'], EQ.GYM80),
  ex('Pendulum Squat',                   'quads', ['glutes'], EQ.MACHINE),
  ex('Leg Press 45° (Gym80)',            'quads', ['glutes','hamstrings'], EQ.GYM80),
  ex('Leg Press horizontal (Gym80)',     'quads', ['glutes'], EQ.GYM80),
  ex('Leg Extension (Gym80)',            'quads', [], EQ.GYM80),
  ex('Single-Leg Leg Extension',         'quads', [], EQ.GYM80, { unilateral: true }),
  ex('Sissy Squat',                      'quads', [], EQ.BODYWEIGHT),
  ex('Bulgarian Split Squat (KH)',       'quads', ['glutes'], EQ.DUMBBELL, { unilateral: true }),
  ex('Bulgarian Split Squat (Smith)',    'quads', ['glutes'], EQ.SMITH, { unilateral: true }),
  ex('Lunges (Kurzhantel)',              'quads', ['glutes'], EQ.DUMBBELL, { unilateral: true }),
  ex('Walking Lunges',                   'quads', ['glutes'], EQ.DUMBBELL, { unilateral: true }),
  ex('Reverse Lunges',                   'quads', ['glutes'], EQ.DUMBBELL, { unilateral: true }),
  ex('Step-ups',                         'quads', ['glutes'], EQ.DUMBBELL, { unilateral: true }),
  ex('Box Squat',                        'quads', ['glutes'], EQ.BARBELL),
  ex('Pause Squat',                      'quads', ['glutes'], EQ.BARBELL),
  ex('Smith Squat',                      'quads', ['glutes'], EQ.SMITH),
  ex('Zercher Squat',                    'quads', ['glutes','abs'], EQ.BARBELL),
  ex('Spanish Squat',                    'quads', [], EQ.OTHER),

  // === BEINBEUGER (Hamstrings) ===
  ex('Rumänisches Kreuzheben',           'hamstrings', ['glutes','lower_back'], EQ.BARBELL),
  ex('RDL (Kurzhantel)',                 'hamstrings', ['glutes'], EQ.DUMBBELL),
  ex('Steifbeiniges Kreuzheben',         'hamstrings', ['glutes','lower_back'], EQ.BARBELL),
  ex('Leg Curl liegend (Gym80)',         'hamstrings', [], EQ.GYM80),
  ex('Leg Curl sitzend (Gym80)',         'hamstrings', [], EQ.GYM80),
  ex('Single Leg Curl (Gym80)',          'hamstrings', [], EQ.GYM80, { unilateral: true }),
  ex('Nordic Curls',                     'hamstrings', [], EQ.BODYWEIGHT),
  ex('Glute-Ham Raise',                  'hamstrings', ['glutes'], EQ.MACHINE),
  ex('Kreuzheben (konventionell)',       'hamstrings', ['glutes','lower_back','traps'], EQ.BARBELL),
  ex('Sumo Kreuzheben',                  'glutes', ['hamstrings','adductors'], EQ.BARBELL),
  ex('Trap Bar Deadlift',                'hamstrings', ['glutes','quads','traps'], EQ.OTHER),

  // === GESÄß ===
  ex('Hip Thrust (Langhantel)',          'glutes', ['hamstrings'], EQ.BARBELL),
  ex('Hip Thrust (Maschine)',            'glutes', ['hamstrings'], EQ.MACHINE),
  ex('Glute Bridge',                     'glutes', ['hamstrings'], EQ.BODYWEIGHT),
  ex('Glute Drive (Gym80)',              'glutes', ['hamstrings'], EQ.GYM80),
  ex('Glute Master (Gym80)',             'glutes', [], EQ.GYM80, { unilateral: true }),
  ex('Glute Kickback (Gym80)',           'glutes', [], EQ.GYM80, { unilateral: true }),
  ex('Cable Kickback',                   'glutes', [], EQ.CABLE, { unilateral: true }),
  ex('Donkey Kicks',                     'glutes', [], EQ.BODYWEIGHT, { unilateral: true }),
  ex('Single-Leg Hip Thrust',            'glutes', ['hamstrings'], EQ.BODYWEIGHT, { unilateral: true }),
  ex('Frog Pumps',                       'glutes', [], EQ.BODYWEIGHT),
  ex('Cable Pull-Through',               'glutes', ['hamstrings'], EQ.CABLE),
  ex('B-Stance Hip Thrust',              'glutes', ['hamstrings'], EQ.BARBELL, { unilateral: true }),
  ex('Step-up (hoch)',                   'glutes', ['quads'], EQ.DUMBBELL, { unilateral: true }),

  // === ABDUKTOREN / ADDUKTOREN ===
  ex('Hip Abduction (Gym80)',            'abductors', [], EQ.GYM80),
  ex('Hip Adduction (Gym80)',            'adductors', [], EQ.GYM80),
  ex('Cable Hip Abduction',              'abductors', [], EQ.CABLE, { unilateral: true }),
  ex('Cable Hip Adduction',              'adductors', [], EQ.CABLE, { unilateral: true }),
  ex('Side-Lying Leg Raise',             'abductors', [], EQ.BODYWEIGHT, { unilateral: true }),
  ex('Copenhagen Plank',                 'adductors', ['abs'], EQ.BODYWEIGHT, { unilateral: true }),
  ex('Sumo Squat',                       'adductors', ['glutes','quads'], EQ.DUMBBELL),
  ex('Cossack Squat',                    'adductors', ['quads','glutes'], EQ.BODYWEIGHT, { unilateral: true }),

  // === WADEN ===
  ex('Wadenheben stehend (Gym80)',       'calves', [], EQ.GYM80),
  ex('Wadenheben sitzend (Gym80)',       'calves', [], EQ.GYM80),
  ex('Wadenheben Beinpresse',            'calves', [], EQ.GYM80),
  ex('Wadenheben einbeinig (KH)',        'calves', [], EQ.DUMBBELL, { unilateral: true }),
  ex('Donkey Calf Raise',                'calves', [], EQ.MACHINE),
  ex('Smith Calf Raise',                 'calves', [], EQ.SMITH),
  ex('Standing Calf Raise (Bodyweight)', 'calves', [], EQ.BODYWEIGHT),
  ex('Tibialis Raise',                   'calves', [], EQ.OTHER),
  ex('Seated Calf Raise (KH)',           'calves', [], EQ.DUMBBELL),

  // === KOMPLEX / GANZKÖRPER ===
  ex('Kettlebell Swing',                 'glutes', ['hamstrings','lower_back'], EQ.KETTLEBELL),
  ex('Kettlebell Snatch',                'glutes', ['shoulders','hamstrings'], EQ.KETTLEBELL, { unilateral: true }),
  ex('Kettlebell Clean',                 'glutes', ['traps','biceps'], EQ.KETTLEBELL, { unilateral: true }),
  ex('Turkish Get-up',                   'shoulders', ['abs','glutes'], EQ.KETTLEBELL, { unilateral: true }),
  ex('Burpees',                          'chest', ['quads','shoulders','abs'], EQ.BODYWEIGHT),
  ex('Thrusters',                        'shoulders', ['quads','glutes'], EQ.BARBELL),
  ex('Clean & Press',                    'shoulders', ['glutes','traps'], EQ.BARBELL),
  ex('Power Clean',                      'traps', ['glutes','hamstrings'], EQ.BARBELL),
  ex('Snatch',                           'shoulders', ['glutes','traps'], EQ.BARBELL),
  ex('Farmers Carry',                    'forearms', ['traps','abs'], EQ.DUMBBELL),
  ex('Sled Push',                        'quads', ['glutes','calves'], EQ.OTHER),
  ex('Sled Pull',                        'lats', ['hamstrings','biceps'], EQ.OTHER),
  ex('Battle Ropes',                     'shoulders', ['abs'], EQ.OTHER),
  ex('Box Jumps',                        'quads', ['glutes','calves'], EQ.BODYWEIGHT),
  ex('Jump Squats',                      'quads', ['glutes','calves'], EQ.BODYWEIGHT),
  ex('Pistol Squat',                     'quads', ['glutes'], EQ.BODYWEIGHT, { unilateral: true })
];

// === Hilfsfunktionen ===
function exercisesByMuscle(muscleKey) {
  return EXERCISES.filter(e => e.muscle === muscleKey || (e.secondary || []).includes(muscleKey));
}

function exercisesByEquipment(equip) {
  return EXERCISES.filter(e => e.equipment === equip);
}

function searchExercises(query) {
  const q = query.toLowerCase().trim();
  if (!q) return EXERCISES;
  return EXERCISES.filter(e =>
    e.name.toLowerCase().includes(q) ||
    MUSCLE_GROUPS[e.muscle].de.toLowerCase().includes(q) ||
    e.equipment.toLowerCase().includes(q)
  );
}

function findExerciseById(id) {
  return EXERCISES.find(e => e.id === id);
}

// Export für Module-fähige Umgebungen (optional)
if (typeof window !== 'undefined') {
  window.MUSCLE_GROUPS = MUSCLE_GROUPS;
  window.RECOVERY_HOURS = RECOVERY_HOURS;
  window.EQ = EQ;
  window.EXERCISES = EXERCISES;
  window.exercisesByMuscle = exercisesByMuscle;
  window.exercisesByEquipment = exercisesByEquipment;
  window.searchExercises = searchExercises;
  window.findExerciseById = findExerciseById;
}
