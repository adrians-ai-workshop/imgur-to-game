/* A small hand-made 5x7 bitmap font. Each character is one row of bits in base 32. */
(function () {
  const DM = window.DM;
  const G = {
    A: "ehhvhhh", B: "uhhuhhu", C: "ehggghe", D: "sihhhis", E: "vgguggv", F: "vgguggg", G: "ehgnhhf",
    H: "hhhvhhh", I: "e44444e", J: "72222ic", K: "hikokih", L: "ggggggv", M: "hrllhhh", N: "hhpljhh",
    O: "ehhhhhe", P: "uhhuggg", Q: "ehhhlid", R: "uhhukih", S: "fgge11u", T: "v444444", U: "hhhhhhe",
    V: "hhhhha4", W: "hhhllla", X: "hha4ahh", Y: "hha4444", Z: "v1248gv",
    0: "ehjlphe", 1: "4c4444e", 2: "eh1248v", 3: "v2421he", 4: "26aiv22", 5: "vgu11he", 6: "68guhhe",
    7: "v124888", 8: "ehhehhe", 9: "ehhf12c",
    a: "00e1fhf", b: "ggmphhu", c: "00egghe", d: "11djhhf", e: "00ehvge", f: "698s888", g: "00fhhhf1e",
    h: "ggmphhh", i: "40c444e", j: "2062222ic", k: "ggikoki", l: "c44444e", m: "00qllhh",
    n: "00mphhh", o: "00ehhhe", p: "00uhhhugg", q: "00fhhhf11", r: "00mpggg", s: "00fge1u", t: "88s8896",
    u: "00hhhjd", v: "00hhha4", w: "00hhlla", x: "00ha4ah", y: "00hhhhf1e", z: "00v248v",
    ".": "00000cc", ",": "00000c48", "!": "4444404", "?": "eh12404", "'": "4480000", '"': "aaa0000",
    ":": "0cc0cc0", ";": "0cc0c48", "-": "000v000", "+": "044v440", "/": "11248gg", "(": "2488842",
    ")": "8422248", "[": "e88888e", "]": "e22222e", "%": "op248j3", "*": "04lel40", ">": "8421248",
    "<": "248g842", "=": "00v0v00", "#": "aavavaa",
  };

  const cache = new Map();
  function glyph(ch, color) {
    const key = ch + color;
    let c = cache.get(key);
    if (c) return c;
    const rows = G[ch] || G["?"];
    c = document.createElement("canvas");
    c.width = 5;
    c.height = 9;
    const x = c.getContext("2d");
    x.fillStyle = color;
    for (let r = 0; r < rows.length; r++) {
      const bits = parseInt(rows[r], 32);
      for (let i = 0; i < 5; i++) if (bits & (16 >> i)) x.fillRect(i, r, 1, 1);
    }
    cache.set(key, c);
    return c;
  }

  const width = (text, s = 1) => Math.max(0, text.length * 6 - 1) * s;

  // align: 0 left, 0.5 centre, 1 right
  function draw(ctx, text, x, y, color, { s = 1, align = 0, shadow } = {}) {
    x = Math.round(x - width(text, s) * align);
    y = Math.round(y);
    for (let pass = shadow ? 0 : 1; pass < 2; pass++) {
      const off = pass === 0 ? s : 0;
      for (let i = 0; i < text.length; i++) {
        if (text[i] === " ") continue;
        ctx.drawImage(glyph(text[i], pass === 0 ? shadow : color), x + i * 6 * s + off, y + off, 5 * s, 9 * s);
      }
    }
  }

  function wrap(text, maxW, s = 1) {
    const max = Math.max(8, Math.floor((maxW / s + 1) / 6));
    const lines = [];
    let line = "";
    for (const word of text.split(" ")) {
      const next = line ? line + " " + word : word;
      if (next.length > max && line) { lines.push(line); line = word; }
      else line = next;
    }
    if (line) lines.push(line);
    return lines;
  }

  DM.font = { draw, width, wrap };
})();
