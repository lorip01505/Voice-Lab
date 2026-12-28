/* Che cosa significa ogni numero, con quali soglie, e come raccontarlo. */

const SOURCES = {
  avqi: 'Fantini et al., Journal of Voice 2023: 150 parlanti italiani, sensibilità 90%, specificità 92%.',
  abi: 'Soglia per l’italiano riportata in VOXplot 2.9. Una validazione italiana su 202 persone (Natale) è stata presentata al congresso GIVoC 2023.',
  vowel: 'Barsties v. Latoszek, Mayer, Watts e Lehnert, Journal of Clinical Medicine 2023: valori adottati da VOXplot per una /a/ di 3 secondi.',
  manual: 'Orientativo, dal manuale di VOXplot: non è una soglia validata.',
};

const MEASURES = {
  avqi: {
    name: 'Qualità generale',
    code: 'AVQI',
    en: 'Acoustic Voice Quality Index 03.01',
    digits: 2,
    better: 'low',
    limit: 2.35,
    scale: [0, 10],
    source: SOURCES.avqi,
    what: 'Indice composito su vocale e lettura. La scala grafica va da 0 a 10; il risultato grezzo può uscirne. Non è una diagnosi.',
  },
  abi: {
    name: 'Soffio',
    code: 'ABI',
    en: 'Acoustic Breathiness Index',
    digits: 2,
    better: 'low',
    limit: 3.34,
    scale: [0, 10],
    source: SOURCES.abi,
    what: 'Stima acustica della componente soffiata. La scala grafica va da 0 a 10; il risultato grezzo può uscirne. Non misura un flusso d’aria.',
  },
  cpps: {
    name: 'Nitidezza delle armoniche',
    code: 'CPPS',
    en: 'Smoothed Cepstral Peak Prominence',
    unit: 'dB',
    digits: 2,
    better: 'high',
    limit: 14.47,
    scale: [4, 22],
    source: SOURCES.vowel,
    what: 'Quanto spicca la struttura ordinata della voce sul resto. Può essere utile anche se non si distinguono bene i singoli cicli. Scende soprattutto quando c’è aria.',
  },
  gne: {
    name: 'Tenuta dell’aria',
    code: 'GNE',
    en: 'Glottal-to-Noise Excitation ratio',
    digits: 2,
    better: 'high',
    limit: 0.8876,
    scale: [0.3, 1],
    source: SOURCES.vowel,
    what: 'Dice se il suono nasce dal battito delle corde vocali (vicino a 1) o dal soffio d’aria (vicino a 0).',
  },
  hnr: {
    name: 'Pulizia del suono',
    code: 'HNR',
    en: 'Harmonics-to-Noise Ratio',
    unit: 'dB',
    digits: 1,
    better: 'high',
    limit: 23.34,
    scale: [4, 32],
    source: SOURCES.vowel,
    what: 'Rapporto fra suono ordinato e rumore. 20 dB significa 99% di suono e 1% di rumore. Scende se la vibrazione è irregolare o se passa aria.',
  },
  jitterPpq5: {
    name: 'Regolarità del ritmo',
    code: 'Jitter ppq5',
    en: 'Jitter (ppq5)',
    unit: '%',
    digits: 2,
    better: 'low',
    limit: 0.294,
    scale: [0, 1.2],
    source: SOURCES.vowel,
    what: 'Di quanto la durata di un ciclo di vibrazione si scosta dai vicini. Più è alto, più il ritmo è incerto.',
  },
  jitterLocal: {
    name: 'Variazione fra cicli vicini',
    code: 'Jitter local',
    en: 'Jitter (local)',
    unit: '%',
    digits: 2,
    better: 'low',
    guide: 'di solito < 0,5',
    what: 'Differenza media fra un ciclo e il successivo. I valori del vecchio MDVP (1,04%) non si possono usare qui: l’algoritmo è diverso.',
  },
  shimmerLocal: {
    name: 'Variazione di forza fra cicli',
    code: 'Shimmer local',
    en: 'Shimmer (local)',
    unit: '%',
    digits: 2,
    better: 'low',
    guide: 'di solito < 3',
    what: 'Quanto cambia l’ampiezza da un ciclo al successivo. Molto sensibile alla distanza dal microfono e al rumore.',
  },
  shimmerDb: { name: 'Variazione di forza, in dB', code: 'Shimmer dB', en: 'Shimmer (local, dB)', unit: 'dB', digits: 2, better: 'low', what: 'La stessa variazione di ampiezza espressa in decibel.' },
  psd: { name: 'Dispersione dei periodi', code: 'PSD', en: 'Period Standard Deviation', unit: 'ms', digits: 3, better: 'low', factor: 1000, what: 'Quanto variano i cicli sull’intera vocale. Cresce anche se la nota scivola su o giù.' },
  hnrd: { name: 'Armoniche fra 500 e 1500 Hz', code: 'HNR-D', en: 'HNR of Dejonckere', unit: 'dB', digits: 1, better: 'high', guide: 'di solito > 20', what: 'Quanto le armoniche emergono dalle valli nella zona centrale dello spettro.' },
  hfno: { name: 'Rumore negli acuti', code: 'HF Noise', en: 'High-Frequency Noise (6 kHz)', digits: 2, better: 'high', what: 'Rapporto fra l’energia sotto e sopra i 6000 Hz. Basso quando c’è molto fruscio.' },
  h1h2: { name: 'Prima e seconda armonica', code: 'H1–H2', en: 'H1-H2 amplitude difference', unit: 'dB', digits: 1, guide: 'circa fra –2 e 4', what: 'Alto quando le corde restano aperte a lungo (soffiata), negativo quando restano chiuse a lungo (pressata). Poco affidabile se la vocale è nasale.' },
  slope: { name: 'Pendenza dello spettro', code: 'Slope', en: 'LTAS slope', unit: 'dB', digits: 1, guide: 'circa fra –20 e –10', what: 'Differenza fra energia acuta e grave. Dipende molto dal microfono: utile solo a parità di strumento.' },
  tilt: { name: 'Inclinazione della retta', code: 'Tilt', en: 'LTAS trendline tilt', unit: 'dB', digits: 1, what: 'Come la pendenza, calcolata sulla retta che attraversa lo spettro.' },
  f0Mean: { name: 'Altezza media', code: 'F0', en: 'Mean pitch', unit: 'Hz', digits: 0, what: 'Quante volte al secondo vibrano le corde vocali.' },
  f0Sd: { name: 'Stabilità dell’altezza', code: 'F0 SD', en: 'Pitch standard deviation', unit: 'Hz', digits: 2, better: 'low', what: 'Quanto oscilla la nota durante la vocale.' },
  breaksDegree: { name: 'Interruzioni della voce', code: 'Voice breaks', en: 'Degree of voice breaks', unit: '%', digits: 1, better: 'low', guide: '0', what: 'Quota di tempo in cui la vibrazione si interrompe durante la vocale.' },
};

const F0_RANGES = { male: [80, 150], female: [150, 250] };

/** 'ok', 'limite' (entro il 10% dalla soglia) o 'fuori'. */
function statusOf(key, value) {
  const m = MEASURES[key];
  if (!Number.isFinite(value) || m?.limit === undefined) return null;
  const good = m.better === 'low' ? value <= m.limit : value >= m.limit;
  if (good) return 'ok';
  const distance = Math.abs(value - m.limit) / Math.abs(m.limit);
  return distance <= 0.1 ? 'limite' : 'fuori';
}

const STATUS_TEXT = { ok: 'Entro la soglia', limite: 'Poco oltre', fuori: 'Oltre la soglia' };
const STATUS_ICON = { ok: 'check', limite: 'warn', fuori: 'cross' };

function statusTag(status) {
  if (!status) return h('span', { class: 'tag tag-none' }, 'Senza soglia');
  return h('span', { class: `tag tag-${status}` }, icon(STATUS_ICON[status], 15), STATUS_TEXT[status]);
}

function valueText(key, value) {
  const m = MEASURES[key];
  const scaled = Number.isFinite(value) ? value * (m.factor || 1) : NaN;
  return `${fmt(scaled, m.digits)}${m.unit && Number.isFinite(value) ? ` ${m.unit}` : ''}`;
}

/** Riga con l'intervallo di norma colorato e il segno del valore misurato. */
function gauge(key, value, { big = false, before } = {}) {
  const m = MEASURES[key];
  const [low, high] = m.scale;
  const place = (v) => clamp((v - low) / (high - low), 0, 1) * 100;
  const status = statusOf(key, value);
  const limit = place(m.limit);
  const zone = m.better === 'low' ? { left: '0%', width: `${limit}%` } : { left: `${limit}%`, width: `${100 - limit}%` };
  return h(
    'div',
    { class: `gauge ${big ? 'gauge-big' : ''}` },
    h(
      'div',
      { class: 'gauge-head' },
      h('div', null, h('strong', null, m.name), h('span', { class: 'code' }, m.code)),
      h('div', { class: 'gauge-value' }, h('b', null, valueText(key, value)), statusTag(status))
    ),
    h(
      'div',
      { class: 'gauge-track', role: 'img', 'aria-label': `${m.code} ${valueText(key, value)}, soglia ${fmt(m.limit, 2)}` },
      h('div', { class: 'gauge-zone', style: zone }),
      h('div', { class: 'gauge-limit', style: { left: `${limit}%` } }),
      Number.isFinite(before) && h('div', { class: 'gauge-mark gauge-before', style: { left: `${place(before)}%` } }),
      Number.isFinite(value) && h('div', { class: `gauge-mark mark-${status}`, style: { left: `${place(value)}%` } })
    ),
    h('div', { class: 'gauge-foot' }, h('span', null, `Soglia: ${m.better === 'low' ? 'fino a' : 'almeno'} ${fmt(m.limit, 2)}${m.unit ? ` ${m.unit}` : ''}`))
  );
}

function explain(key) {
  const m = MEASURES[key];
  return h('details', { class: 'explain' }, h('summary', null, 'Che cosa misura'), h('p', null, m.what), m.source && h('p', { class: 'source' }, m.source));
}

// --------------------------------------------- affidabilità registrazione ---

function judgeQuality(quality, { task, filters = [], compressed = false, dropped = false, voiced, voicedShare, semitones } = {}) {
  const issues = [];
  const add = (level, text, fix) => issues.push({ level, text, fix });
  if (quality.clippedShare > 0.002) add(2, 'Il suono è tagliato: il microfono era troppo sensibile.', 'Abbassa il volume d’ingresso o allontana un po’ il microfono e ripeti.');
  else if (quality.clippedShare > 0.0002) add(1, 'Qualche punta del suono è tagliata.', 'Abbassa leggermente il volume d’ingresso.');
  if (quality.peakDb < -36) add(2, 'La registrazione è debolissima.', 'Alza il volume d’ingresso del microfono e ripeti.');
  else if (quality.peakDb < -26) add(1, 'La registrazione è debole.', 'Alza un po’ il volume d’ingresso o avvicina il microfono.');
  if (quality.noiseSource === 'vuoto') add(1, 'I silenzi sono completamente vuoti: non posso misurare il rumore di fondo.', 'Succede con i file ritoccati o con un filtro antirumore attivo: controlla i miglioramenti audio del microfono.');
  else if (quality.snr === null) add(1, 'Il rumore di fondo non è stato misurato.', 'Usa «Misura il silenzio» prima di registrare, oppure lascia un secondo di silenzio prima e dopo la voce.');
  if (quality.snr !== null) {
    if (quality.snr < 20) add(2, `La voce supera il rumore di fondo di soli ${fmt(quality.snr, 0)} dB.`, 'Spegni ventole e climatizzatore, chiudi le finestre, avvicina il microfono. Servono almeno 30 dB.');
    else if (quality.snr < 30) add(1, `La voce supera il rumore di fondo di ${fmt(quality.snr, 0)} dB: ne servirebbero almeno 30.`, 'Riduci il rumore della stanza o avvicina il microfono.');
  }
  if (quality.fs < 20000) add(2, `Campionamento a ${fmt(quality.fs / 1000, 1)} kHz: mancano le frequenze acute.`, 'Le soglie non valgono e AVQI e ABI non si possono calcolare. Registra a 44,1 kHz.');
  if (dropped) add(2, 'Il computer ha perso dei pezzi di audio durante la registrazione.', 'Chiudi gli altri programmi e ripeti.');
  if (filters.length) add(2, 'Il computer sta filtrando il microfono (come nelle videochiamate).', 'Disattiva i miglioramenti audio del microfono nelle impostazioni di Windows.');
  if (compressed) add(1, 'Il file è compresso (MP3, M4A…): i numeri possono cambiare.', 'Se puoi, usa un file WAV.');
  if (task === 'vocale' && quality.duration < 2.95) add(quality.duration < 2 ? 2 : 1, `La vocale dura ${fmt(quality.duration, 1)} s: ne servono 3.`, 'Le soglie valgono per 3 secondi di voce tenuta.');
  if (voicedShare !== undefined && voicedShare < MIN_VOICED) add(2, 'Nel tratto scelto non c’è quasi mai una vibrazione regolare.', 'Riascoltalo: se contiene silenzio, rumore o parole, ripeti la prova.');
  else if (semitones > 7 && voicedShare < 0.85) add(2, `L’altezza salta di ${fmt(semitones, 0)} semitoni e la voce si interrompe: non sembra una vocale tenuta.`, 'Se hai registrato una frase, ripeti con la /a/. Se è proprio la vocale della persona, questi numeri non sono affidabili: descrivi ciò che senti e vedi.');
  else if (semitones > 7) add(1, `L’altezza cambia di ${fmt(semitones, 0)} semitoni: forse non è una vocale tenuta, oppure il programma perde il filo dell’altezza.`, 'Riascolta e guarda la linea rossa nel disegno.');
  if (voiced !== undefined && voiced < 1) add(2, 'Nella lettura c’è meno di 1 secondo di voce utilizzabile.', 'Ripeti la lettura delle due frasi a voce normale.');
  else if (voiced !== undefined && voiced < 1.8) add(1, `Nella lettura ci sono solo ${fmt(voiced, 1)} s di voce: l’ideale è circa 3.`, 'Controlla che le due frasi siano state lette per intero.');
  else if (voiced > 5) add(1, `Nella lettura ci sono ${fmt(voiced, 1)} s di voce, più delle due frasi previste.`, 'La soglia vale solo per quelle 25 sillabe.');
  const level = Math.max(0, ...issues.map((i) => i.level));
  return { issues, level };
}

// ------------------------------------------------------------ il racconto ---

/** Sotto questa quota di vibrazione regolare i numeri della vocale non dicono nulla. */
const MIN_VOICED = 0.35;

function isMeasurable(exam) {
  const m = exam.vowel?.measures;
  return !!m && Number.isFinite(m.f0Mean) && Number.isFinite(m.jitterPpq5) && m.voicedShare >= MIN_VOICED;
}

function interpret(exam) {
  if (!isMeasurable(exam)) {
    return {
      title: 'Voce non misurabile in questa registrazione',
      tone: 'sospeso',
      unmeasurable: true,
      points: ['Nel tratto analizzato **manca quasi del tutto una vibrazione regolare**, quindi non do nessun giudizio.', 'Può essere una registrazione sbagliata (silenzio, rumore, microfono lontano) oppure una voce molto alterata o afona.'],
      checks: ['**Riascolta la registrazione.** Se la voce si sente bene, ripeti la prova più vicino al microfono.', 'Se la voce è davvero così, nel referto scrivi «segnale non periodico: misure non calcolabili» e descrivi ciò che senti.', 'Se è la voce abituale della persona, serve la visita foniatrica/ORL.'],
    };
  }
  const v = exam.vowel?.measures || {};
  const view = exam.vowel?.view;
  const indices = exam.indices;
  const points = [];
  const checks = [];

  const airSigns = [statusOf('abi', indices?.abi), statusOf('gne', v.gne), statusOf('cpps', v.cpps)];
  const roughSigns = [statusOf('jitterPpq5', v.jitterPpq5), statusOf('hnr', v.hnr)];
  const bad = (list) => list.filter((s) => s === 'fuori').length;
  const near = (list) => list.filter((s) => s === 'limite').length;
  const air = bad(airSigns) >= 2 || statusOf('abi', indices?.abi) === 'fuori';
  const rough = bad(roughSigns) >= 1 && Number.isFinite(v.jitterPpq5);

  let title;
  let tone;
  const avqi = statusOf('avqi', indices?.avqi);
  if (avqi) {
    const abi = statusOf('abi', indices.abi);
    if (avqi === 'ok' && abi === 'ok') {
      title = 'AVQI e ABI entro i riferimenti selezionati';
      points.push('La misura descrive questo campione: non stabilisce lo stato di salute della voce.');
      tone = 'ok';
    } else if (avqi === 'ok') {
      title = 'AVQI entro la soglia, ABI sopra il riferimento';
      tone = abi;
    } else if (avqi === 'limite') {
      title = 'AVQI poco oltre la soglia italiana';
      points.push('Così vicino al confine il risultato è **incerto**: conta di più l’ascolto.');
      tone = 'limite';
    } else {
      title = 'AVQI oltre la soglia italiana';
      points.push('Confronta il dato con l’ascolto. La soglia non identifica da sola un disturbo.');
      tone = 'fuori';
    }
  } else {
    const all = [...airSigns.slice(1), ...roughSigns];
    const count = bad(all);
    title = count === 0 ? (near(all) ? 'Vocale: misure entro le soglie o poco oltre' : 'Vocale: quattro misure su 4 entro le soglie') : count === 1 ? 'Vocale: una misura su 4 oltre la soglia' : `Vocale: ${count} misure su 4 oltre la soglia`;
    tone = count === 0 ? (near(all) ? 'limite' : 'ok') : 'fuori';
  }

  if (!indices && [v.gne, v.cpps, v.jitterPpq5, v.hnr].some(n => !Number.isFinite(n))) {
    title = 'Vocale: profilo incompleto';
    tone = 'limite';
    points.push('Alcune misure non sono disponibili. Non interpretare i valori mancanti come risultati entro soglia.');
  }
  if (indices) points.push('Il riferimento ABI proviene da VOXplot 2.9. Non è una soglia clinica verificata in questa app.');
  if (air) {
    points.push('Alcuni indici suggeriscono una possibile **componente soffiata**. Anche il rumore può influenzarli.');
    checks.push('All’ascolto, valuta il **soffio (B del GIRBAS)** e se la voce si stanca a fine frase.');
  } else if (Number.isFinite(v.gne) || indices) points.push('Non emergono indicazioni nette di soffio dagli indici disponibili.');
  if (rough) {
    points.push('Il **segnale è meno regolare** del riferimento. Controlla che i cicli siano riconoscibili.');
    checks.push('All’ascolto, valuta la **ruvidità (R del GIRBAS)**.');
  } else if (Number.isFinite(v.jitterPpq5)) points.push('Nel tratto misurato non spiccano irregolarità tra cicli.');

  if (v.breaksDegree > 0) {
    points.push(`Durante la vocale la voce **si interrompe** per il ${fmt(v.breaksDegree, 1)}% del tempo.`);
    checks.push('Riascolta le interruzioni: con pause o respiri l’esame va rifatto, se sono involontarie vanno descritte.');
  }
  if (view && (view.subharmonics.between > 0.3 || view.subharmonics.doubled > 0.4)) {
    points.push('Lo spettrogramma suggerisce **subarmoniche**: i cicli si alternano a due a due. L’F0 letta potrebbe essere la metà di quella che senti.');
    checks.push('Confronta l’altezza letta con quella che percepisci. Con subarmoniche marcate jitter e shimmer non sono affidabili.');
  }

  const age = exam.person?.birthYear ? new Date(exam.time).getFullYear() - exam.person.birthYear : null;
  const range = F0_RANGES[exam.person?.sex];
  if (Number.isFinite(v.f0Mean)) {
    if (range && (age === null || (age >= 18 && age <= 65))) {
      const [low, high] = range;
      const place = v.f0Mean < low ? 'più grave' : v.f0Mean > high ? 'più acuta' : null;
      points.push(
        place
          ? `L’altezza media (${fmt(v.f0Mean, 0)} Hz) è **${place} del consueto** per ${exam.person.sex === 'male' ? 'un uomo adulto' : 'una donna adulta'} (${low}–${high} Hz).`
          : `L’altezza media (${fmt(v.f0Mean, 0)} Hz) è nell’intervallo consueto (${low}–${high} Hz).`
      );
    } else points.push(`Altezza media della vocale: ${fmt(v.f0Mean, 0)} Hz.`);
  }
  if (Number.isFinite(v.jitterPpq5) && (v.voicedShare < 0.7 || v.hnr < 7)) {
    checks.push('La voce è molto irregolare: **non basarti su jitter e shimmer**, guarda CPPS e spettrogramma.');
  }
  if (tone !== 'ok') checks.push('Se la disfonia dura da più di 4 settimane, o ci sono segni d’allarme, serve la visita foniatrica/ORL con laringoscopia.');
  if (tone === 'ok') checks.push('Valori entro le soglie **non escludono un disturbo**: confrontali con l’ascolto e con ciò che riferisce la persona.');
  return { title, tone, points, checks };
}
