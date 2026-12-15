// Scratch 3.0 (.sb3) compiler: AST JSON -> valid project.json + SVG assets + ZIP binary
// Zero external dependencies. Works in browser and Node.js.

(function (global) {
  'use strict';

  // --- Pure-JS MD5 (RFC 1321) for Scratch assetId hashes ---
  function md5Bytes(bytes) {
    function rotl(x, n) { return (x << n) | (x >>> (32 - n)); }
    function add(x, y) { return (x + y) | 0; }

    const s = [
      7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
      5,  9, 14, 20, 5,  9, 14, 20, 5,  9, 14, 20, 5,  9, 14, 20,
      4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
      6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
    ];
    const K = new Int32Array(64);
    for (let i = 0; i < 64; i++) {
      K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) | 0;
    }

    const origLen = bytes.length;
    const bitLen = origLen * 8;
    const padLen = ((56 - ((origLen + 1) % 64)) + 64) % 64;
    const total = origLen + 1 + padLen + 8;
    const msg = new Uint8Array(total);
    msg.set(bytes);
    msg[origLen] = 0x80;
    const dv = new DataView(msg.buffer);
    dv.setUint32(total - 8, bitLen >>> 0, true);
    dv.setUint32(total - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

    let a0 = 0x67452301 | 0;
    let b0 = 0xefcdab89 | 0;
    let c0 = 0x98badcfe | 0;
    let d0 = 0x10325476 | 0;

    const M = new Int32Array(16);
    for (let off = 0; off < total; off += 64) {
      for (let j = 0; j < 16; j++) {
        M[j] = dv.getInt32(off + j * 4, true);
      }
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) {
          F = (B & C) | (~B & D);
          g = i;
        } else if (i < 32) {
          F = (D & B) | (~D & C);
          g = (5 * i + 1) % 16;
        } else if (i < 48) {
          F = B ^ C ^ D;
          g = (3 * i + 5) % 16;
        } else {
          F = C ^ (B | ~D);
          g = (7 * i) % 16;
        }
        const tmp = D;
        D = C;
        C = B;
        B = add(B, rotl(add(add(A, F), add(K[i], M[g])), s[i]));
        A = tmp;
      }
      a0 = add(a0, A);
      b0 = add(b0, B);
      c0 = add(c0, C);
      d0 = add(d0, D);
    }

    const out = new Uint8Array(16);
    const odv = new DataView(out.buffer);
    odv.setUint32(0, a0 >>> 0, true);
    odv.setUint32(4, b0 >>> 0, true);
    odv.setUint32(8, c0 >>> 0, true);
    odv.setUint32(12, d0 >>> 0, true);
    return Array.from(out).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // --- Pure-JS ZIP (STORE method, CRC-32) ---
  const CRC_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function createZip(files) {
    // files: Array<{ name: string, data: Uint8Array }>
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const f of files) {
      const nameBytes = encoder.encode(f.name);
      const data = f.data;
      const crc = crc32(data);
      const size = data.length;

      // Local file header (30 bytes + name)
      const lh = new Uint8Array(30 + nameBytes.length);
      const ldv = new DataView(lh.buffer);
      ldv.setUint32(0, 0x04034b50, true);
      ldv.setUint16(4, 20, true); // version needed
      ldv.setUint16(6, 0x0800, true); // UTF-8 flag
      ldv.setUint16(8, 0, true); // STORE
      ldv.setUint16(10, 0, true);
      ldv.setUint16(12, 0x5421, true);
      ldv.setUint32(14, crc, true);
      ldv.setUint32(18, size, true);
      ldv.setUint32(22, size, true);
      ldv.setUint16(26, nameBytes.length, true);
      ldv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      localParts.push(lh, data);

      // Central directory header (46 bytes + name)
      const ch = new Uint8Array(46 + nameBytes.length);
      const cdv = new DataView(ch.buffer);
      cdv.setUint32(0, 0x02014b50, true);
      cdv.setUint16(4, 20, true);
      cdv.setUint16(6, 20, true);
      cdv.setUint16(8, 0x0800, true);
      cdv.setUint16(10, 0, true);
      cdv.setUint16(12, 0, true);
      cdv.setUint16(14, 0x5421, true);
      cdv.setUint32(16, crc, true);
      cdv.setUint32(20, size, true);
      cdv.setUint32(24, size, true);
      cdv.setUint16(28, nameBytes.length, true);
      cdv.setUint16(30, 0, true);
      cdv.setUint16(32, 0, true);
      cdv.setUint16(34, 0, true);
      cdv.setUint16(36, 0, true);
      cdv.setUint32(38, 0, true);
      cdv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);

      centralParts.push(ch);
      offset += lh.length + size;
    }

    const centralOffset = offset;
    let centralSize = 0;
    for (const p of centralParts) centralSize += p.length;

    const eocd = new Uint8Array(22);
    const edv = new DataView(eocd.buffer);
    edv.setUint32(0, 0x06054b50, true);
    edv.setUint16(4, 0, true);
    edv.setUint16(6, 0, true);
    edv.setUint16(8, files.length, true);
    edv.setUint16(10, files.length, true);
    edv.setUint32(12, centralSize, true);
    edv.setUint32(16, centralOffset, true);
    edv.setUint16(20, 0, true);

    const totalLen = offset + centralSize + 22;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const p of localParts) { out.set(p, pos); pos += p.length; }
    for (const p of centralParts) { out.set(p, pos); pos += p.length; }
    out.set(eocd, pos);
    return out;
  }

  // --- Built-in crisp SVG Costumes & Backdrops ---
  const BACKDROPS = {
    plain: {
      cx: 240, cy: 180,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" fill="#F6F8FC"/><rect y="300" width="480" height="60" fill="#E6ECF5"/></svg>'
    },
    meadow: {
      cx: 240, cy: 180,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" fill="#D8F0FF"/><circle cx="400" cy="64" r="32" fill="#FFD54F"/><ellipse cx="110" cy="70" rx="45" ry="18" fill="#FFFFFF"/><ellipse cx="145" cy="76" rx="34" ry="15" fill="#FFFFFF"/><rect y="265" width="480" height="95" fill="#77C96B"/><path d="M0 275 Q120 250 240 270 T480 265 L480 360 L0 360 Z" fill="#63B858"/></svg>'
    },
    space: {
      cx: 240, cy: 180,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" fill="#13192D"/><circle cx="60" cy="50" r="2" fill="#FFF"/><circle cx="140" cy="90" r="1.5" fill="#DCE8FF"/><circle cx="230" cy="40" r="2.2" fill="#FFF"/><circle cx="340" cy="80" r="1.8" fill="#FFE8A3"/><circle cx="420" cy="55" r="2" fill="#FFF"/><circle cx="95" cy="190" r="1.6" fill="#FFF"/><circle cx="290" cy="160" r="2" fill="#FFF"/><circle cx="410" cy="210" r="1.5" fill="#DCE8FF"/><circle cx="180" cy="290" r="2" fill="#FFF"/><circle cx="360" cy="310" r="1.8" fill="#FFF"/><circle cx="380" cy="120" r="26" fill="#2A3F7A" opacity="0.7"/></svg>'
    },
    chalkboard: {
      cx: 240, cy: 180,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" fill="#FAF9F5"/><g stroke="#E5E3DC" stroke-width="1"><line x1="0" y1="60" x2="480" y2="60"/><line x1="0" y1="120" x2="480" y2="120"/><line x1="0" y1="180" x2="480" y2="180"/><line x1="0" y1="240" x2="480" y2="240"/><line x1="0" y1="300" x2="480" y2="300"/><line x1="80" y1="0" x2="80" y2="360"/><line x1="160" y1="0" x2="160" y2="360"/><line x1="240" y1="0" x2="240" y2="360"/><line x1="320" y1="0" x2="320" y2="360"/><line x1="400" y1="0" x2="400" y2="360"/></g></svg>'
    }
  };

  const COSTUMES = {
    cat: {
      cx: 48, cy: 48,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><polygon points="22,36 28,12 44,28" fill="#FF9F1C" stroke="#222" stroke-width="2.5" stroke-linejoin="round"/><polygon points="74,36 68,12 52,28" fill="#FF9F1C" stroke="#222" stroke-width="2.5" stroke-linejoin="round"/><circle cx="48" cy="52" r="28" fill="#FF9F1C" stroke="#222" stroke-width="2.5"/><ellipse cx="48" cy="60" rx="16" ry="12" fill="#FFF3DC"/><circle cx="38" cy="46" r="5" fill="#FFF" stroke="#222" stroke-width="2"/><circle cx="58" cy="46" r="5" fill="#FFF" stroke="#222" stroke-width="2"/><circle cx="39" cy="46" r="2.2" fill="#222"/><circle cx="59" cy="46" r="2.2" fill="#222"/><polygon points="44,54 52,54 48,59" fill="#E76F51"/><path d="M42 63 Q48 68 54 63" fill="none" stroke="#222" stroke-width="2" stroke-linecap="round"/><line x1="16" y1="54" x2="30" y2="56" stroke="#222" stroke-width="2"/><line x1="16" y1="62" x2="30" y2="61" stroke="#222" stroke-width="2"/><line x1="80" y1="54" x2="66" y2="56" stroke="#222" stroke-width="2"/><line x1="80" y1="62" x2="66" y2="61" stroke="#222" stroke-width="2"/></svg>'
    },
    apple: {
      cx: 32, cy: 32,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><path d="M32 18 C20 14 12 24 14 38 C16 50 24 56 32 54 C40 56 48 50 50 38 C52 24 44 14 32 18 Z" fill="#E63946" stroke="#222" stroke-width="2.2"/><path d="M32 18 Q33 10 38 7" fill="none" stroke="#6D4C41" stroke-width="3" stroke-linecap="round"/><ellipse cx="40" cy="14" rx="7" ry="4" transform="rotate(-25 40 14)" fill="#52B788" stroke="#222" stroke-width="1.8"/><circle cx="24" cy="30" r="4" fill="#FF99A0" opacity="0.65"/></svg>'
    },
    star: {
      cx: 32, cy: 32,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><polygon points="32,6 39,23 58,24 43,36 48,55 32,44 16,55 21,36 6,24 25,23" fill="#FFD166" stroke="#222" stroke-width="2.2" stroke-linejoin="round"/></svg>'
    },
    rocket: {
      cx: 36, cy: 40,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="72" height="80" viewBox="0 0 72 80"><polygon points="18,54 8,66 24,62" fill="#E63946" stroke="#222" stroke-width="2"/><polygon points="54,54 64,66 48,62" fill="#E63946" stroke="#222" stroke-width="2"/><path d="M36 8 C48 20 52 40 50 60 L22 60 C20 40 24 20 36 8 Z" fill="#F1F5F9" stroke="#222" stroke-width="2.2"/><circle cx="36" cy="34" r="8" fill="#4EA8DE" stroke="#222" stroke-width="2"/><polygon points="28,60 44,60 36,75" fill="#FF9F1C"/></svg>'
    },
    ball: {
      cx: 28, cy: 28,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 56 56"><circle cx="28" cy="28" r="22" fill="#3B82F6" stroke="#222" stroke-width="2.2"/><circle cx="21" cy="20" r="6" fill="#93C5FD" opacity="0.7"/></svg>'
    },
    paddle: {
      cx: 50, cy: 12,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="24" viewBox="0 0 100 24"><rect x="2" y="2" width="96" height="20" rx="10" fill="#1D4ED8" stroke="#1E293B" stroke-width="2.2"/></svg>'
    },
    pencil: {
      cx: 12, cy: 52,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><g transform="rotate(-45 32 32)"><rect x="24" y="10" width="16" height="36" fill="#FBBF24" stroke="#222" stroke-width="2"/><rect x="24" y="6" width="16" height="6" fill="#F472B6" stroke="#222" stroke-width="2"/><polygon points="24,46 40,46 32,60" fill="#FDE68A" stroke="#222" stroke-width="2"/><polygon points="29,55 35,55 32,60" fill="#222"/></g></svg>'
    },
    obstacle: {
      cx: 24, cy: 30,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="60" viewBox="0 0 48 60"><rect x="6" y="10" width="36" height="46" rx="6" fill="#2A9D8F" stroke="#222" stroke-width="2.2"/><rect x="14" y="22" width="20" height="8" rx="3" fill="#E9C46A"/></svg>'
    },
    coin: {
      cx: 24, cy: 24,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><circle cx="24" cy="24" r="19" fill="#F59E0B" stroke="#222" stroke-width="2.2"/><circle cx="24" cy="24" r="13" fill="#FCD34D"/><rect x="21" y="15" width="6" height="18" rx="2" fill="#B45309"/></svg>'
    },
    ghost: {
      cx: 32, cy: 36,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="72" viewBox="0 0 64 72"><path d="M12 34 C12 16 20 8 32 8 C44 8 52 16 52 34 L52 62 L44 54 L36 62 L28 54 L20 62 L12 54 Z" fill="#E0E7FF" stroke="#222" stroke-width="2.2"/><circle cx="25" cy="30" r="4" fill="#1E293B"/><circle cx="39" cy="30" r="4" fill="#1E293B"/></svg>'
    },
    laser: {
      cx: 18, cy: 8,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="16" viewBox="0 0 36 16"><rect x="2" y="4" width="32" height="8" rx="4" fill="#EF4444" stroke="#7F1D1D" stroke-width="1.8"/></svg>'
    },
    heart: {
      cx: 28, cy: 28,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 56 56"><path d="M28 48 C14 38 8 28 8 19 C8 12 13 8 19 8 C23 8 26 10 28 14 C30 10 33 8 37 8 C43 8 48 12 48 19 C48 28 42 38 28 48 Z" fill="#EF4444" stroke="#222" stroke-width="2.2"/></svg>'
    },
    dog: {
      cx: 44, cy: 44,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="88" height="88" viewBox="0 0 88 88"><ellipse cx="20" cy="40" rx="10" ry="20" transform="rotate(15 20 40)" fill="#8D5524" stroke="#222" stroke-width="2.2"/><ellipse cx="68" cy="40" rx="10" ry="20" transform="rotate(-15 68 40)" fill="#8D5524" stroke="#222" stroke-width="2.2"/><circle cx="44" cy="46" r="26" fill="#C68642" stroke="#222" stroke-width="2.2"/><ellipse cx="44" cy="54" rx="14" ry="10" fill="#F1C27D"/><circle cx="35" cy="40" r="4" fill="#222"/><circle cx="53" cy="40" r="4" fill="#222"/><ellipse cx="44" cy="50" rx="5" ry="3.5" fill="#222"/><path d="M39 58 Q44 63 49 58" fill="none" stroke="#222" stroke-width="2" stroke-linecap="round"/></svg>'
    },
    fish: {
      cx: 40, cy: 28,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="56" viewBox="0 0 80 56"><polygon points="18,28 4,14 4,42" fill="#0EA5E9" stroke="#222" stroke-width="2"/><ellipse cx="44" cy="28" rx="28" ry="18" fill="#38BDF8" stroke="#222" stroke-width="2.2"/><circle cx="58" cy="24" r="3.5" fill="#1E293B"/><path d="M64 31 Q58 34 54 31" fill="none" stroke="#222" stroke-width="2"/></svg>'
    }
  };

  function makeFallbackSvg(label, color) {
    const safeColor = /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : '#4C97FF';
    const initial = String(label || 'S').trim().charAt(0).toUpperCase() || 'S';
    return {
      cx: 32, cy: 32,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect x="6" y="6" width="52" height="52" rx="14" fill="${safeColor}" stroke="#222" stroke-width="2.2"/><text x="32" y="40" text-anchor="middle" font-family="sans-serif" font-size="26" font-weight="700" fill="#FFF">${initial}</text></svg>`
    };
  }

  function resolveCostume(name, spriteName, color) {
    const key = String(name || '').toLowerCase().trim();
    if (COSTUMES[key]) return COSTUMES[key];
    const sn = String(spriteName || '').toLowerCase();
    if (sn.includes('koč') || sn.includes('cat') || sn.includes('hráč') || sn.includes('player')) return COSTUMES.cat;
    if (sn.includes('jablk') || sn.includes('apple') || sn.includes('ovoce')) return COSTUMES.apple;
    if (sn.includes('hvězd') || sn.includes('star')) return COSTUMES.star;
    if (sn.includes('raket') || sn.includes('rocket') || sn.includes('loď')) return COSTUMES.rocket;
    if (sn.includes('míč') || sn.includes('ball')) return COSTUMES.ball;
    if (sn.includes('pálk') || sn.includes('paddle') || sn.includes('ploš')) return COSTUMES.paddle;
    if (sn.includes('tužk') || sn.includes('pero') || sn.includes('pencil')) return COSTUMES.pencil;
    if (sn.includes('překáž') || sn.includes('kaktus') || sn.includes('obstacle')) return COSTUMES.obstacle;
    if (sn.includes('minc') || sn.includes('coin')) return COSTUMES.coin;
    if (sn.includes('duch') || sn.includes('ghost') || sn.includes('nepřít')) return COSTUMES.ghost;
    if (sn.includes('střel') || sn.includes('laser') || sn.includes('bullet')) return COSTUMES.laser;
    if (sn.includes('srdc') || sn.includes('heart') || sn.includes('život')) return COSTUMES.heart;
    if (sn.includes('pes') || sn.includes('dog')) return COSTUMES.dog;
    if (sn.includes('ryb') || sn.includes('fish')) return COSTUMES.fish;
    return makeFallbackSvg(spriteName, color);
  }

  // --- Compiler: High-level Scratch AST -> Scratch 3.0 project.json ---
  function compileProject(spec) {
    const encoder = new TextEncoder();
    const assetMap = new Map(); // md5ext -> Uint8Array
    let idSeq = 1;
    function nextId(prefix) {
      return (prefix || 'b') + '_' + (idSeq++).toString(36);
    }

    function registerSvg(name, svgSpec) {
      const bytes = encoder.encode(svgSpec.svg);
      const hash = md5Bytes(bytes);
      const md5ext = hash + '.svg';
      if (!assetMap.has(md5ext)) {
        assetMap.set(md5ext, bytes);
      }
      return {
        name: name || 'costume1',
        bitmapResolution: 1,
        dataFormat: 'svg',
        assetId: hash,
        md5ext: md5ext,
        rotationCenterX: svgSpec.cx,
        rotationCenterY: svgSpec.cy
      };
    }

    // Collect global variables & broadcasts
    const stageVariables = {}; // id -> [name, initialValue]
    const varNameToId = {};
    const stageBroadcasts = {}; // id -> name
    const broadcastNameToId = {};
    const monitors = [];
    const usedExtensions = new Set();

    function ensureVar(name, initialValue) {
      const clean = String(name || 'skore').trim() || 'skore';
      if (!varNameToId[clean]) {
        const vid = nextId('var');
        varNameToId[clean] = vid;
        stageVariables[vid] = [clean, initialValue !== undefined ? initialValue : 0];
      }
      return varNameToId[clean];
    }

    function ensureBroadcast(name) {
      const clean = String(name || 'zprava1').trim() || 'zprava1';
      if (!broadcastNameToId[clean]) {
        const bid = nextId('msg');
        broadcastNameToId[clean] = bid;
        stageBroadcasts[bid] = clean;
      }
      return broadcastNameToId[clean];
    }

    if (Array.isArray(spec.variables)) {
      let monY = 8;
      for (const v of spec.variables) {
        const vName = typeof v === 'string' ? v : v.name;
        const vInit = typeof v === 'object' && v.value !== undefined ? v.value : 0;
        const vid = ensureVar(vName, vInit);
        if (typeof v !== 'object' || v.visible !== false) {
          monitors.push({
            id: vid,
            mode: 'default',
            opcode: 'data_variable',
            params: { VARIABLE: vName },
            spriteName: null,
            value: vInit,
            width: 0,
            height: 0,
            x: 8,
            y: monY,
            visible: true,
            sliderMin: 0,
            sliderMax: 100,
            isDiscrete: true
          });
          monY += 28;
        }
      }
    }

    function normalizeKey(k) {
      const map = {
        'space': 'space', 'mezernik': 'space', 'mezerník': 'space',
        'up': 'up arrow', 'up arrow': 'up arrow', 'nahoru': 'up arrow', 'šipka nahoru': 'up arrow',
        'down': 'down arrow', 'down arrow': 'down arrow', 'dolu': 'down arrow', 'dolů': 'down arrow', 'šipka dolů': 'down arrow',
        'left': 'left arrow', 'left arrow': 'left arrow', 'doleva': 'left arrow', 'vlevo': 'left arrow', 'šipka vlevo': 'left arrow',
        'right': 'right arrow', 'right arrow': 'right arrow', 'doprava': 'right arrow', 'vpravo': 'right arrow', 'šipka vpravo': 'right arrow',
        'any': 'any'
      };
      const lower = String(k || 'space').toLowerCase().trim();
      if (map[lower]) return map[lower];
      if (lower.length === 1 && /^[a-z0-9]$/.test(lower)) return lower;
      return 'space';
    }

    function buildTargetBlocks(scripts) {
      const blocks = {};
      const procRegistry = {}; // name -> { proccode, params: [{ id, name, type }], warp }

      // Pre-register custom block definitions (event: "define" / "custom_block")
      for (const script of (scripts || [])) {
        const ev = String(script.event || 'flag').toLowerCase();
        if (ev === 'define' || ev === 'custom' || ev === 'custom_block' || ev === 'procedure') {
          const procName = String(script.name || 'můj blok').trim() || 'můj blok';
          const rawParams = Array.isArray(script.params) ? script.params : [];
          const params = rawParams.map((p, i) => {
            const pName = typeof p === 'string' ? p : String(p.name || ('param' + (i + 1)));
            const pType = (typeof p === 'object' && String(p.type || '').toLowerCase() === 'boolean') ? 'boolean' : 'string';
            return { id: 'arg_' + (i + 1) + '_' + nextId('p'), name: pName, type: pType };
          });
          const proccode = params.length > 0
            ? procName + ' ' + params.map(p => (p.type === 'boolean' ? '%b' : '%s')).join(' ')
            : procName;
          procRegistry[procName.toLowerCase()] = {
            name: procName,
            proccode: proccode,
            params: params,
            warp: Boolean(script.warp)
          };
        }
      }

      function addBlock(obj) {
        const id = nextId('b');
        blocks[id] = Object.assign({
          opcode: 'motion_movesteps',
          next: null,
          parent: null,
          inputs: {},
          fields: {},
          shadow: false,
          topLevel: false
        }, obj);
        return id;
      }

      function addShadowMenu(parentId, opcode, fieldName, fieldVal) {
        const sid = addBlock({
          opcode: opcode,
          parent: parentId,
          shadow: true,
          fields: { [fieldName]: [String(fieldVal), null] }
        });
        return [1, sid];
      }

      function compileExpr(expr, parentId, typeHint) {
        // typeHint: 'num' (4), 'str' (10), 'bool', 'color' (9)
        if (expr === null || expr === undefined) {
          if (typeHint === 'bool') return undefined;
          if (typeHint === 'str') return [1, [10, '']];
          if (typeHint === 'color') return [1, [9, '#4C97FF']];
          return [1, [4, '0']];
        }
        if (typeof expr === 'number') {
          return [1, [4, String(expr)]];
        }
        if (typeof expr === 'string') {
          if (typeHint === 'color' && /^#[0-9a-fA-F]{6}$/.test(expr)) {
            return [1, [9, expr]];
          }
          if (typeHint === 'num' && !isNaN(Number(expr)) && expr.trim() !== '') {
            return [1, [4, expr.trim()]];
          }
          return [1, [10, expr]];
        }
        if (typeof expr === 'boolean') {
          return [1, [10, expr ? 'true' : 'false']];
        }

        // Object expression
        const op = String(expr.op || '').toLowerCase();
        if (op === 'var' || op === 'variable') {
          const vName = String(expr.name || 'skore');
          const vid = ensureVar(vName, 0);
          const fallback = typeHint === 'str' ? [10, ''] : [4, '0'];
          return [3, [12, vName, vid], fallback];
        }
        if (op === 'arg' || op === 'param') {
          const pName = String(expr.name || 'param');
          const isBool = expr.type === 'boolean' || typeHint === 'bool';
          const aid = addBlock({
            opcode: isBool ? 'argument_reporter_boolean' : 'argument_reporter_string_number',
            parent: parentId,
            fields: { VALUE: [pName, null] }
          });
          if (typeHint === 'bool') return [2, aid];
          const fb = typeHint === 'str' ? [10, ''] : [4, '0'];
          return [3, aid, fb];
        }

        const rid = nextId('r');
        const rep = {
          opcode: '',
          next: null,
          parent: parentId,
          inputs: {},
          fields: {},
          shadow: false,
          topLevel: false
        };
        blocks[rid] = rep;

        const wrap = (val) => {
          if (typeHint === 'bool') return [2, val];
          const fb = typeHint === 'str' ? [10, ''] : [4, '0'];
          return [3, val, fb];
        };

        switch (op) {
          case 'x': case 'x_position': rep.opcode = 'motion_xposition'; return wrap(rid);
          case 'y': case 'y_position': rep.opcode = 'motion_yposition'; return wrap(rid);
          case 'direction': rep.opcode = 'motion_direction'; return wrap(rid);
          case 'answer': rep.opcode = 'sensing_answer'; return wrap(rid);
          case 'mouse_x': rep.opcode = 'sensing_mousex'; return wrap(rid);
          case 'mouse_y': rep.opcode = 'sensing_mousey'; return wrap(rid);
          case 'mouse_down': rep.opcode = 'sensing_mousedown'; return wrap(rid);
          case 'timer': rep.opcode = 'sensing_timer'; return wrap(rid);

          case 'key_pressed': {
            rep.opcode = 'sensing_keypressed';
            rep.inputs.KEY_OPTION = addShadowMenu(rid, 'sensing_keyoptions', 'KEY_OPTION', normalizeKey(expr.key));
            return wrap(rid);
          }
          case 'touching': {
            rep.opcode = 'sensing_touchingobject';
            let target = String(expr.target || '_edge_');
            if (target === 'edge' || target === 'okraj') target = '_edge_';
            if (target === 'mouse' || target === 'myš' || target === 'mouse-pointer') target = '_mouse_';
            rep.inputs.TOUCHINGOBJECTMENU = addShadowMenu(rid, 'sensing_touchingobjectmenu', 'TOUCHINGOBJECTMENU', target);
            return wrap(rid);
          }
          case 'distance_to': {
            rep.opcode = 'sensing_distanceto';
            let target = String(expr.target || '_mouse_');
            if (target === 'mouse' || target === 'myš' || target === 'mouse-pointer') target = '_mouse_';
            rep.inputs.DISTANCETOMENU = addShadowMenu(rid, 'sensing_distancetomenu', 'DISTANCETOMENU', target);
            return wrap(rid);
          }
          case 'random': {
            rep.opcode = 'operator_random';
            rep.inputs.FROM = compileExpr(expr.from !== undefined ? expr.from : 1, rid, 'num');
            rep.inputs.TO = compileExpr(expr.to !== undefined ? expr.to : 10, rid, 'num');
            return wrap(rid);
          }
          case 'add': case '+':
            rep.opcode = 'operator_add';
            rep.inputs.NUM1 = compileExpr(expr.a, rid, 'num');
            rep.inputs.NUM2 = compileExpr(expr.b, rid, 'num');
            return wrap(rid);
          case 'sub': case 'subtract': case '-':
            rep.opcode = 'operator_subtract';
            rep.inputs.NUM1 = compileExpr(expr.a, rid, 'num');
            rep.inputs.NUM2 = compileExpr(expr.b, rid, 'num');
            return wrap(rid);
          case 'mul': case 'multiply': case '*':
            rep.opcode = 'operator_multiply';
            rep.inputs.NUM1 = compileExpr(expr.a, rid, 'num');
            rep.inputs.NUM2 = compileExpr(expr.b, rid, 'num');
            return wrap(rid);
          case 'div': case 'divide': case '/':
            rep.opcode = 'operator_divide';
            rep.inputs.NUM1 = compileExpr(expr.a, rid, 'num');
            rep.inputs.NUM2 = compileExpr(expr.b, rid, 'num');
            return wrap(rid);
          case 'gt': case '>':
            rep.opcode = 'operator_gt';
            rep.inputs.OPERAND1 = compileExpr(expr.a, rid, 'str');
            rep.inputs.OPERAND2 = compileExpr(expr.b, rid, 'str');
            return wrap(rid);
          case 'lt': case '<':
            rep.opcode = 'operator_lt';
            rep.inputs.OPERAND1 = compileExpr(expr.a, rid, 'str');
            rep.inputs.OPERAND2 = compileExpr(expr.b, rid, 'str');
            return wrap(rid);
          case 'eq': case 'equals': case '=': case '==':
            rep.opcode = 'operator_equals';
            rep.inputs.OPERAND1 = compileExpr(expr.a, rid, 'str');
            rep.inputs.OPERAND2 = compileExpr(expr.b, rid, 'str');
            return wrap(rid);
          case 'and':
            rep.opcode = 'operator_and';
            if (expr.a) rep.inputs.OPERAND1 = compileExpr(expr.a, rid, 'bool');
            if (expr.b) rep.inputs.OPERAND2 = compileExpr(expr.b, rid, 'bool');
            return wrap(rid);
          case 'or':
            rep.opcode = 'operator_or';
            if (expr.a) rep.inputs.OPERAND1 = compileExpr(expr.a, rid, 'bool');
            if (expr.b) rep.inputs.OPERAND2 = compileExpr(expr.b, rid, 'bool');
            return wrap(rid);
          case 'not':
            rep.opcode = 'operator_not';
            if (expr.a || expr.value) rep.inputs.OPERAND = compileExpr(expr.a || expr.value, rid, 'bool');
            return wrap(rid);
          case 'join':
            rep.opcode = 'operator_join';
            rep.inputs.STRING1 = compileExpr(expr.a, rid, 'str');
            rep.inputs.STRING2 = compileExpr(expr.b, rid, 'str');
            return wrap(rid);
          case 'mod':
            rep.opcode = 'operator_mod';
            rep.inputs.NUM1 = compileExpr(expr.a, rid, 'num');
            rep.inputs.NUM2 = compileExpr(expr.b, rid, 'num');
            return wrap(rid);
          case 'round':
            rep.opcode = 'operator_round';
            rep.inputs.NUM = compileExpr(expr.a !== undefined ? expr.a : expr.value, rid, 'num');
            return wrap(rid);
          default:
            delete blocks[rid];
            return typeHint === 'str' ? [1, [10, '']] : [1, [4, '0']];
        }
      }

      function compileStatement(stmt, parentId) {
        if (!stmt || typeof stmt !== 'object') return null;
        const op = String(stmt.op || '').toLowerCase();
        const id = nextId('b');
        const b = {
          opcode: '',
          next: null,
          parent: parentId,
          inputs: {},
          fields: {},
          shadow: false,
          topLevel: false
        };
        blocks[id] = b;

        switch (op) {
          // Motion
          case 'move':
            b.opcode = 'motion_movesteps';
            b.inputs.STEPS = compileExpr(stmt.steps !== undefined ? stmt.steps : 10, id, 'num');
            break;
          case 'turn_right':
            b.opcode = 'motion_turnright';
            b.inputs.DEGREES = compileExpr(stmt.degrees !== undefined ? stmt.degrees : 15, id, 'num');
            break;
          case 'turn_left':
            b.opcode = 'motion_turnleft';
            b.inputs.DEGREES = compileExpr(stmt.degrees !== undefined ? stmt.degrees : 15, id, 'num');
            break;
          case 'goto_xy':
            b.opcode = 'motion_gotoxy';
            b.inputs.X = compileExpr(stmt.x !== undefined ? stmt.x : 0, id, 'num');
            b.inputs.Y = compileExpr(stmt.y !== undefined ? stmt.y : 0, id, 'num');
            break;
          case 'goto': {
            b.opcode = 'motion_goto';
            let t = String(stmt.target || '_random_');
            if (t === 'random' || t === 'nahodna') t = '_random_';
            if (t === 'mouse' || t === 'mouse-pointer') t = '_mouse_';
            b.inputs.TO = addShadowMenu(id, 'motion_goto_menu', 'TO', t);
            break;
          }
          case 'glide_xy':
            b.opcode = 'motion_glidesecstoxy';
            b.inputs.SECS = compileExpr(stmt.secs !== undefined ? stmt.secs : 1, id, 'num');
            b.inputs.X = compileExpr(stmt.x !== undefined ? stmt.x : 0, id, 'num');
            b.inputs.Y = compileExpr(stmt.y !== undefined ? stmt.y : 0, id, 'num');
            break;
          case 'point_direction':
            b.opcode = 'motion_pointindirection';
            b.inputs.DIRECTION = compileExpr(stmt.direction !== undefined ? stmt.direction : 90, id, 'num');
            break;
          case 'point_towards': {
            b.opcode = 'motion_pointtowards';
            let t = String(stmt.target || '_mouse_');
            if (t === 'mouse' || t === 'myš' || t === 'mouse-pointer') t = '_mouse_';
            b.inputs.TOWARDS = addShadowMenu(id, 'motion_pointtowards_menu', 'TOWARDS', t);
            break;
          }
          case 'change_x':
            b.opcode = 'motion_changexby';
            b.inputs.DX = compileExpr(stmt.dx !== undefined ? stmt.dx : 10, id, 'num');
            break;
          case 'set_x':
            b.opcode = 'motion_setx';
            b.inputs.X = compileExpr(stmt.x !== undefined ? stmt.x : 0, id, 'num');
            break;
          case 'change_y':
            b.opcode = 'motion_changeyby';
            b.inputs.DY = compileExpr(stmt.dy !== undefined ? stmt.dy : 10, id, 'num');
            break;
          case 'set_y':
            b.opcode = 'motion_sety';
            b.inputs.Y = compileExpr(stmt.y !== undefined ? stmt.y : 0, id, 'num');
            break;
          case 'if_on_edge_bounce':
            b.opcode = 'motion_ifonedgebounce';
            break;
          case 'set_rotation_style':
            b.opcode = 'motion_setrotationstyle';
            b.fields.STYLE = [String(stmt.style || 'left-right'), null];
            break;

          // Looks
          case 'say_for':
            b.opcode = 'looks_sayforsecs';
            b.inputs.MESSAGE = compileExpr(stmt.message !== undefined ? stmt.message : 'Ahoj!', id, 'str');
            b.inputs.SECS = compileExpr(stmt.secs !== undefined ? stmt.secs : 2, id, 'num');
            break;
          case 'say':
            b.opcode = 'looks_say';
            b.inputs.MESSAGE = compileExpr(stmt.message !== undefined ? stmt.message : 'Ahoj!', id, 'str');
            break;
          case 'think_for':
            b.opcode = 'looks_thinkforsecs';
            b.inputs.MESSAGE = compileExpr(stmt.message !== undefined ? stmt.message : 'Hmm...', id, 'str');
            b.inputs.SECS = compileExpr(stmt.secs !== undefined ? stmt.secs : 2, id, 'num');
            break;
          case 'show':
            b.opcode = 'looks_show';
            break;
          case 'hide':
            b.opcode = 'looks_hide';
            break;
          case 'set_size':
            b.opcode = 'looks_setsizeto';
            b.inputs.SIZE = compileExpr(stmt.size !== undefined ? stmt.size : 100, id, 'num');
            break;
          case 'change_size':
            b.opcode = 'looks_changesizeby';
            b.inputs.CHANGE = compileExpr(stmt.change !== undefined ? stmt.change : 10, id, 'num');
            break;
          case 'change_effect':
            b.opcode = 'looks_changeeffectby';
            b.fields.EFFECT = [String(stmt.effect || 'COLOR').toUpperCase(), null];
            b.inputs.CHANGE = compileExpr(stmt.change !== undefined ? stmt.change : 25, id, 'num');
            break;
          case 'clear_effects':
            b.opcode = 'looks_cleargraphiceffects';
            break;

          // Control
          case 'wait':
            b.opcode = 'control_wait';
            b.inputs.DURATION = compileExpr(stmt.secs !== undefined ? stmt.secs : 1, id, 'num');
            break;
          case 'repeat': {
            b.opcode = 'control_repeat';
            b.inputs.TIMES = compileExpr(stmt.times !== undefined ? stmt.times : 10, id, 'num');
            const sub = compileStack(stmt.body || stmt.do || [], id);
            if (sub) b.inputs.SUBSTACK = [2, sub];
            break;
          }
          case 'forever': {
            b.opcode = 'control_forever';
            const sub = compileStack(stmt.body || stmt.do || [], id);
            if (sub) b.inputs.SUBSTACK = [2, sub];
            break;
          }
          case 'if': {
            b.opcode = 'control_if';
            if (stmt.condition) b.inputs.CONDITION = compileExpr(stmt.condition, id, 'bool');
            const sub = compileStack(stmt.body || stmt.then || [], id);
            if (sub) b.inputs.SUBSTACK = [2, sub];
            break;
          }
          case 'if_else': {
            b.opcode = 'control_if_else';
            if (stmt.condition) b.inputs.CONDITION = compileExpr(stmt.condition, id, 'bool');
            const sub1 = compileStack(stmt.body || stmt.then || [], id);
            const sub2 = compileStack(stmt.else || stmt.elseBody || [], id);
            if (sub1) b.inputs.SUBSTACK = [2, sub1];
            if (sub2) b.inputs.SUBSTACK2 = [2, sub2];
            break;
          }
          case 'wait_until':
            b.opcode = 'control_wait_until';
            if (stmt.condition) b.inputs.CONDITION = compileExpr(stmt.condition, id, 'bool');
            break;
          case 'repeat_until': {
            b.opcode = 'control_repeat_until';
            if (stmt.condition) b.inputs.CONDITION = compileExpr(stmt.condition, id, 'bool');
            const sub = compileStack(stmt.body || stmt.do || [], id);
            if (sub) b.inputs.SUBSTACK = [2, sub];
            break;
          }
          case 'stop':
            b.opcode = 'control_stop';
            b.fields.STOP_OPTION = [String(stmt.option || 'all'), null];
            b.mutation = { tagName: 'mutation', children: [], hasnext: stmt.option === 'other scripts in sprite' ? 'true' : 'false' };
            break;
          case 'create_clone':
            b.opcode = 'control_create_clone_of';
            b.inputs.CLONE_OPTION = addShadowMenu(id, 'control_create_clone_of_menu', 'CLONE_OPTION', String(stmt.target || '_myself_'));
            break;
          case 'delete_clone':
            b.opcode = 'control_delete_this_clone';
            break;

          // Events
          case 'broadcast': {
            b.opcode = 'event_broadcast';
            const msg = String(stmt.message || 'zprava1');
            const bid = ensureBroadcast(msg);
            b.inputs.BROADCAST_INPUT = [1, [11, msg, bid]];
            break;
          }
          case 'broadcast_wait': {
            b.opcode = 'event_broadcastandwait';
            const msg = String(stmt.message || 'zprava1');
            const bid = ensureBroadcast(msg);
            b.inputs.BROADCAST_INPUT = [1, [11, msg, bid]];
            break;
          }

          // Sensing
          case 'ask':
            b.opcode = 'sensing_askandwait';
            b.inputs.QUESTION = compileExpr(stmt.question !== undefined ? stmt.question : 'Jak se jmenuješ?', id, 'str');
            break;
          case 'reset_timer':
            b.opcode = 'sensing_resettimer';
            break;

          // Variables
          case 'set_var': {
            b.opcode = 'data_setvariableto';
            const vName = String(stmt.name || 'skore');
            const vid = ensureVar(vName, 0);
            b.fields.VARIABLE = [vName, vid];
            b.inputs.VALUE = compileExpr(stmt.value !== undefined ? stmt.value : 0, id, 'str');
            break;
          }
          case 'change_var': {
            b.opcode = 'data_changevariableby';
            const vName = String(stmt.name || 'skore');
            const vid = ensureVar(vName, 0);
            b.fields.VARIABLE = [vName, vid];
            b.inputs.VALUE = compileExpr(stmt.by !== undefined ? stmt.by : (stmt.value !== undefined ? stmt.value : 1), id, 'num');
            break;
          }

          // Pen extension
          case 'pen_clear':
            usedExtensions.add('pen');
            b.opcode = 'pen_clear';
            break;
          case 'pen_down':
            usedExtensions.add('pen');
            b.opcode = 'pen_penDown';
            break;
          case 'pen_up':
            usedExtensions.add('pen');
            b.opcode = 'pen_penUp';
            break;
          case 'pen_color':
            usedExtensions.add('pen');
            b.opcode = 'pen_setPenColorToColor';
            b.inputs.COLOR = compileExpr(stmt.color || '#2563EB', id, 'color');
            break;
          case 'pen_change_color':
            usedExtensions.add('pen');
            b.opcode = 'pen_changePenColorParamBy';
            b.inputs.COLOR_PARAM = addShadowMenu(id, 'pen_menu_colorParam', 'colorParam', 'color');
            b.inputs.VALUE = compileExpr(stmt.by !== undefined ? stmt.by : 10, id, 'num');
            break;
          case 'pen_size':
            usedExtensions.add('pen');
            b.opcode = 'pen_setPenSizeTo';
            b.inputs.SIZE = compileExpr(stmt.size !== undefined ? stmt.size : 3, id, 'num');
            break;

          // Custom Block Call (My Blocks)
          case 'call':
          case 'call_custom': {
            const cName = String(stmt.name || 'můj blok').trim() || 'můj blok';
            const def = procRegistry[cName.toLowerCase()];
            b.opcode = 'procedures_call';
            const rawArgs = stmt.args;
            if (def) {
              def.params.forEach((p, idx) => {
                let val;
                if (Array.isArray(rawArgs)) val = rawArgs[idx];
                else if (rawArgs && typeof rawArgs === 'object') val = rawArgs[p.name];
                if (p.type === 'boolean') {
                  if (val !== undefined) b.inputs[p.id] = compileExpr(val, id, 'bool');
                } else {
                  b.inputs[p.id] = compileExpr(val !== undefined ? val : '', id, 'str');
                }
              });
              b.mutation = {
                tagName: 'mutation',
                children: [],
                proccode: def.proccode,
                argumentids: JSON.stringify(def.params.map(p => p.id)),
                warp: def.warp ? 'true' : 'false'
              };
            } else {
              const argList = Array.isArray(rawArgs) ? rawArgs : [];
              const argIds = argList.map((_, i) => 'arg_' + (i + 1));
              argList.forEach((val, i) => {
                b.inputs[argIds[i]] = compileExpr(val, id, 'str');
              });
              const proccode = argList.length > 0
                ? cName + ' ' + argList.map(() => '%s').join(' ')
                : cName;
              b.mutation = {
                tagName: 'mutation',
                children: [],
                proccode: proccode,
                argumentids: JSON.stringify(argIds),
                warp: 'false'
              };
            }
            break;
          }

          default:
            delete blocks[id];
            return null;
        }
        return id;
      }

      function compileStack(list, parentId) {
        if (!Array.isArray(list) || list.length === 0) return null;
        let firstId = null;
        let prevId = null;
        for (const stmt of list) {
          const curId = compileStatement(stmt, prevId || parentId);
          if (!curId) continue;
          if (!firstId) firstId = curId;
          if (prevId) blocks[prevId].next = curId;
          prevId = curId;
        }
        return firstId;
      }

      let xOffset = 40;
      for (const script of (scripts || [])) {
        const eventType = String(script.event || 'flag').toLowerCase();
        const hatId = nextId('hat');
        const hat = {
          opcode: 'event_whenflagclicked',
          next: null,
          parent: null,
          inputs: {},
          fields: {},
          shadow: false,
          topLevel: true,
          x: xOffset,
          y: 40
        };
        if (eventType === 'key' || eventType === 'when_key') {
          hat.opcode = 'event_whenkeypressed';
          hat.fields.KEY_OPTION = [normalizeKey(script.key), null];
        } else if (eventType === 'clicked' || eventType === 'sprite_clicked') {
          hat.opcode = 'event_whenthisspriteclicked';
        } else if (eventType === 'broadcast' || eventType === 'receive') {
          hat.opcode = 'event_whenbroadcastreceived';
          const msg = String(script.message || 'zprava1');
          const bid = ensureBroadcast(msg);
          hat.fields.BROADCAST_OPTION = [msg, bid];
        } else if (eventType === 'clone' || eventType === 'start_as_clone') {
          hat.opcode = 'control_start_as_clone';
        } else if (eventType === 'define' || eventType === 'custom' || eventType === 'custom_block' || eventType === 'procedure') {
          const procName = String(script.name || 'můj blok').trim() || 'můj blok';
          const def = procRegistry[procName.toLowerCase()];
          hat.opcode = 'procedures_definition';
          const protoId = nextId('proto');
          const protoInputs = {};
          for (const p of def.params) {
            const argShadowId = nextId('arg');
            blocks[argShadowId] = {
              opcode: p.type === 'boolean' ? 'argument_reporter_boolean' : 'argument_reporter_string_number',
              next: null,
              parent: protoId,
              inputs: {},
              fields: { VALUE: [p.name, null] },
              shadow: true,
              topLevel: false
            };
            protoInputs[p.id] = [1, argShadowId];
          }
          blocks[protoId] = {
            opcode: 'procedures_prototype',
            next: null,
            parent: hatId,
            inputs: protoInputs,
            fields: {},
            shadow: true,
            topLevel: false,
            mutation: {
              tagName: 'mutation',
              children: [],
              proccode: def.proccode,
              argumentids: JSON.stringify(def.params.map(p => p.id)),
              argumentnames: JSON.stringify(def.params.map(p => p.name)),
              argumentdefaults: JSON.stringify(def.params.map(p => (p.type === 'boolean' ? 'false' : ''))),
              warp: def.warp ? 'true' : 'false'
            }
          };
          hat.inputs.custom_block = [1, protoId];
        }
        blocks[hatId] = hat;
        const bodyFirst = compileStack(script.blocks || [], hatId);
        if (bodyFirst) hat.next = bodyFirst;
        xOffset += 340;
      }

      return blocks;
    }

    // Build stage
    const bdKey = String(spec.backdrop || 'plain').toLowerCase();
    const bdSpec = BACKDROPS[bdKey] || BACKDROPS.plain;
    const stageCostume = registerSvg(bdKey, bdSpec);
    const stageBlocks = buildTargetBlocks(spec.stageScripts || []);

    const targets = [{
      isStage: true,
      name: 'Stage',
      variables: stageVariables,
      lists: {},
      broadcasts: stageBroadcasts,
      blocks: stageBlocks,
      comments: {},
      currentCostume: 0,
      costumes: [stageCostume],
      sounds: [],
      volume: 100,
      layerOrder: 0,
      tempo: 60,
      videoTransparency: 50,
      videoState: 'on',
      textToSpeechLanguage: null
    }];

    // Build sprites
    const sprites = Array.isArray(spec.sprites) && spec.sprites.length > 0
      ? spec.sprites
      : [{ name: 'Kočka', costume: 'cat', x: 0, y: 0, size: 100, scripts: [] }];

    sprites.forEach((sp, idx) => {
      const costumeSpec = resolveCostume(sp.costume, sp.name, sp.color);
      const costumeObj = registerSvg(sp.costume || 'costume1', costumeSpec);
      const spBlocks = buildTargetBlocks(sp.scripts || []);
      targets.push({
        isStage: false,
        name: String(sp.name || ('Postava ' + (idx + 1))),
        variables: {},
        lists: {},
        broadcasts: {},
        blocks: spBlocks,
        comments: {},
        currentCostume: 0,
        costumes: [costumeObj],
        sounds: [],
        volume: 100,
        layerOrder: idx + 1,
        visible: sp.visible !== false,
        x: Number(sp.x) || 0,
        y: Number(sp.y) || 0,
        size: Number(sp.size) || 100,
        direction: Number(sp.direction) || 90,
        draggable: false,
        rotationStyle: sp.rotationStyle || 'all around'
      });
    });

    const projectJson = {
      targets: targets,
      monitors: monitors,
      extensions: Array.from(usedExtensions),
      meta: {
        semver: '3.0.0',
        vm: '0.2.0',
        agent: 'ScratchAI Studio'
      }
    };

    const jsonBytes = encoder.encode(JSON.stringify(projectJson));
    const zipFiles = [{ name: 'project.json', data: jsonBytes }];
    for (const [name, data] of assetMap.entries()) {
      zipFiles.push({ name, data });
    }
    const sb3Bytes = createZip(zipFiles);

    return {
      projectJson: projectJson,
      sb3Bytes: sb3Bytes,
      stats: {
        sprites: sprites.length,
        variables: Object.keys(stageVariables).length,
        broadcasts: Object.keys(stageBroadcasts).length,
        blocks: targets.reduce((acc, t) => acc + Object.keys(t.blocks).length, 0),
        bytes: sb3Bytes.length
      }
    };
  }

  function bytesToBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  global.ScratchBuilder = {
    compileProject,
    bytesToBase64,
    COSTUMES: Object.keys(COSTUMES),
    BACKDROPS: Object.keys(BACKDROPS)
  };
})(typeof window !== 'undefined' ? window : globalThis);
