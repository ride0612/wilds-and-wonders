/* 绝不认书 · 水浒卷 | 梁山泊
 * Original score and procedural foley. No files, fetches or simulation RNG. */
(function (G) {
  'use strict';
  const Folio = G.Folio = G.Folio || {};
  const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
  const rate = n => 2 ** (n / 12);
  const hz = n => 440 * rate(n - 69);
  const TAU = Math.PI * 2;
  const SR = 24000;

  // D gong and B yu share these five tones. F stands for F sharp.
  // One cell = one eighth note, dash = sustain, dot = breath.
  const tones = { l:57, m:59, d:62, e:64, f:66, a:69, b:71, D:74, E:76, F:78, A:81 };
  const strings = {
    d: [38, 50, 57, 62, 66], e: [40, 52, 59, 64, 69],
    f: [42, 54, 59, 62, 66], a: [45, 52, 57, 62, 64], b: [35, 47, 54, 59, 62]
  };
  function piece(title, bpm, beats, mode, bass, song) {
    return { title, bpm, beats, mode, bass: bass.replace(/ /g, ''), bars: song.split(' ') };
  }
  const plans = {
    menu: piece('烟波八百里', 76, 4, '宫', 'dabe dfad dfeb aedd befd baed',
      '.d-efa-- b-a-e--. fed-m-d- e---..la d-ef-a-b D-b-a-f- e---d-em d----... ' +
      'a--bDa-f e-fed--- e--fab-D b---..ma a-f-ed-e f-a-b--a f-edm-l- d-----.. ' +
      'm-d-ef-- b-a-fe-d f---a-b- D---ba-f d-m-d-ef a--fe--d e--.m-l- d----...'),
    story: piece('夜渡书卷', 62, 4, '羽', 'bfed baeb daeb fedb bdfb eafb',
      '..m--d-e f----ed- e--.d-m- d----..l m--d-f-e d-l--... .e---d-l m----... ' +
      'd-f-a--b a----fe- e-fed-me d---m-.. f---ed-f a-f--e-d d-m-l--d m-----.. ' +
      '.m-d-e-f a----f-d f-e-d--l m---..md e--f-a-e d--m-l-d f-ed-m-l m----...'),
    prepare: piece('聚义点兵', 94, 3, '宫', 'daef beda daeb fadd bfea dbad',
      'd-ef-a e-d--l e-f-a- f--em- m-df-a b-a-f- d-em-l d---.. ' +
      'a-bD-f e--.la b-affe d-m--. f-a-bD a-fed- m-de-l d---.. ' +
      'm-d-e- f-ad-f b-a-fe a---.l d-f-a- f-edm- l-em-l d----.'),
    combat: piece('芦荡伏兵', 112, 4, '羽', 'bdea bfeb bdfe aefb edbf beab',
      'm-mdf--e d-fa-.fd e-fab-a- e---.dl- m-d-f-a- b-a-f-de f-edm-l- m--.lm-d ' +
      'b-baf-d- a-f-D--b f-a-bD-f e---.ef- a-abD-a- b-a-fed- f-edm-dl m---..lm ' +
      'e--fa-b- D--ba-f- d-f-b--a f---..ed m-md-f-a b--afe-d a-fed-el m---..l-'),
    finale: piece('雷火破阵', 126, 4, '羽', 'bbdf eafb bdea dfeb fdeb dafb',
      'm.f-mdf- b-abf-ed d.faD--b a-f-d--. e-efab-D E-Db-a-e f-fa-fde m--.lm-d ' +
      'b.ba-fab D-a-f-d- e-feab-D E--Dba-f D-DFE-Db a-f-b-a- e-fed-l- m---.dm- ' +
      'f--a-f-e d-f-a--D E--Dba-f b---..ba D-baD-a- E-Db-af- f-edm-dl m--.lm-d'),
    victory: piece('杏黄旗上', 96, 4, '宫', 'ddae bfad dbef aedd',
      'd-faD--b a-D-F--E D--ba-f- e---.efa b--aD-ba f-a-b-D- E-Dba-fe d-----.. ' +
      'a--ba-f- d--md-f- e--fa-b- a-f--d-e a-f-ed-l e-f-a-fe d-em-l-m d-----..'),
    defeat: piece('风雪归途', 66, 4, '羽', 'bfea debb dbfa bedb',
      'f---ed-m d-----.. e---d-el l----... d-e-f--d e---.d-l m--d-m-l m-----.. ' +
      'd--fa--f b-a-f--d f---ed-m l----.ld m--d-f-d e---d--l d-m--l-d m-----..')
  };

  function score(name, index, play) {
    const { bpm, beats, bars, bass } = plans[name];
    const bar = index % bars.length, phrase = bar >> 3, k = bar % 8;
    const beat = 60 / bpm, c = strings[bass[bar]], melody = bars[bar];
    const boss = name === 'finale', war = boss || name === 'combat';
    const story = name === 'story', elegy = name === 'defeat', prepare = name === 'prepare';
    const victory = name === 'victory', quiet = story || elegy;
    const thin = phrase === 2 && k < 4;
    const note = (type, at, pitch, len, level, pan = 0, scoop = 0) =>
      play(type, at * beat, pitch, len * beat, level, pan, 0, scoop);
    const lead = war ? (thin ? 'xiao' : boss || phrase === 1 ? 'hu' : 'pipa') :
      prepare ? (phrase === 1 ? 'xiao' : 'pipa') : elegy ? (phrase ? 'xiao' : 'qin') :
      victory ? (phrase ? 'zheng' : 'hu') : phrase === 1 ? 'zheng' : 'xiao';
    const pluck = ['zheng','qin','pipa'].includes(lead);
    for (let i = 0; i < melody.length; i++) {
      const pitch = tones[melody[i]];
      if (!pitch) continue;
      let span = 1;
      while (melody[i + span] === '-') span++;
      const at = i / 2 + (i % 2 ? .022 : 0) + .016;
      const power = (war ? .133 : quiet ? .109 : .118) * (i === 0 || span >= 3 ? 1 : .82);
      const scoop = span >= 2 && (bar + i) % 3 === 0 ? (pluck ? .42 : 1.35) : 0;
      note(lead, at, pitch, pluck ? .57 + span * .34 : span * .5 - .09, power, -.13, scoop);
      if (war && !thin && (i === 0 || span >= 3))
        note(lead === 'hu' ? 'pipa' : 'hu', at + .023, pitch - 12, span * .49, .077, .24);
      if (lead === 'pipa' && span >= 3 && k % 2)
        for (let r = 1; r < span * 2 - 1; r++)
          note('pipa', at + r * .245, pitch, .32, .054 * (r % 2 ? .78 : 1), -.18);
      // A short answering grace before the held notes of the second half.
      if (span >= 3 && i >= 1 && (k === 1 || k === 5)) {
        const lower = Object.values(tones).reverse().find(n => n < pitch);
        if (lower) note(lead, at - .135, lower, .115, power * .62, -.12);
      }
    }

    // The bass rings across the bar. Leave space around the narrator.
    note('qin', 0, c[0], beats * .94, war ? .15 : .115, -.08);
    note('silk', .025, c[1], beats - .08, quiet ? .043 : .059, -.32);
    if (!quiet || k % 2 === 0) note('silk', .09, c[2], beats - .15, .041, .46);
    if (!war) {
      const pattern = quiet ? (k % 2 ? [2,0,0,0,3,0,1,0] : [1,0,2,0,0,3,0,0]) :
        prepare ? [1,2,0,3,0,2] : k % 2 ? [2,0,3,4,0,2,1,0] : [1,0,2,0,3,4,2,0];
      pattern.forEach((degree, i) => {
        if (!degree || (thin || k === 7) && i > 3) return;
        note('zheng', i * .5 + .058, c[degree], 1.7, (quiet ? .047 : .057) * (i % 2 ? .72 : 1), .36);
      });
      if (k === 3 || k === 7) {
        const response = quiet ? [3,2] : [1,2,3,4];
        response.forEach((degree, j) => note('zheng', beats - 1 + j * (quiet ? .48 : .21),
          c[degree] + 12, 1.24, quiet ? .027 : .038, .52 - j * .14));
      }
      if (story && k % 4 === 0) note('wind', 0, 56, 3.85, .039, .38);
      if (story && (k === 3 || k === 6)) note('oar', 1.13, 57, 1.64, .036, -.48);
      if (prepare && !thin) note('wood', k % 2 ? 1.5 : 0, 58, .35, .052, .27);
      if (victory && !phrase) note('drum', 0, 38, 1.5, .112);
      if (victory && bar === 0) note('gong', .08, 60, 3, .085, .24);
      return;
    }

    // Rapid picked strings change from 3+3+2 to a half-time call and response.
    const strokes = thin ? [0,1.5,3] : boss ? [0,.5,.75,1.5,2,2.5,3,3.5] :
      k % 2 ? [0,1,1.5,2.5,3] : [0,.5,1.5,2,3,3.5];
    strokes.forEach((at, j) => {
      const accent = at === 0 || at === 1.5 || at === 3;
      note('pipa', at, c[accent ? 1 : 2 + j % 2], accent ? .55 : .36, accent ? .097 : .071, .38);
      if (accent) note('qin', at + .025, c[2], .6, .071, -.49);
    });
    const drums = thin ? [0, 3] : k === 7 ? [0, 1.5, 2.5, 2.75, 3, 3.25, 3.5, 3.75] :
      boss ? [0, .75, 1.5, 2, 3, 3.5] : k % 2 ? [0, 2, 2.5, 3.5] : [0, 1.5, 3];
    drums.forEach((at, j) => note('drum', at, j ? 40 + (j % 3) * 3 : 36,
      j ? .72 : 1.42, j ? .086 + (j % 2) * .032 : .178, j % 2 ? .17 : -.14));
    if (!thin) for (const at of [1, 3]) note('wood', at, 54, .37, .083, -.36);
    if (k === 0 && !thin) note('gong', .085, boss ? 59 : 57, 3.82, boss ? .083 : .057, .32);
    if (k === 7) note('rise', 2, 60, 2, .075, .35);
  }

  // One sample per six semitones. A pluck has a sharp nail transient and
  // independently decaying upper partials; the xiao acquires vibrato late.
  const instruments = {
    qin: [4, .006, .97, [1, .58, .32, .17, .12, .044, .058, .032]],
    zheng: [3.3, .004, 1.39, [.91, .63, .41, .18, .09, .14, .096, .048, .062, .033]],
    pipa: [1.65, .003, 3.46, [.79, .72, .45, .16, .24, .21, .09, .1, .066, .051, .04]],
    bell: [2.9, .008, 1.57, [1, .11, .035]],
    xiao: [5, .071, .105, [1, .225, .125, .059, .026, .015]],
    silk: [5.4, .31, .135, [.83, .37, .24, .19, .12, .12, .078, .069, .037, .034, .023]],
    hu: [4.2, .043, .235, [.79, .53, .4, .22, .25, .18, .108, .1, .075, .05, .035, .018]]
  };
  function random(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2147483648 - 1;
    };
  }
  function table(partials, frequency, from, to) {
    const data = new Float32Array(2049);
    for (let j = from; j < to && frequency * (j + 1) < SR * .35; j++)
      for (let i = 0; i < 2048; i++)
        data[i] += partials[j] * Math.sin(TAU * (j + 1) * i / 2048 + j * j * 1.73);
    data[2048] = data[0];
    return data;
  }
  function sample(data, phase) {
    const i = phase | 0;
    return data[i & 2047] + (phase - i) * (data[(i & 2047) + 1] - data[i & 2047]);
  }
  const sine = table([1], 1, 0, 1);
  function mono(ctx, seconds) {
    const length = Math.floor(SR * seconds);
    return ctx ? ctx.createBuffer(1, length, SR) :
      new G.AudioBuffer({ numberOfChannels: 1, length, sampleRate: SR });
  }
  function instrument(ctx, type, n) {
    const [seconds, attack, decay, partials] = instruments[type];
    const buffer = mono(ctx, seconds);
    const data = buffer.getChannelData(0), frequency = hz(n);
    const low = table(partials, frequency, 0, 2), high = table(partials, frequency, 2, partials.length);
    const bowed = type === 'silk' || type === 'hu';
    const wind = type === 'xiao';
    const bell = type === 'bell', noise = random(n);
    // Use recursive envelopes and interpolated wavetables even for the LFO.
    // Initial click can require ten different samples before the first frame.
    const step = frequency * 2048 / SR, vibrato = (4.65 + n % 5 * .19) * 2048 / SR;
    const fall = Math.exp(-decay / SR), soften = Math.exp(-4 / SR);
    const upper = Math.exp(-2.9 / SR), top = Math.exp(-6.4 / SR), transient = Math.exp(-95 / SR);
    let phase = 0, phase2 = 321, phase3 = 1307, breath = 0;
    let amp = 1, edge = 1, hammer = .125, small = .265, tiny = .115;
    for (let i = 0; i < data.length; i++) {
      const t = i / SR, onset = Math.min(1, t / attack);
      const vib = (wind || bowed) ? sample(sine, vibrato * i) * (wind ? .0053 : .0045) * clamp((t - .14) * 3) : 0;
      phase += step * (1 + vib - (wind ? .012 * (1 - onset) : 0));
      phase2 += step * (bowed ? 1.0052 - vib * .49 : 1.00125);
      phase3 += step * (.995 + vib * .65);
      const brightness = bowed || wind ? .43 + .49 * onset : edge;
      edge *= soften;
      let a = sample(low, phase) + sample(high, phase * (wind || bowed ? 1 : 1.0014)) * brightness;
      if (bowed) {
        a = a * .55 + .38 * sample(low, phase2) + .32 * sample(low, phase3) +
          brightness * (.39 * sample(high, phase2) + .28 * sample(high, phase3));
      } else if (bell) {
        a += small * sample(sine, step * 2.76 * i) + tiny * sample(sine, step * 5.4 * i);
        small *= upper;
        tiny *= top;
      } else if (!wind) {
        a = .78 * a + .28 * sample(low, phase2);
      }
      breath = .59 * breath + .41 * noise();
      a += breath * (wind ? .074 + .18 * (1 - onset) : bowed ? .032 : hammer * 1.64);
      hammer *= transient;
      data[i] = a * onset * amp * Math.min(1, (seconds - t) * 5);
      amp *= fall;
    }
    return buffer;
  }

  // A damped metal plate, a wooden clapper and the skin of the tanggu.
  // The gong drops in pitch as its modes settle at different rates.
  function percussion(ctx, type) {
    const seconds = { gong: 2.8, wind: 3.4, rain: 3.5, oar: 1.62,
      wood: .31, drum: 1.35, air: 2, rise: 1, leaf: .52 }[type] || .55;
    const buffer = mono(ctx, seconds), data = buffer.getChannelData(0);
    const noise = random(7114), drops = random(403);
    let lo = 0, hi = 0, deep = 0, drip = 0, freq = 0, phase = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / SR, x = noise();
      lo += .076 * (x - lo);
      hi += .56 * (x - hi);
      deep += .022 * (lo - deep);
      let a;
      if (type === 'drum') {
        const p = TAU * 73.42 * t + 3.7 * (1 - Math.exp(-t * 57));
        a = (Math.sin(p) + .47 * Math.sin(1.57 * p) * Math.exp(-3 * t)
          + .24 * Math.sin(2.135 * p) + (1.5 * lo + .31 * hi) * Math.exp(-35 * t)) * Math.exp(-4.1 * t);
      } else if (type === 'steel') {
        // A sharp scrape, two nearly coincident flexible modes, then a
        // quieter inharmonic ring. The pitch is varied between contacts.
        const p=TAU*1167*t+.74*(1-Math.exp(-50*t));
        a=1.9*(hi-lo)*Math.exp(-136*t)+(.37*Math.sin(p)+.26*Math.sin(1.014*p))*Math.exp(-17*t)
          +(.28*Math.sin(2.71*p)+.2*Math.sin(4.14*p))*Math.exp(-29*t);
      } else if (type === 'swish') {
        const focus=Math.exp(-((t-.076)**2)/.0023);
        a=(2.36*lo+.83*(hi-lo)+.21*(x-hi)*focus)*focus;
      } else if (type === 'wood') {
        const p = TAU * 473 * t;
        a = (Math.sin(p) + .62 * Math.sin(1.86 * p) + hi) * Math.exp(-35 * t);
      } else if (type === 'gong') {
        const p = TAU * 168 * t + 17 * (1 - Math.exp(-8 * t));
        a = (Math.sin(p) * .59 + .32 * Math.sin(1.014 * p) + .39 * Math.sin(1.527 * p)
          + .28 * Math.sin(2.37 * p) + Math.exp(-.82 * t) * (.35 * Math.sin(3.48 * p)
          + .23 * Math.sin(5.34 * p) + .135 * Math.sin(7.17 * p) + .19 * Math.sin(7.223 * p)
          + .124 * Math.sin(9.64 * p) + .09 * Math.sin(12.32 * p) + .065 * hi)) *
          Math.exp(-1.16 * t) * Math.min(1, .32 + t * 6);
      } else if (type === 'wind') {
        const swell = .73 + .19 * Math.sin(t * 5.8) + .08 * Math.sin(t * 13);
        a = (2.1 * deep + .6 * lo + .08 * hi) * swell * Math.min(1, Math.sqrt(t * 3), seconds - t);
      } else if (type === 'rain' || type === 'oar') {
        const row = type === 'oar';
        if (drops() > (row ? .9981 : .993)) {
          drip = row ? .16 + .13 * drops() : .155 + .139 * drops();
          freq = (row ? 490 : 1880) * (1 + .62 * drops());
          phase = 0;
        }
        phase += freq * 2048 / SR;
        if (row) freq = Math.min(6500, freq * 1.0012);
        drip *= row ? .997 : .983;
        const water = sample(sine, phase) * drip;
        if (row) {
          const pull = Math.min(1, t * 9) * Math.exp(-t * 2.8);
          const lift = Math.max(0, 1 - Math.abs(t - .78) * 4.4);
          const wake = Math.max(0,t-.76);
          a = (lo * 1.95 + hi * .19 + water) * pull + (lo * .81 + hi * .11 + water * 1.5) * lift
            + water * Math.min(1,wake*8) * Math.exp(-wake*3);
        } else {
          // Tiny, irregular impacts on the boat canopy over a bed of fine rain.
          const tap = .68 * water + drip * (hi + .49 * sample(sine, phase * .41));
          a = ((.058 * x + .12 * hi + .26 * lo) * (.9 + .12 * Math.sin(4.8 * t)) + tap) *
            Math.min(1, t * 14, (seconds - t) * 1.6);
        }
      } else if (type === 'leaf') {
        const flick = Math.max(0, 1 - Math.abs(t - .135) * 7.5);
        const land = Math.max(0, 1 - Math.abs(t - .285) * 27);
        a = (hi * .68 + .23 * x) * (flick + land * .73) + lo * 2.7 * land;
      } else if (type === 'air' || type === 'rise') {
        a = (.52 * (x - hi) + .6 * (hi - lo)) * (type === 'rise' ? t ** 3 : Math.exp(-2.55 * t));
      } else if (type === 'brush') {
        a = (.89 * (hi - lo) + .47 * Math.sin(TAU * 177 * t) * Math.exp(-24 * t)) * Math.exp(-19 * t);
      } else a = (lo * 1.7 + .44 * (hi - lo)) * Math.exp(-8 * t);
      data[i] = a * Math.min(1, t * 330, (data.length - i) / 190);
    }
    return buffer;
  }
  function hall(ctx) {
    const reverb = ctx.createConvolver(), sr = ctx.sampleRate;
    const ir = ctx.createBuffer(2, Math.floor(sr * 1.82), sr), noise = random(164);
    for (let ch = 0; ch < 2; ch++) {
      const a = ir.getChannelData(ch);
      let low = 0;
      for (let i = Math.floor(.024 * sr); i < a.length; i++) {
        low += .34 * (noise() - low);
        a[i] = low * Math.exp(-3.54 * i / sr) * Math.min(1, (i / sr - .024) * 22);
      }
      for (const ms of [32, 58, 101, 149]) a[Math.floor((ms + ch * 9) * .001 * sr)] += 3.4;
    }
    reverb.buffer = ir;
    return reverb;
  }


  // Minimum spacing in seconds. The shared battle budget leaves UI chimes free.
  const gaps = {
    hover: .11, click: .045, error: .23, start: .55, buy: .075, roll: .13,
    xp: .09, lock: .11, sell: .09, move: .075, equip: .14, merge: .31,
    legendary: .72, pick: .22, open: .24, win: .7, loss: .7,
    slash: .092, arrow: .105, bolt: .11, cast: .18, heal: .19,
    shield: .17, crit: .145, death: .17, clash:.106, guard:.153, strike:.118,
    cannon:.27, thunder:.26, volley:.185,
    paper: .19, drum: .12, gong: .85, wind: 2.7, oar: .87, rain: 2.9, bamboo: .95, 'bamboo-cut': .95
  };
  const battle = new Set(['slash', 'arrow', 'bolt', 'cast', 'heal', 'shield', 'crit', 'death',
    'clash','guard','strike','cannon','thunder','volley']);
  // A single mapping for live battles, replays, exhibitions and the offline
  // film renderer. Aim the sound at the screen position after camera travel.
  Folio.combatCue = (audio,e,u,pos,lens)=>{
    let name;
    switch(e.type){
      case 'release':
        name=e.muzzle?e.fx:u?.id==='ember'?'cannon':u?.id==='frost'&&e.fx==='burst'?'thunder':
          e.fx==='chain'||e.fx==='burst'?'bolt':e.fx;
        break;
      case 'cast': name='cast';break;
      case 'damage':
        if(e.crit)name='crit';
        else if(e.blocked>=e.amount)name='guard';
        else if(e.kind==='skill')name='strike';
        else if(e.kind==='attack')name='clash';
        break;
      case 'stun': name='thunder';break;
      case 'heal': if(e.kind!=='attack')name='heal';break;
      case 'shield':case 'death':name=e.type;break;
      case 'overtime':name='gong';break;
    }
    if(name)audio.sfx(name,pos?clamp((pos.x-(lens?.x??800))*(lens?.zoom||1)/800,-.92,.92):0);
  };
  function effect(name, play, variation) {
    const hit = (type, n, gain, len, at = 0, slide = 0, pan = 0) =>
      play(type, at, n, len, gain, pan, slide);
    const run = (type, notes, step, len, gain, delay = 0) =>
      notes.forEach((n, j) => hit(type, n, gain * (1 - j * .045), len,
        delay + step * j, 0, (j - (notes.length - 1) / 2) * .085));
    const paper = (at, n = 60, gain = .16) => hit('page', n, gain, .17, at, -5);
    switch (name) {
      case 'bamboo-cut':
      case 'bamboo':
        hit('wood', 48, .175, .34);
        hit('wood', 59, .144, .15, .49);
        if(name==='bamboo')hit('wood', 59, .144, .15, .68);
        break;
      case 'paper':
        paper(0, 66 + variation, .105);
        hit('leaf', 60 + variation, .162, .48, .021, -1.7);
        break;
      case 'drum':
        hit('drum', 37 + variation, .244, 1.03);
        hit('wood', 49, .061, .13, .008);
        break;
      case 'gong':
        hit('gong', 60, .147, 2.64);
        hit('brush', 52, .079, .12);
        break;
      case 'wind': hit('wind', 60, .098, 3.12); break;
      case 'oar':
        hit('wood', 39, .086, .16);
        hit('oar', 60 + variation, .151, 1.39, .024);
        break;
      case 'rain': hit('rain', 60, .097, 3.38); break;
      case 'hover': hit('zheng', 78, .038, .088); break;
      case 'click': paper(0, 68, .14); hit('zheng', 74, .081, .098, 0, -.45); break;
      case 'error': run('qin', [51, 47], .086, .19, .14); break;
      case 'start':
        hit('drum', 38, .19, 1);
        run('pipa', [50, 57, 62], .105, .52, .122);
        run('bell', [69, 74], .12, 1, .071, .11);
        break;
      case 'buy': run('bell', [78, 83], .066, .32, .084); hit('zheng', 62, .12, .27); break;
      case 'roll':
        for (let j = 0; j < 4; j++) paper(j * .05, 54 + 4 * j, .18);
        run('zheng', [59, 64, 69], .055, .18, .068);
        break;
      case 'xp': run('zheng', [66, 71, 78], .059, .39, .118); break;
      case 'lock': paper(0, 48); hit('brush', 67, .16, .1, .064); hit('bell', 71, .098, .124, .06); break;
      case 'sell': run('bell', [86, 81, 74], .046, .29, .083); paper(.09); break;
      case 'move': paper(0, 63, .116); hit('qin', 54, .13, .16, .025, -4); break;
      case 'equip':
        hit('brush', 59, .15, .17);
        run('zheng', [57, 69], .057, .3, .133);
        hit('bell', 76, .082, .53, .094);
        break;
      case 'merge':
        hit('air', 65, .084, .73);
        run('zheng', [57, 62, 66, 69, 74], .055, .72, .13);
        run('bell', [78, 81], .102, 1.02, .079, .21);
        break;
      case 'legendary':
        hit('rise', 75, .144, .42);
        run('zheng', [50, 57, 62, 66, 69, 74], .069, .86, .123);
        hit('drum', 38, .19, .94, .4);
        run('pipa', [50, 57, 66], .024, 1.05, .105, .41);
        run('bell', [78, 81, 86], .089, 1.25, .076, .42);
        break;
      case 'pick': run('qin', [62, 69, 71], .07, .43, .126); hit('bell', 81, .079, .64, .165); break;
      case 'open': paper(0, 48); paper(.09, 59); run('zheng', [50, 57, 64, 69], .071, .52, .092); break;
      case 'win':
        run('pipa', [62, 66, 69, 74], .121, .46, .123);
        run('bell', [81, 86], .14, 1, .082, .245);
        hit('drum', 38, .133, .86, .36);
        break;
      case 'loss': run('qin', [66, 62, 59], .167, .85, .143); hit('hu', 47, .09, .89, .31); break;
      case 'slash': hit('swish',61+variation,.205,.158,0,-7);break;
      case 'guard': hit('wood',44+variation,.149,.18);hit('steel',52+variation,.071,.18,.008,-2);break;
      case 'clash': hit('steel',57+variation,.129,.27);hit('brush',50+variation,.112,.15,0,-5);break;
      case 'strike': hit('drum',43+variation,.173,.32,0,-5);hit('steel',51+variation,.119,.32);
        hit('swish',49,.105,.26,.009,-8);break;
      case 'volley': for(let j=0;j<3;j++)hit('swish',69+j,.12,.124,j*.041,4,j*.13-.13);break;
      case 'thunder': hit('air',68,.118,.41,0,-12);hit('drum',34,.134,.47,.025,-6);break;
      case 'cannon': hit('brush',40,.218,.27,0,-9);hit('drum',33,.194,.56,0,-5);
        hit('air',56,.135,.43,.015,-8);break;
      case 'arrow': hit('page', 70 + variation, .185, .18, 0, 7); hit('zheng', 59 + variation, .047, .115, 0, -6); break;
      case 'bolt': hit('bell', 81 + variation, .064, .144, 0, -10); hit('air', 67, .067, .23); break;
      case 'cast': hit('page', 49, .16, .28, 0, 15); run('zheng', [59, 66, 74], .057, .34, .091); break;
      case 'heal': run('bell', [74, 78, 81], .075, .49, .062); hit('xiao', 69, .054, .36, 0, 1); break;
      case 'shield': hit('brush', 50, .183, .22); run('bell', [59, 66], .012, .39, .079); break;
      case 'crit': hit('drum', 49 + variation, .189, .29); hit('brush', 63, .208, .16); hit('bell', 83, .058, .23, .022, -5); break;
      case 'death': hit('drum', 36, .123, .46, 0, -6); hit('page', 51, .148, .38, 0, -12); hit('qin', 59, .091, .42, 0, -13); break;
    }
  }


  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  function gain(ctx, level, output) {
    const node = ctx.createGain();
    node.gain.value = level;
    if (output) node.connect(output);
    return node;
  }
  function fade(node, value, time, smoothing = .016) {
    node.gain.setTargetAtTime(value, time, smoothing);
  }
  function changeState(ctx, method) {
    try {
      const result = ctx[method]();
      if (result) result.catch(() => {});
    } catch (_) { /* restricted audio host */ }
  }

  Folio.Sound = class Sound {
    constructor() {
      this._options = { music: .35, effects: .65, muted: false };
      this._name = 'menu';
      this._ctx = null;
      this._track = null;
      this._bookmarks = Object.create(null);
      this._bank = new Map();
      this._last = new Map();
      this._bursts = [[], []];
      this._voices = [];
      this._variant = 0;
      this._paused = this._disposed = false;
      this._visibility = () => this._sync();
      // An AudioBuffer alone cannot play. Prepare one timbre per idle slice
      // on the title screen, without constructing or resuming an AudioContext.
      if (G.requestIdleCallback && G.AudioBuffer && G.AudioContext) {
        const queue = [['zheng', 74], ['page', 68], ['zheng', 78], ['leaf', 60]];
        for (const name of ['menu', 'prepare', 'story', 'combat', 'finale']) {
          score(name, 0, (type, at, pitch) => queue.push([type, pitch]));
        }
        const warm = () => {
          this._idle = undefined;
          if (this._ctx || this._disposed) return;
          try {
            const before = this._bank.size;
            while (queue.length && this._bank.size === before) this._sample(...queue.shift());
            if (queue.length) this._idle = G.requestIdleCallback(warm);
          } catch (_) { /* Older hosts require context.createBuffer at unlock. */ }
        };
        this._idle = G.requestIdleCallback(warm);
      }
    }

    unlock() {
      if (this._disposed) return;
      const Audio = G.AudioContext || G.webkitAudioContext;
      if (!Audio) return;
      if (!this._ctx) {
        try {
          const ctx = this._ctx = new Audio();
          this._master = gain(ctx, 0, ctx.destination);
          // Unity through the working range, soft knee for simultaneous accents.
          const limit = ctx.createWaveShaper(), curve = new Float32Array(4097);
          for (let i = 0; i < curve.length; i++) {
            const x = (i / 2048 - 1) * 3;
            curve[i] = Math.abs(x) < .64 ? x :
              Math.sign(x) * (.64 + .31 * Math.tanh((Math.abs(x) - .64) / .31));
          }
          limit.curve = curve;
          limit.connect(this._master);
          // Suppress subsonic displacement from stacked impact envelopes.
          const lowCut = ctx.createBiquadFilter();
          lowCut.type = 'highpass';
          lowCut.frequency.value = 27;
          lowCut.Q.value = -3;
          lowCut.connect(limit);
          const dry = gain(ctx, 1 / 3, lowCut);
          const space = hall(ctx);
          space.connect(gain(ctx, .42, dry));
          this._music = gain(ctx, this._options.music, dry);
          this._effects = gain(ctx, this._options.effects, dry);
          this._music.connect(space);
          this._effects.connect(gain(ctx, .53, space));
          G.document?.addEventListener('visibilitychange', this._visibility);
          this._sync();
        } catch (_) {
          G.document?.removeEventListener('visibilitychange', this._visibility);
          if (this._ctx) changeState(this._ctx, 'close');
          this._ctx = this._track = this._music = this._effects = this._master = null;
          this._sleeping = undefined;
          this._bank.clear();
        }
      } else if (!this._sleeping && this._ctx.state !== 'running') {
        changeState(this._ctx, 'resume');
      }
    }

    mix({ music, effects, muted } = {}) {
      const o = this._options;
      if (Number.isFinite(music)) o.music = clamp(music);
      if (Number.isFinite(effects)) o.effects = clamp(effects);
      if (typeof muted === 'boolean') o.muted = muted;
      if (!this._ctx) return;
      const now = this._ctx.currentTime;
      fade(this._music, o.music, now);
      fade(this._effects, o.effects, now);
      fade(this._master, this._sleeping || o.muted ? 0 : 1, now, .008);
    }

    pause(value) {
      this._paused = !!value;
      this._sync();
    }

    _sync() {
      const ctx = this._ctx;
      if (!ctx) return;
      const sleep = !!(this._paused || G.document?.hidden);
      if (sleep === this._sleeping) return;
      this._sleeping = sleep;
      clearTimeout(this._suspend);
      if (sleep) {
        clearInterval(this._pulse);
        fade(this._master, 0, ctx.currentTime, .006);
        this._suspend = setTimeout(() => {
          if (this._ctx === ctx && this._sleeping) changeState(ctx, 'suspend');
        }, 48);
      } else {
        changeState(ctx, 'resume');
        fade(this._master, this._options.muted ? 0 : 1, ctx.currentTime, .018);
        this._pump();
        this._pulse = setInterval(() => this._pump(), 100);
      }
    }

    scene(name) {
      if (!own(plans, name) || name === this._name) return;
      this._name = name;
      if (this._ctx && !this._sleeping) this._pump();
    }

    _sample(type, pitch) {
      const base = instruments[type] ? 6 * Math.round(pitch / 6) : type === 'drum' ? 38 : 60;
      const key = type + base;
      if (!this._bank.has(key)) {
        const buffer = instruments[type] ? instrument(this._ctx, type, base) : percussion(this._ctx, type);
        this._bank.set(key, { buffer, base });
      }
      return this._bank.get(key);
    }

    _play(bus, start, type, pitch, length, level, pan, bend = 0, scoop = 0) {
      const ctx = this._ctx;
      const { buffer, base } = this._sample(type, pitch);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const speed = rate(pitch - base);
      source.playbackRate.setValueAtTime(speed * rate(-scoop), start);
      if (scoop) source.playbackRate.exponentialRampToValueAtTime(speed, start + Math.min(.115, length * .31));
      if (bend) source.playbackRate.exponentialRampToValueAtTime(speed * rate(bend), start + length * .85);
      const out = gain(ctx, level);
      const stereo = ctx.createStereoPanner?.();
      if (stereo) {
        stereo.pan.value = clamp(pan, -1, 1);
        out.connect(stereo);
        stereo.connect(bus.node);
      } else out.connect(bus.node);
      source.connect(out);
      const sustained = type === 'hu' || type === 'xiao' || type === 'silk';
      const tail = type === 'silk' ? .66 : sustained ? Math.min(.18, length * .32) : Math.min(.24, length * .56);
      const end = start + length + tail;
      out.gain.setValueAtTime(level, start + length);
      out.gain.linearRampToValueAtTime(0, end);
      if (bus.sources) bus.sources.add(source);
      source.onended = () => {
        source.disconnect();
        out.disconnect();
        if (stereo) stereo.disconnect();
        if (bus.sources) {
          bus.sources.delete(source);
          if (bus.retired && !bus.sources.size) bus.node.disconnect();
        }
      };
      source.start(start);
      source.stop(end + .01);
    }

    _pump() {
      const ctx = this._ctx;
      if (!ctx || this._sleeping) return;
      const name = this._name;
      let track = this._track;
      const { bpm: tempo, beats } = plans[name];
      const duration = beats * 60 / tempo;
      if (!track || track.name !== name) {
        if (track) {
          // Re-enter long scenes at a new four-bar phrase on the next round.
          const next = 4 * Math.ceil(track.bar / 4);
          this._bookmarks[track.name] = next % plans[track.name].bars.length;
          track.retired = true;
          fade(track.node, 0, ctx.currentTime, .18);
          for (const source of track.sources) source.stop(ctx.currentTime + 1.36);
        }
        const bar = name === 'victory' || name === 'defeat' ? 0 : this._bookmarks[name] || 0;
        const node = gain(ctx, 0, this._music);
        fade(node, 1, ctx.currentTime, track ? .153 : .062);
        track = this._track = { name, node, bar, next: 0, sources: new Set() };
      }
      // Queue one whole bar ahead on the audio clock. After a long main-thread
      // stall restart at the next bar instead of dumping missed beats at once.
      if (track.next > ctx.currentTime + .52) return;
      const events = [];
      score(name, track.bar++, (type, at, pitch, ...rest) => {
        this._sample(type, pitch);
        events.push([at, type, pitch, ...rest]);
      });
      const start = Math.max(track.next, ctx.currentTime + .025);
      for (const [at, ...args] of events) this._play(track, start + at, ...args);
      track.next = start + duration;
    }

    sfx(name, pan = 0) {
      const ctx = this._ctx;
      if (!ctx || this._sleeping || this._options.muted || !this._options.effects || !own(gaps, name)) return;
      const now = ctx.currentTime;
      if (now - (this._last.get(name) ?? -1) < gaps[name]) return;
      const combat = battle.has(name), recent = this._bursts[+combat];
      while (recent.length && recent[0] < now - .18) recent.shift();
      if (recent.length >= (combat ? 4 : 7)) return;
      const hits = [];
      effect(name, (...hit) => hits.push(hit), [0, 1, -1, 2, -2][this._variant % 5]);
      // Keep multi-hit cues intact. Reserve room for a 14-note legendary cue.
      while (this._voices.length && this._voices[0] < now - .18) this._voices.shift();
      const capacity = combat ? 16 : 30;
      if (this._voices.length + hits.length > capacity) return;
      this._variant++;
      this._last.set(name, now);
      recent.push(now);
      const volume = 1 / Math.sqrt(1 + recent.length * .19);
      const side = Number.isFinite(pan) ? clamp(pan, -1, 1) : 0;
      const bus = { node: this._effects };
      for (const [type, at, pitch, len, level, position, bend] of hits) {
        this._voices.push(now);
        this._play(bus, now + .008 + at, type, pitch, len, level * volume, side + position, bend);
      }
    }

    dispose() {
      this._disposed = true;
      if (this._idle !== undefined) G.cancelIdleCallback?.(this._idle);
      clearInterval(this._pulse);
      clearTimeout(this._suspend);
      G.document?.removeEventListener('visibilitychange', this._visibility);
      if (this._ctx) changeState(this._ctx, 'close');
      this._ctx = this._track = this._music = this._effects = this._master = null;
      this._bank.clear();
    }
  };
})(globalThis);
