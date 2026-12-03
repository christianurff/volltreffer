// Kleidung des Schützen: Jede Landschaft hat ihr eigenes Outfit.
// hat: Art der Kopfbedeckung · top/topD: Oberteil hell/dunkel · pants/pantsD: Hose
// Zusätze: stripes (Ringel), stripe (ein Streifen), shorts + socks, boots, scarf [hell, dunkel],
// bandana, vest, lifevest, suspenders, pockets, toggles, reflect, binoculars, mittens,
// sleeve/sleeveD (andere Ärmel), cape, pack (Rucksack), parrot, glasses, hair

export const OUTFITS = {
  // Herbstwald: der Klassiker mit Bommelmütze und Schal
  bommel: {
    label: 'Bommelmütze', hat: 'bommel', hatC: '#e4473d', hatD: '#c23a32', band: '#fff4e4', pom: '#fffaf0',
    top: '#f5a83a', topD: '#df8f22', stripe: '#fff3dc', pants: '#40618f', pantsD: '#34507a', shoe: '#5b3a2b',
    scarf: ['#2f9f90', '#24806f'],
  },
  // Bergwiese: Tiroler Hut mit Feder, Lederhose mit Hosenträgern
  tirol: {
    label: 'Tiroler Hut', hat: 'tirol', hatC: '#55803f', hatD: '#416a31', band: '#d0473c', feather: '#f6f2ea',
    top: '#f3efe6', topD: '#ddd6c6', pants: '#8a5d36', pantsD: '#744c2b', shorts: true, socks: '#f6f2ea',
    shoe: '#4a2f22', suspenders: '#6b4426', sleeve: '#f3efe6',
  },
  // Kirschblütental: Blütenkranz im Haar
  flowers: {
    label: 'Blütenkranz', hat: 'flowers', hair: '#7a4a2a', wreath: ['#ffffff', '#ffb3cc', '#ffe17a', '#f58fb0'], leaves: '#6aa957',
    top: '#f6a5bf', topD: '#e58aa8', stripe: '#ffffff', pants: '#5a74b0', pantsD: '#4a629a', shoe: '#c0504f',
  },
  // Bambuswald: Panda-Kapuze mit Ohren
  panda: {
    label: 'Panda-Kapuze', hat: 'panda', hatC: '#f7f6f2', ears: '#2a2a30',
    top: '#f7f6f2', topD: '#e5e3dc', sleeve: '#2d2d33', sleeveD: '#26262c', pants: '#2d2d33', pantsD: '#26262c', shoe: '#26262c',
  },
  // Lavendelfeld: Baskenmütze, Ringelshirt, rotes Halstuch
  beret: {
    label: 'Baskenmütze', hat: 'beret', hatC: '#2b3350', hair: '#5a3a24',
    top: '#ffffff', topD: '#e8e8ee', stripes: '#2d4f8a', pants: '#2b2f3e', pantsD: '#23263a', shoe: '#2b2b2b', bandana: '#d6453d',
  },
  // Zauberwald: Zauberhut mit Sternen und Umhang
  wizard: {
    label: 'Zauberhut', hat: 'wizard', hatC: '#5b45a8', hatD: '#46348c', star: '#ffd84a',
    top: '#5b45a8', topD: '#46348c', stars: '#ffd84a', pants: '#3b3170', pantsD: '#31295e', shoe: '#2a2340', cape: '#3a2b7c',
  },
  // Canyon: Cowboyhut, Weste, Halstuch, Stiefel
  cowboy: {
    label: 'Cowboyhut', hat: 'cowboy', hatC: '#a2713f', hatD: '#845a31', band: '#4a3020', hair: '#6a4024',
    top: '#cf5a4a', topD: '#b8483a', vest: '#7e5530', pants: '#3f5f8f', pantsD: '#34507a', shoe: '#6b4226', boots: true, bandana: '#e8c44a',
  },
  // Savanne: Tropenhelm, Khaki, Fernglas
  safari: {
    label: 'Tropenhelm', hat: 'safari', hatC: '#e6d19c', hatD: '#ccb37c', band: '#8a6a3c',
    top: '#c9b27a', topD: '#b39b62', pockets: true, pants: '#a58a55', pantsD: '#8f7646', shorts: true, socks: '#e8dcc0', shoe: '#6b4a2f', binoculars: true,
  },
  // Regenwald: Stirnband und ein Papagei auf dem Kopf
  jungle: {
    label: 'Stirnband mit Papagei', hat: 'headband', hair: '#3a2618', band: '#e8443a',
    top: '#3f9b6b', topD: '#33835a', pants: '#6f6a3e', pantsD: '#5f5a33', shorts: true, shoe: '#4a3a2a', parrot: true,
  },
  // Vulkaninsel: Schutzhelm mit Lampe, Warnjacke
  hardhat: {
    label: 'Schutzhelm', hat: 'hardhat', hatC: '#ffc928', hatD: '#e5ae12',
    top: '#f2862a', topD: '#d9721c', reflect: '#eef3f6', pants: '#3c4048', pantsD: '#33363d', shoe: '#2c2c30', boots: true,
  },
  // Polarnacht: Fellmütze mit Ohrenklappen, Parka, Fäustlinge
  ushanka: {
    label: 'Fellmütze', hat: 'ushanka', hatC: '#7a5a42', hatD: '#5f4433', fur: '#eadfcb',
    top: '#3f6fb5', topD: '#335d9c', pants: '#2e3a52', pantsD: '#263045', shoe: '#3a2a22', boots: true,
    scarf: ['#e04a3c', '#c23a30'], mittens: '#e04a3c',
  },
  // Mond: Raumanzug mit Helm und Rucksack
  astro: {
    label: 'Raumanzug', hat: 'astro',
    top: '#f2f4f7', topD: '#d9dde4', stripe: '#3f7fd6', pants: '#e3e7ec', pantsD: '#cfd4dc', shoe: '#8a909c', boots: true,
    pack: '#dfe3ea', mittens: '#c9ced8',
  },
  // Küste: gelber Südwester und Regenjacke, Gummistiefel
  souwester: {
    label: 'Südwester', hat: 'souwester', hatC: '#f3c534', hatD: '#d9ab1e',
    top: '#f3c534', topD: '#d9ab1e', toggles: '#7a5a22', pants: '#3f5f8f', pantsD: '#34507a', shoe: '#2f7a4a', boots: true,
  },
  // Floßfahrt: Kapitänsmütze und Schwimmweste
  captain: {
    label: 'Kapitänsmütze', hat: 'captain', hatC: '#ffffff', hatD: '#e2e6ec', visor: '#1f2a3c', badge: '#f2c230',
    top: '#ffffff', topD: '#e8e8ee', stripes: '#2d4f8a', pants: '#2b3a5a', pantsD: '#23304a', shorts: true, shoe: '#f4f1ea', lifevest: '#ff7a2f',
  },
  // Badeurlaub: Strohhut, Sonnenbrille, Hawaiihemd
  beach: {
    label: 'Badeurlaub', hat: 'sunhat', hatC: '#ecd08e', hatD: '#d4b56c', band: '#e8443a', glasses: true,
    top: '#36b6c8', topD: '#2a9cad', dots: '#ffffff', pants: '#ff7a5a', pantsD: '#e8664a', shorts: true, shoe: '#f4d0a0',
  },
};
