/* Shared ornament, heraldry, art references and text-safe UI primitives. */
(function (C) {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[<>&"']/g, k => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[k]));
  const path = d => '<path d="'+d+'"/>';
  const circle = (r,x=12,y=12) => '<circle cx="'+x+'" cy="'+y+'" r="'+r+'"/>';
  const solid = d => '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="'+d+'"/>';
  const ray = '<path d="m12 1 1.8 8.7L22 12l-8.2 2.3L12 23l-1.8-8.7L2 12l8.2-2.3Z" fill="currentColor" stroke="none"/>';
  const icons = {
    spark:ray,
    star:solid('M12 1.3l3.16 6.83 7.54.98-5.52 5.2 1.43 7.4L12 18l-6.61 3.7 1.43-7.4L1.3 9.1l7.54-.98Z'),
    crown:solid('M1 5l6 4 5-7 5 7 6-4-3 12H4Zm3.6 14h14.8l-.5 2H5.1Z'),
    close:path('M5 5l14 14M19 5 5 19'),
    back:path('m14 4-8 8 8 8M6 12h15'),
    next:path('m9 4 8 8-8 8'),
    arrow:path('M3 12h18m-6-6 6 6-6 6'),
    undo:path('M4 10h10a6 6 0 0 1 0 12h-3M10 4l-6 6 6 6'),
    home:path('M2 11 12 2l10 9M5 9v12h14V9m-9 12v-7h4v7'),
    settings:path('M10 2h4l.65 2.8 1.95.8L19 4.1l2.9 2.8-1.5 2.5.8 1.9L23 12v2l-2.1.6-.9 2 1.2 2.1-2.7 2.5-2.2-1.4-2 .7-.6 2H10l-.65-2-2.1-.8-2.25 1.4-2.6-2.7L3.8 16l-.7-2.1L1 13V10l2.5-.6.75-2L3 5.2l2.5-2.4 2.3 1.6 1.6-.6Z')+circle(3.65,12,12),
    book:path('M2 4q6-.4 10 3 4-3.4 10-3v15q-5.5-.4-10 2-4.5-2.4-10-2Zm10 3v14M5 8l4 1.2M5 12l4 1.2M19 8l-4 1.2'),
    help:circle(9.5)+path('M8.75 9a3.25 3.25 0 1 1 5 2.75q-1.75.9-1.75 2.5M12 17v.1'),
    music:path('M10 17V5l10-2v12M10 9l10-2')+'<ellipse cx="6.5" cy="17.5" rx="3.5" ry="2.8"/><ellipse cx="16.5" cy="15.5" rx="3.5" ry="2.8"/>',
    sound:path('M2 9h4l6-5v16l-6-5H2Zm14-1q4 4 0 8m3-11q7 7 0 14'),
    muted:path('M2 9h4l6-5v16l-6-5H2Zm14 0 6 6m0-6-6 6'),
    full:path('M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6'),
    shrink:path('M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6'),
    medal:path('M5 2h5l5 8M19 2h-5l-5 8')+circle(6.5,12,15.5)+solid('m12 11 1.2 3 3 .4-2.25 2.1.65 3L12 18l-2.6 1.5.65-3-2.25-2.1 3-.4Z'),
    trophy:path('M6 3h12v5q-.6 7-6 8-5.4-1-6-8ZM6 5H2q0 7 6 7M18 5h4q0 7-6 7M12 16v4m-5 1h10')+solid('m12 5 2 3-2 3-2-3Z'),
    time:circle(9.4)+path('M12 6v6l4 3'),
    timer:path('M5 3h14M5 21h14M7 3v4q0 2 5 5-5 3-5 6v3M17 3v4q0 2-5 5 5 3 5 6v3')+solid('m9 18 3-4 3 4Z'),
    coin:circle(9.3)+circle(6.8)+solid('m12 6.4 3.1 5.6-3.1 5.6L8.9 12Z'),
    purse:path('M9 7 6 2l6 1 6-1-3 5C24 13 23 22 12 22S0 13 9 7Zm-2 0h10')+solid('m12 10 2.8 4.5L12 19l-2.8-4.5Z'),
    roll:path('M20.7 10A9 9 0 0 0 5 6l-2 3m0-6v6h6M3.3 14A9 9 0 0 0 19 18l2-3m0 6v-6h-6'),
    xp:solid('M1 10 12 2l11 8-11-3.9ZM1 16l11-8 11 8-11-4Zm4 4 7-6 7 6-7-2Z'),
    lock:path('M5 10h14v11H5ZM7 10V7a5 5 0 0 1 10 0v3m-5 4v3'),
    open:path('M5 10h14v11H5ZM7 10V7a5 5 0 0 1 10 0m-5 7v3'),
    people:circle(3.4,9,7.9)+path('M2 20q0-7 7-7t7 7Zm13-9a3.5 3.5 0 0 0 0-7m2 10q5 .4 5 6h-3'),
    play:solid('M5 3 21 12 5 21Z'),
    pause:solid('M5 4h5v16H5Zm9 0h5v16h-5Z'),
    skip:solid('M2 4l11 8-11 8Zm10 0 10 8-10 8Z'),
    speed:path('m5 5 7 7-7 7m8-14 7 7-7 7'),
    health:solid('M12 21 3 12C-3 5 6-1 12 6 18-1 27 5 21 12Z'),
    mana:path('M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13ZM8 15q0 3 3 3'),
    chart:solid('M3 12h4v9H3ZM10 4h4v17h-4ZM17 8h4v13h-4Z'),
    stack:path('M2 7 12 2l10 5-10 5Zm0 5 10 5 10-5M2 17l10 5 10-5'),
    check:path('m3 12 6 6L21 5'),
    plus:path('M5 12h14M12 5v14'),
    minus:path('M5 12h14'),
    swap:path('M3 7h17l-4-4m5 14H4l4 4'),
    scout:path('M1.5 12C6 3 18 3 22.5 12 18 21 6 21 1.5 12Z')+circle(3.5),
    bag:path('M3 8h18l1 13H2ZM8 8V6a4 4 0 0 1 8 0v2m-4 3 2 3-2 3-2-3Z'),
    save:path('M3 3h14l4 4v14H3ZM7 3v6h9V3m-9 18v-7h10v7'),
    hand:path('M7 12V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6q0 4-3 7H9l-6-9q0-3 4 0Z'),
    pvp:solid('M3 1.8 6.9 3 18 15l1.8-1.8 1.4 1.4-2.4 2.5 3.5 3.5-1.8 1.8-3.5-3.5-2.4 2.4-1.4-1.4L15 18 3.4 6ZM21 1.8l-.4 4.3-6 6-2.2-2.4 4.8-6.6ZM9.4 12.5l2.4 2.6L9 18l1.8 1.9-1.4 1.4L7 19l-3.5 3.5-1.8-1.8L5.2 17l-2.4-2.5 1.4-1.4L6 15Z'),
    pve:solid('M1 2q4 5 9 4l2-3 2 3q5 1 9-4l-2 8-1 6-5 5v-4H9v4l-5-5-1-6Zm4 7 2 5h4l-2-3Zm14 0-4 2-2 3h4ZM10 19h4l-2 4Z'),
    draft:path('M3 9h18v12H3ZM2 6h20v4H2Zm10 0v15m0-15q-6 0-6-3t6 3q6-6 6-3t-6 3'),
    augment:path('M12 1 22 7v10l-10 6-10-6V7Z')+solid('m12 5 1.6 5.4L19 12l-5.4 1.6L12 19l-1.6-5.4L5 12l5.4-1.6Z'),
    grove:solid('M12 1c3 5 5 8 0 13-5-5-3-8 0-13ZM1 6C9 8 9 12 11 17 4 15 3 12 1 6Zm22 0c-8 2-8 6-10 11 7-2 8-5 10-11ZM3 16q8 0 9 4 1-4 9-4-2 5-8 5l-1 2-1-2q-6 0-8-5Z'),
    sun:solid('M12 0 15 6 21 3 18 9 24 12 18 15 21 21 15 18 12 24 9 18 3 21 6 15 0 12 6 9 3 3 9 6ZM12 7a5 5 0 1 0 .1 0Z')+circle(2),
    snow:path('M12 1v22M2.5 6.5l19 11m-19 0 19-11M9 3l3 3 3-3m-6 18 3-3 3 3M3 10l4-1-1-4m12 14-1-4 4-1M3 14l4 1-1 4M18 5l-1 4 4 1'),
    flame:solid('M9 1q9 4 7 11 3-1 3-5c9 16-14 21-16 8-1-5 4-6 4-10l2 5q3-4 0-9Zm3 11q-6 7 0 9 5-2 0-9Z'),
    luna:solid('M18 2C4 2 5 20 21 16 15 27 0 21 2 11 3 4 11-1 18 2Zm0 2 1 4 4 1-4 1-1 4-1-4-4-1 4-1Z'),
    fold:solid('M1 4Q8 4 11 9v13Q7 17 2 18Zm22 0q-7 0-10 5v13q4-5 9-4ZM12 0l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z'),
    guard:solid('M12 1 22 5l-1 8q-1 6-9 10-8-4-9-10L2 5Zm0 4v14q7-4 6-12Z'),
    ranger:path('M4 3q18 1 17 17M4 3l17 17M3 21 20 4m-5 0h5v5M3 16v5h5'),
    mage:solid('M12 0 19 10 12 24 5 10Zm0 5L9 10l3 8 3-8ZM1 4l2 9 5 6-3-9Zm22 0-2 9-5 6 3-9Z'),
    healer:solid('M9 2h6v7h7v6h-7v7H9v-7H2V9h7Zm3 6-2 4 2 4 2-4Z'),
    duelist:solid('M12 1 16 13 13 16 12 20 11 16 8 13ZM1 5l7 6 2 6-6-4ZM23 5l-7 6-2 6 6-4ZM4 16l6 3 2 4-6-3Zm16 0-6 3-2 4 6-3Z'),
    rogue:solid('M1 4 12 9 23 4 20 16l-4 2-4 5-4-5-4-2Zm4 5 2 5 4 1-2-4Zm14 0-4 2-2 4 4-1ZM6 1l6 3 6-3-6 6Z'),
    quill:solid('M2 22 6 14C6 9 14 1 23 1l-2 7-6 2 4 .3-4 5-6 .4-7 8Zm6-8L20 4 9 12Z'),
    flag:path('M4 22V3q5-3 9 0t8 0v11q-4 3-8 0t-9 0'),
    pin:path('M6 3h12l-3 5v3l4 4H5l4-4V8Zm6 12v7'),
    grid:path('M12 2 21 7v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10'),
    refresh:path('M3 12a9 9 0 1 0 3-6L3 9V3m0 6h6')+solid('M10 7v10l7-5Z'),
    trash:path('M3 6h18m-12 0V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7')
  };
  const augIcons = {front:'guard', back:'book',solo:'star',margin:'rogue',center:'mage',chorus:'people',blank:'quill',finish:'pvp',leech:'health',inkwell:'mana',fury:'flame',bookmark:'flag',memory:'healer',last:'luna',rush:'speed',cipher:'duelist',proof:'snow',oracle:'sun',cash:'purse',wisdom:'xp',salary:'coin',cache:'draft'};
  const asset = name => window.FOLIO_ASSETS?.[name] || 'art/'+name;
  const heroSrc = id => asset('heroes/'+id+'.webp');
  const itemSrc = id => asset('items/'+id+'.webp');
  const ico = (id, size=20) => `<svg class="icon ic-${id}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${icons[id] || icons[augIcons[id]] || ray}</svg>`;
  const picture = (id,cls='portrait') => `<img draggable="false" class="${cls}" alt="" src="${heroSrc(id)}">`;
  const item = (id,size=36,tip=true) => `<img draggable="false" class="item" style="--i:${C.items[id].color};width:${size}px;height:${size}px" ${tip?'data-tip="item:'+id+'"':''} src="${itemSrc(id)}" alt="${C.items[id].name}">`;
  const cost = (n,sz=18) => `<span class="coin">${ico('coin',sz)}${n}</span>`;
  const stars = (n,sz=16)=>`<span class="stars s${n}">${ico('star',sz).repeat(n)}</span>`;
  const traitLabel = (id,s=16) => ico(id,s)+C.traitNames[id];
  const iconBtn = (action,id,label,size=23,more='') => `<button type="button" class="medallion" data-act="${action}" aria-label="${label}" data-tip="plain:${label}" ${more}>${ico(id,size)}</button>`;
  const diffNames = {easy:'新手', normal:'标准', hard:'大师'};
  const colors = ['','#b9cbd7','#4be599','#49aefb','#ce86ff','#ffcc60'];
  const seal = (small=false) => `<svg viewBox="0 0 180 110" aria-hidden="true" class="seal ${small?'small':''}">
    <defs><linearGradient id="${small?'ink2':'ink1'}" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#fffae5"/><stop offset=".48" stop-color="#ffdc8d"/><stop offset="1" stop-color="#bd8037"/></linearGradient></defs>
    <g fill="url(#${small?'ink2':'ink1'})">
      <path d="M90 0l6 35 22 6-22 5-6 28-6-28-22-5 22-6Z M64 13l13 10 3 9-9-4ZM116 13l-13 10-3 9 9-4Z"/>
      <path d="M83 86Q57 54 10 55l10 6q41 0 63 25Zm14 0q26-32 73-31l-10 6q-41 0-63 25Z"/>
      <path d="M76 86Q55 69 16 66l9 8q33 2 51 12Zm28 0q21-17 60-20l-9 8q-33 2-51 12Z"/>
      <path d="M90 99Q61 81 27 81L3 65l20 20q36 0 67 21 31-21 67-21l20-20-24 16q-34 0-63 18Z"/>
      <path d="M87 88Q81 63 46 50l-1-7q31 7 42 45Zm6 0q6-25 41-38l1-7q-31 7-42 45Z"/>
      <path d="m90 30 4 10-4 11-4-11z" fill="#0a565d"/>
    </g>
    <g fill="none" stroke="#f2cc80" stroke-width="1.4"><path d="M52 46A40 40 0 0 1 84 12m12 0a40 40 0 0 1 32 34M39 33l-13-2 10 8m105-6 13-2-10 8"/></g>
    <path fill="#94fff4" d="m90 34 2.6 6-2.6 7-2.6-7z"/>
  </svg>`;
  C.V = {$,esc,ico,asset,heroSrc,itemSrc,picture,item,cost,stars,iconBtn,traitLabel,colors,diffNames,seal};
})(globalThis.Folio);
