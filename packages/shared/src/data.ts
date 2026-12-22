import type { FurnitureDef, NpcDef, QuestDef, RecipeDef, RegionId, ResourceDef, HarvestNodeDef } from './types';

// ---------------------------------------------------------------- resources
export const RESOURCES: ResourceDef[] = [
  { id: 'wood', name: 'Wood', category: 'material', color: 0x8a5a33, desc: 'Sturdy branches gathered from the forest trees.' },
  { id: 'stone', name: 'Stone', category: 'material', color: 0x9aa0a6, desc: 'Smooth pebbles from streams and paths.' },
  { id: 'blossom', name: 'Blossom', category: 'flower', color: 0xf78fb3, desc: 'A soft pink flower that smells like spring.' },
  { id: 'herb', name: 'Herb', category: 'flower', color: 0x7cc47f, desc: 'Fragrant leaves used in cozy teas.' },
  { id: 'glowcap', name: 'Glowcap', category: 'material', color: 0x9b7bff, desc: 'A mushroom that glows with gentle light.' },
  { id: 'crystal', name: 'Crystal', category: 'rare', color: 0x7fd6ff, desc: 'A shard of valley light, warm to the touch.' },
  { id: 'shell', name: 'Shell', category: 'material', color: 0xf3d9c6, desc: 'A little seaside spiral that whispers waves.' },
  { id: 'driftwood', name: 'Driftwood', category: 'material', color: 0xb08a6a, desc: 'Wood smoothed by the sea over years.' },
  { id: 'fish', name: 'Sunfish', category: 'food', color: 0xf7b267, desc: 'A bright little fish caught at the shore.' },
  { id: 'snowbell', name: 'Snowbell', category: 'flower', color: 0xcfe8ff, desc: 'A flower that rings faintly in cold air.' },
  { id: 'icecrystal', name: 'Ice Crystal', category: 'rare', color: 0xbfeaff, desc: 'Frozen starlight from the mountain lake.' },
  { id: 'moonfeather', name: 'Moonfeather', category: 'rare', color: 0xe8e3ff, desc: 'A feather left by something that flies at night.' },
];

export const RESOURCE_MAP: Record<string, ResourceDef> = Object.fromEntries(RESOURCES.map((r) => [r.id, r]));

// ---------------------------------------------------------------- furniture
export const FURNITURE: FurnitureDef[] = [
  { id: 'twig_table', name: 'Twig Table', category: 'table', desc: 'A humble table woven from forest twigs.', draw: { shape: 'table', w: 84, h: 40, colors: [0x8a5a33, 0xa5713f] } },
  { id: 'twig_chair', name: 'Twig Chair', category: 'seating', desc: 'Perfect for sitting with someone.', draw: { shape: 'chair', w: 34, h: 48, colors: [0x8a5a33, 0xa5713f] } },
  { id: 'cozy_rug', name: 'Cozy Rug', category: 'rug', desc: 'Warm underfoot on cold mornings.', draw: { shape: 'rug', w: 110, h: 30, colors: [0xe8a2a2, 0xd97b7b] } },
  { id: 'blossom_vase', name: 'Blossom Vase', category: 'deco', desc: 'Brings the outside in.', draw: { shape: 'vase', w: 22, h: 34, colors: [0xf2b8c6, 0xf78fb3], accent: 0x7cc47f } },
  { id: 'lantern', name: 'Paper Lantern', category: 'lighting', desc: 'A soft glow for quiet evenings.', draw: { shape: 'lantern', w: 20, h: 30, colors: [0xffd9a0, 0xffb86b] } },
  { id: 'bookshelf', name: 'Bookshelf', category: 'deco', desc: 'Stories for rainy afternoons.', draw: { shape: 'shelf', w: 60, h: 84, colors: [0x8a5a33, 0x6e4426] } },
  { id: 'flowerbed', name: 'Flower Bed', category: 'plant', desc: 'Flowers you planted together.', draw: { shape: 'flowerbed', w: 70, h: 30, colors: [0x8a5a33, 0x7cc47f], accent: 0xf78fb3 } },
  { id: 'kitchen_stove', name: 'Little Stove', category: 'appliance', desc: 'For soups and warm bread.', draw: { shape: 'stove', w: 52, h: 56, colors: [0x6e6259, 0xe8956d] } },
  { id: 'double_bed', name: 'Shared Bed', category: 'seating', desc: 'Big enough for two.', draw: { shape: 'bed', w: 96, h: 50, colors: [0x8a5a33, 0xcfe0ff] } },
  { id: 'crystal_lamp', name: 'Crystal Lamp', category: 'lighting', desc: 'Valley light in a glass heart.', draw: { shape: 'lamp', w: 22, h: 42, colors: [0x7fd6ff, 0xbfeaff] } },
  { id: 'driftwood_bench', name: 'Driftwood Bench', category: 'seating', desc: 'Made of sea-smoothed wood.', draw: { shape: 'bench', w: 76, h: 32, colors: [0xb08a6a, 0x94704f] } },
  { id: 'mushroom_stool', name: 'Mushroom Stool', category: 'seating', desc: 'Grown, not built.', draw: { shape: 'stool', w: 30, h: 34, colors: [0x9b7bff, 0xc9b6ff] } },
  { id: 'moon_chimes', name: 'Moon Chimes', category: 'deco', desc: 'They sing when the wind remembers.', draw: { shape: 'chimes', w: 34, h: 44, colors: [0xe8e3ff, 0xbfb4ff] } },
  { id: 'painting_sunset', name: 'Sunset Painting', category: 'deco', desc: 'The evening you watched together.', draw: { shape: 'painting', w: 56, h: 40, colors: [0xffb26b, 0xff8a5c] } },
  { id: 'cat_statue', name: 'Sleeping Cat', category: 'deco', desc: 'It guards dreams.', draw: { shape: 'cat', w: 34, h: 22, colors: [0x8d8d8d, 0xa8a8a8] } },
];

export const FURNITURE_MAP: Record<string, FurnitureDef> = Object.fromEntries(FURNITURE.map((f) => [f.id, f]));

// Room decoration styles (wallpapers & floors) are craftable "materials".
export const ROOM_STYLES = [
  { id: 'wall_cotton', name: 'Cotton Wallpaper', kind: 'wallpaper' as const, color: 0xf6e7d7 },
  { id: 'wall_sunset', name: 'Sunset Wallpaper', kind: 'wallpaper' as const, color: 0xffd9c2 },
  { id: 'wall_star', name: 'Starry Wallpaper', kind: 'wallpaper' as const, color: 0x2c3a5f },
  { id: 'wall_sage', name: 'Sage Wallpaper', kind: 'wallpaper' as const, color: 0xdfe8d8 },
  { id: 'floor_wood', name: 'Wooden Floor', kind: 'floor' as const, color: 0xa5713f },
  { id: 'floor_checker', name: 'Checker Floor', kind: 'floor' as const, color: 0xe9dfd0 },
  { id: 'floor_spring', name: 'Spring Floor', kind: 'floor' as const, color: 0xcde8c9 },
];

// ---------------------------------------------------------------- recipes
export const RECIPES: RecipeDef[] = [
  { id: 'r_twig_table', result: 'twig_table', cost: { wood: 8 }, desc: 'Weave forest wood into a table.', unlockedBy: 'q_welcome' },
  { id: 'r_twig_chair', result: 'twig_chair', cost: { wood: 5 }, desc: 'A chair for one, or two close together.', unlockedBy: 'q_welcome' },
  { id: 'r_cozy_rug', result: 'cozy_rug', cost: { herb: 4, blossom: 4 }, desc: 'Soft woven flowers for bare feet.', unlockedBy: 'q_welcome' },
  { id: 'r_blossom_vase', result: 'blossom_vase', cost: { blossom: 6, stone: 2 }, desc: 'Hold a little spring on the shelf.', unlockedBy: 'q_first_home' },
  { id: 'r_basket', result: 'basket', cost: { wood: 6, herb: 3 }, desc: 'Gather one extra of everything you pick.', unlockedBy: 'q_first_home' },
  { id: 'r_lantern', result: 'lantern', cost: { wood: 4, herb: 6 }, desc: 'Warm light from paper and herbs.', unlockedBy: 'q_forest' },
  { id: 'r_bookshelf', result: 'bookshelf', cost: { wood: 14, stone: 4 }, desc: 'A home for stories.', unlockedBy: 'q_forest' },
  { id: 'r_mushroom_stool', result: 'mushroom_stool', cost: { glowcap: 6, wood: 4 }, desc: 'Valley grown seating.', unlockedBy: 'q_valley' },
  { id: 'r_crystal_lamp', result: 'crystal_lamp', cost: { crystal: 2, stone: 6 }, desc: 'A lamp that hums softly.', unlockedBy: 'q_valley' },
  { id: 'r_fishing_rod', result: 'fishing_rod', cost: { wood: 8, herb: 4 }, desc: 'Fish at the quiet shore.', unlockedBy: 'q_valley' },
  { id: 'r_driftwood_bench', result: 'driftwood_bench', cost: { driftwood: 8, shell: 3 }, desc: 'Watch the tide together.', unlockedBy: 'q_seaside' },
  { id: 'r_kitchen_stove', result: 'kitchen_stove', cost: { stone: 10, wood: 10, fish: 2 }, desc: 'Cook what the sea gives.', unlockedBy: 'q_seaside' },
  { id: 'r_double_bed', result: 'double_bed', cost: { wood: 16, blossom: 8, herb: 8 }, desc: 'The room feels complete now.', unlockedBy: 'q_seaside' },
  { id: 'r_paint_sunset', result: 'painting_sunset', cost: { blossom: 6, shell: 4 }, desc: 'Keep the sunset on the wall.', unlockedBy: 'q_seaside' },
  { id: 'r_moon_chimes', result: 'moon_chimes', cost: { moonfeather: 1, icecrystal: 2, driftwood: 4 }, desc: 'Wind music for the mountain home.', unlockedBy: 'q_snow' },
  { id: 'r_cat_statue', result: 'cat_statue', cost: { stone: 12 }, desc: 'A stone cat, mid-nap.', unlockedBy: 'q_side_shells' },
  { id: 'r_flowerbed', result: 'flowerbed', cost: { blossom: 8, wood: 6 }, desc: 'Plant a garden of your own.', unlockedBy: 'q_side_blossoms' },
  { id: 'r_watering_can', result: 'watering_can', cost: { wood: 4, stone: 4 }, desc: 'Garden blossoms regrow faster.', unlockedBy: 'q_side_blossoms' },
  { id: 'r_wall_cotton', result: 'wall_cotton', cost: { herb: 6 }, desc: 'A soft cotton wallpaper.', unlockedBy: 'q_first_home' },
  { id: 'r_floor_wood', result: 'floor_wood', cost: { wood: 10 }, desc: 'Warm wooden planks.', unlockedBy: 'q_first_home' },
  { id: 'r_wall_sunset', result: 'wall_sunset', cost: { blossom: 10, herb: 6 }, desc: 'Walls the color of evening.', unlockedBy: 'q_seaside' },
  { id: 'r_floor_spring', result: 'floor_spring', cost: { blossom: 8, herb: 8 }, desc: 'A floor like a meadow.', unlockedBy: 'q_forest' },
  { id: 'r_wall_sage', result: 'wall_sage', cost: { herb: 12 }, desc: 'Calm green walls.', unlockedBy: 'q_forest' },
  { id: 'r_floor_checker', result: 'floor_checker', cost: { stone: 8, wood: 8 }, desc: 'A cheerful checkerboard.', unlockedBy: 'q_valley' },
  { id: 'r_wall_star', result: 'wall_star', cost: { icecrystal: 2, glowcap: 6 }, desc: 'A night sky for indoors.', unlockedBy: 'q_snow' },
];
export const RECIPE_MAP: Record<string, RecipeDef> = Object.fromEntries(RECIPES.map((r) => [r.id, r]));

// ---------------------------------------------------------------- NPCs
export const NPCS: NpcDef[] = [
  {
    id: 'mira', name: 'Mira', role: 'the Wanderer', color: 0xf7c8d8, hair: 0xe56b8a, region: 'garden', x: 620,
    lines: [
      'Oh! New neighbors! I wander everywhere, and I have never seen a home with so much... beginning.',
      'Bring me things from the world outside and I will teach you how to make this place yours.',
      'Gather twigs and blossoms — the forest gives them freely. Five twigs and three blossoms to start.',
    ],
  },
  {
    id: 'oldpine', name: 'Old Pine', role: 'forest keeper', color: 0xcfe0ff, hair: 0x9fb8a8, region: 'forest', x: 760,
    lines: [
      'Hm? Visitors. The forest told me you would come. It tells me most things.',
      'This wood is old and generous. Take what falls, never what grows. It remembers care.',
      'The valley beyond glows at dusk. When you have a lantern, go. But come back before full dark.',
    ],
  },
  {
    id: 'glowl', name: 'Glowl', role: 'valley sprite', color: 0x9b7bff, hair: 0x5e3fd1, region: 'valley', x: 520,
    lines: [
      'Hee hee! Warm feet, warm feet — you stepped on my cousin. She says hello.',
      'The crystals here sing when two hearts press the old switches together. Try it — the valley likes duets.',
      'Crystals first, then the sea. The sea will make you quiet in a good way.',
    ],
  },
  {
    id: 'coral', name: 'Captain Coral', role: 'retired sailor', color: 0xf3d9c6, hair: 0xd9d9d9, region: 'seaside', x: 640,
    lines: [
      'Arrr... no, forget the arrr. I retired from that. Pull up some driftwood and sit.',
      'The sea gives shells to the patient and fish to the still. Bring me five shells and I will show you bench-craft.',
      'Sunset from the little hill? Best in the world. Take someone with you.',
    ],
  },
  {
    id: 'luna', name: 'Luna', role: 'stargazer', color: 0xe8e3ff, hair: 0x6c7bd9, region: 'snow', x: 700,
    lines: [
      'Shh — listen. The snow makes the stars louder, did you know that?',
      'Moonfeathers drift down on windless nights. One is enough. It carries a wish.',
      'When your nest is full of little things you made together, come back. The mountain will light it for you.',
    ],
  },
];
export const NPC_MAP: Record<string, NpcDef> = Object.fromEntries(NPCS.map((n) => [n.id, n]));

// ---------------------------------------------------------------- harvest nodes
export const HARVEST_NODES: HarvestNodeDef[] = [
  // forest
  { id: 'f_tree_1', region: 'forest', item: 'wood', respawnSec: 25, x: 340 },
  { id: 'f_tree_2', region: 'forest', item: 'wood', respawnSec: 25, x: 790 },
  { id: 'f_bush_1', region: 'forest', item: 'blossom', respawnSec: 20, x: 480 },
  { id: 'f_bush_2', region: 'forest', item: 'blossom', respawnSec: 20, x: 840 },
  { id: 'f_herb_1', region: 'forest', item: 'herb', respawnSec: 22, x: 260 },
  { id: 'f_herb_2', region: 'forest', item: 'herb', respawnSec: 22, x: 700 },
  { id: 'f_rock_1', region: 'forest', item: 'stone', respawnSec: 30, x: 580 },
  { id: 'f_flower_3', region: 'forest', item: 'blossom', respawnSec: 26, x: 1180 },
  { id: 'f_herb_3', region: 'forest', item: 'herb', respawnSec: 26, x: 1300 },
  { id: 'f_tree_3', region: 'forest', item: 'wood', respawnSec: 28, x: 1240 },
  // valley
  { id: 'v_glow_1', region: 'valley', item: 'glowcap', respawnSec: 25, x: 380 },
  { id: 'v_glow_2', region: 'valley', item: 'glowcap', respawnSec: 25, x: 760 },
  { id: 'v_glow_3', region: 'valley', item: 'glowcap', respawnSec: 25, x: 980 },
  { id: 'v_crys_1', region: 'valley', item: 'crystal', respawnSec: 45, x: 600 },
  { id: 'v_rock_1', region: 'valley', item: 'stone', respawnSec: 30, x: 880 },
  // seaside
  { id: 's_shell_1', region: 'seaside', item: 'shell', respawnSec: 20, x: 420 },
  { id: 's_shell_2', region: 'seaside', item: 'shell', respawnSec: 20, x: 780 },
  { id: 's_drift_1', region: 'seaside', item: 'driftwood', respawnSec: 28, x: 300 },
  { id: 's_drift_2', region: 'seaside', item: 'driftwood', respawnSec: 28, x: 900 },
  { id: 's_fish_1', region: 'seaside', item: 'fish', respawnSec: 40, x: 600 },
  // snow
  { id: 'n_bell_1', region: 'snow', item: 'snowbell', respawnSec: 22, x: 360 },
  { id: 'n_bell_2', region: 'snow', item: 'snowbell', respawnSec: 22, x: 840 },
  { id: 'n_ice_1', region: 'snow', item: 'icecrystal', respawnSec: 50, x: 560 },
  { id: 'n_wood_1', region: 'snow', item: 'driftwood', respawnSec: 30, x: 700 },
  // garden
  { id: 'g_flower_1', region: 'garden', item: 'blossom', respawnSec: 26, x: 300 },
  { id: 'g_flower_2', region: 'garden', item: 'blossom', respawnSec: 26, x: 900 },
  { id: 'g_herb_1', region: 'garden', item: 'herb', respawnSec: 30, x: 180 },
];

// ---------------------------------------------------------------- quests (main storyline)
export const MAIN_CHAIN: string[] = ['q_welcome', 'q_first_home', 'q_forest', 'q_valley', 'q_seaside', 'q_snow'];
export const MAIN_CHAIN_ORDER = MAIN_CHAIN;

export const QUESTS: QuestDef[] = [
  {
    id: 'q_welcome', title: 'Chapter 1 — A Home With Heart', chapter: 1, npc: 'mira', region: 'garden',
    summary: 'Mira shows you how the world provides. Gather your first materials.',
    steps: [
      { desc: 'Talk to Mira in the garden', interact: 'talk_mira' },
      { desc: 'Gather 5 wood and 3 blossoms', gather: { wood: 5, blossom: 3 } },
      { desc: 'Return to Mira', interact: 'talk_mira' },
    ],
    rewardUnlocks: ['r_twig_table', 'r_twig_chair', 'r_cozy_rug'],
  },
  {
    id: 'q_first_home', title: 'Chapter 2 — First Furnishings', chapter: 2, npc: 'mira', region: 'garden',
    summary: 'Craft your first furniture and make the cottage feel lived in.',
    steps: [
      { desc: 'Craft a Twig Table', craft: 'twig_table' },
      { desc: 'Place the Twig Table in the living room', place: 'twig_table' },
      { desc: 'Craft a Cozy Rug and place it', craft: 'cozy_rug', place: 'cozy_rug' },
      { desc: 'Talk to Mira again', interact: 'talk_mira' },
    ],
    rewardUnlocks: ['r_blossom_vase', 'r_basket', 'r_wall_cotton', 'r_floor_wood'],
    rewardItems: ['blossom_vase'],
  },
  {
    id: 'q_forest', title: 'Chapter 3 — The Whispering Forest', chapter: 3, npc: 'oldpine', region: 'forest',
    summary: 'Follow the path east. Old Pine keeps the forest and its secrets.',
    steps: [
      { desc: 'Visit the Whispering Forest', visit: 'forest' },
      { desc: 'Talk to Old Pine', interact: 'talk_oldpine' },
      { desc: 'Gather 8 wood and 4 herbs', gather: { wood: 8, herb: 4 } },
      { desc: 'Craft a Paper Lantern', craft: 'lantern' },
    ],
    rewardUnlocks: ['r_bookshelf', 'r_wall_sage', 'r_floor_spring'],
    rewardRegions: ['valley'],
  },
  {
    id: 'q_valley', title: 'Chapter 4 — The Singing Valley', chapter: 4, npc: 'glowl', region: 'valley',
    summary: 'Giant mushrooms, glowing caps and a duet for the old switches.',
    steps: [
      { desc: 'Press the twin valley switches (together is quicker)', interact: 'valley_switches' },
      { desc: 'Gather 5 glowcaps and 2 crystals', gather: { glowcap: 5, crystal: 2 } },
      { desc: 'Craft a Crystal Lamp', craft: 'crystal_lamp' },
    ],
    rewardUnlocks: ['r_mushroom_stool', 'r_crystal_lamp', 'r_fishing_rod', 'r_floor_checker'],
    rewardRegions: ['seaside'],
  },
  {
    id: 'q_seaside', title: 'Chapter 5 — Salt & Sunsets', chapter: 5, npc: 'coral', region: 'seaside',
    summary: 'The sea gives shells to the patient. And the hill gives sunsets to two.',
    steps: [
      { desc: 'Talk to Captain Coral', interact: 'talk_coral' },
      { desc: 'Gather 5 shells', gather: { shell: 5 } },
      { desc: 'Catch a sunfish at the fishing spot', gather: { fish: 1 } },
      { desc: 'Watch the sunset together at the hill', interact: 'sunset_hill', withPartner: true },
    ],
    rewardUnlocks: ['r_driftwood_bench', 'r_kitchen_stove', 'r_double_bed', 'r_paint_sunset', 'r_wall_sunset'],
    rewardRegions: ['snow'],
  },
  {
    id: 'q_snow', title: 'Chapter 6 — The Quiet Mountain', chapter: 6, npc: 'luna', region: 'snow',
    summary: 'Snowbells, ice crystals, and one moonfeather that carries a wish.',
    steps: [
      { desc: 'Talk to Luna', interact: 'talk_luna' },
      { desc: 'Gather 4 snowbells and 1 ice crystal', gather: { snowbell: 4, icecrystal: 1 } },
      { desc: 'Find a moonfeather in the wind', gather: { moonfeather: 1 } },
      { desc: 'Stargaze together on the peak', interact: 'stargaze_peak', withPartner: true },
    ],
    rewardUnlocks: ['r_moon_chimes', 'r_wall_star'],
  },
];

export const SIDE_QUESTS: QuestDef[] = [
  {
    id: 'q_side_blossoms', title: 'Side — A Vase Full of Spring', npc: 'mira', region: 'garden',
    summary: 'Mira wants to brighten the garden path.',
    steps: [{ desc: 'Gather 8 blossoms', gather: { blossom: 8 } }, { desc: 'Bring them to Mira', interact: 'talk_mira' }],
    rewardUnlocks: ['r_flowerbed', 'r_watering_can'],
  },
  {
    id: 'q_side_shells', title: 'Side — The Captain\u2019s Collection', npc: 'coral', region: 'seaside',
    summary: 'Coral collects shells with stories.',
    steps: [{ desc: 'Gather 5 extra shells', gather: { shell: 5 } }, { desc: 'Show Coral your collection', interact: 'talk_coral' }],
    rewardUnlocks: ['r_cat_statue'],
  },
  {
    id: 'q_side_photo', title: 'Side — Remember This', npc: 'mira', region: 'garden',
    summary: 'Take a photograph together and keep it in the journal.',
    steps: [{ desc: 'Take a photo together (use Photo near your partner)', interact: 'photo', withPartner: true }],
    rewardUnlocks: ['r_paint_sunset'],
  },
  {
    id: 'q_side_bridge', title: 'Side — The Secret Across the Stream', npc: 'oldpine', region: 'forest',
    summary: 'Two old levers guard a bridge over the stream. Throw them together to reach the hidden clearing.',
    steps: [{ desc: 'Open the forest bridge (pull both levers — one each, or wish alone)', interact: 'forest_bridge' }],
    rewardItems: ['cat_statue'],
  },
  {
    id: 'q_side_garden', title: 'Side — Two Gardeners', npc: 'mira', region: 'garden',
    summary: 'The bed by the picnic spot grows best when you plant it together.',
    steps: [{ desc: 'Plant the garden bed together (2 blossoms, one each — or wish alone)', interact: 'garden_bed' }],
    rewardItems: ['blossom_vase'],
    rewardUnlocks: ['r_watering_can'],
  },
];
export const ALL_QUESTS = [...QUESTS, ...SIDE_QUESTS];
export const QUEST_MAP: Record<string, QuestDef> = Object.fromEntries(ALL_QUESTS.map((q) => [q.id, q]));

// ---------------------------------------------------------------- regions
export const REGIONS: {
  id: RegionId; name: string; desc: string; groundY: number; width: number; color: number;
}[] = [
  { id: 'garden', name: 'Our Garden', desc: 'Home. Where everything begins.', groundY: 520, width: 1080, color: 0x9fd8a8 },
  { id: 'home', name: 'Our Cottage', desc: 'The heart of Evernest.', groundY: 540, width: 900, color: 0xf2d8b8 },
  { id: 'forest', name: 'Whispering Forest', desc: 'Tall trees, soft streams, hidden paths.', groundY: 540, width: 1060, color: 0x8fd89b },
  { id: 'valley', name: 'Mushroom Valley', desc: 'Glowing caps and singing crystals.', groundY: 545, width: 1100, color: 0xa88fd8 },
  { id: 'seaside', name: 'Seaside Village', desc: 'Waves, shells and the best sunsets.', groundY: 545, width: 1100, color: 0x9fc8e8 },
  { id: 'snow', name: 'Snowy Peaks', desc: 'Quiet slopes under loud stars.', groundY: 540, width: 1100, color: 0xdfeeff },
];
export const REGION_MAP = Object.fromEntries(REGIONS.map((r) => [r.id, r])) as Record<RegionId, (typeof REGIONS)[number]>;

export const REGION_ORDER: RegionId[] = ['garden', 'home', 'forest', 'valley', 'seaside', 'snow'];

// Rooms of the home
export const HOME_ROOMS = [
  { id: 'living', name: 'Living Room' },
  { id: 'bedroom', name: 'Bedroom' },
  { id: 'kitchen', name: 'Kitchen' },
  { id: 'balcony', name: 'Balcony' },
] as const;

export const DEFAULT_WORLD_NAME = 'Our Nest';

export function makeInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}
