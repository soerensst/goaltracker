/* === Goaltracker — Interaktive Körperabbildung === */
/* SVG mit klickbaren Muskelregionen, vorne + hinten */

function buildBodyMap(opts = {}) {
  const onSelect = opts.onSelect || (() => {});
  const highlights = opts.highlights || {}; // { muscleKey: 'recent' | 'today' | 'warn' }

  const wrap = document.createElement('div');
  wrap.className = 'body-map';

  const tabs = document.createElement('div');
  tabs.className = 'body-tabs';
  const tabFront = document.createElement('button');
  tabFront.className = 'body-tab active';
  tabFront.textContent = 'Vorderseite';
  const tabBack = document.createElement('button');
  tabBack.className = 'body-tab';
  tabBack.textContent = 'Rückseite';
  tabs.appendChild(tabFront);
  tabs.appendChild(tabBack);
  wrap.appendChild(tabs);

  const stage = document.createElement('div');
  stage.className = 'body-stage';
  wrap.appendChild(stage);

  const labelEl = document.createElement('div');
  labelEl.className = 'body-label';
  labelEl.textContent = 'Tippe auf eine Muskelgruppe';
  wrap.appendChild(labelEl);

  function fillFor(muscleKey) {
    const tag = highlights[muscleKey];
    if (tag === 'today') return '#34d399';
    if (tag === 'recent') return '#ff7a1a';
    if (tag === 'warn') return '#fbbf24';
    return '#3a4458';
  }

  function render(side) {
    stage.innerHTML = side === 'front' ? frontSVG() : backSVG();
    const svg = stage.querySelector('svg');
    if (!svg) return;
    svg.querySelectorAll('[data-muscle]').forEach(node => {
      const key = node.getAttribute('data-muscle');
      node.setAttribute('fill', fillFor(key));
      node.style.cursor = 'pointer';
      node.style.transition = 'fill 0.15s, opacity 0.15s';
      node.addEventListener('mouseenter', () => {
        node.setAttribute('fill', '#ff7a1a');
        labelEl.textContent = MUSCLE_GROUPS[key]?.de || key;
      });
      node.addEventListener('mouseleave', () => node.setAttribute('fill', fillFor(key)));
      node.addEventListener('click', () => onSelect(key));
      node.addEventListener('touchstart', () => {
        labelEl.textContent = MUSCLE_GROUPS[key]?.de || key;
      });
    });
  }

  tabFront.addEventListener('click', () => {
    tabFront.classList.add('active'); tabBack.classList.remove('active');
    render('front');
  });
  tabBack.addEventListener('click', () => {
    tabBack.classList.add('active'); tabFront.classList.remove('active');
    render('back');
  });

  render('front');
  return wrap;
}

// === SVG-Definitionen ===
// Stilisierte männliche Anatomie. Klickbare Pfade je Muskelgruppe.
function frontSVG() {
  return `
<svg viewBox="0 0 200 360" xmlns="http://www.w3.org/2000/svg" class="body-svg">
  <!-- Körper-Outline -->
  <g stroke="#5b6577" stroke-width="0.7" fill="none">
    <!-- Kopf -->
    <ellipse cx="100" cy="22" rx="14" ry="17"/>
    <!-- Hals -->
    <path d="M93,38 L93,46 L107,46 L107,38"/>
    <!-- Torso outline -->
    <path d="M70,50 Q78,46 93,46 L107,46 Q122,46 130,50 L142,90 L138,140 L130,180 L70,180 L62,140 L58,90 Z"/>
    <!-- Linker Arm -->
    <path d="M70,55 Q56,70 50,100 L46,140 L48,170 L52,200 L60,200 L57,170 L62,140 L68,100"/>
    <!-- Rechter Arm -->
    <path d="M130,55 Q144,70 150,100 L154,140 L152,170 L148,200 L140,200 L143,170 L138,140 L132,100"/>
    <!-- Linkes Bein -->
    <path d="M75,180 L72,250 L70,310 L78,355 L92,355 L92,310 L94,250 L97,180"/>
    <!-- Rechtes Bein -->
    <path d="M125,180 L128,250 L130,310 L122,355 L108,355 L108,310 L106,250 L103,180"/>
  </g>

  <!-- Klickbare Regionen -->
  <!-- Brust -->
  <path data-muscle="chest" d="M75,55 Q88,52 100,52 Q112,52 125,55 L132,75 Q120,90 100,90 Q80,90 68,75 Z" opacity="0.7"/>

  <!-- Schultern (vordere Delts) -->
  <path data-muscle="shoulders" d="M68,55 Q60,58 56,75 Q56,85 64,90 L75,75 Z" opacity="0.7"/>
  <path data-muscle="shoulders" d="M132,55 Q140,58 144,75 Q144,85 136,90 L125,75 Z" opacity="0.7"/>

  <!-- Bizeps -->
  <path data-muscle="biceps" d="M56,90 Q52,110 54,130 L62,130 Q63,108 64,90 Z" opacity="0.7"/>
  <path data-muscle="biceps" d="M144,90 Q148,110 146,130 L138,130 Q137,108 136,90 Z" opacity="0.7"/>

  <!-- Unterarme -->
  <path data-muscle="forearms" d="M52,135 L48,170 L56,200 L62,200 L60,170 L62,135 Z" opacity="0.7"/>
  <path data-muscle="forearms" d="M148,135 L152,170 L144,200 L138,200 L140,170 L138,135 Z" opacity="0.7"/>

  <!-- Bauch (oberer + unterer Bereich) -->
  <path data-muscle="abs" d="M82,90 L118,90 L120,140 L80,140 Z" opacity="0.7"/>

  <!-- Seitlicher Bauch (Obliques) -->
  <path data-muscle="obliques" d="M68,90 L80,90 L80,140 L66,140 Z" opacity="0.7"/>
  <path data-muscle="obliques" d="M120,90 L132,90 L134,140 L120,140 Z" opacity="0.7"/>

  <!-- Adduktoren -->
  <path data-muscle="adductors" d="M85,180 L100,180 L100,235 L88,235 Z" opacity="0.7"/>
  <path data-muscle="adductors" d="M100,180 L115,180 L112,235 L100,235 Z" opacity="0.7"/>

  <!-- Quadrizeps -->
  <path data-muscle="quads" d="M75,180 L85,180 L88,235 L78,250 L74,235 Z" opacity="0.7"/>
  <path data-muscle="quads" d="M115,180 L125,180 L126,235 L122,250 L112,235 Z" opacity="0.7"/>

  <!-- Schienbein/Wade-Frontansicht (kleines Highlight, eigentlich Tibialis) -->
  <path data-muscle="calves" d="M76,260 L87,260 L86,315 L80,315 Z" opacity="0.6"/>
  <path data-muscle="calves" d="M113,260 L124,260 L120,315 L114,315 Z" opacity="0.6"/>
</svg>`;
}

function backSVG() {
  return `
<svg viewBox="0 0 200 360" xmlns="http://www.w3.org/2000/svg" class="body-svg">
  <!-- Körper-Outline -->
  <g stroke="#5b6577" stroke-width="0.7" fill="none">
    <ellipse cx="100" cy="22" rx="14" ry="17"/>
    <path d="M93,38 L93,46 L107,46 L107,38"/>
    <path d="M70,50 Q78,46 93,46 L107,46 Q122,46 130,50 L142,90 L138,140 L130,180 L70,180 L62,140 L58,90 Z"/>
    <path d="M70,55 Q56,70 50,100 L46,140 L48,170 L52,200 L60,200 L57,170 L62,140 L68,100"/>
    <path d="M130,55 Q144,70 150,100 L154,140 L152,170 L148,200 L140,200 L143,170 L138,140 L132,100"/>
    <path d="M75,180 L72,250 L70,310 L78,355 L92,355 L92,310 L94,250 L97,180"/>
    <path d="M125,180 L128,250 L130,310 L122,355 L108,355 L108,310 L106,250 L103,180"/>
  </g>

  <!-- Trapezius -->
  <path data-muscle="traps" d="M82,46 Q88,42 100,42 Q112,42 118,46 L130,70 Q115,75 100,75 Q85,75 70,70 Z" opacity="0.7"/>

  <!-- Hintere Schulter -->
  <path data-muscle="rear_delt" d="M68,55 Q60,58 56,75 Q56,85 64,90 L75,75 Z" opacity="0.7"/>
  <path data-muscle="rear_delt" d="M132,55 Q140,58 144,75 Q144,85 136,90 L125,75 Z" opacity="0.7"/>

  <!-- Oberer Rücken / Rhomboids -->
  <path data-muscle="upper_back" d="M75,75 Q88,72 100,72 Q112,72 125,75 L128,110 L72,110 Z" opacity="0.7"/>

  <!-- Latissimus -->
  <path data-muscle="lats" d="M68,90 L72,110 L75,150 L100,150 L125,150 L128,110 L132,90 L138,140 L130,170 L70,170 L62,140 Z" opacity="0.7"/>

  <!-- Trizeps -->
  <path data-muscle="triceps" d="M52,90 Q48,110 50,130 L58,130 Q57,108 56,90 Z" opacity="0.7"/>
  <path data-muscle="triceps" d="M148,90 Q152,110 150,130 L142,130 Q143,108 144,90 Z" opacity="0.7"/>

  <!-- Unterarme -->
  <path data-muscle="forearms" d="M50,135 L48,170 L54,200 L62,200 L58,170 L60,135 Z" opacity="0.7"/>
  <path data-muscle="forearms" d="M150,135 L152,170 L146,200 L138,200 L142,170 L140,135 Z" opacity="0.7"/>

  <!-- Unterer Rücken -->
  <path data-muscle="lower_back" d="M78,150 L122,150 L124,180 L76,180 Z" opacity="0.7"/>

  <!-- Gesäß -->
  <path data-muscle="glutes" d="M70,180 L100,180 L100,220 L74,220 Z" opacity="0.7"/>
  <path data-muscle="glutes" d="M100,180 L130,180 L126,220 L100,220 Z" opacity="0.7"/>

  <!-- Hamstrings -->
  <path data-muscle="hamstrings" d="M74,220 L98,220 L96,275 L78,275 Z" opacity="0.7"/>
  <path data-muscle="hamstrings" d="M102,220 L126,220 L122,275 L104,275 Z" opacity="0.7"/>

  <!-- Abduktoren (außen) -->
  <path data-muscle="abductors" d="M70,180 L74,220 L78,250 L72,250 L70,210 Z" opacity="0.7"/>
  <path data-muscle="abductors" d="M130,180 L126,220 L122,250 L128,250 L130,210 Z" opacity="0.7"/>

  <!-- Waden -->
  <path data-muscle="calves" d="M76,278 L96,278 L92,330 L80,330 Z" opacity="0.7"/>
  <path data-muscle="calves" d="M104,278 L124,278 L120,330 L108,330 Z" opacity="0.7"/>
</svg>`;
}

if (typeof window !== 'undefined') {
  window.buildBodyMap = buildBodyMap;
}
