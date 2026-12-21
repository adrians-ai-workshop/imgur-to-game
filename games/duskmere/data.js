/* Duskmere data: gear, creatures, quests, townsfolk and their lines. */
(function () {
  const DM = window.DM;

  const SWORDS = [
    { name: "Rusty Sword", price: 0, dmg: 10, blade: 0.45, len: 0.8 },
    { name: "Iron Longsword", price: 80, dmg: 18, blade: 0.65, len: 0.95 },
    { name: "Knight's Blade", price: 220, dmg: 28, blade: 0.82, len: 1.05 },
    { name: "Moonsilver Edge", price: 480, dmg: 42, blade: 0.95, len: 1.15, glow: true },
    { name: "Dawnbreaker", price: 1000, dmg: 66, blade: 1, len: 1.3, glow: true },
  ];
  const ARMORS = [
    { name: "Traveller's Tunic", price: 0, soak: 0, hp: 100, shade: 0.42 },
    { name: "Leather Jerkin", price: 60, soak: 0.15, hp: 120, shade: 0.28 },
    { name: "Chain Mail", price: 200, soak: 0.3, hp: 140, shade: 0.55, helm: true },
    { name: "Knight's Plate", price: 500, soak: 0.45, hp: 170, shade: 0.8, helm: true },
    { name: "Dragonscale Mail", price: 1100, soak: 0.6, hp: 210, shade: 0.2, helm: true },
  ];
  const SHIELDS = [
    { name: "Plank Shield", price: 0, block: 0.6, w: 0.62, shade: 0.34 },
    { name: "Iron-Bound Shield", price: 70, block: 0.75, w: 0.7, shade: 0.45 },
    { name: "Kite Shield", price: 240, block: 0.86, w: 0.76, shade: 0.68 },
    { name: "Aegis of the Ford", price: 650, block: 0.96, w: 0.84, shade: 0.92 },
  ];
  const POTION = { name: "Healing Draught", price: 30, heal: 60, max: 5 };

  const CREATURES = {
    imp: { name: "Gloom Imp", hp: 30, dmg: 9, speed: 4.4, reach: 1.5, windup: 0.5, cool: 1.3, r: 0.45, gold: [7, 14], pts: 50, gem: 0.08 },
    wolf: { name: "Werewolf", hp: 70, dmg: 15, speed: 5.2, reach: 2, windup: 0.55, cool: 1.5, r: 0.7, gold: [18, 30], pts: 130, gem: 0.2 },
    wraith: { name: "Wraith", hp: 55, dmg: 13, speed: 3.2, reach: 1.9, windup: 0.7, cool: 1.7, r: 0.6, gold: [22, 34], pts: 160, gem: 0.3 },
    troll: { name: "Bog Troll", hp: 190, dmg: 30, speed: 2.4, reach: 2.9, windup: 0.95, cool: 2.1, r: 1.1, gold: [60, 90], pts: 420, gem: 0.6 },
    griffin: { name: "Gryphon", hp: 110, dmg: 20, speed: 6, reach: 2.4, windup: 0.6, cool: 1.8, r: 0.9, gold: [45, 70], pts: 320, gem: 0.45, fly: true },
    dragon: { name: "Vharos, the Dusk Wyrm", hp: 850, dmg: 32, speed: 3.4, reach: 4.6, windup: 1, cool: 2.2, r: 2.4, gold: [500, 600], pts: 3000, gem: 1, boss: true },
  };

  const QUESTS = [
    { title: "Lamps Against the Dark", need: { imp: 4 }, reward: 80, pts: 200,
      offer: ["You carry a sword. Good. Few here still will.",
        "When the sun goes down, things crawl out of the eastern wood.",
        "Begin small. Put four Gloom Imps to the blade tonight."],
      done: "Four fewer pairs of eyes at our windows. The crown pays its debts." },
    { title: "Howls on the South Road", need: { wolf: 3 }, reward: 160, pts: 400,
      offer: ["The miller's goats are gone and the graveyard gate hangs open.",
        "Werewolves. Three of them. Mind your shield, and strike after they lunge.",
        "Spend your coin with Bram and Hilde first. I mean it."],
      done: "The south road is quiet. I had forgotten what that sounded like." },
    { title: "The Weight in the Reeds", need: { troll: 1, wraith: 3 }, reward: 320, pts: 800,
      offer: ["A Bog Troll has been seen beyond the town, and wraiths follow where it walks.",
        "Slay the troll and lay three wraiths to rest.",
        "Raise your shield the instant a blow falls. It staggers them."],
      done: "Then the old stories were true, and so is the worst of them." },
    { title: "Vharos", need: { dragon: 1 }, reward: 800, pts: 2000,
      offer: ["Vharos has woken. He roosts at the standing stones, north-east of the river.",
        "Only after dark. Take your finest steel and every draught you can carry.",
        "If you fall, Duskmere falls. So do not fall."],
      done: "The wyrm is dead! Ring every bell. Duskmere will remember your name." },
  ];

  const isNight = (s) => s.phase === "night";

  const NPCS = [
    { id: "captain", name: "Captain Roswen", role: "Castle Guard", x: -47.5, z: -59, shade: 0.5, hat: "helm", stays: true, face: 0 },
    { id: "king", name: "King Aldric", role: "Lord of Duskmere", x: -52, z: -78, shade: 0.24, hat: "crown", stays: false, face: 0,
      lines: (s) => s.won
        ? ["My wyrm-slayer! Sit. No, stand. Kings are very bad at this part.", "While you keep the watch, Duskmere sleeps."]
        : s.quest >= 2
          ? ["Roswen speaks of you, and she speaks of almost nobody.", "My grandfather sealed the wyrm beneath the stones. Seals wear thin."]
          : ["Another sword-for-hire? Then be a good one.", "See my captain at the gate. She holds the night watch ledger."] },
    { id: "smith", name: "Bram", role: "Blacksmith", x: -20, z: -0.6, shade: 0.3, shop: "sword", face: 0,
      lines: (s) => s.sword === 0
        ? ["That thing on your hip? That's not a sword, that's a rumour.", "Bring me coin and I'll put an edge in your hand."]
        : s.sword >= 4 ? ["Dawnbreaker. I only had the one in me.", "Look after it better than you look after yourself."]
          : ["The steel's holding, I see.", "There's always a keener one, if your purse agrees."] },
    { id: "armorer", name: "Hilde", role: "Armorer", x: -28.5, z: -0.6, shade: 0.55, shop: "armor", face: 0,
      lines: (s) => s.kills === 0
        ? ["Cloth against claws? Brave. Briefly.", "Armor takes the bite. A good shield takes nearly all of it."]
        : ["Still breathing. My favourite kind of customer.", "Let me see those dents."] },
    { id: "apothecary", name: "Nettle", role: "Apothecary", x: -24, z: 19.2, shade: 0.7, shop: "potion", face: 0,
      lines: () => ["Red draughts, brewed by day, drunk in a panic by night.", "Press Q to swallow one. Taste it later."] },
    { id: "innkeeper", name: "Mira", role: "Keeper of the Lantern Inn", x: -32.6, z: 8.4, shade: 0.62, stays: true, inn: true, face: Math.PI / 2,
      lines: (s) => isNight(s)
        ? ["Out at this hour! There's a bed if you want the morning to come quicker."]
        : s.kills > 8 ? ["They sing about you in my taproom. Badly.", "Rest whenever you like."]
          : ["Welcome to the Lantern. The square sells steel, iron and draughts while the sun's up.", "I can wake you at dusk, if you're eager for trouble."] },
    { id: "fisher", name: "Old Tobin", role: "Fisher on the Bridge", x: 1.6, z: 11.6, shade: 0.45, hat: "hood", stays: false, face: 0,
      lines: (s) => s.phase === "day"
        ? ["When I was young we all lived ten paces apart and thought we always would.", "Now half those windows are dark. Still, the river keeps running."]
        : ["Look how the water takes the colour of the sky.", "Get your blade ready. The pretty hour never lasts."] },
    { id: "sister", name: "Sister Elowen", role: "Chapel of the Ford", x: 33, z: 17.2, shade: 0.2, hat: "hood", face: Math.PI,
      lines: (s) => s.hurt
        ? ["You're bleeding on my step. Hold still.", "There. Mended. The Ford keep you."]
        : ["The bells ring at dusk so no one is caught outside by accident.", "Come to me hurt, and I will mend you while the sun is up."] },
    { id: "pip", name: "Pip", role: "Very Brave Child", x: -18, z: 13, shade: 0.75, small: true, wander: 6, face: 0,
      lines: (s) => s.quest >= 3 ? ["Is it true the dragon is bigger than the chapel?", "Bet you it isn't bigger than the castle."]
        : ["When I grow up I'm getting a shield bigger than me.", "I saw treasure chests in the wild at night! Glinting!"] },
    { id: "miller", name: "Goodwife Anwen", role: "Miller", x: 38, z: 68, shade: 0.5, wander: 3, face: -1.6,
      lines: () => ["The wheat doesn't care what prowls at night. I do.", "The graveyard's just west over the bridge. Don't go without your shield."] },
    { id: "guard1", name: "Watchman Orrin", role: "Night Watch", x: -12, z: 13.5, shade: 0.35, hat: "helm", stays: true, wander: 4, face: 0,
      lines: (s) => isNight(s)
        ? ["Imps fear the lamps a little. Wolves do not fear them at all.", "Watch for the raised claw, then raise your shield."]
        : ["Quiet shift. Daytime's for shopping.", "Press M if you lose your bearings."] },
    { id: "villager", name: "Cobb", role: "Townsman", x: 20, z: 8, shade: 0.55, wander: 9, face: 0,
      lines: () => ["I sell turnips. I have never once fought a turnip.", "You do your work, I'll do mine."] },
    { id: "villager2", name: "Ysolde", role: "Weaver", x: -12, z: -24, shade: 0.8, wander: 7, face: 0,
      lines: () => ["My mother's cottage is the one with the tall chimney.", "They're all the one with the tall chimney."] },
  ];

  DM.data = { SWORDS, ARMORS, SHIELDS, POTION, CREATURES, QUESTS, NPCS };
})();
