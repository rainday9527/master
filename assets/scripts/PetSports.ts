import { PetRarity } from './PetCatalog';

export type SportId = 'sprint' | 'hurdles' | 'frisbee' | 'swim' | 'tug';
export type SportStatKey = 'speed' | 'jump' | 'agility' | 'stamina' | 'power';

export const MAX_PET_SPORT_LEVEL = 100;
export const MAX_SPORT_STAT_LEVEL = 100;
export const MAX_CUP_TIER = 10;

export interface SportDef {
    id: SportId;
    name: string;
    shortName: string;
    icon: string;
    bgKey: string;
    venueName: string;
    primaryStat: SportStatKey;
    secondaryStat: SportStatKey;
    statLabel: string;
    controlTip: string;
    accentColor: string;
    durationSec: number;
}

export const SPORT_STAT_LABELS: Record<SportStatKey, string> = {
    speed: '速度',
    jump: '弹跳',
    agility: '敏捷',
    stamina: '耐力',
    power: '力量',
};

export const SPORTS_CATALOG: readonly SportDef[] = [
    {
        id: 'sprint',
        name: '极速冲刺赛',
        shortName: '百米冲刺',
        icon: 'sport-sprint',
        bgKey: 'bg-sprint',
        venueName: '阳光红土跑道',
        primaryStat: 'speed',
        secondaryStat: 'power',
        statLabel: '主考：速度 + 力量',
        controlTip: '节奏快点屏幕加速，蓄满冲刺条触发金光爆气！',
        accentColor: '#E56C47',
        durationSec: 18,
    },
    {
        id: 'hurdles',
        name: '障碍跨栏赛',
        shortName: '跨栏赛',
        icon: 'sport-hurdles',
        bgKey: 'bg-hurdles',
        venueName: '森林木栏赛道',
        primaryStat: 'jump',
        secondaryStat: 'speed',
        statLabel: '主考：弹跳 + 速度',
        controlTip: '栏杆靠近时点击起跳，Perfect 连击大幅加速！',
        accentColor: '#E69B35',
        durationSec: 20,
    },
    {
        id: 'frisbee',
        name: '空中飞盘赛',
        shortName: '接飞盘',
        icon: 'sport-frisbee',
        bgKey: 'bg-frisbee',
        venueName: '海风大草坪',
        primaryStat: 'agility',
        secondaryStat: 'jump',
        statLabel: '主考：敏捷 + 弹跳',
        controlTip: '点击飞盘落点（左/中/右）飞扑接盘，最高 ×5 连击！',
        accentColor: '#4BA4D6',
        durationSec: 20,
    },
    {
        id: 'swim',
        name: '萌宠游泳赛',
        shortName: '游泳赛',
        icon: 'sport-swim',
        bgKey: 'bg-swim',
        venueName: '碧蓝阳光泳池',
        primaryStat: 'stamina',
        secondaryStat: 'speed',
        statLabel: '主考：耐力 + 速度',
        controlTip: '按住蓄力换气，在绿色最佳区松手触发涡轮水花冲刺！',
        accentColor: '#3D9E9E',
        durationSec: 20,
    },
    {
        id: 'tug',
        name: '大力拔河赛',
        shortName: '拔河赛',
        icon: 'sport-tug',
        bgKey: 'bg-tug',
        venueName: '庆典拔河广场',
        primaryStat: 'power',
        secondaryStat: 'stamina',
        statLabel: '主考：力量 + 耐力',
        controlTip: '狂点拉绳压制对手！对手红光蓄力时按住稳住阵脚！',
        accentColor: '#B85B9E',
        durationSec: 18,
    },
];

export const CUP_LEAGUES: readonly { tier: number; name: string; targetPower: number; firstGems: number; winCoins: number; winXp: number }[] = [
    { tier: 1, name: '新星青铜杯', targetPower: 95, firstGems: 35, winCoins: 140, winXp: 45 },
    { tier: 2, name: '活力青铜杯', targetPower: 140, firstGems: 45, winCoins: 180, winXp: 55 },
    { tier: 3, name: '疾风白银杯', targetPower: 200, firstGems: 60, winCoins: 240, winXp: 70 },
    { tier: 4, name: '飞跃白银杯', targetPower: 280, firstGems: 75, winCoins: 310, winXp: 85 },
    { tier: 5, name: '荣耀黄金杯', targetPower: 380, firstGems: 100, winCoins: 400, winXp: 105 },
    { tier: 6, name: '璀璨黄金杯', targetPower: 520, firstGems: 130, winCoins: 520, winXp: 130 },
    { tier: 7, name: '星耀铂金杯', targetPower: 720, firstGems: 170, winCoins: 680, winXp: 165 },
    { tier: 8, name: '银河钻石杯', targetPower: 1000, firstGems: 220, winCoins: 880, winXp: 210 },
    { tier: 9, name: '王者大师杯', targetPower: 1450, firstGems: 300, winCoins: 1150, winXp: 270 },
    { tier: 10, name: '传奇冠军杯', targetPower: 2100, firstGems: 500, winCoins: 1600, winXp: 360 },
];

export interface PetSportProfile {
    level: number;   // 1..100
    xp: number;
    stats: Record<SportStatKey, number>; // each 1..100
    wins: number;
    plays: number;
}

export interface PetSportsSave {
    profiles: Record<number, PetSportProfile>;
    cupCleared: Record<SportId, number>; // 0..10
    bestScores: Record<SportId, number>;
    totalWins: number;
    totalPlays: number;
    energyBoostReady: boolean; // 看广告喝能量饮料后本场全属性 +25%
}

export function newPetSportProfile(): PetSportProfile {
    return {
        level: 1,
        xp: 0,
        stats: { speed: 1, jump: 1, agility: 1, stamina: 1, power: 1 },
        wins: 0,
        plays: 0,
    };
}

export function newPetSportsSave(): PetSportsSave {
    return {
        profiles: {},
        cupCleared: { sprint: 0, hurdles: 0, frisbee: 0, swim: 0, tug: 0 },
        bestScores: { sprint: 0, hurdles: 0, frisbee: 0, swim: 0, tug: 0 },
        totalWins: 0,
        totalPlays: 0,
        energyBoostReady: false,
    };
}

export function restorePetSportsSave(value: unknown): PetSportsSave {
    const base = newPetSportsSave();
    if (!value || typeof value !== 'object') return base;
    const raw = value as Partial<PetSportsSave>;
    if (raw.profiles && typeof raw.profiles === 'object') {
        Object.keys(raw.profiles).forEach(k => {
            const id = Number(k);
            const p = (raw.profiles as Record<string, Partial<PetSportProfile>>)[k];
            if (!Number.isSafeInteger(id) || id < 0 || !p || typeof p !== 'object') return;
            const prof = newPetSportProfile();
            if (typeof p.level === 'number' && p.level >= 1) prof.level = Math.min(MAX_PET_SPORT_LEVEL, Math.floor(p.level));
            if (typeof p.xp === 'number' && p.xp >= 0) prof.xp = Math.min(10000000, Math.floor(p.xp));
            if (typeof p.wins === 'number' && p.wins >= 0) prof.wins = Math.floor(p.wins);
            if (typeof p.plays === 'number' && p.plays >= 0) prof.plays = Math.floor(p.plays);
            if (p.stats && typeof p.stats === 'object') {
                (['speed', 'jump', 'agility', 'stamina', 'power'] as SportStatKey[]).forEach(sk => {
                    const v = (p.stats as Record<string, unknown>)[sk];
                    if (typeof v === 'number' && v >= 1) prof.stats[sk] = Math.min(MAX_SPORT_STAT_LEVEL, Math.floor(v));
                });
            }
            base.profiles[id] = prof;
        });
    }
    (['sprint', 'hurdles', 'frisbee', 'swim', 'tug'] as SportId[]).forEach(sid => {
        const cc = raw.cupCleared ? (raw.cupCleared as Record<string, unknown>)[sid] : 0;
        const bs = raw.bestScores ? (raw.bestScores as Record<string, unknown>)[sid] : 0;
        if (typeof cc === 'number' && cc >= 0) base.cupCleared[sid] = Math.min(MAX_CUP_TIER, Math.floor(cc));
        if (typeof bs === 'number' && bs >= 0) base.bestScores[sid] = Math.floor(bs);
    });
    if (typeof raw.totalWins === 'number' && raw.totalWins >= 0) base.totalWins = Math.floor(raw.totalWins);
    if (typeof raw.totalPlays === 'number' && raw.totalPlays >= 0) base.totalPlays = Math.floor(raw.totalPlays);
    if (typeof raw.energyBoostReady === 'boolean') base.energyBoostReady = raw.energyBoostReady;
    return base;
}

export function getOrCreatePetSportProfile(save: PetSportsSave, petId: number): PetSportProfile {
    if (!save.profiles[petId]) save.profiles[petId] = newPetSportProfile();
    return save.profiles[petId];
}

export function raritySportMultiplier(rarity: PetRarity): number {
    switch (rarity) {
        case 'SSSR': return 2.2;
        case 'SSR': return 1.65;
        case 'SR': return 1.3;
        default: return 1.0;
    }
}

export function petSportLevelNeedXp(level: number): number {
    const lv = Math.max(1, Math.floor(level));
    return 60 + (lv - 1) * 28;
}

export function addPetSportXp(profile: PetSportProfile, gain: number): number {
    if (profile.level >= MAX_PET_SPORT_LEVEL || gain <= 0) return 0;
    let gainedLevels = 0;
    profile.xp += Math.floor(gain);
    while (profile.level < MAX_PET_SPORT_LEVEL) {
        const need = petSportLevelNeedXp(profile.level);
        if (profile.xp < need) break;
        profile.xp -= need;
        profile.level++;
        gainedLevels++;
    }
    if (profile.level >= MAX_PET_SPORT_LEVEL) profile.xp = 0;
    return gainedLevels;
}

export function trainStatCostCoins(curStatLevel: number): number {
    const lv = Math.max(1, Math.min(MAX_SPORT_STAT_LEVEL, Math.floor(curStatLevel)));
    return Math.round(70 + (lv - 1) * 45 + Math.floor((lv - 1) / 10) * 120);
}

/** 计算宠物在某项运动中的综合战力：稀有度倍率 × 星级加成(+12%/星) × 运动等级(+4%/级) × 专项训练属性 × 能量饮料(+25%) */
export function calcPetSportPower(
    rarity: PetRarity,
    star: number,
    profile: PetSportProfile,
    sportId: SportId,
    energyBoost = false,
): number {
    const def = SPORTS_CATALOG.find(s => s.id === sportId) || SPORTS_CATALOG[0];
    const rMult = raritySportMultiplier(rarity);
    const starMult = 1 + Math.max(0, Math.floor(star) - 1) * 0.12;
    const lvMult = 1 + Math.max(0, profile.level - 1) * 0.04;
    const primary = profile.stats[def.primaryStat] || 1;
    const secondary = profile.stats[def.secondaryStat] || 1;
    const baseStat = 85 + primary * 5.5 + secondary * 3.0;
    const boost = energyBoost ? 1.25 : 1.0;
    return Math.round(baseStat * rMult * starMult * lvMult * boost);
}

/** 计算宠物展示用 5 维运动属性值（直接体现稀有度与升星价值 + 参赛运动等级成长） */
export function calcPetFiveSportStats(rarity: PetRarity, star: number, profile: PetSportProfile, petId = 0): Record<SportStatKey, number> {
    const rMult = raritySportMultiplier(rarity);
    const starMult = 1 + Math.max(0, Math.floor(star) - 1) * 0.14;
    const lvMult = 1 + Math.max(0, profile.level - 1) * 0.04;
    const bias = (idx: number) => 0.92 + (((petId * 7 + idx * 13) % 5) * 0.04);
    const keys: SportStatKey[] = ['speed', 'jump', 'agility', 'stamina', 'power'];
    const out = {} as Record<SportStatKey, number>;
    keys.forEach((k, idx) => {
        const trained = (profile.stats[k] || 1) - 1;
        out[k] = Math.round((45 + trained * 4) * bias(idx) * rMult * starMult * lvMult);
    });
    return out;
}

export function calcPetOverallSportPower(rarity: PetRarity, star: number, profile: PetSportProfile, energyBoost = false): number {
    let sum = 0;
    SPORTS_CATALOG.forEach(s => { sum += calcPetSportPower(rarity, star, profile, s.id, energyBoost); });
    return Math.round(sum / SPORTS_CATALOG.length);
}
