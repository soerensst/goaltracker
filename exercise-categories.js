/* === Exercise Categories ===
 * Gruppiert verwandte Übungen für die Hall of Fame.
 * z. B. "Bankdrücken (LH)" + "Bankdrücken (KH)" + "Chest Press (Gym80)" → Kategorie "Bankdrücken"
 *
 * Reihenfolge wichtig: spezifischere Kategorien zuerst.
 */

const EXERCISE_CATEGORIES = [
  // === Brust ===
  { id: 'incline_press', name: 'Schrägbankdrücken', muscle: 'chest',
    test: n => /(schräg|incline).*(drücken|press)/i.test(n) },
  { id: 'decline_press', name: 'Negativbankdrücken', muscle: 'chest',
    test: n => /(negativ|decline).*(drücken|press)/i.test(n) },
  { id: 'bench_press', name: 'Bankdrücken / Brustpresse', muscle: 'chest',
    test: n => /bankdrücken|chest press(?! sygnum)|chest press sygnum/i.test(n) },
  { id: 'pec_fly', name: 'Brust-Fly / Butterfly', muscle: 'chest',
    test: n => /(pec (fly|deck)|butterfly|fly|crossover)/i.test(n) && !/reverse/i.test(n) },
  { id: 'dips', name: 'Dips', muscle: 'chest',
    test: n => /^dips/i.test(n) },
  { id: 'pushups', name: 'Liegestütze', muscle: 'chest',
    test: n => /liegestütze/i.test(n) },
  { id: 'pullover', name: 'Pullover', muscle: 'lats',
    test: n => /pullover/i.test(n) },

  // === Schultern ===
  { id: 'shoulder_press', name: 'Schulterdrücken', muscle: 'shoulders',
    test: n => /(schulterdrücken|shoulder press|arnold press|push press)/i.test(n) },
  { id: 'lateral_raise', name: 'Seitheben', muscle: 'shoulders',
    test: n => /(seitheben|lateral raise)/i.test(n) },
  { id: 'front_raise', name: 'Frontheben', muscle: 'shoulders',
    test: n => /frontheben/i.test(n) },
  { id: 'reverse_fly', name: 'Reverse Fly / Hintere Schulter', muscle: 'rear_delt',
    test: n => /(reverse (pec deck|fly)|face pull|y-raise|bent-over reverse)/i.test(n) || /pec fly reverse/i.test(n) },
  { id: 'shrugs', name: 'Shrugs', muscle: 'traps',
    test: n => /(shrugs|upright row)/i.test(n) },

  // === Rücken ===
  { id: 'pullup', name: 'Klimmzüge', muscle: 'lats',
    test: n => /klimmzüge|assisted pull/i.test(n) },
  { id: 'lat_pulldown', name: 'Lat Pulldown', muscle: 'lats',
    test: n => /(lat pulldown|straight-arm pulldown)/i.test(n) },
  { id: 'row_horizontal', name: 'Rudern (horizontal)', muscle: 'upper_back',
    test: n => /(seated row|low row|high row|t-bar row|rudern|kabelrudern|inverted row|meadows row|pendlay|yates)/i.test(n) },
  { id: 'deadlift', name: 'Kreuzheben', muscle: 'hamstrings',
    test: n => /(kreuzheben|deadlift|good mornings|jefferson)/i.test(n) && !/rumänisch|romanian/i.test(n) },
  { id: 'romanian_dl', name: 'Rumänisches Kreuzheben / RDL', muscle: 'hamstrings',
    test: n => /(rumänisch.*kreuzheben|rdl|steifbeinig)/i.test(n) },
  { id: 'back_extension', name: 'Back Extension / Hyperextensions', muscle: 'lower_back',
    test: n => /(hyperextension|back extension|superman)/i.test(n) },

  // === Arme ===
  { id: 'biceps_curl', name: 'Bizeps Curls', muscle: 'biceps',
    test: n => /(curls|preacher|bicep curl|scott|spider|hammer|zottmann|drag curl|konzentration)/i.test(n) && !/reverse curl|wrist curl/i.test(n) },
  { id: 'reverse_curl', name: 'Reverse Curls', muscle: 'forearms',
    test: n => /reverse curl/i.test(n) },
  { id: 'triceps_extension', name: 'Trizeps Extensions', muscle: 'triceps',
    test: n => /(skullcrusher|french press|overhead trizeps|kickback|trizeps extension|trizeps press|jm press)/i.test(n) },
  { id: 'triceps_pushdown', name: 'Trizeps Pushdown', muscle: 'triceps',
    test: n => /(pushdown|trizeps push)/i.test(n) },
  { id: 'close_grip_bench', name: 'Engbankdrücken', muscle: 'triceps',
    test: n => /engbankdrücken|close.grip/i.test(n) },
  { id: 'wrist_curls', name: 'Unterarm-Training', muscle: 'forearms',
    test: n => /(wrist|farmer|dead hang|plate pinch)/i.test(n) },

  // === Bauch ===
  { id: 'crunches', name: 'Crunches / Sit-ups', muscle: 'abs',
    test: n => /(crunch|sit-?up|bauchpresse|reverse crunch|v-up|toes-to-bar)/i.test(n) },
  { id: 'leg_raise', name: 'Leg / Knee Raise', muscle: 'abs',
    test: n => /(leg raise|knee raise|hanging|captain)/i.test(n) },
  { id: 'plank', name: 'Plank / Halten', muscle: 'abs',
    test: n => /(plank|hollow|dead bug|bird dog|dragon flag|ab wheel)/i.test(n) },
  { id: 'rotational', name: 'Rotation / Seite', muscle: 'obliques',
    test: n => /(russian twist|wood chopper|pallof|side bend|rotary|side plank)/i.test(n) },

  // === Beine ===
  { id: 'squat', name: 'Kniebeugen', muscle: 'quads',
    test: n => /(kniebeugen|squat|hack squat|pendulum)/i.test(n) && !/sumo|sissy|jump|cossack|spanish|pistol|bulgarian|split/i.test(n) },
  { id: 'split_squat', name: 'Split Squat / Lunges / Step-ups', muscle: 'quads',
    test: n => /(bulgarian|lunge|split squat|step-?up|pistol|cossack)/i.test(n) },
  { id: 'leg_press', name: 'Beinpresse', muscle: 'quads',
    test: n => /leg press/i.test(n) },
  { id: 'leg_extension', name: 'Beinstrecker (Leg Extension)', muscle: 'quads',
    test: n => /leg extension|sissy/i.test(n) },
  { id: 'leg_curl', name: 'Beinbeuger (Leg Curl)', muscle: 'hamstrings',
    test: n => /(leg curl|nordic curl|glute-ham)/i.test(n) },
  { id: 'hip_thrust', name: 'Hip Thrust / Glute Bridge', muscle: 'glutes',
    test: n => /(hip thrust|glute bridge|glute drive|frog pump)/i.test(n) },
  { id: 'glute_kickback', name: 'Glute Kickback / Master', muscle: 'glutes',
    test: n => /(kickback|donkey kick|glute master|pull-through)/i.test(n) },
  { id: 'hip_abduction', name: 'Hip Abduktion / Adduktion', muscle: 'abductors',
    test: n => /(abduction|adduction|cossack|copenhagen|sumo squat)/i.test(n) && !/leg/i.test(n) },
  { id: 'calf_raise', name: 'Wadenheben', muscle: 'calves',
    test: n => /(wadenheben|calf raise|tibialis)/i.test(n) },

  // === Komplex ===
  { id: 'olympic', name: 'Olympische Lifts', muscle: 'shoulders',
    test: n => /(clean|snatch|thruster|jerk)/i.test(n) },
  { id: 'kettlebell', name: 'Kettlebell Komplex', muscle: 'glutes',
    test: n => /(kettlebell|turkish|swing)/i.test(n) },
  { id: 'conditioning', name: 'Conditioning', muscle: 'quads',
    test: n => /(burpee|box jump|sled|battle rope|jump squat|farmers carry)/i.test(n) }
];

function categoryForExercise(exercise) {
  if (!exercise || !exercise.name) return null;
  const name = exercise.name;
  for (const cat of EXERCISE_CATEGORIES) {
    if (cat.test(name)) return cat;
  }
  return null;
}

function categoriesByMuscle(muscleKey) {
  const seen = new Set();
  return EXERCISE_CATEGORIES.filter(c => {
    if (c.muscle !== muscleKey || seen.has(c.id)) return false;
    seen.add(c.id);
    return true;
  });
}

if (typeof window !== 'undefined') {
  window.EXERCISE_CATEGORIES = EXERCISE_CATEGORIES;
  window.categoryForExercise = categoryForExercise;
  window.categoriesByMuscle = categoriesByMuscle;
}
