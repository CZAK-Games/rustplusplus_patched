// ==UserScript==
// @name         RustClash Blueprint Tracker – December 2026
// @namespace    czak.rustclash
// @version      1.2
// @description  Level 1, 2, 3 i Engineering jako drzewka z liniami (układ pobierany z rust-tech-tree: Staging/Live). Kafelki zostają klikalne. Na kafelkach koszt badania w research table (scrap).
// @match        https://wiki.rustclash.com/blueprint-tracker*
// @grant        GM_xmlhttpRequest
// @connect      rust-tech-tree.vercel.app
// @run-at       document-end
// @updateURL    https://raw.githubusercontent.com/CZAK-Games/rustplusplus_patched/master/tools/rustclash-blueprint-tracker.user.js
// @downloadURL  https://raw.githubusercontent.com/CZAK-Games/rustplusplus_patched/master/tools/rustclash-blueprint-tracker.user.js
// ==/UserScript==

(function () {
  'use strict';

  // ---------- USTAWIENIA ----------
  // 'staging' = nowy układ z grudniowego update'u (do 3.12 wieczorem)
  // 'live'    = układ z gry aktualnie na serwerach (po 3.12 przełącz na to)
  const SOURCE = 'staging';
  // Znaczki z kosztem badania w research table (scrap): 10 / 20 / 40 / 100 / 300 (rzadkość przedmiotu).
  // Główne źródło: pole 'cost' z rust-tech-tree (aktualne). Dla przedmiotów spoza drzewek: tabela SCRAP_RAW (z bota).
  const SHOW_SCRAP = true;
  const BASE = 'https://rust-tech-tree.vercel.app/data/';
  // colUnit/rowUnit = siatka drzewka w jednostkach gry (Level 1-3: kafelki co 96 w poziomie, Engineering: co 32)
  // colw/rowh = piksele na jedną kolumnę/wiersz (1 jednostka gry = ok. 0,53 px, żeby kafelek 128 = 68 px)
  const REMOTE = {
    "Workbench Level 1": { file: 'workbench1-None', colUnit: 96, rowUnit: 192, size: { colw: 48, rowh: 100, tw: 68, th: 88, img: 40, font: 9 } },
    "Workbench Level 2": { file: 'workbench2-None', colUnit: 96, rowUnit: 192, size: { colw: 48, rowh: 100, tw: 68, th: 88, img: 40, font: 9 } },
    "Workbench Level 3": { file: 'workbench3-None', colUnit: 96, rowUnit: 192, size: { colw: 48, rowh: 100, tw: 68, th: 88, img: 40, font: 9 } },
    "Engineering Workbench": { file: 'iotable-None', colUnit: 32, rowUnit: 192, size: { colw: 17, rowh: 102, tw: 68, th: 88, img: 40, font: 9 } }
  };

  // ---------- układy drzewek: wszystkie pobierane z sieci (patrz REMOTE) ----------
  const TREES = {};

  // ---------- pozostałe sekcje: koszt dojścia do węzła (rodzic zawsze tańszy od dziecka) ----------
  const PATH_RAW = `Switch|15;Tank Top|15;Water Bucket|15;Beenie Hat|30;Large Planter Box|30;Longsword|30;Mail Box|30;Salvaged Hammer|30;T-Shirt|30;Bucket Helmet|45;Chair|45;Chicken Coop|45;Improvised Balaclava|45;Paddle|45;Triangle Planter Box|45;Beehive|60;Hatchet|60;Hazmat Suit|60;Hot Air Balloon Armor|60;Kayak|60;Longsleeve T-Shirt|60;Miners Hat|60;Reinforced Glass Window|60;Bee Grenade|75;Salvaged Shelves|75;Shorts|75;Snow Jacket|75;Speargun|75;Tuna Can Lamp|75;Water Wheel|75;Wooden Barricade Cover|75;Boat Building Station|90;Boots|90;Clan Table|90;Engineering Workbench|90;Hoodie|90;Jacket|90;Medical Syringe|90;Riot Helmet|90;Rug|90;Salvaged Axe|90;Speargun Spear|90;Stone Barricade|90;Bed|105;Large Solar Panel|105;Pants|105;Prisoner Hood|105;Road Sign Gloves|105;Chainlink Fence|120;Coffee Can Helmet|120;Large Medkit|120;Large Wooden Sign|120;Pickaxe|120;SKS|120;Small Rechargeable Battery|120;Wooden Ladder|120;Bear Skin Rug|135;Ceiling Light|135;Chainlink Fence Gate|135;Mini Fridge|135;Road Sign Kilt|135;Salvaged Sword|135;Small Water Catcher|135;Splitter|135;Wooden Barricade|135;Asbestos Armor Insert|150;Electrical Branch|150;Flasher Light|150;Metal Detector|150;Parachute|150;Road Sign Jacket|150;Root Combiner|150;Timer|150;Wooden Armor Insert|150;Audio Alarm|165;Barbed Wooden Barricade|165;Blocker|165;Concrete Barricade|165;Electric Heater|165;Floor grill|165;Huge Wooden Sign|165;Metal horizontal embrasure|165;Pressure Pad|165;Roadsign Horse Armor|165;Sprinkler|165;Armored Door|180;Button|180;Diver propulsion vehicle|180;Door Controller|180;Metal Vertical embrasure|180;Modular Car Lift|180;OR Switch|180;Prison Cell Gate|180;Search Light|180;Spinning Wheel|180;Weapon Lasersight|180;Wooden Floor Spikes|180;Digital Clock|195;Floor triangle grill|195;Fluid Splitter|195;Heavy Plate Jacket|195;Heavy Plate Pants|195;High Quality Horse Shoes|195;Reactive Target|195;Reinforced Wooden Shield|195;Small Boat Engine|195;Telephone|195;Wood Shutters|195;XOR Switch|195;Boat Building Plan|210;Counter|210;Drop Box|210;Fluid Switch & Pump|210;HBHF Sensor|210;Laser Detector|210;Lead Armor Insert|210;Metal Shield|210;Prison Cell Wall|210;Snap Trap|210;Watch Tower|210;Compound Bow|225;Medium Rechargeable Battery|225;Metal Barricade|225;Metal Window Bars|225;Seismic Sensor|225;Steering Wheel|225;12 Gauge Buckshot|240;Cockpit Vehicle Module|240;Engine Vehicle Module|240;Garage Door|240;Handcuffs|240;HV 5.56 Rifle Ammo|240;Large Water Catcher|240;Rear Seats Vehicle Module|240;Sail|240;Tin Can Alarm|240;Anchor|255;Mini Crossbow|255;Night Vision Goggles|255;Plank|255;12 Gauge Slug|270;Fridge|270;High External Wooden Wall|270;Medium Quality Carburetor|270;Medium Quality Crankshaft|270;Medium Quality Pistons|270;Medium Quality Spark Plugs|270;Medium Quality Valves|270;Powered Water Purifier|270;RF Pager|270;Small Ramp|270;Triangle Ladder Hatch|270;Electric Furnace|285;Mace|285;RAND Switch|285;RF Broadcaster|285;RF Receiver|285;RF Transmitter|285;Smart Switch|285;12 Gauge Incendiary Shell|300;AND Switch|300;Armored Double Door|300;Cannonball|300;Cockpit With Engine Vehicle Module|300;Incendiary 5.56 Rifle Ammo|300;Ladder Hatch|300;Large Flatbed Vehicle Module|300;Passenger Vehicle Module|300;Pump Shotgun|300;Smart Alarm|300;Storage Adaptor|300;Storage Monitor|300;Cannon|315;Industrial Conveyor|315;Memory Cell|315;Salvaged Cleaver|315;Computer Station|330;High External Wooden Gate|330;Industrial Splitter|330;Locker|330;Industrial Combiner|345;Siege Tower|345;Tesla Coil|345;Waterpipe Shotgun|345;Armored Cockpit Vehicle Module|360;Armored Ladder Hatch|360;Armored Triangle Ladder Hatch|360;Flare|360;Fuel Tank Vehicle Module|360;Homemade Landmine|360;PTZ CCTV Camera|360;Taxi Vehicle Module|360;Combat Knife|375;Drone|390;Industrial Crafter|390;Large Furnace|390;Pistol Bullet|390;Binoculars|405;Double Barrel Shotgun|405;Soda Can Silencer|405;Wind Turbine|405;Armored Passenger Vehicle Module|420;Cooking Workbench|420;MP5A4|420;Revolver|420;Semi-Automatic Pistol|420;Storage Vehicle Module|420;Fire Arrow|435;Large Rechargeable Battery|435;Weapon flashlight|435;Beancan Grenade|450;Chainsaw|450;F1 Grenade|450;Molotov Cocktail|450;Small Oil Refinery|450;Flame Turret|465;Shotgun Trap|465;Camper Vehicle Module|480;Explosive 5.56 Rifle Ammo|480;Flashbang|480;Handmade SMG|480;Elevator|495;Python Revolver|510;Satchel Charge|510;Oil Filter Silencer|525;Battering Ram|540;Metal Chest Plate|540;Metal Facemask|540;Auto Turret|555;Ballista|570;High Caliber Revolver|570;High External Stone Wall|570;Hammerhead Bolt|600;Incendiary Bolt|600;Mounted Ballista|600;Piercer Bolt|600;Pitchfork Bolt|600;Catapult|630;HMLMG|660;Scattershot|660;Bee Catapult Bomb|690;Firebomb|690;Flame Thrower|690;High External Stone Gate|690;HV Pistol Ammo|690;Timed Explosive Charge|720;Incendiary Pistol Bullet|750;Muzzle Boost|750;Muzzle Brake|750;Assault Rifle|780;Rocket|780;Custom SMG|810;Thompson|810;Smoke Grenade|840;5.56 Rifle Ammo|870;Propane Explosive Bomb|870;Bolt Action Rifle|900;Mortar|930;Semi-Automatic Rifle|930;8x Zoom Scope|960;Fragmentation Mortar Shell|960;Mortar Shell|960;Extended Magazine|990;Gas Compression Overdrive|1050;Homing Missile Launcher|1050;Targeting Attachment|1050;Rocket Launcher|1110;SAM Ammo|1140;High Velocity Rocket|1170;Incendiary Rocket|1170;Torpedo|1200`;

  // ---------- koszt badania w research table (scrap) - zapas dla przedmiotów spoza drzewek ----------
  // Z rustlabsResearchData.json w bocie, przeliczone na obecne koszty (15>20, 30>40, 60>100, 120>300, domyślne 10).
  const SCRAP_RAW = `12 Gauge Buckshot|40;12 Gauge Incendiary Shell|40;12 Gauge Slug|40;5.56 Rifle Ammo|100;8x Zoom Scope|100;AND Switch|20;Acoustic Guitar|20;Anchor|20;Animal Fence|20;Animal Fence Gate|40;Armored Cockpit Vehicle Module|100;Armored Door|300;Armored Double Door|300;Armored Ladder Hatch|100;Armored Passenger Vehicle Module|100;Armored Triangle Ladder Hatch|100;Asbestos Armor Insert|100;Assault Rifle|300;Audio Alarm|20;Auto Turret|300;Ballista|40;Bandage|10;Barbed Wooden Barricade|40;Barbeque|10;Battering Ram|40;Beancan Grenade|40;Bear Skin Rug|20;Bed|40;Bee Catapult Bomb|40;Bee Grenade|20;Beehive|20;Beenie Hat|20;Binoculars|40;Biofuel Generator|40;Blocker|20;Blow Pipe|40;Boat Building Plan|40;Boat Building Station|40;Bolt Action Rifle|300;Bone Armor|10;Bone Club|10;Bone Helmet|10;Bone Knife|10;Boomerang|10;Boots|40;Bota Bag|10;Bucket Helmet|40;Building Plan|10;Burlap Gloves|10;Burlap Headwrap|10;Burlap Shirt|10;Burlap Shoes|10;Burlap Trousers|10;Button|20;Camp Fire|10;Camper Vehicle Module|100;Candle Hat|10;Cannon|20;Cannonball|40;Catapult|100;Ceiling Light|20;Chainlink Fence|20;Chainlink Fence Gate|20;Chainsaw|100;Chair|20;Chicken Coop|20;Clan Table|40;Cockpit Vehicle Module|100;Cockpit With Engine Vehicle Module|100;Code Lock|10;Coffee Can Helmet|40;Combat Knife|40;Composter|10;Compound Bow|40;Computer Station|40;Concrete Barricade|20;Cooking Workbench|40;Counter|40;Creamy Pure Anti-Rad Tea|10;Creamy Pure Cooling Tea|10;Creamy Pure Harvesting Tea|10;Creamy Pure Healing Tea|10;Creamy Pure Max Health Tea|10;Creamy Pure Ore Tea|10;Creamy Pure Scrap Tea|10;Creamy Pure Warming Tea|10;Creamy Pure Wood Tea|10;Crossbow|10;Custom SMG|100;Digital Clock|40;Diver propulsion vehicle|40;Door Controller|40;Double Barrel Shotgun|100;Drone|100;Drop Box|40;Duct Tape|40;Electric Furnace|40;Electric Heater|40;Electrical Branch|20;Elevator|100;Empty Propane Tank|40;Engine Vehicle Module|100;Engineering Workbench|100;Eoka Pistol|10;Explosive 5.56 Rifle Ammo|100;Explosives|300;Extended Magazine|100;F1 Grenade|40;Fire Arrow|20;Firebomb|40;Flame Thrower|100;Flame Turret|40;Flare|20;Flashbang|40;Flasher Light|20;Flashlight|10;Flatbed Vehicle Module|100;Floor grill|40;Floor triangle grill|40;Fluid Combiner|20;Fluid Splitter|20;Fluid Switch & Pump|20;Fragmentation Mortar Shell|40;Fridge|20;Fuel Tank Vehicle Module|100;Furnace|10;Garage Door|40;Gas Compression Overdrive|100;Gears|100;Gun Powder|10;HBHF Sensor|40;HMLMG|300;HV 5.56 Rifle Ammo|100;HV Pistol Ammo|100;Hammer|10;Hammerhead Bolt|40;Handcuffs|40;Handmade Fishing Rod|10;Handmade SMG|100;Handmade Shell|10;Hatchet|40;Hazmat Suit|100;Heavy Plate Helmet|100;Heavy Plate Jacket|100;Heavy Plate Pants|100;Hide Boots|10;Hide Halterneck|10;Hide Pants|10;Hide Poncho|10;Hide Skirt|10;Hide Vest|10;High Caliber Revolver|100;High External Stone Gate|300;High External Stone Wall|300;High External Wooden Gate|100;High External Wooden Wall|100;High Quality Carburetor|20;High Quality Crankshaft|20;High Quality Horse Shoes|40;High Quality Pistons|20;High Quality Spark Plugs|20;High Quality Valves|20;High Velocity Arrow|10;High Velocity Rocket|100;Hitch & Trough|10;Holosight|100;Homemade Landmine|100;Homing Missile|100;Homing Missile Launcher|100;Hoodie|40;Hopper|20;Hot Air Balloon Armor|40;Huge Wooden Sign|40;Hunting Bow|10;Igniter|20;Improvised Balaclava|20;Incapacitate Dart|40;Incendiary 5.56 Rifle Ammo|100;Incendiary Bolt|40;Incendiary Pistol Bullet|100;Incendiary Rocket|100;Industrial Combiner|20;Industrial Conveyor|20;Industrial Crafter|40;Industrial Splitter|20;Jacket|20;Kayak|20;Key Lock|10;Ladder Hatch|100;Lantern|10;Large Flatbed Vehicle Module|100;Large Furnace|100;Large Medkit|40;Large Planter Box|20;Large Rechargeable Battery|40;Large Solar Panel|40;Large Water Catcher|40;Large Wood Box|10;Large Wooden Sign|40;Laser Detector|40;Lead Armor Insert|100;Leather Gloves|10;Locker|40;Longsleeve T-Shirt|20;Longsword|40;Low Grade Fuel|10;Low Quality Carburetor|20;Low Quality Crankshaft|20;Low Quality Pistons|20;Low Quality Spark Plugs|20;Low Quality Valves|20;MP5A4|300;Mace|40;Machete|10;Mail Box|20;Medical Honey Bandage|20;Medical Syringe|40;Medium Quality Carburetor|20;Medium Quality Crankshaft|20;Medium Quality Pistons|20;Medium Quality Spark Plugs|20;Medium Quality Valves|20;Medium Rechargeable Battery|40;Medium Wooden Sign|10;Memory Cell|40;Metal Barricade|100;Metal Blade|40;Metal Chest Plate|300;Metal Detector|40;Metal Facemask|300;Metal Pipe|100;Metal Shield|100;Metal Shop Front|10;Metal Spring|100;Metal Vertical embrasure|20;Metal Window Bars|40;Metal horizontal embrasure|20;Milky Pure Anti-Rad Tea|10;Milky Pure Cooling Tea|10;Milky Pure Harvesting Tea|10;Milky Pure Healing Tea|10;Milky Pure Max Health Tea|10;Milky Pure Ore Tea|10;Milky Pure Scrap Tea|10;Milky Pure Warming Tea|10;Milky Pure Wood Tea|10;Miners Hat|20;Mini Crossbow|40;Mixing Table|40;Modular Car Lift|100;Molotov Cocktail|40;Mortar|100;Mortar Shell|40;Mounted Ballista|40;Muzzle Boost|100;Muzzle Brake|100;Nailgun Nails|10;Netting|10;Night Vision Goggles|100;Note|10;OR Switch|20;Oil Filter Silencer|20;PTZ CCTV Camera|40;Paddle|20;Pants|40;Parachute|100;Passenger Vehicle Module|100;Pickaxe|40;Piercer Bolt|40;Pistol Bullet|40;Pitchfork Bolt|40;Plank|20;Powered Water Purifier|40;Pressure Pad|20;Prison Cell Gate|40;Prison Cell Wall|40;Prisoner Hood|10;Propane Explosive Bomb|40;Pump Shotgun|100;Python Revolver|100;RAND Switch|20;RF Broadcaster|20;RF Pager|20;RF Receiver|20;RF Transmitter|20;Radiation Dart|40;Reactive Target|20;Rear Seats Vehicle Module|100;Reinforced Glass Window|100;Reinforced Wooden Shield|100;Repair Bench|10;Revolver|40;Riot Helmet|40;Road Sign Gloves|20;Road Sign Jacket|40;Road Sign Kilt|40;Road Signs|40;Roadsign Horse Armor|100;Rock|10;Rocket|100;Rocket Launcher|300;Root Combiner|40;Rug|20;SAM Ammo|40;SKS|100;Sail|20;Salvaged Axe|100;Salvaged Cleaver|40;Salvaged Hammer|40;Salvaged Icepick|100;Salvaged Shelves|40;Salvaged Sword|20;Sandbag Barricade|20;Satchel Charge|100;Scatter Dart|40;Scattershot|40;Search Light|40;Seismic Sensor|40;Semi-Automatic Pistol|100;Semi-Automatic Rifle|100;Sewing Kit|40;Sheet Metal Door|10;Shirt|40;Shorts|20;Shotgun Trap|100;Siege Tower|20;Simple Handmade Sight|10;Single Plant Pot|10;Siren Light|20;Sleeping Bag|10;Small Boat Engine|20;Small Generator|40;Small Oil Refinery|40;Small Ramp|20;Small Rechargeable Battery|20;Small Spike Trap|10;Small Water Catcher|20;Small Wooden Sign|10;Smart Alarm|40;Smart Switch|20;Smoke Grenade|40;Snap Trap|40;Snow Jacket|20;Soda Can Silencer|20;Speargun|20;Speargun Spear|20;Spinning Wheel|20;Splitter|20;Sprinkler|20;Steering Wheel|20;Stone Barricade|20;Stone Fireplace|20;Stone Hatchet|10;Stone Pickaxe|10;Stone Spear|10;Storage Adaptor|20;Storage Monitor|40;Storage Vehicle Module|100;Strengthened Glass Window|40;Survey Charge|300;Survival Fish Trap|10;Switch|20;T-Shirt|20;Table|20;Tank Top|20;Targeting Attachment|100;Taxi Vehicle Module|100;Telephone|40;Tesla Coil|20;Thompson|100;Timed Explosive Charge|300;Timer|20;Tin Can Alarm|40;Tool Cupboard|10;Torch|10;Torpedo|40;Triangle Ladder Hatch|100;Triangle Planter Box|20;Tuna Can Lamp|20;Vending Machine|10;Watch Tower|40;Water Barrel|20;Water Bucket|20;Water Pump|40;Water Purifier|10;Water Wheel|100;Waterpipe Shotgun|40;Weapon Lasersight|100;Weapon flashlight|40;Wind Turbine|100;Wolf Headdress|10;Wood Armor Gloves|10;Wood Armor Helmet|10;Wood Armor Pants|10;Wood Chestplate|10;Wood Dart|40;Wood Double Door|10;Wood Shutters|20;Wood Storage Box|10;Wooden Armor Insert|100;Wooden Arrow|10;Wooden Barricade|20;Wooden Barricade Cover|20;Wooden Floor Spikes|20;Wooden Horse Armor|10;Wooden Ladder|100;Wooden Shield|10;Wooden Spear|10;Wooden Window Bars|10;XOR Switch|20`;

  const norm = s => (s || '').toLowerCase().replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const COST = new Map();   // display (z rust-tech-tree) -> koszt badania w scrapie
  const SCRAP = new Map(SCRAP_RAW.split(';').map(p => { const [n, c] = p.split('|'); return [norm(n), +c]; }));
  const PATH = new Map(PATH_RAW.split(';').map(p => { const [n, c] = p.split('|'); return [norm(n), +c]; }));

  const SVGNS = 'http://www.w3.org/2000/svg';
  const imp = (el, props) => Object.entries(props).forEach(([k, v]) => el.style.setProperty(k, v, 'important'));

  // ---------- pobieranie układu z rust-tech-tree ----------
  function getJSON(url) {
    return new Promise((resolve, reject) => {
      const parse = txt => { try { resolve(JSON.parse(txt)); } catch (e) { reject(e); } };
      if (typeof GM_xmlhttpRequest === 'function') {
        GM_xmlhttpRequest({
          method: 'GET', url, timeout: 10000,
          onload: r => (r.status >= 200 && r.status < 300) ? parse(r.responseText) : reject(new Error('HTTP ' + r.status)),
          onerror: () => reject(new Error('błąd sieci')),
          ontimeout: () => reject(new Error('timeout'))
        });
      } else {
        fetch(url).then(r => r.ok ? r.text() : Promise.reject(new Error('HTTP ' + r.status))).then(parse, reject);
      }
    });
  }

  // JSON z rust-tech-tree -> { nodes: {nazwa: [kolumna, wiersz]}, edges: [[rodzic, dziecko]] }
  function layoutFromJson(data, cfg) {
    // tak jak na stronie rust-tech-tree: bierzemy tylko to, co jest połączone z korzeniami (show_trees)
    const keep = new Set(data.show_trees || []);
    let added;
    do {
      added = false;
      data.links.forEach(({ source, target }) => {
        if (keep.has(source) !== keep.has(target)) { keep.add(source); keep.add(target); added = true; }
      });
    } while (added);

    const nodes = data.nodes.filter(n => keep.has(n.id));
    if (!nodes.length) throw new Error('pusty układ');
    const byId = new Map(nodes.map(n => [n.id, n]));
    const minX = Math.min(...nodes.map(n => n.x));
    const minY = Math.min(...nodes.map(n => n.y));

    // zabezpieczenie przed nakładaniem: kafelek zajmuje 'step' kolumn
    const step = Math.max(1, Math.ceil(cfg.size.tw / cfg.size.colw));
    const taken = new Set();
    const busy = (c, r) => { for (let d = -(step - 1); d < step; d++) if (taken.has((c + d) + ',' + r)) return true; return false; };
    const pos = {};
    nodes.forEach(n => {
      let c = Math.round((n.x - minX) / cfg.colUnit);
      const r = Math.round((n.y - minY) / cfg.rowUnit);
      while (busy(c, r)) c += step;        // normalnie nie odpala
      taken.add(c + ',' + r);
      if (!(n.display in pos)) pos[n.display] = [c, r];
    });

    const edges = data.links
      .filter(l => byId.has(l.source) && byId.has(l.target))
      .map(l => [byId.get(l.source).display, byId.get(l.target).display]);
    return { nodes: pos, edges, size: cfg.size };
  }

  const loaded = [], failed = [];
  function loadLayouts() {
    if (SOURCE !== 'staging' && SOURCE !== 'live') return Promise.resolve();
    const dir = SOURCE === 'live' ? BASE : BASE + 'staging/';
    return Promise.all(Object.entries(REMOTE).map(([title, cfg]) =>
      getJSON(dir + cfg.file + '.json')
        .then(d => { (d.nodes || []).forEach(n => { if (n.display && n.cost && !COST.has(norm(n.display))) COST.set(norm(n.display), n.cost); }); TREES[title] = layoutFromJson(d, cfg); loaded.push(title); })
        .catch(e => { failed.push(title); console.warn('[blueprint-tree] ' + title + ':', e && e.message ? e.message : e); })
    ));
  }

  // ---------- rysowanie ----------
  const itemName = li => {
    const img = li.querySelector('img');
    if (img && img.alt) return norm(img.alt);
    const c = li.cloneNode(true);
    c.querySelectorAll('.tm-scrap').forEach(e => e.remove());
    return norm(c.textContent.replace(/^\s*\d+\s*/, ''));
  };
  const itemsOf = ul => [...ul.children].filter(el => el.tagName === 'LI');

  function drawTree(ul, cfg, title) {
    const S = Object.assign({ colw: 128, rowh: 156, tw: 108, th: 124, img: 0, font: 11 }, cfg.size || {});
    const sq = s => norm(s).replace(/[^a-z0-9]/g, '');
    const nodes = new Map(Object.entries(cfg.nodes).map(([n, p]) => [norm(n), p]));
    const nodesSq = new Map(Object.entries(cfg.nodes).map(([n, p]) => [sq(n), p]));
    const lis = itemsOf(ul);
    let maxCol = 0, maxRow = 0;
    nodes.forEach(([c, r]) => { maxCol = Math.max(maxCol, c); maxRow = Math.max(maxRow, r); });

    // elementy spoza układu trafiają w dodatkowy wiersz pod drzewkiem (co tyle kolumn, żeby się nie nakładały)
    const step = Math.max(1, Math.ceil(S.tw / S.colw));
    const perRow = Math.floor(maxCol / step) + 1;
    let extra = 0;
    const missing = [];
    const pos = new Map();
    lis.forEach(li => {
      const n = itemName(li);
      if (nodes.has(n)) pos.set(n, nodes.get(n));
      else if (nodesSq.has(sq(n))) pos.set(n, nodesSq.get(sq(n)));
      else {
        pos.set(n, [(extra % perRow) * step, maxRow + 1 + Math.floor(extra / perRow)]);
        extra++; missing.push(n);
      }
      const [c, r] = pos.get(n);
      imp(li, {
        position: 'absolute', left: c * S.colw + 'px', top: r * S.rowh + 'px',
        width: S.tw + 'px', height: S.th + 'px', margin: '0', padding: '2px', 'box-sizing': 'border-box',
        'z-index': '1', overflow: 'hidden', 'text-align': 'center', 'font-size': S.font + 'px', 'line-height': '1.15'
      });
      li.title = li.querySelector('img') ? li.querySelector('img').alt : '';
      const img = li.querySelector('img');
      if (img && S.img) imp(img, { width: S.img + 'px', height: S.img + 'px' });
    });
    if (missing.length) console.log('[blueprint-tree] ' + title + ': ' + missing.length + ' elementów poza układem:', missing.join(', '));
    const rows = maxRow + 1 + Math.ceil(extra / perRow);
    imp(ul, {
      position: 'relative', display: 'block', padding: '0', margin: '20px 0', 'list-style': 'none',
      width: maxCol * S.colw + S.tw + 'px', height: (rows - 1) * S.rowh + S.th + 'px', float: 'none'
    });
    if (ul.parentElement) imp(ul.parentElement, { 'overflow-x': 'auto' });

    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'tm-tree-lines');
    imp(svg, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', 'pointer-events': 'none', 'z-index': '0', overflow: 'visible' });
    const gap = (S.rowh - S.th) / 2;
    const posSq = new Map([...pos].map(([n, v]) => [sq(n), v]));
    const find = name => pos.get(norm(name)) || posSq.get(sq(name));
    const skipped = [];
    cfg.edges.forEach(([p, c]) => {
      const a = find(p), b = find(c);
      if (!a || !b) { skipped.push(p + " -> " + c); return; }
      const x1 = a[0] * S.colw + S.tw / 2, y1 = a[1] * S.rowh + S.th;
      const x2 = b[0] * S.colw + S.tw / 2, y2 = b[1] * S.rowh;
      const ym = y2 - gap;
      const path = document.createElementNS(SVGNS, 'path');
      path.setAttribute('d', `M${x1} ${y1} V${ym} H${x2} V${y2}`);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', '#8da64a');
      path.setAttribute('stroke-width', '2');
      svg.appendChild(path);
    });
    ul.insertBefore(svg, ul.firstChild);
    ul.dataset.tmTree = '1';
    if (skipped.length) console.log('[blueprint-tree] ' + title + ': ' + skipped.length + ' linii bez kafelka na stronie (brak przedmiotu na wiki albo inna nazwa):', skipped.join('; '));
  }

  function sortByPath(ul) {
    const items = itemsOf(ul);
    const rank = li => (PATH.has(itemName(li)) ? PATH.get(itemName(li)) : 1e6);
    const sorted = items.slice().sort((a, b) => rank(a) - rank(b));
    if (sorted.some((el, i) => el !== items[i])) sorted.forEach(el => ul.appendChild(el));
  }

  // znaczek z kosztem badania w scrapie w rogu kafelka
  const SCRAP_COLOR = { 10: '#6b7280', 20: '#5b8c3a', 40: '#c28a1d', 100: '#c2561d', 300: '#b3262d' };
  function addScrapBadges() {
    if (!SHOW_SCRAP) return;
    document.querySelectorAll('ul.tracker-blueprints > li').forEach(li => {
      if (li.dataset.tmScrap) return;
      li.dataset.tmScrap = '1';
      const name = itemName(li);
      const cost = COST.get(name) || SCRAP.get(name);
      if (!cost) return;
      if (getComputedStyle(li).position === 'static') imp(li, { position: 'relative' });
      const b = document.createElement('span');
      b.className = 'tm-scrap';
      b.textContent = cost;
      b.title = 'Research table: ' + cost + ' scrap';
      b.style.cssText = 'position:absolute;top:1px;right:1px;z-index:2;min-width:16px;padding:0 3px;border-radius:7px;' +
        'background:' + (SCRAP_COLOR[cost] || '#6b7280') + ';color:#fff;font:bold 9px/14px sans-serif;text-align:center;pointer-events:none;box-shadow:0 0 2px rgba(0,0,0,.6)';
      li.appendChild(b);
    });
  }

  const hasLines = ul => [...ul.children].some(el => el.classList && el.classList.contains('tm-tree-lines'));
  let ready = false;
  let applied = 0;
  function apply() {
    if (!ready) return;
    document.querySelectorAll('.workbench').forEach(block => {
      const h = block.querySelector('h2');
      const ul = block.querySelector('ul.tracker-blueprints');
      if (!h || !ul) return;
      if (ul.dataset.tmTree && hasLines(ul)) return;
      const title = norm(h.textContent);
      const key = Object.keys(TREES).find(k => norm(k) === title);
      if (key) { drawTree(ul, TREES[key], key); applied++; }
      else if (title !== 'research only') { sortByPath(ul); }
    });
    addScrapBadges();
  }

  function toast(msg) {
    const d = document.createElement('div');
    d.textContent = msg;
    d.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:99999;background:#1c2726;color:#fff;padding:6px 10px;border-radius:6px;font:12px sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.5)';
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 6000);
  }

  new MutationObserver(() => { clearTimeout(apply.t); apply.t = setTimeout(apply, 300); })
    .observe(document.body, { childList: true, subtree: true });

  loadLayouts().then(() => {
    ready = true;
    apply();
    let tries = 0;
    const timer = setInterval(() => { apply(); if (++tries >= 10) clearInterval(timer); }, 500);
    console.log('[blueprint-tree] źródło:', SOURCE, '| pobrane:', loaded.join(', ') || '-', '| błędy:', failed.join(', ') || '-', '| narysowane drzewka:', applied);
    toast('Blueprint tree (' + SOURCE + '): ' + loaded.length + '/' + Object.keys(REMOTE).length + ' drzewek z sieci' +
      (failed.length ? ' – nie pobrano: ' + failed.join(', ').replace(/Workbench /g, '') : ''));
  });
})();
