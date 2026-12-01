import { _decorator, Component, Node, Camera, Canvas, UITransform, Graphics, Label, Color, Vec3, Vec2, RenderTexture, MeshRenderer, Material, primitives, utils, view, ResolutionPolicy, Layers, input, Input, EventTouch, EventMouse, sys, BlockInputEvents, Sprite, SpriteFrame, resources, DirectionalLight, Vec4, JsonAsset, Texture2D, ImageAsset, isValid, tween, Tween, ScrollView, Mask, UIOpacity, profiler, EditBox, game, director } from 'cc';
import { DEBUG } from 'cc/env';

import { ITEM_CATALOG, ItemDefinition, ItemCategory, PetStat, ShopSlot, findItem, itemApplies, effectText, drawShopSlots } from './ItemCatalog';

import {
    DAILY_TASKS, DAILY_PACK, DailyState, DailyTaskId, newDaily, restoreDaily, advanceDaily, recordDaily,
    ACHIEVEMENTS, AchievementId, AchievementState, newAchievements, restoreAchievements, recordAchievement, achievementTierInfo,
    MAX_PLAYER_LEVEL, MAX_PLAYER_XP, calcPlayerLevelInfo, levelMilestoneReward, playerLevelTitle,
    SignInState, newSignIn, restoreSignIn, signInViewInfo,
} from './DailyTasks';

import { RecruitState, RECRUIT_CONFIG, restoreRecruit, drawRecruit, grantRecruit, nextMilestone } from './Recruitment';

import {
    PET_BREEDS, RARITY_INFO, PET_TRAITS, PET_OUTFITS, PET_COATS, PET_NICKNAME_PRESETS,
    MAX_PET_STAR, STAR_REQUIREMENTS, starXpBonus, starAdventureBonus, sanitizeNickname,
    isTraitId, isOutfitId, isCoatId, defaultTraitsForBreed, TraitId, OutfitId, CoatId, TraitDefinition,
} from './PetCatalog';

import {
    TombstoneId, SlotBgTheme, TOMBSTONE_CATALOG, findTombstone, MemorialRecord, AdventureLogEntry,
    calcIdleRewardPreview, rollIdleBonusItems, eventBadgeMeta, itemCategoryTag,
    makeDepartOutcome, makeLostOutcome, makeTraffickerDeathOutcome, rollAdventureEvent, RolledAdventureOutcome,
} from './AdventureSystem';
import {
    FURNITURE_CATALOG, FurnitureDef, FurnitureId, PlacedFurniture,
    findFurniture, isFurnitureId, defaultPlacedFurniture, furnitureMatchesPet, furnitureMaxDurability,
} from './FurnitureCatalog';
import { SoundManager } from './SoundManager';
import {
    SportId, SportStatKey, SPORTS_CATALOG, SPORT_STAT_LABELS, CUP_LEAGUES,
    MAX_PET_SPORT_LEVEL, MAX_SPORT_STAT_LEVEL, MAX_CUP_TIER,
    PetSportsSave, newPetSportsSave, restorePetSportsSave, getOrCreatePetSportProfile,
    raritySportMultiplier, petSportLevelNeedXp, addPetSportXp, trainStatCostCoins,
    calcPetSportPower, calcPetOverallSportPower, calcPetFiveSportStats,
} from './PetSports';
import { TapTapRewardedVideoProvider, RewardedVideoProvider, RewardedVideoResult } from './TapTapRewardedVideoProvider';
export type { RewardedVideoProvider, RewardedVideoResult } from './TapTapRewardedVideoProvider';

const { ccclass } = _decorator;
type Kind = 'cat' | 'dog';
type Currency = 'gems' | 'coins';
// 激励视频单次奖励（钻石 300 = 直接够单抽 1 次 / 金币 800）；后续数值调整只改此处。
const VIDEO_REWARDS: Record<Currency, number> = { gems: 300, coins: 800 };
type Page = 'login' | 'loading' | 'home' | 'recruit' | 'adventure' | 'album' | 'profile' | 'shop' | 'pet' | 'bag' | 'daily' | 'diary' | 'memorial' | 'layout' | 'signin' | 'settings' | 'sports';
interface Pet {
    id: number;
    hunger: number;
    clean: number;
    energy: number;
    joy: number;
    health: number;
    dead?: boolean;
    lost?: boolean;
    injured?: boolean;
    deathReason?: string;
    diedAt?: number;
    adventuring?: boolean;
    adventureReturnAt?: number;
    star: number;
    nickname: string;
    renameCount?: number;
    trait: TraitId;
    traits?: TraitId[];
    outfit: OutfitId;
    coat: CoatId;
    ownedOutfits: OutfitId[];
    ownedCoats: CoatId[];
}
interface DialogAction { title: string; run: () => void; cost?: { currency: Currency; amount: number }; }
const LOST_PET_RECOVER_GEMS = 200;
type RewardGrantItem =
    | { kind: 'coins'; amount: number }
    | { kind: 'gems'; amount: number }
    | { kind: 'item'; itemId: string; amount: number }
    | { kind: 'care'; careType: 'food' | 'soap' | 'toy'; amount: number };
interface YardPoop {
    id: number;
    petId: number;
    x: number;
    z: number;
    createdAt: number;
}
export type YardDebuffKind = 'health_drain' | 'clean_drain' | 'multi_drain';
export type StrayAdoptOutcome = 'healthy_hungry' | 'sick_contagion' | 'dirty_contagion' | 'multi_drain';
interface YardDebuff {
    kind: YardDebuffKind;
    label: string;
    expiresAt: number;
    sourceName: string;
}
interface PendingStrayVisitor {
    breedId: number;
    source: 'yard' | 'adventure';
    bringerName?: string;
    checkedOutcome?: StrayAdoptOutcome;
}
interface ShopState { day: number; freeUsed: number; paidUsed: number; maxTime: number; revision: number; slots: ShopSlot[]; }
interface Save {
    version: number; coins: number; gems: number; xp: number; avatar: number; pets: Pet[];
    food: number; soap: number; toy: number; itemInventory: Record<string, number>;
    adventureEnd: number; lastSeen: number; shop: ShopState; daily: DailyState; recruit: RecruitState;
    albumClaimed: Record<string, boolean>;
    poops?: YardPoop[];
    yardDebuffs?: YardDebuff[];
    adventureIdleStart?: number;
    adventureLogs?: AdventureLogEntry[];
    tombstoneInventory?: Record<string, number>;
    outfitInventory?: Record<string, number>;
    coatInventory?: Record<string, number>;
    memorials?: MemorialRecord[];
    placedFurniture?: PlacedFurniture[];
    furnitureInventory?: Record<string, number>;
    achievements?: AchievementState;
    signIn?: SignInState;
    sports?: PetSportsSave;
    settings?: { bgm: boolean; sfx: boolean; floatToast: boolean; highFps: boolean; fpsLevel?: 'low' | 'mid' | 'high' };
}
type RigPartName = 'body' | 'head' | 'face' | 'earL' | 'earR' | 'legFL' | 'legFR' | 'legBL' | 'legBR' | 'tail';
interface PetRigAsset {
    kind: Kind;
    pivots: Record<string, [number, number, number]>;
    meshes: Record<RigPartName, ReturnType<typeof utils.createMesh>>;
}
type RigKey = 'cat' | 'dog' | 'dog_upright';
interface ActorRig {
    kind: Kind;
    uprightEars: boolean;
    modelNode: Node;
    head: Node;
    earL: Node;
    earR: Node;
    legFL: Node;
    legFR: Node;
    legBL: Node;
    legBR: Node;
    tail: Node;
    shadow: Node | null;
    outfitNode: Node | null;
    coatVfxNode: Node | null;
    injuryNode: Node | null;
    renderers: MeshRenderer[];
    pivots: Record<string, [number, number, number]>;
}
interface Actor {
    node: Node;
    visual: Node;
    pet: Pet;
    target: Vec3;
    timer: number;
    walkAge?: number;
    phase: number;
    speed?: number;
    idleTime?: number;
    lookYaw?: number;
    lookTilt?: number;
    lookTimer?: number;
    tailPhase?: number;
    tailExcite?: number;
    socialUntil?: number;
    socialCooldownUntil?: number;
    facing?: number;
    rig?: ActorRig;
    dying?: number;
    ghostSpawned?: boolean;
    activity?: {
        type: 'sleep' | 'eat' | 'clean' | 'play';
        furnitureUid: number;
        until: number;
        tickAcc: number;
        zzzTimer: number;
        arrived: boolean;
        consumed?: boolean;
    };
}
interface SocialBubble { node: Node; actor: Actor; until: number; side: number; }
interface PoopVisual {
    node: Node;
    quad: Node;
    poop: YardPoop;
    smokes: { node: Node; mat: Material; phase: number }[];
}
interface GhostFloat {
    node: Node;
    op: UIOpacity;
    baseX: number;
    baseY: number;
    age: number;
    duration: number;
}
interface BroomSweep {
    node: Node;
    broom: Node;
    op: UIOpacity;
    sparkles: { node: Node; vx: number; vy: number; op: UIOpacity }[];
    ring?: { node: Node; op: UIOpacity };
    age: number;
    duration: number;
    mode?: 'broom' | 'shovel' | 'net';
}
const BREEDS = PET_BREEDS;
const C = { cream: '#FFF9ED', ink: '#573D2D', green: '#679B7C', pale: '#E5EFDF', coral: '#A65D45', muted: '#795F48', white: '#FFFFFF' };

@ccclass('Main')
export class Main extends Component {
    private readonly key = 'cat-paradise-save-v1';
    private data!: Save;
    private world!: Node;
    private ui!: Node;
    private top!: Node;
    private bottom!: Node;
    private sheet: Node | null = null;
    private recruitBackground: Node | null = null;
    private notice!: Label;
    private background!: Node;
    private backgroundSprite!: Sprite;
    private backgroundCamera!: Camera;
    private readonly backgroundLayer = 1 << 20;
    private worldCamera!: Camera;
    private uiCamera!: Camera;
    private actors: Actor[] = [];
    private advGuestActors: Actor[] = [];
    public petNodeScale = 0.48;
    public petCollisionRadius = 0.54;
    private readonly yardMinX = -10.0;
    private readonly yardMaxX = 10.0;
    private readonly yardMinZ = -8.6;
    private readonly yardMaxZ = 13.0;
    private readonly yardWorldScale = 1.60;
    private yardZoom = 1.0;
    private yardPanX = 0;
    private yardPanZ = 0;
    private yardLodLevel: 'near' | 'mid' | 'far' = 'mid';
    private yardTouches = new Map<number, Vec2>();
    private yardPinchStartDist = 0;
    private yardPinchStartZoom = 1.0;
    private yardDragMoved = false;
    private yardDragStartPos: Vec2 | null = null;
    private yardDragLastPos: Vec2 | null = null;
    private yardZoomHud: Node | null = null;
    private lastFurnitureBlockToastAt = 0;
    private socialTime = 0;
    private pairCooldowns = new Map<string, number>();
    private bubbleLayer: Node | null = null;
    private poopLayer: Node | null = null;
    private poopVisuals = new Map<number, PoopVisual>();
    private poopNextId = 1;
    private ghosts: GhostFloat[] = [];
    private brooms: BroomSweep[] = [];
    private advBgContainer: Node | null = null;
    private advRoadTiles: Node[] = [];
    private advRoadFrame: SpriteFrame | null = null;
    private advChestAura: Node | null = null;
    private advChestSprite: Sprite | null = null;
    private advChestBadge: Node | null = null;
    private advTimerLabel: Label | null = null;
    private advScrollY = 0;
    private advChestOpenUntil = 0;
    private advLogNextId = 1;
    private shopTab: 'items' | 'outfits' | 'furniture' | 'tombstones' = 'items';
    private taskTab: 'daily' | 'achievement' = 'daily';
    private furnitureLayer: Node | null = null;
    private furnitureVisuals = new Map<number, { node: Node; id: FurnitureId; ring: Node; vfx: Node | null; card: Node; durBar: Node; durFill: Node }>();
    private furnitureNextUid = 10;
    private selectedFurnitureUid: number | null = null;
    private draggingFurnitureUid: number | null = null;
    private zzzBubbles: Array<{ node: Node; x: number; y: number; age: number; duration: number; driftX: number }> = [];
    private pendingAlerts: { kind: 'lost' | 'dead'; petId: number; reason: string }[] = [];
    private pendingVisitors: PendingStrayVisitor[] = [];
    private nextYardVisitorAt = 0;
    private debuffBanner: Node | null = null;
    private goalBanner: Node | null = null;
    private yardBonuses: Array<{ id: number; kind: 'butterfly' | 'mound'; node: Node; wings?: [Node, Node]; x: number; z: number; phase: number; expiresAt: number }> = [];
    private yardBonusNextId = 1;
    private yardBonusCombo = 0;
    private yardBonusComboUntil = 0;
    private nextYardBonusAt = 0;
    private sunLight: DirectionalLight | null = null;
    private dayNightClock = 0;       // 0..180s 白天, 180..300s 夜晚 (总周期 300s)
    private isNight = false;
    private nightBlend = 0;          // 0=白天, 1=夜晚（平滑过渡）
    private dayNightBadge: Node | null = null;
    private nightShieldUntil = 0;
    private thiefTriggeredThisNight = false;
    private allDeadPrompted = false;
    private socialBubbles: SocialBubble[] = [];
    private fightClouds: Array<{ node: Node; a: Actor; b: Actor; x: number; z: number; age: number; duration: number; puffs: Node[]; sparks: Node[] }> = [];
    private advEventFxList: Array<{ node: Node; kind: 'fight' | 'sparkle' | 'heart' | 'mud' | 'poof'; age: number; duration: number; parts: Node[]; sparks?: Node[] }> = [];
    private recentAdvEvent: { petId: number; type: string; at: number; played: boolean } | null = null;
    private yardFightCooldownUntil = 0;
    private needBubbles = new Map<number, { node: Node; icon: string; until: number; urgent: boolean }>();
    private needHistory = new Map<number, number[]>();
    private needQueue = new Map<number, { icon: string; threshold: number }[]>();
    private needZeroNextAt = new Map<number, number>();
    private needZeroCursor = new Map<number, number>();
    private materials = new Map<string, Material>();
    private meshes = new Map<string, ReturnType<typeof utils.createMesh>>();
    private petRigs = new Map<RigKey, Promise<PetRigAsset | null>>();
    private petSkins = new Map<string, Promise<Texture2D | null>>();
    private compositeTextures = new Map<string, Texture2D>();
    private petAvatars = new Map<string, Promise<SpriteFrame | null>>();
    private petPortraits = new Map<string, Promise<SpriteFrame | null>>();
    private shadowTexture: Promise<Texture2D | null> | null = null;
    private page: Page = 'login';
    private preloadedAll = false;
    private preloadProgress = 0;
    private preloadStage = '正在准备庭院资源…';
    private preloadRunning = false;
    private preloadListeners: Array<(ratio: number, stage: string, finished: boolean) => void> = [];
    private settingsReturnPage: 'home' | 'login' = 'home';
    // TapTap 正式提审包关闭 GM（配合 debug=false 双重确保彻底隐藏且禁用，点击任意次数均无效）
    private readonly enableGm = false;
    private gmUnlocked = false;
    private gmTapCount = 0;
    private gmLastTapAt = 0;
    private selected = 0;
    private petSelected = false;
    private careSelected = '';
    private selectionRing: Node | null = null;
    private careIcons = new Map<string, Promise<SpriteFrame | null>>();
    private skins = new Map<string, Promise<SpriteFrame | null>>();
    private width = 1080;
    private height = 1920;
    private blockedUntil = 0;
    private noticeUntil = 0;
    private elapsed = 0;
    private dirty = false;
    private adventureLabel: Label | null = null;
    private saveWarning = false;
    private saveSnapshot: string | null = null;
    private saveSnapshotReady = false;
    private shopClickTime = -Infinity;
    private shopTimerLabel: Label | null = null;
    private shopCostLabel: Label | null = null;
    private shopCostIcon: Node | null = null;
    private shopCards: { node: Node; id: string; title: Label; slotBg: Sprite; icon: Sprite; species: Label; effect: Label; stock: Label; owned: Label; price: Label; currency: Sprite }[] = [];
    private tombOwnedLabels = new Map<TombstoneId, Label>();
    private spriteRequests = new WeakMap<Sprite, object>();
    private header: { profile: Node; avatar: number; level: Label; xp: Label; fill: Sprite; gems: Label; coins: Label } | null = null;
    private recruitLabels: Label[] = [];
    private recruitCards: { id: number; pill: Graphics; countLabel: Label }[] = [];
    private recruitProgress: Label | null = null;
    private recruitBadge: Node | null = null;
    private recruitResult: Label | null = null;
    private recruitClickTime = -Infinity;
    private recruitBusy = false;
    private bagPage = 0;
    private bagFilter: ItemCategory | null = null;
    private bagSlots: { node: Node; entry: { item: ItemDefinition; legacy: ItemCategory | null } | null; title: Label; slotBg: Sprite; icon: Sprite; species: Label; effect: Label; count: Label; use: Label }[] = [];
    private bagPageLabel: Label | null = null;
    private bagTargetLabel: Label | null = null;
    private bagEmpty: Node | null = null;
    private bagTabs: { category: ItemCategory | null; label: Label }[] = [];
    private albumFilter: 'all' | Kind = 'all';
    private profilePetId = 0;
    private profileTab: 'overview' | 'star' | 'outfit' = 'overview';
    private profileWardrobeTab: 'outfit' | 'coat' = 'outfit';
    private recruitPreviewPage = 0;
    private readonly previewLayer = 1 << 21;
    private previewCamera: Camera | null = null;
    private previewTexture: RenderTexture | null = null;
    private previewFrame: SpriteFrame | null = null;
    private previewStage: Node | null = null;
    private previewVisual: Node | null = null;
    private previewRig: ActorRig | null = null;
    private previewViewportNode: Node | null = null;
    private previewTime = 0;
    private previewTailPhase = 0;
    private previewDragYaw = -16;
    private previewHop = 0;
    private previewLoadedKey = '';
    private outfitIcons = new Map<string, Promise<SpriteFrame | null>>();
    public rewardedVideoProvider: RewardedVideoProvider | null = null;
    private dialog: Node | null = null;
    private gmPanel: Node | null = null;
    private rewardedVideoPending = false;
    private rewardedVideoGeneration = 0;
    private rewardedVideoTimer: ReturnType<typeof setTimeout> | null = null;
    private rewardedVideoDestroyed = false;
    private readonly rewardedVideoSetter = (provider: RewardedVideoProvider | null) => this.setRewardedVideoProvider(provider);
    private webglContextLost = false;
    private lastResumeAt = 0;

    private readonly onAppHide = () => {
        if (!isValid(this, true)) return;
        this.appHidden = true;
        this.clearNightEffects();
        this.brooms.forEach(b => { if (isValid(b.node, true)) b.node.destroy(); });
        this.brooms = [];
        if (this.data) this.persist();
        SoundManager.onAppHide();
    };

    private readonly onAppShow = () => {
        if (!isValid(this, true)) return;
        const now = Date.now();
        if (now - this.lastResumeAt < 180) return;
        this.lastResumeAt = now;
        try { if (game?.isPaused?.()) game.resume(); } catch {}
        try { if (director?.isPaused?.()) director.resume(); } catch {}
        this.appHidden = false;
        SoundManager.onAppShow();
        this.resetBrowserViewportScroll();
        // 切回前台时强制刷新视口尺寸、相机与当前页面，防止手机 GPU 合成器清空帧缓冲或 FBO 导致黑屏
        const recover = () => {
            if (!isValid(this, true)) return;
            try { if (game?.isPaused?.()) game.resume(); } catch {}
            try { if (director?.isPaused?.()) director.resume(); } catch {}
            // 触发 Cocos 重新同步画布尺寸与相机投影矩阵
            if (this.activeEditCount === 0) {
                try {
                    const fs = view.getFrameSize();
                    if (fs.width > 0 && fs.height > 0) view.setFrameSize(fs.width, fs.height);
                } catch {}
                this.resolutionPolicy = null;
                this.layout();
            }
            this.syncActorVisibility();
            this.syncYardFurniture();
            this.renderHeader();
            this.applyDayNightVisuals();
            // 宠物主页 3D RenderTexture 在部分安卓/iOS 后台切回后会被系统清空，重建一次确保不黑屏
            if (this.page === 'profile') {
                this.open('profile');
            }
        };
        recover();
        this.scheduleOnce(recover, 0.2);
        // 终极兜底：若系统在后台彻底回收了 WebGL 上下文且未能恢复，安全热重载恢复画面（退后台前已自动存档）
        this.scheduleOnce(() => {
            if (!isValid(this, true) || typeof document === 'undefined' || document.visibilityState === 'hidden') return;
            const cvs = document.getElementById('GameCanvas') as HTMLCanvasElement | null;
            let lost = this.webglContextLost;
            if (!lost && cvs) {
                try {
                    const gl = (cvs.getContext('webgl2') || cvs.getContext('webgl')) as WebGLRenderingContext | null;
                    if (gl && typeof gl.isContextLost === 'function' && gl.isContextLost()) lost = true;
                } catch {}
            }
            if (lost && typeof window !== 'undefined' && window.location) {
                if (this.data) this.persist();
                window.location.reload();
            }
        }, 1.2);
    };

    private readonly onVisibilityChange = () => {
        if (typeof document === 'undefined') return;
        if (document.visibilityState === 'hidden') this.onAppHide();
        else if (document.visibilityState === 'visible') this.onAppShow();
    };

    private readonly onWebglContextLost = (e: Event) => {
        // 必须 preventDefault()，否则浏览器会永久销毁 WebGL 上下文导致回前台必黑屏
        e.preventDefault();
        this.webglContextLost = true;
        if (this.data) this.persist();
    };

    private readonly onWebglContextRestored = () => {
        this.webglContextLost = false;
        this.onAppShow();
    };

    private bindAppLifecycleListeners() {
        try {
            game.on(game.EVENT_HIDE, this.onAppHide, this);
            game.on(game.EVENT_SHOW, this.onAppShow, this);
        } catch {}
        if (typeof document !== 'undefined' && document.addEventListener) {
            document.addEventListener('visibilitychange', this.onVisibilityChange);
            const cvs = document.getElementById('GameCanvas');
            if (cvs) {
                cvs.addEventListener('webglcontextlost', this.onWebglContextLost, false);
                cvs.addEventListener('webglcontextrestored', this.onWebglContextRestored, false);
            }
        }
        if (typeof window !== 'undefined' && window.addEventListener) {
            window.addEventListener('pagehide', this.onAppHide);
            window.addEventListener('pageshow', this.onAppShow);
            window.addEventListener('focus', this.onAppShow);
        }
    }

    private unbindAppLifecycleListeners() {
        try {
            game.off(game.EVENT_HIDE, this.onAppHide, this);
            game.off(game.EVENT_SHOW, this.onAppShow, this);
        } catch {}
        if (typeof document !== 'undefined' && document.removeEventListener) {
            document.removeEventListener('visibilitychange', this.onVisibilityChange);
            const cvs = document.getElementById('GameCanvas');
            if (cvs) {
                cvs.removeEventListener('webglcontextlost', this.onWebglContextLost, false);
                cvs.removeEventListener('webglcontextrestored', this.onWebglContextRestored, false);
            }
        }
        if (typeof window !== 'undefined' && window.removeEventListener) {
            window.removeEventListener('pagehide', this.onAppHide);
            window.removeEventListener('pageshow', this.onAppShow);
            window.removeEventListener('focus', this.onAppShow);
        }
    }

    onLoad() {
        profiler.hideStats();
        this.data = this.load();
        SoundManager.init(this.data.settings?.bgm !== false, this.data.settings?.sfx !== false);
        // 暴露宿主激励视频广告 SDK 注入入口（提审/正式接入广告适配器时直接调用）
        if (typeof window !== 'undefined') {
            (window as unknown as { setCatParadiseRewardedAdProvider?: (p: RewardedVideoProvider | null) => void }).setCatParadiseRewardedAdProvider =
                this.rewardedVideoSetter;
        }
        // 锁定 Web 宿主页面防滚屏：彻底杜绝移动端软键盘聚焦输入框时把整个画布顶歪露出右侧灰色底
        if (typeof document !== 'undefined') {
            try {
                const htmlEl = document.documentElement;
                const bodyEl = document.body;
                if (htmlEl) {
                    htmlEl.style.overflow = 'hidden';
                    htmlEl.style.width = '100%';
                    htmlEl.style.height = '100%';
                }
                if (bodyEl) {
                    bodyEl.style.overflow = 'hidden';
                    bodyEl.style.position = 'fixed';
                    bodyEl.style.left = '0';
                    bodyEl.style.top = '0';
                    bodyEl.style.width = '100%';
                    bodyEl.style.height = '100%';
                    bodyEl.style.margin = '0';
                    bodyEl.style.padding = '0';
                }
            } catch {}
        }
        this.setRewardedVideoProvider(new TapTapRewardedVideoProvider());
        // 立即保存商店迁移结果；失败时后续商店事务仍须先落盘才会生效。
        this.commitShop(this.data);
        this.adaptResolution();
        this.world = new Node('温暖庭院');
        this.node.addChild(this.world);
        this.makeBackground();
        this.makeCamera();
        this.makeLighting();
        this.syncYardFurniture();
        this.data.pets.forEach(p => this.spawnPet(p));
        this.makeUI();
        this.open('login');
        input.on(Input.EventType.TOUCH_START, this.onWorldTouchStart, this);
        input.on(Input.EventType.TOUCH_MOVE, this.onWorldTouchMove, this);
        input.on(Input.EventType.TOUCH_END, this.onWorldTouch, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.onWorldTouchCancel, this);
        input.on(Input.EventType.MOUSE_WHEEL, this.onWorldMouseWheel, this);
        this.bindAppLifecycleListeners();
        this.schedule(this.tick, 1);
        if (this.saveWarning) this.toast('存档异常，已安全恢复为初始庭院');
    }

    private makePet(id: number, hunger = 70, clean = 80, energy = 85, joy = 75, health = 100): Pet {
        const traits = defaultTraitsForBreed(id);
        return {
            id, hunger, clean, energy, joy, health, dead: false, injured: false, star: 1, nickname: '', renameCount: 0,
            trait: traits[0], traits, outfit: 'none', coat: 'original',
            ownedOutfits: ['none'], ownedCoats: ['original'],
        };
    }

    public getPetTraits(pet: Pet): TraitDefinition[] {
        const ids: TraitId[] = [];
        if (isTraitId(pet.trait)) ids.push(pet.trait);
        if (Array.isArray(pet.traits)) {
            pet.traits.forEach(t => { if (isTraitId(t) && !ids.includes(t)) ids.push(t); });
        }
        if (ids.length < 2) {
            defaultTraitsForBreed(pet.id).forEach(t => { if (!ids.includes(t)) ids.push(t); });
        }
        return ids.map(id => PET_TRAITS[id]);
    }

    public isPetInjured(pet: Pet): boolean {
        return !pet.dead && !pet.lost && (Boolean(pet.injured) || pet.health < 55);
    }

    private petDisplayName(id: number): string {
        const pet = this.data?.pets?.find(p => p.id === id);
        return (pet && pet.nickname) ? pet.nickname : BREEDS[id].name;
    }

    private fresh(): Save {
        const now = Date.now();
        return { version: 1, coins: 260, gems: 100, xp: 0, avatar: 0,
            pets: [0, 1].map(id => this.makePet(id, 75, 85, 90, 80, 100)),
            food: 5, soap: 4, toy: 3, itemInventory: { bandage: 2 }, adventureEnd: 0, lastSeen: now, shop: this.newShop(now), daily: newDaily(this.shopDay(now)),
            recruit: restoreRecruit(undefined, [0, 1], BREEDS.map((_, id) => id), false),
            albumClaimed: {}, poops: [],
            adventureIdleStart: now - 15 * 60000,
            adventureLogs: [{
                id: 1, time: now - 5 * 60000, petId: 0, petName: BREEDS[0].name,
                type: 'depart', title: '独自出门冒险',
                text: `「${BREEDS[0].name}」摇着尾巴悄悄钻过庭院木门，踏上了阳光花径的冒险之旅！`,
            }],
            tombstoneInventory: {}, outfitInventory: {}, coatInventory: {}, memorials: [],
            placedFurniture: defaultPlacedFurniture(), furnitureInventory: {}, achievements: newAchievements(), signIn: newSignIn(),
            settings: { bgm: true, sfx: true, floatToast: true, highFps: true, fpsLevel: 'mid' } };
    }

    private load(): Save {
        try {
            const raw = sys.localStorage.getItem(this.key);
            this.saveSnapshot = raw; this.saveSnapshotReady = true;
            if (!raw) return this.fresh();
            const s = JSON.parse(raw) as Save;
            const validInt = (v: unknown, max = 100000000) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= max;
            if (!s || s.version !== 1 || !['coins', 'gems', 'xp', 'food', 'soap', 'toy'].every(k => validInt((s as any)[k])) ||
                !validInt(s.avatar, BREEDS.length - 1) || !validInt(s.adventureEnd, 9000000000000000) ||
                !validInt(s.lastSeen, 9000000000000000) || !Array.isArray(s.pets) || s.pets.length < 2 || s.pets.length > BREEDS.length) throw Error('存档无效');
            const legacyOutfits = Array.isArray((s as any).ownedOutfits) ? new Set<OutfitId>(((s as any).ownedOutfits as unknown[]).filter(isOutfitId)) : null;
            const legacyCoats = Array.isArray((s as any).ownedCoats) ? new Set<CoatId>(((s as any).ownedCoats as unknown[]).filter(isCoatId)) : null;
            const ids = new Set<number>();
            s.pets = s.pets.map(p => {
                if (!p || !validInt(p.id, BREEDS.length - 1) || ids.has(p.id) || !['hunger', 'clean', 'energy', 'joy'].every(k => typeof (p as any)[k] === 'number' && Number.isFinite((p as any)[k]) && (p as any)[k] >= 0 && (p as any)[k] <= 100)) throw Error('宠物数据无效');
                ids.add(p.id);
                const star = validInt(p.star, MAX_PET_STAR) && p.star >= 1 ? p.star : 1;
                const nickname = typeof p.nickname === 'string' ? sanitizeNickname(p.nickname) : '';
                const renameCount = validInt(p.renameCount, 1000000) ? p.renameCount! : (nickname ? 1 : 0);
                const trait = isTraitId(p.trait) ? p.trait : BREEDS[p.id].defaultTrait;
                let outfit: OutfitId = isOutfitId(p.outfit) ? p.outfit : 'none';
                let coat: CoatId = isCoatId(p.coat) ? p.coat : 'original';
                // 装扮与服装皮肤按每只宠物独立解锁，不跨宠物共享；旧存档仅保留该宠物当前正在穿戴的项。
                const petOutfits = new Set<OutfitId>(['none']);
                if (Array.isArray(p.ownedOutfits)) p.ownedOutfits.forEach(o => { if (isOutfitId(o)) petOutfits.add(o); });
                if (star >= 3) petOutfits.add('gold_crown');
                if (outfit !== 'none' && legacyOutfits?.has(outfit)) petOutfits.add(outfit);
                if (!petOutfits.has(outfit)) outfit = 'none';
                const petCoats = new Set<CoatId>(['original']);
                if (Array.isArray(p.ownedCoats)) p.ownedCoats.forEach(c => { if (isCoatId(c)) petCoats.add(c); });
                if (coat !== 'original' && legacyCoats?.has(coat)) petCoats.add(coat);
                if (!petCoats.has(coat)) coat = 'original';
                const health = typeof (p as any).health === 'number' && Number.isFinite((p as any).health) && (p as any).health >= 0 && (p as any).health <= 100 ? (p as any).health : 100;
                const dead = Boolean((p as any).dead);
                const lost = Boolean((p as any).lost);
                const deathReason = typeof (p as any).deathReason === 'string' ? (p as any).deathReason : undefined;
                const diedAt = validInt((p as any).diedAt, 9000000000000000) ? (p as any).diedAt : undefined;
                const rawReturnAt = validInt((p as any).adventureReturnAt, 9000000000000000) ? (p as any).adventureReturnAt : undefined;
                const adventuring = Boolean((p as any).adventuring) && !dead && !lost && (!rawReturnAt || rawReturnAt > Date.now());
                const adventureReturnAt = adventuring ? rawReturnAt : undefined;
                const injured = Boolean((p as any).injured) && !dead && health < 85;
                const rawTraits: TraitId[] = [trait];
                if (Array.isArray((p as any).traits)) {
                    ((p as any).traits as unknown[]).forEach(t => { if (isTraitId(t) && !rawTraits.includes(t)) rawTraits.push(t); });
                }
                if (rawTraits.length < 2) {
                    defaultTraitsForBreed(p.id).forEach(t => { if (!rawTraits.includes(t)) rawTraits.push(t); });
                }
                return {
                    id: p.id, hunger: p.hunger, clean: p.clean, energy: p.energy, joy: p.joy, health, dead, lost, injured, deathReason, diedAt,
                    adventuring, adventureReturnAt,
                    star, nickname, renameCount, trait, traits: rawTraits, outfit, coat,
                    ownedOutfits: Array.from(petOutfits), ownedCoats: Array.from(petCoats),
                };
            });
            if (!ids.has(0) || !ids.has(1) || !ids.has(s.avatar)) throw Error('初始伙伴缺失');
            if (s.adventureEnd > Date.now() + 120000) s.adventureEnd = 0;
            const hours = Math.min(12, Math.max(0, (Date.now() - s.lastSeen) / 3600000));
            s.pets.forEach(p => {
                if (p.dead) return;
                const tr = PET_TRAITS[p.trait];
                p.hunger = Math.max(0, p.hunger - hours * 6);
                p.clean = Math.max(0, p.clean - hours * 5 * (tr.cleanDecayMult ?? 1));
                p.joy = Math.max(0, p.joy - hours * 4 * (tr.joyDecayMult ?? 1));
                p.energy = Math.min(100, p.energy + hours * 4);
                if (p.hunger < 25 || p.clean < 35) {
                    p.health = Math.max(0, p.health - hours * 6);
                    if (p.health <= 0) {
                        p.dead = true;
                        p.deathReason = '离线过久未照料生病离世';
                        p.diedAt = Date.now();
                    }
                }
            });
            const validPoops: YardPoop[] = [];
            if (Array.isArray(s.poops)) {
                s.poops.slice(0, 6).forEach((pp, i) => {
                    if (pp && typeof pp.x === 'number' && typeof pp.z === 'number' && Number.isFinite(pp.x) && Number.isFinite(pp.z)) {
                        validPoops.push({ id: validInt(pp.id) ? pp.id : i + 1, petId: validInt(pp.petId, BREEDS.length - 1) ? pp.petId : 0, x: pp.x, z: pp.z, createdAt: validInt(pp.createdAt, 9000000000000000) ? pp.createdAt : Date.now() });
                    }
                });
            }
            s.poops = validPoops;
            const validDebuffs: YardDebuff[] = [];
            const nowDebuff = Date.now();
            if (Array.isArray((s as any).yardDebuffs)) {
                ((s as any).yardDebuffs as YardDebuff[]).slice(0, 6).forEach(d => {
                    if (d && (d.kind === 'health_drain' || d.kind === 'clean_drain' || d.kind === 'multi_drain')
                        && typeof d.expiresAt === 'number' && Number.isFinite(d.expiresAt) && d.expiresAt > nowDebuff && d.expiresAt <= nowDebuff + 3600000) {
                        validDebuffs.push({
                            kind: d.kind,
                            label: typeof d.label === 'string' && d.label ? d.label : '庭院异常',
                            expiresAt: d.expiresAt,
                            sourceName: typeof d.sourceName === 'string' ? d.sourceName : '流浪访客',
                        });
                    }
                });
            }
            s.yardDebuffs = validDebuffs;
            s.adventureIdleStart = validInt((s as any).adventureIdleStart, 9000000000000000) ? (s as any).adventureIdleStart : Math.max(0, Date.now() - 10 * 60000);
            s.adventureLogs = Array.isArray((s as any).adventureLogs) ? ((s as any).adventureLogs as AdventureLogEntry[]).slice(0, 40) : [];
            this.advLogNextId = s.adventureLogs.reduce((m, e) => Math.max(m, e.id || 0), 1);
            const tombInv: Record<string, number> = {};
            TOMBSTONE_CATALOG.forEach(t => {
                const c = (s as any).tombstoneInventory && (s as any).tombstoneInventory[t.id];
                if (validInt(c)) tombInv[t.id] = c;
            });
            s.tombstoneInventory = tombInv;
            const outInv: Record<string, number> = {};
            PET_OUTFITS.forEach(o => {
                const c = (s as any).outfitInventory && (s as any).outfitInventory[o.id];
                if (validInt(c)) outInv[o.id] = c;
            });
            s.outfitInventory = outInv;
            const coatInv: Record<string, number> = {};
            PET_COATS.forEach(co => {
                const c = (s as any).coatInventory && (s as any).coatInventory[co.id];
                if (validInt(c)) coatInv[co.id] = c;
            });
            s.coatInventory = coatInv;
            s.memorials = Array.isArray((s as any).memorials) ? ((s as any).memorials as MemorialRecord[]).slice(0, BREEDS.length) : [];
            const furnInv: Record<string, number> = {};
            FURNITURE_CATALOG.forEach(f => {
                const cnt = (s as any).furnitureInventory && (s as any).furnitureInventory[f.id];
                if (validInt(cnt)) furnInv[f.id] = cnt;
            });
            s.furnitureInventory = furnInv;
            if (Array.isArray((s as any).placedFurniture)) {
                const validPlaced: PlacedFurniture[] = [];
                ((s as any).placedFurniture as any[]).slice(0, 40).forEach((pf, idx) => {
                    if (pf && isFurnitureId(pf.id) && typeof pf.x === 'number' && typeof pf.z === 'number' && Number.isFinite(pf.x) && Number.isFinite(pf.z)) {
                        validPlaced.push({ uid: validInt(pf.uid) ? pf.uid : idx + 1, id: pf.id, x: pf.x, z: pf.z });
                    }
                });
                s.placedFurniture = validPlaced;
            } else {
                s.placedFurniture = defaultPlacedFurniture();
            }
            this.furnitureNextUid = s.placedFurniture.reduce((m, f) => Math.max(m, f.uid || 0), 10);
            const inventory: Record<string, number> = {};
            ITEM_CATALOG.forEach(item => {
                const count = s.itemInventory && s.itemInventory[item.id];
                if (validInt(count)) inventory[item.id] = count;
            });
            s.itemInventory = inventory;
            s.shop = this.restoreShop(s.shop, Object.prototype.hasOwnProperty.call(s, 'shop'));
            s.shop = this.advanceShop(s.shop, Date.now());
            s.daily = restoreDaily(s.daily, s.shop.day, Object.prototype.hasOwnProperty.call(s, 'daily'));
            s.achievements = restoreAchievements((s as any).achievements);
            s.achievements.counts.level = Math.max(s.achievements.counts.level || 0, calcPlayerLevelInfo(s.xp || 0).level);
            s.signIn = restoreSignIn((s as any).signIn, s.shop.day);
            s.sports = restorePetSportsSave((s as any).sports);
            const rawSet = (s as any).settings;
            const highFps = rawSet && typeof rawSet.highFps === 'boolean' ? rawSet.highFps : true;
            const fpsLevel: 'low' | 'mid' | 'high' =
                rawSet && (rawSet.fpsLevel === 'low' || rawSet.fpsLevel === 'mid' || rawSet.fpsLevel === 'high')
                    ? rawSet.fpsLevel
                    : (highFps ? 'mid' : 'low');
            s.settings = {
                bgm: rawSet && typeof rawSet.bgm === 'boolean' ? rawSet.bgm : true,
                sfx: rawSet && typeof rawSet.sfx === 'boolean' ? rawSet.sfx : true,
                floatToast: rawSet && typeof rawSet.floatToast === 'boolean' ? rawSet.floatToast : true,
                highFps: fpsLevel !== 'low',
                fpsLevel,
            };
            game.frameRate = fpsLevel === 'high' ? 120 : fpsLevel === 'mid' ? 60 : 30;
            s.recruit = restoreRecruit(s.recruit, s.pets.map(p => p.id), BREEDS.map((_, id) => id), Object.prototype.hasOwnProperty.call(s, 'recruit'));
            const albumClaimed: Record<string, boolean> = {};
            if (s.albumClaimed && typeof s.albumClaimed === 'object') {
                BREEDS.forEach(b => { if (s.albumClaimed[b.id] === true && ids.has(b.id)) albumClaimed[b.id] = true; });
            }
            s.albumClaimed = albumClaimed;
            delete (s as any).ownedOutfits;
            delete (s as any).ownedCoats;
            return s;
        } catch { this.saveWarning = true; return this.fresh(); }
    }

    private shopDay(time: number) { return Math.floor((time + 8 * 3600000) / 86400000); }

    private newShop(time: number): ShopState {
        return { day: this.shopDay(time), freeUsed: 0, paidUsed: 0, maxTime: time, revision: 0, slots: drawShopSlots() };
    }

    private restoreShop(value: ShopState | undefined, present: boolean): ShopState {
        const now = Date.now();
        if (!present) return this.newShop(now);
        const int = (n: unknown, max: number) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= max;
        if (value && int(value.day, this.shopDay(8640000000000000)) && int(value.freeUsed, 3) &&
            int(value.paidUsed, Number.MAX_SAFE_INTEGER - 1) && int(value.maxTime, 8640000000000000) &&
            int(value.revision, Number.MAX_SAFE_INTEGER - 1) && value.day === this.shopDay(value.maxTime) &&
            (value.paidUsed === 0 || value.freeUsed === 3)) {
            if (Array.isArray(value.slots)) {
                const ids = new Set<string>();
                const valid = value.slots.length === 6 && value.slots.every(slot => {
                    const item = slot && findItem(slot.id);
                    if (!item || ids.has(slot.id) || !int(slot.remaining, item.limit)) return false;
                    ids.add(slot.id); return true;
                });
                if (valid) return value;
            } else {
                const remaining = (value as unknown as { remaining?: Record<string, number> }).remaining;
                if (remaining && ['food', 'soap', 'toy'].every(key => int(remaining[key], 6))) {
                    // 旧三物资商店仅迁移一次；额度、付费阶梯及版本号原样保留。
                    return { day: value.day, freeUsed: value.freeUsed, paidUsed: value.paidUsed,
                        maxTime: value.maxTime, revision: value.revision, slots: drawShopSlots() };
                }
            }
        }
        // 仅修复商店，不重建金币、钻石、背包或宠物；保留可用的高水位，避免回拨重复领取。
        const maxTime = value && int(value.maxTime, 8640000000000000) ? Math.max(now, value.maxTime) : now;
        const day = value && int(value.day, this.shopDay(8640000000000000)) ? Math.max(this.shopDay(maxTime), value.day) : this.shopDay(maxTime);
        return { day, freeUsed: 3, paidUsed: 4, maxTime: Math.max(maxTime, day * 86400000 - 8 * 3600000),
            revision: value && int(value.revision, Number.MAX_SAFE_INTEGER - 1) ? value.revision : 0,
            slots: ITEM_CATALOG.slice(0, 6).map(item => ({ id: item.id, remaining: 0 })) };
    }

    private advanceShop(shop: ShopState, now: number): ShopState {
        const maxTime = Math.max(shop.maxTime, now), day = this.shopDay(maxTime);
        // 跨过多个日期也只重置一次，不累计补发；回拨不降低日期或最高时间。
        return day > shop.day ? { ...shop, day, maxTime, freeUsed: 0, paidUsed: 0 } : { ...shop, maxTime };
    }

    private shopRefreshCost(shop: ShopState) {
        return shop.freeUsed < 3 ? 0 : [20, 50, 80, 100][Math.min(shop.paidUsed, 3)];
    }

    private dailyCandidate(now = Date.now()): Save {
        const shop = this.advanceShop(this.data.shop, now);
        const ach = restoreAchievements(this.data.achievements);
        const signIn = restoreSignIn(this.data.signIn, shop.day);
        const sports = restorePetSportsSave(this.data.sports);
        return {
            ...this.data, shop,
            daily: advanceDaily(this.data.daily, shop.day),
            achievements: { counts: { ...ach.counts }, claimedTier: { ...ach.claimedTier } },
            signIn: { ...signIn },
            sports,
            lastSeen: now,
        };
    }

    private commitShop(candidate: Save): boolean {
        try {
            candidate = { ...candidate, daily: advanceDaily(candidate.daily, candidate.shop.day) };
            if (!this.saveSnapshotReady || sys.localStorage.getItem(this.key) !== this.saveSnapshot) {
                this.toast('存档已被其他页面修改，请重载游戏'); return false;
            }
            const raw = JSON.stringify(candidate);
            sys.localStorage.setItem(this.key, raw);
            this.saveSnapshot = raw;
            this.data = candidate; this.dirty = false;
            this.refreshTaskRedDots();
            return true;
        } catch { this.toast('保存失败，本次操作未生效，未扣除货币或道具'); return false; }
    }

    private persist() {
        const candidate = { ...this.data, lastSeen: Date.now() };
        candidate.shop = this.advanceShop(candidate.shop, candidate.lastSeen);
        // 所有既有保存入口共用快照检查，避免自动保存覆盖另一页面的商店交易。
        return this.commitShop(candidate);
    }

    private makeBackground() {
        this.background = new Node('生图庭院背景'); this.node.addChild(this.background);
        this.background.layer = this.backgroundLayer;
        this.background.addComponent(UITransform);
        const cameraNode = new Node('背景相机'); this.node.addChild(cameraNode); cameraNode.setPosition(0, 0, 1000);
        this.backgroundCamera = cameraNode.addComponent(Camera);
        this.backgroundCamera.projection = Camera.ProjectionType.ORTHO;
        this.backgroundCamera.visibility = this.backgroundLayer;
        this.backgroundCamera.priority = 0;
        this.backgroundCamera.clearFlags = Camera.ClearFlag.SOLID_COLOR;
        this.backgroundCamera.clearColor = this.color('#DDE9CB');
        this.backgroundCamera.near = 0.1; this.backgroundCamera.far = 2000;
        const canvas = this.background.addComponent(Canvas); canvas.cameraComponent = this.backgroundCamera;
        const art = new Node('庭院画面'); art.layer = this.backgroundLayer; this.background.addChild(art);
        art.addComponent(UITransform).setContentSize(1080, 1920);
        this.backgroundSprite = art.addComponent(Sprite);
        this.backgroundSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/garden/spriteFrame', SpriteFrame, (error, frame) => {
            if (!this.isValid || !this.backgroundSprite.isValid) return;
            if (error) { this.toast('庭院背景暂未加载，请检查 art/garden 资源'); return; }
            this.backgroundSprite.spriteFrame = frame;
            this.layoutBackground();
        });
        this.layoutBackground();
    }

    private layoutBackground() {
        const size = view.getVisibleSize();
        this.background.getComponent(UITransform)!.setContentSize(size.width, size.height);
        this.backgroundCamera.orthoHeight = size.height / 2;
        this.applyYardCamera();
    }

    private isYardCameraPage(): boolean {
        return this.page === 'home' || this.page === 'pet' || this.page === 'layout';
    }

    public setYardCamera(zoom: number, panX = this.yardPanX, panZ = this.yardPanZ) {
        this.yardZoom = Math.max(0.92, Math.min(2.6, Number.isFinite(zoom) ? zoom : 1.0));
        this.yardPanX = Number.isFinite(panX) ? panX : 0;
        this.yardPanZ = Number.isFinite(panZ) ? panZ : 0;
        this.applyYardCamera();
    }

    public resetYardCamera() {
        this.yardZoom = 1.0;
        this.yardPanX = 0;
        this.yardPanZ = 0;
        this.applyYardCamera();
    }

    private applyYardCamera() {
        const size = view?.getVisibleSize ? view.getVisibleSize() : { width: this.width || 1080, height: this.height || 1920 };
        const w = size.width || this.width || 1080;
        const h = size.height || this.height || 1920;
        const baseOrthoH = Math.max(13.0, 13.0 * h / 1920);
        const activeYard = this.isYardCameraPage();
        const zoom = activeYard ? this.yardZoom : 1.0;
        const worldScale = activeYard ? this.yardWorldScale : 1.0;

        const source = this.backgroundSprite?.spriteFrame?.originalSize;
        const srcW = source?.width || 1080;
        const srcH = source?.height || 1920;
        const cover = Math.max(w / srcW, h / srcH) * worldScale * zoom;
        const bgW = srcW * cover;
        const bgH = srcH * cover;
        if (this.backgroundSprite && isValid(this.backgroundSprite.node, true)) {
            this.backgroundSprite.getComponent(UITransform)?.setContentSize(bgW, bgH);
        }

        const orthoH = baseOrthoH / zoom;
        if (this.worldCamera) {
            this.worldCamera.orthoHeight = orthoH;
        }
        const ppu = h / (2 * orthoH);
        const pitchCos = 32 / Math.hypot(32, 13);
        const maxPanX = activeYard ? Math.max(0, (bgW - w) / (2 * ppu)) : 0;
        const maxPanZ = activeYard ? Math.max(0, (bgH - h) / (2 * ppu * pitchCos)) : 0;
        const panX = activeYard ? Math.max(-maxPanX, Math.min(maxPanX, this.yardPanX)) : 0;
        const panZ = activeYard ? Math.max(-maxPanZ, Math.min(maxPanZ, this.yardPanZ)) : 0;
        if (activeYard) {
            this.yardPanX = panX;
            this.yardPanZ = panZ;
        }

        if (this.worldCamera?.node && isValid(this.worldCamera.node, true)) {
            this.worldCamera.node.setPosition(panX, 32, 14 + panZ);
            this.worldCamera.node.lookAt(new Vec3(panX, 0, 1.0 + panZ));
        }
        if (this.backgroundSprite && isValid(this.backgroundSprite.node, true)) {
            this.backgroundSprite.node.setPosition(-panX * ppu, panZ * ppu * pitchCos, 0);
        }

        const nextLod: 'near' | 'mid' | 'far' = zoom >= 1.45 ? 'near' : zoom <= 1.05 ? 'far' : 'mid';
        if (nextLod !== this.yardLodLevel) {
            this.yardLodLevel = nextLod;
            this.applyYardLod();
        }
        this.refreshYardZoomHud();
        this.applyDayNightVisuals();
    }

    private applyYardLod() {
        // 根据缩放级别动态调节 3D 细节 LOD：拉近赏宠（near）全细节绽放；远景（far）保持清爽与省电流畅
        const detailScale = this.yardLodLevel === 'near' ? 1.08 : this.yardLodLevel === 'far' ? 0.92 : 1.0;
        (this.actors || []).forEach(a => {
            const rig = a.rig;
            if (!rig || !rig.coatVfxNode || !isValid(rig.coatVfxNode, true)) return;
            const burst = rig.coatVfxNode.getChildByName('服装绽放特效');
            if (burst && isValid(burst, true)) burst.setScale(detailScale, detailScale, detailScale);
        });
    }

    private refreshYardZoomHud() {
        if (!this.ui || !isValid(this.ui, true)) return;
        const show = this.isYardCameraPage() && !this.dialog && !this.gmPanel;
        if (!show) {
            if (this.yardZoomHud && isValid(this.yardZoomHud, true)) this.yardZoomHud.active = false;
            return;
        }
        if (!this.yardZoomHud || !isValid(this.yardZoomHud, true)) {
            const hud = this.uiNode(this.ui, '庭院缩放控制条', 0, 0, 186, 54);
            this.yardZoomHud = hud;
            const g = hud.addComponent(Graphics);
            g.fillColor = new Color(68, 42, 22, 188);
            g.roundRect(-93, -27, 186, 54, 27); g.fill();
            g.lineWidth = 2.5; g.strokeColor = new Color(255, 226, 168, 220);
            g.roundRect(-93, -27, 186, 54, 27); g.stroke();

            const outBtn = this.uiNode(hud, '庭院缩小按钮', -62, 0, 48, 44);
            this.intercept(outBtn); this.pressVisualFeedback(outBtn);
            const outLbl = this.text(outBtn, '－', 0, 0, 44, 36, 26, '#FFF7E0'); outLbl.isBold = true;
            outBtn.on(Node.EventType.TOUCH_END, () => { SoundManager.playSfx('click'); this.setYardCamera(this.yardZoom - 0.30); }, this);

            const resetBtn = this.uiNode(hud, '庭院缩放复位', 0, 0, 74, 44);
            this.intercept(resetBtn); this.pressVisualFeedback(resetBtn);
            const valLbl = this.text(resetBtn, '1.0x', 0, 0, 72, 32, 21, '#FFE27A'); valLbl.isBold = true;
            valLbl.node.name = '庭院缩放数字';
            resetBtn.on(Node.EventType.TOUCH_END, () => { SoundManager.playSfx('click'); this.resetYardCamera(); }, this);

            const inBtn = this.uiNode(hud, '庭院放大按钮', 62, 0, 48, 44);
            this.intercept(inBtn); this.pressVisualFeedback(inBtn);
            const inLbl = this.text(inBtn, '＋', 0, 0, 44, 36, 26, '#FFF7E0'); inLbl.isBold = true;
            inBtn.on(Node.EventType.TOUCH_END, () => { SoundManager.playSfx('click'); this.setYardCamera(this.yardZoom + 0.30); }, this);
        }
        this.yardZoomHud.active = true;
        const lbl = this.yardZoomHud.getChildByName('庭院缩放复位')?.getChildByName('庭院缩放数字')?.getComponent(Label);
        if (lbl) lbl.string = `${this.yardZoom.toFixed(1)}x`;
        const bounds = this.chromeBounds();
        const bottomOffset = this.page === 'pet' ? 680 : this.page === 'layout' ? 405 : 225;
        this.yardZoomHud.setPosition(bounds.right - 112, bounds.bottom + bottomOffset, 0);
    }

    private makeLighting() {
        const sun = new Node('柔暖日光'); this.world.addChild(sun);
        sun.setRotationFromEuler(-55, -35, 0);
        const light = sun.addComponent(DirectionalLight);
        light.color = this.color('#FFF2DB'); light.illuminance = 42000;
        this.sunLight = light;
        const ambient = this.node.scene.globals.ambient;
        ambient.skyColor = new Vec4(0.78, 0.85, 0.96, 1);
        ambient.groundAlbedo = new Vec4(0.48, 0.56, 0.38, 1);
        ambient.skyIllum = 18000;
    }

    private makeCamera() {
        const n = new Node('庭院相机'); this.node.addChild(n);
        this.worldCamera = n.addComponent(Camera);
        this.worldCamera.projection = Camera.ProjectionType.ORTHO;
        this.worldCamera.orthoHeight = 13.0;
        this.worldCamera.near = 0.1; this.worldCamera.far = 100;
        this.worldCamera.visibility = Layers.Enum.DEFAULT;
        this.worldCamera.clearFlags = Camera.ClearFlag.DEPTH_ONLY;
        this.worldCamera.priority = 1;
        n.setPosition(0, 32, 14); n.lookAt(new Vec3(0, 0, 1.0));

        // 宠物主页专属 3D 展示相机：渲染至 512×512 透明 RenderTexture，由主页展示舞台 Sprite 承载，1:1 零拉伸且严守 UI 层级。
        const previewRT = new RenderTexture();
        previewRT.reset({ width: 512, height: 512 });
        this.previewTexture = previewRT;
        const previewFrame = new SpriteFrame();
        previewFrame.texture = previewRT;
        this.previewFrame = previewFrame;

        const previewCamNode = new Node('宠物主页预览相机'); this.node.addChild(previewCamNode);
        this.previewCamera = previewCamNode.addComponent(Camera);
        this.previewCamera.projection = Camera.ProjectionType.ORTHO;
        this.previewCamera.orthoHeight = 1.52;
        this.previewCamera.near = 0.1; this.previewCamera.far = 40;
        this.previewCamera.visibility = this.previewLayer;
        this.previewCamera.clearFlags = Camera.ClearFlag.SOLID_COLOR;
        this.previewCamera.clearColor = new Color(0, 0, 0, 0);
        this.previewCamera.priority = 2;
        this.previewCamera.targetTexture = previewRT;
        previewCamNode.setPosition(0.55, 1.48, 4.2);
        previewCamNode.lookAt(new Vec3(0, 1.12, 0.02));
        this.previewCamera.enabled = false;
    }

    private color(hex: string): Color { return new Color().fromHEX(hex); }
    private shape(parent: Node, type: 'box' | 'sphere' | 'cone' | 'cylinder' | 'torus', color: string, pos: number[], scale: number[], rotation?: number[]): Node {
        const n = new Node(type); parent.addChild(n); n.layer = Layers.Enum.DEFAULT;
        n.setPosition(pos[0], pos[1], pos[2]); n.setScale(scale[0], scale[1], scale[2]);
        if (rotation) n.setRotationFromEuler(rotation[0], rotation[1], rotation[2]);
        const renderer = n.addComponent(MeshRenderer);
        let mesh = this.meshes.get(type);
        if (!mesh) {
            const geometry: primitives.IGeometry = type === 'box' ? primitives.box()
                : type === 'sphere' ? primitives.sphere(0.5, { segments: 24 })
                : type === 'cone' ? primitives.cone(0.5, 1, { radialSegments: 10 })
                : type === 'torus' ? primitives.torus(0.5, 0.13, { radialSegments: 12, tubularSegments: 28 })
                : primitives.cylinder(0.5, 0.5, 1, { radialSegments: 14 });
            // Baked soft toon lighting avoids the unsupported standard-material pipeline.
            const normals = geometry.normals || [];
            const colors: number[] = [];
            for (let i = 0; i < geometry.positions.length; i += 3) {
                const nx = normals[i] || 0, ny = normals[i + 1] || 0, nz = normals[i + 2] || 0;
                const light = Math.max(0, nx * -0.45 + ny * 0.78 + nz * 0.43);
                const shade = 0.57 + 0.43 * Math.sqrt(light);
                colors.push(shade, shade * 0.98, shade * 0.92, 1);
            }
            geometry.colors = colors;
            mesh = utils.createMesh(geometry); this.meshes.set(type, mesh);
        }
        renderer.mesh = mesh;
        let mat = this.materials.get(color);
        if (!mat) {
            mat = new Material(); mat.initialize({ effectName: 'builtin-unlit', defines: { USE_VERTEX_COLOR: true } });
            mat.setProperty('mainColor', this.color(color));
            this.materials.set(color, mat);
        }
        renderer.setSharedMaterial(mat, 0);
        return n;
    }

    private makeGarden() {
        this.shape(this.world, 'box', '#9CBD8B', [0, -0.3, 0], [15, 0.55, 17]);
        this.shape(this.world, 'box', '#BBD09C', [0, 0, 0], [14.6, 0.06, 16.6]);
        for (let z = -7; z < 8; z += 1.15) this.shape(this.world, 'cylinder', '#E8DCC1', [0.4 * Math.sin(z), 0.06, z], [1.9, 0.09, 1]);
        for (let x = -7; x <= 7; x += 0.7) for (const z of [-8, 8]) this.shape(this.world, 'box', '#F5E5C8', [x, 0.55, z], [0.18, 1.1, 0.16]);
        for (let z = -7.7; z < 8; z += 0.7) for (const x of [-7, 7]) this.shape(this.world, 'box', '#F5E5C8', [x, 0.55, z], [0.16, 1.1, 0.18]);
        for (const z of [-8, 8]) this.shape(this.world, 'box', '#D9C6A6', [0, 0.62, z], [14, 0.14, 0.12]);
        for (const x of [-7, 7]) this.shape(this.world, 'box', '#D9C6A6', [x, 0.62, 0], [0.12, 0.14, 16]);
        this.house(-4.4, -4.6, '#EDC6AA', '#BC7B68', false);
        this.house(3.7, -4.8, '#DADDBE', '#73947D', true);
        for (const [x, z, s] of [[-5.6, -0.3, 1.1], [5.4, -1.1, 1.2], [-5, 5.7, 0.9], [5.2, 5.4, 1]]) {
            this.shape(this.world, 'cylinder', '#AD8863', [x, 0.85, z], [0.35, 1.7, 0.35]);
            this.shape(this.world, 'sphere', '#7BA273', [x, 2.2, z], [2.5 * s, 2.7 * s, 2.3 * s]);
            this.shape(this.world, 'sphere', '#91B381', [x - 0.55, 2.6, z - 0.2], [1.6 * s, 1.7 * s, 1.7 * s]);
        }
        for (const side of [-1, 1]) {
            this.shape(this.world, 'box', '#B39475', [side * 3.8, 0.12, 2.6], [2.5, 0.22, 1.6]);
            this.shape(this.world, 'box', '#8F7962', [side * 3.8, 0.25, 2.6], [2.2, 0.12, 1.3]);
            for (let i = 0; i < 9; i++) {
                const x = side * 3.8 + (i % 3 - 1) * 0.65, z = 2.2 + Math.floor(i / 3) * 0.4;
                this.shape(this.world, 'cylinder', '#6D925F', [x, 0.48, z], [0.07, 0.5, 0.07]);
                this.shape(this.world, 'sphere', i % 2 ? '#F4D784' : '#EAA39B', [x, 0.78, z], [0.32, 0.22, 0.32]);
            }
        }
        this.shape(this.world, 'cylinder', '#D8C3A1', [2.5, 0.14, 6.3], [1.7, 0.22, 1.7]);
        this.shape(this.world, 'cylinder', '#99C8C4', [2.5, 0.27, 6.3], [1.4, 0.07, 1.4]);
        this.shape(this.world, 'sphere', '#E6AA7B', [-2, 0.32, 5.2], [0.6, 0.6, 0.6]);
        this.shape(this.world, 'box', '#E7D0A8', [-2.7, 0.4, -1.7], [1.8, 0.35, 1.3]);
        this.shape(this.world, 'sphere', '#D99C88', [-2.7, 0.59, -1.7], [1.4, 0.2, 1]);
    }

    private house(x: number, z: number, wall: string, roof: string, dog: boolean) {
        const n = new Node(dog ? '布丁小屋' : '奶糖小屋'); this.world.addChild(n); n.setPosition(x, 0, z);
        this.shape(n, 'box', wall, [0, 0.95, 0], [2.7, 1.9, 2.4]);
        this.shape(n, 'cone', roof, [0, 2.18, 0], [4, 1.6, 3.7], [0, 45, 0]);
        this.shape(n, 'box', '#786A58', [0, 0.65, 1.215], [0.9, 1.3, 0.04]);
        this.shape(n, 'sphere', '#786A58', [0, 1.25, 1.22], [0.9, 0.7, 0.05]);
        this.shape(n, 'box', '#F7E8C9', [-0.85, 1.25, 1.23], [0.45, 0.45, 0.06]);
        this.shape(n, 'box', '#BAD4CF', [-0.85, 1.25, 1.27], [0.3, 0.3, 0.04]);
        this.shape(n, 'cylinder', '#E5BD8F', [0.7, 0.13, 2], [0.6, 0.25, 0.6]);
        this.shape(n, 'cylinder', '#8EBAC1', [0.7, 0.27, 2], [0.45, 0.03, 0.45]);
    }

    private petRigKey(breed: { kind: Kind; skin: string }): RigKey {
        if (breed.kind === 'cat') return 'cat';
        return (breed.skin === 'dog_keji' || breed.skin === 'dog_chaiquan' || breed.skin === 'dog_hashiqi' || breed.skin === 'dog_samoye') ? 'dog_upright' : 'dog';
    }

    private loadPetRig(rigKey: RigKey): Promise<PetRigAsset | null> {
        let loading = this.petRigs.get(rigKey);
        if (!loading) {
            loading = new Promise<PetRigAsset | null>(resolve => {
                const fail = () => {
                    if (isValid(this, true)) this.toast((rigKey === 'cat' ? '猫咪' : '狗狗') + '模型暂未加载，已保留可互动的庭院伙伴');
                    resolve(null);
                };
                resources.load('pets/' + rigKey + '-rig', JsonAsset, (error, asset) => {
                    if (!isValid(this, true)) { resolve(null); return; }
                    if (error || !asset?.json) { fail(); return; }
                    const raw = asset.json as { pivots?: Record<string, [number, number, number]>; parts?: Record<RigPartName, primitives.IGeometry> };
                    const partNames: RigPartName[] = ['body', 'head', 'face', 'earL', 'earR', 'legFL', 'legFR', 'legBL', 'legBR', 'tail'];
                    if (!raw.pivots || !raw.parts || !partNames.every(name => raw.parts![name] && Array.isArray(raw.parts![name].positions) && raw.parts![name].positions.length)) {
                        fail(); return;
                    }
                    try {
                        const meshes = {} as Record<RigPartName, ReturnType<typeof utils.createMesh>>;
                        for (const name of partNames) {
                            const mesh = utils.createMesh(raw.parts[name]);
                            this.meshes.set('rig:' + rigKey + ':' + name, mesh);
                            meshes[name] = mesh;
                        }
                        resolve({ kind: rigKey === 'cat' ? 'cat' : 'dog', pivots: raw.pivots, meshes });
                    } catch { fail(); }
                });
            });
            this.petRigs.set(rigKey, loading);
        }
        return loading;
    }

    private loadPetSkin(skinKey: string): Promise<Texture2D | null> {
        let loading = this.petSkins.get(skinKey);
        if (!loading) {
            loading = new Promise<Texture2D | null>(resolve => {
                resources.load('pets/skins/' + skinKey + '/texture', Texture2D, (error, texture) => {
                    if (!isValid(this, true)) { resolve(null); return; }
                    resolve(error || !texture ? null : texture);
                });
            });
            this.petSkins.set(skinKey, loading);
        }
        return loading;
    }

    private loadShadowTexture(): Promise<Texture2D | null> {
        if (!this.shadowTexture) {
            this.shadowTexture = new Promise<Texture2D | null>(resolve => {
                resources.load('pets/shadow/texture', Texture2D, (error, texture) => {
                    if (!isValid(this, true)) { resolve(null); return; }
                    resolve(error || !texture ? null : texture);
                });
            });
        }
        return this.shadowTexture;
    }

    private attachPetShadow(actor: Actor, texture: Texture2D | null): Node | null {
        if (!texture || !isValid(actor.node, true)) return null;
        let mesh = this.meshes.get('pet:shadow');
        if (!mesh) {
            mesh = utils.createMesh(primitives.plane({ width: 1.9, length: 2.15, widthSegments: 1, lengthSegments: 1 }));
            this.meshes.set('pet:shadow', mesh);
        }
        let mat = this.materials.get('pet:shadow');
        if (!mat) {
            mat = new Material();
            mat.initialize({ effectName: 'builtin-unlit', technique: 1, defines: { USE_TEXTURE: true } });
            mat.setProperty('mainTexture', texture);
            mat.setProperty('mainColor', this.color(C.white));
            this.materials.set('pet:shadow', mat);
        }
        const shadow = new Node('脚底阴影');
        shadow.layer = Layers.Enum.DEFAULT;
        actor.node.addChild(shadow);
        shadow.setSiblingIndex(0);
        shadow.setPosition(0, 0.02, -0.02);
        const renderer = shadow.addComponent(MeshRenderer);
        renderer.mesh = mesh;
        renderer.setSharedMaterial(mat, 0);
        renderer.shadowCastingMode = 0;
        renderer.receiveShadow = 0;
        return shadow;
    }

    private getPetSkinMaterial(skinKey: string, coat: CoatId, texture: Texture2D): Material {
        const key = 'pet:' + skinKey + ':' + coat;
        let material = this.materials.get(key);
        if (!material) {
            material = new Material();
            this.materials.set(key, material);
            // 共享基础猫/狗3D模型：顶点烘焙柔和体积光，所有皮肤均保持自然本色不做怪异色偏。
            material.initialize({ effectName: 'builtin-unlit', defines: { USE_TEXTURE: true, USE_VERTEX_COLOR: true } });
            material.setProperty('mainTexture', texture);
            material.setProperty('colorScale', new Vec3(1.06, 1.05, 1.03));
            material.setProperty('mainColor', this.color('#FFFFFF'));
        }
        return material;
    }

    private async getCompositePetMaterial(skinKey: string, coat: CoatId, baseTexture: Texture2D): Promise<Material> {
        const coatDef = PET_COATS.find(c => c.id === coat);
        if (!coatDef || !coatDef.overlay) return this.getPetSkinMaterial(skinKey, 'original', baseTexture);
        const key = 'pet:' + skinKey + ':' + coat;
        const cached = this.materials.get(key);
        if (cached) return cached;
        const overlayTex = await this.loadPetSkin(coatDef.overlay);
        if (!overlayTex || !isValid(this, true)) return this.getPetSkinMaterial(skinKey, 'original', baseTexture);
        const cachedAfter = this.materials.get(key);
        if (cachedAfter) return cachedAfter;
        const baseData = (baseTexture.image as unknown as { data?: CanvasImageSource } | null)?.data;
        const overlayData = (overlayTex.image as unknown as { data?: CanvasImageSource } | null)?.data;
        if (!baseData || !overlayData || typeof document === 'undefined') {
            return this.getPetSkinMaterial(skinKey, 'original', baseTexture);
        }
        const w = Math.max(256, baseTexture.width || 1024);
        const h = Math.max(256, baseTexture.height || 1024);
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return this.getPetSkinMaterial(skinKey, 'original', baseTexture);
        // 完整保留原品种面部、耳朵、脚掌与尾巴毛色，将透明服装皮肤精准合成至躯干与上袖 UV。
        ctx.drawImage(baseData, 0, 0, w, h);
        ctx.drawImage(overlayData, 0, 0, w, h);
        const imgAsset = new ImageAsset(canvas);
        const compTex = new Texture2D();
        compTex.image = imgAsset;
        this.compositeTextures.set(key, compTex);
        return this.getPetSkinMaterial(skinKey, coat, compTex);
    }

    private buildOutfitNode(outfit: OutfitId, rig: ActorRig): Node | null {
        // 全包式大帽与大花环（草帽、巫师帽、春日花环、厨师帽、贝雷帽、探险帽、樱花仙子环）宽幅包住头顶并收纳双耳，零穿模；换回其他装扮自动恢复双耳。
        const coversEars = outfit === 'straw_hat' || outfit === 'wizard_hat' || outfit === 'flower_wreath'
            || outfit === 'chef_hat' || outfit === 'cherry_beret' || outfit === 'explorer_hat' || outfit === 'sakura_aura';
        if (isValid(rig.earL, true)) rig.earL.active = !coversEars;
        if (isValid(rig.earR, true)) rig.earR.active = !coversEars;
        if (outfit === 'none') return null;
        const headMounted = outfit === 'pink_bow' || outfit === 'straw_hat' || outfit === 'gold_crown'
            || outfit === 'flower_wreath' || outfit === 'star_glasses' || outfit === 'wizard_hat' || outfit === 'angel_halo'
            || outfit === 'chef_hat' || outfit === 'cherry_beret' || outfit === 'explorer_hat'
            || outfit === 'sakura_aura' || outfit === 'rainbow_cloud';
        const parent = headMounted ? rig.head : rig.modelNode;
        if (!isValid(parent, true)) return null;
        const root = new Node('宠物装扮-' + outfit);
        root.layer = Layers.Enum.DEFAULT;
        parent.addChild(root);
        // 辅助：为限定装扮挂接可实时公转/闪烁的 3D 限定特效环
        const addVfxRing = (y: number, radius: number, colors: string[], count: number, starMode = true) => {
            const vfx = new Node('限定特效环');
            vfx.layer = Layers.Enum.DEFAULT;
            root.addChild(vfx);
            vfx.setPosition(0, y, 0);
            for (let i = 0; i < count; i++) {
                const rad = (i / count) * Math.PI * 2;
                const px = Math.cos(rad) * radius;
                const pz = Math.sin(rad) * radius;
                const py = Math.sin(rad * 2) * 0.14;
                const col = colors[i % colors.length];
                const spark = new Node('特效粒子-' + i);
                spark.layer = Layers.Enum.DEFAULT;
                vfx.addChild(spark);
                spark.setPosition(px, py, pz);
                if (starMode) {
                    this.shape(spark, 'box', col, [0, 0, 0], [0.14, 0.04, 0.04]);
                    this.shape(spark, 'box', col, [0, 0, 0], [0.04, 0.14, 0.04]);
                    this.shape(spark, 'box', col, [0, 0, 0], [0.04, 0.04, 0.14]);
                } else {
                    this.shape(spark, 'sphere', col, [0, 0, 0], [0.11, 0.11, 0.06], [18, i * 45, 24]);
                }
            }
            return vfx;
        };
        // 严格对照 2D 手绘图标配色与造型还原 3D 挂件。
        if (outfit === 'bell_collar') {
            this.shape(root, 'torus', '#E24B3E', [0, 0.72, 0.34], [1.04, 0.44, 1.02], [24, 0, 0]);
            this.shape(root, 'sphere', '#C82D26', [0, 0.62, 0.90], [0.13, 0.10, 0.10]);
            this.shape(root, 'sphere', '#F8C944', [0, 0.50, 0.94], [0.24, 0.24, 0.24]);
            this.shape(root, 'torus', '#FFE278', [0, 0.50, 0.94], [0.24, 0.08, 0.24]);
            this.shape(root, 'sphere', '#6E4214', [0, 0.46, 1.05], [0.06, 0.06, 0.04]);
            this.shape(root, 'box', '#6E4214', [0, 0.46, 1.04], [0.14, 0.025, 0.03]);
        } else if (outfit === 'blue_scarf') {
            this.shape(root, 'torus', '#4E9AE6', [0, 0.72, 0.34], [1.06, 0.52, 1.04], [24, 0, 0]);
            this.shape(root, 'torus', '#88C4FA', [0, 0.69, 0.35], [1.05, 0.22, 1.03], [24, 0, 0]);
            this.shape(root, 'cone', '#5EA9F4', [0, 0.46, 0.92], [0.50, 0.42, 0.12], [164, 0, 0]);
            // 还原图标中的奶白小猫爪印花
            this.shape(root, 'sphere', '#FFF8E2', [0, 0.48, 0.98], [0.10, 0.09, 0.04]);
            for (const [px, py] of [[-0.08, 0.56], [-0.03, 0.59], [0.03, 0.59], [0.08, 0.56]] as const) {
                this.shape(root, 'sphere', '#FFF8E2', [px, py, 0.98], [0.042, 0.048, 0.03]);
            }
        } else if (outfit === 'pink_bow') {
            const bow = new Node('耳畔蝴蝶结');
            bow.layer = Layers.Enum.DEFAULT;
            root.addChild(bow);
            bow.setPosition(-0.22, 0.63, 0.32);
            bow.setRotationFromEuler(8, -18, 22);
            this.shape(bow, 'sphere', '#F47EA2', [-0.14, 0, 0], [0.25, 0.17, 0.11], [0, 0, 14]);
            this.shape(bow, 'sphere', '#F47EA2', [0.14, 0, 0], [0.25, 0.17, 0.11], [0, 0, -14]);
            this.shape(bow, 'sphere', '#FFD1DF', [0, 0, 0.04], [0.12, 0.12, 0.12]);
            this.shape(bow, 'box', '#E5638B', [-0.07, -0.10, 0.02], [0.06, 0.14, 0.04], [0, 0, 18]);
            this.shape(bow, 'box', '#E5638B', [0.07, -0.10, 0.02], [0.06, 0.14, 0.04], [0, 0, -18]);
        } else if (outfit === 'straw_hat') {
            // 宽檐大草帽：比头更宽、圆润帽冠盖住头顶与双耳，搭配红丝带与右侧双红果饰扣（还原 straw_hat.png）
            const hat = new Node('田园小草帽');
            hat.layer = Layers.Enum.DEFAULT;
            root.addChild(hat);
            hat.setPosition(0, 0.44, 0.02);
            hat.setRotationFromEuler(-8, 0, 0);
            this.shape(hat, 'cylinder', '#F4D178', [0, 0, 0], [1.62, 0.07, 1.56]);
            this.shape(hat, 'cylinder', '#E8BD5A', [0, 0.16, 0], [1.14, 0.30, 1.10]);
            this.shape(hat, 'sphere', '#F0C96A', [0, 0.28, 0], [1.12, 0.42, 1.08]);
            this.shape(hat, 'cylinder', '#E24F42', [0, 0.08, 0], [1.17, 0.11, 1.13]);
            // 右前侧双小红球饰扣
            this.shape(hat, 'sphere', '#EE5C4E', [0.38, 0.11, 0.46], [0.15, 0.15, 0.12]);
            this.shape(hat, 'sphere', '#EE5C4E', [0.49, 0.08, 0.39], [0.12, 0.12, 0.10]);
        } else if (outfit === 'gold_crown') {
            // 还原 gold_crown.png：金冠+尖顶金珠+居中红宝石+底带双蓝宝石
            const crown = new Node('迷你小皇冠');
            crown.layer = Layers.Enum.DEFAULT;
            root.addChild(crown);
            crown.setPosition(0.02, 0.69, 0.06);
            crown.setRotationFromEuler(-4, 0, -6);
            this.shape(crown, 'cylinder', '#F6C946', [0, 0, 0], [0.48, 0.18, 0.48]);
            this.shape(crown, 'cylinder', '#FFE27A', [0, -0.06, 0], [0.50, 0.08, 0.50]);
            for (const ang of [0, 72, 144, 216, 288]) {
                const rad = ang * Math.PI / 180;
                const sx = Math.sin(rad) * 0.20, sz = Math.cos(rad) * 0.20;
                this.shape(crown, 'cone', '#F6C946', [sx, 0.15, sz], [0.12, 0.20, 0.12]);
                this.shape(crown, 'sphere', '#FFE885', [sx, 0.26, sz], [0.075, 0.075, 0.075]);
            }
            this.shape(crown, 'sphere', '#EB4F66', [0, 0.03, 0.24], [0.10, 0.10, 0.07]);
            this.shape(crown, 'sphere', '#4EA8F0', [-0.13, -0.06, 0.22], [0.065, 0.065, 0.05]);
            this.shape(crown, 'sphere', '#4EA8F0', [0.13, -0.06, 0.22], [0.065, 0.065, 0.05]);
        } else if (outfit === 'flower_wreath') {
            // 还原 flower_wreath.png：宽幅花环如大帽般贴合包住头顶（收纳双耳），10 朵粉/黄/蓝多瓣鲜花全部绽放在藤环外圈，绝不挤在中间
            const wreath = new Node('春日花环');
            wreath.layer = Layers.Enum.DEFAULT;
            root.addChild(wreath);
            wreath.setPosition(0, 0.46, 0.04);
            wreath.setRotationFromEuler(14, 0, 0);
            // 内圈嫩绿藤环贴合头围
            this.shape(wreath, 'torus', '#74B860', [0, 0, 0], [1.14, 0.18, 1.08]);
            const cols = ['#F89DB8', '#FFE066', '#8CC8F5', '#FFA8C4', '#8CC8F5', '#FFE066', '#F89DB8', '#A6D8FA', '#FFE066', '#F89DB8'];
            for (let i = 0; i < 10; i++) {
                const deg = i * 36;
                const rad = deg * Math.PI / 180;
                // 花朵严格落在藤环外缘（rx=0.64, rz=0.60 > 藤环半径 0.56），朝外绽放
                const fx = Math.sin(rad) * 0.64, fz = Math.cos(rad) * 0.60;
                const fl = new Node('花朵-' + i); fl.layer = Layers.Enum.DEFAULT; wreath.addChild(fl);
                fl.setPosition(fx, 0.02, fz);
                fl.setRotationFromEuler(-12, deg, 0);
                // 5 瓣饱满外圈花朵 + 嫩黄花芯 + 外侧绿叶
                this.shape(fl, 'sphere', '#FFD94A', [0, 0, 0.04], [0.075, 0.075, 0.045]);
                for (let p = 0; p < 5; p++) {
                    const pr = (p * 72) * Math.PI / 180;
                    this.shape(fl, 'sphere', cols[i], [Math.cos(pr) * 0.082, Math.sin(pr) * 0.082, 0.015], [0.098, 0.098, 0.05]);
                }
                this.shape(fl, 'sphere', '#8ED174', [-0.13, -0.04, -0.01], [0.11, 0.055, 0.04], [0, 0, -28]);
                this.shape(fl, 'sphere', '#8ED174', [0.13, -0.04, -0.01], [0.11, 0.055, 0.04], [0, 0, 28]);
            }
        } else if (outfit === 'star_glasses') {
            // 还原 star_glasses.png：真正五角星造型金色墨镜（每只镜片由 5 枚星芒组成）+ 金色鼻梁与镜腿
            for (const cx of [-0.24, 0.24]) {
                const star = new Node('星形镜片');
                star.layer = Layers.Enum.DEFAULT;
                root.addChild(star);
                star.setPosition(cx, 0.03, 0.80);
                this.shape(star, 'sphere', '#E89E34', [0, 0, 0], [0.15, 0.15, 0.05]);
                for (let k = 0; k < 5; k++) {
                    const deg = k * 72;
                    const rad = deg * Math.PI / 180;
                    this.shape(star, 'cone', '#E49428', [Math.sin(rad) * 0.09, Math.cos(rad) * 0.09, 0], [0.09, 0.15, 0.05], [0, 0, -deg]);
                    this.shape(star, 'cone', '#FCD36C', [Math.sin(rad) * 0.065, Math.cos(rad) * 0.065, 0.015], [0.06, 0.10, 0.035], [0, 0, -deg]);
                }
            }
            this.shape(root, 'box', '#C47B22', [0, 0.05, 0.80], [0.16, 0.035, 0.035]);
            this.shape(root, 'box', '#C47B22', [-0.41, 0.05, 0.62], [0.035, 0.035, 0.36], [0, -14, 0]);
            this.shape(root, 'box', '#C47B22', [0.41, 0.05, 0.62], [0.035, 0.035, 0.36], [0, 14, 0]);
        } else if (outfit === 'wizard_hat') {
            // 还原 wizard_hat.png：宽檐深靛蓝巫师帽覆盖头顶双耳 + 亮金帽带 + 顶部柔和圆弯后向右下垂落的帽尖 + 多枚扁平金星徽饰
            const wiz = new Node('魔法巫师帽');
            wiz.layer = Layers.Enum.DEFAULT;
            root.addChild(wiz);
            wiz.setPosition(0, 0.44, 0.02);
            wiz.setRotationFromEuler(-6, 0, 0);
            // 宽大柔和帽檐
            this.shape(wiz, 'cylinder', '#44589A', [0, 0, 0], [1.66, 0.075, 1.58]);
            // 金色宽丝带
            this.shape(wiz, 'cylinder', '#F6C648', [0, 0.085, 0], [1.12, 0.12, 1.08]);
            // 饱满圆锥帽身（微微朝左起势，再优雅弯向右侧下垂）
            this.shape(wiz, 'cone', '#435799', [-0.02, 0.42, 0], [1.10, 0.68, 1.06], [0, 0, 6]);
            // 顶部圆润折弯衔接球
            this.shape(wiz, 'sphere', '#415596', [0.04, 0.64, 0], [0.44, 0.36, 0.42]);
            // 向右下方自然垂落的尖帽尾（rotZ = -128° 朝右下垂）
            this.shape(wiz, 'cone', '#3B4E8D', [0.28, 0.56, 0], [0.34, 0.50, 0.32], [0, 0, -128]);
            // 贴合帽身与帽檐的金色星星徽饰（交叉双菱形星芒）
            const addStarPatch = (px: number, py: number, pz: number, sc: number, rx = 0, ry = 0) => {
                const st = new Node('帽星'); st.layer = Layers.Enum.DEFAULT; wiz.addChild(st);
                st.setPosition(px, py, pz); st.setRotationFromEuler(rx, ry, 0);
                this.shape(st, 'box', '#FFE066', [0, 0, 0], [sc, sc * 0.34, 0.03]);
                this.shape(st, 'box', '#FFE066', [0, 0, 0], [sc * 0.34, sc, 0.03]);
                this.shape(st, 'box', '#FFE066', [0, 0, 0], [sc * 0.72, sc * 0.72, 0.025], [0, 0, 45]);
            };
            addStarPatch(-0.24, 0.28, 0.38, 0.13, -18, -28);
            addStarPatch(0.14, 0.42, 0.30, 0.12, -20, 18);
            addStarPatch(-0.04, 0.54, 0.22, 0.11, -18, 0);
            addStarPatch(0.32, 0.25, 0.28, 0.11, -18, 42);
            addStarPatch(-0.56, 0.05, 0.38, 0.12, 85, 0);
            addStarPatch(0.54, 0.05, 0.36, 0.12, 85, 0);
            addStarPatch(0.02, 0.05, 0.64, 0.11, 85, 0);
        } else if (outfit === 'angel_halo') {
            // 还原 angel_halo.png：上方发光金色光环 + 左右两侧向上展翘的洁白羽翼（修正 Z 旋转符号：+side*角度 为向上展翼）
            this.shape(root, 'torus', '#FFD84D', [0, 1.06, 0.02], [0.80, 0.22, 0.74], [6, 0, 0]);
            this.shape(root, 'torus', '#FFF5B8', [0, 1.06, 0.02], [0.86, 0.13, 0.80], [6, 0, 0]);
            for (const side of [-1, 1]) {
                const wing = new Node('天使小翼');
                wing.layer = Layers.Enum.DEFAULT;
                root.addChild(wing);
                wing.setPosition(side * 0.46, 0.82, 0.0);
                // 内侧圆润羽根卷
                this.shape(wing, 'sphere', '#FFFDF5', [0, 0, 0], [0.18, 0.16, 0.09]);
                // 上扬长主羽（+side * 44° 朝外上方舒展）
                this.shape(wing, 'sphere', '#FFFFFF', [side * 0.16, 0.14, -0.01], [0.34, 0.13, 0.08], [0, 0, side * 44]);
                // 中层羽
                this.shape(wing, 'sphere', '#FFF8E8', [side * 0.18, 0.04, -0.015], [0.28, 0.11, 0.075], [0, 0, side * 22]);
                // 下层短绒羽
                this.shape(wing, 'sphere', '#FFFDF5', [side * 0.12, -0.04, -0.01], [0.22, 0.10, 0.075], [0, 0, side * 4]);
            }
            addVfxRing(1.06, 0.66, ['#FFF4A3', '#FFE066', '#FFFFFF'], 6, true);
        } else if (outfit === 'butterfly_wings') {
            // 还原 butterfly_wings.png：粉边+天蓝渐层上扬大蝶翼 + 下垂燕尾下翼 + 实时扇动 + 环绕星光特效
            this.shape(root, 'sphere', '#FFE89A', [0, 0.94, -0.32], [0.12, 0.22, 0.09]);
            for (const side of [-1, 1]) {
                const piv = new Node(side < 0 ? '左精灵翼' : '右精灵翼');
                piv.layer = Layers.Enum.DEFAULT;
                root.addChild(piv);
                piv.setPosition(0, 0.94, -0.32);
                // 上翅：高高向上外展（+side * 34°），正反双面均有粉边+浅天蓝内纹
                this.shape(piv, 'sphere', '#F7A8D4', [side * 0.82, 0.30, -0.02], [0.74, 0.48, 0.06], [8, -side * 16, side * 34]);
                this.shape(piv, 'sphere', '#BCEBFF', [side * 0.72, 0.24, 0.02], [0.48, 0.30, 0.055], [8, -side * 16, side * 34]);
                this.shape(piv, 'sphere', '#BCEBFF', [side * 0.72, 0.24, -0.06], [0.48, 0.30, 0.055], [8, -side * 16, side * 34]);
                // 下翅：向外下方展开（-side * 22°）+ 标志性粉色燕尾尖
                this.shape(piv, 'sphere', '#F7A8D4', [side * 0.62, -0.16, -0.05], [0.48, 0.36, 0.06], [8, -side * 14, -side * 22]);
                this.shape(piv, 'sphere', '#BCEBFF', [side * 0.56, -0.14, -0.01], [0.30, 0.22, 0.055], [8, -side * 14, -side * 22]);
                this.shape(piv, 'sphere', '#BCEBFF', [side * 0.56, -0.14, -0.09], [0.30, 0.22, 0.055], [8, -side * 14, -side * 22]);
                this.shape(piv, 'cone', '#F5A0CE', [side * 0.62, -0.44, -0.07], [0.10, 0.28, 0.055], [180, 0, -side * 16]);
            }
            addVfxRing(1.08, 1.05, ['#FFE066', '#FFA8D6', '#A8E6FF'], 6, true);
        } else if (outfit === 'royal_cape') {
            // 还原 royal_cape.png：蓬松薰衣草紫翻领 + 金色弯月胸扣 + 一体化圆润垂坠紫披风（完整顺滑包覆肩背与双侧，零碎块断层）+ 金色下摆边与星饰
            this.shape(root, 'torus', '#B492EC', [0, 0.76, 0.34], [1.04, 0.44, 1.00], [24, 0, 0]);
            // 金色弯月胸扣（月牙朝左抱合）
            this.shape(root, 'sphere', '#F8CB48', [0, 0.65, 0.86], [0.18, 0.18, 0.07]);
            this.shape(root, 'sphere', '#9A76D8', [0.055, 0.67, 0.89], [0.13, 0.13, 0.065]);
            // 一体平滑曲面紫色披风罩：严密覆盖整个背部与双侧肩腹，自然衔接颈部翻领
            const cape = new Node('星月披风主体');
            cape.layer = Layers.Enum.DEFAULT;
            root.addChild(cape);
            cape.setPosition(0, 0.66, -0.14);
            cape.setRotationFromEuler(10, 0, 0);
            this.shape(cape, 'sphere', '#9872D8', [0, 0.02, 0], [1.22, 0.78, 1.38]);
            // 下摆流畅金色镶边环（紧贴紫色披风下缘，绝不外凸成呼啦圈）
            this.shape(cape, 'torus', '#F6C948', [0, -0.05, -0.02], [1.12, 0.12, 1.24], [4, 0, 0]);
            // 披风背脊与双侧金色小星星徽饰
            const addCapeStar = (px: number, py: number, pz: number, sc: number) => {
                const st = new Node('披风金星'); st.layer = Layers.Enum.DEFAULT; cape.addChild(st);
                st.setPosition(px, py, pz);
                this.shape(st, 'sphere', '#FFE168', [0, 0, 0], [sc, sc, sc * 0.55]);
            };
            addCapeStar(-0.56, 0.06, 0.24, 0.11);
            addCapeStar(0.56, 0.06, 0.24, 0.11);
            addCapeStar(-0.54, 0.12, -0.22, 0.11);
            addCapeStar(0.54, 0.12, -0.22, 0.11);
            addCapeStar(0, 0.38, -0.12, 0.12);
            addCapeStar(-0.28, 0.28, -0.44, 0.10);
            addCapeStar(0.28, 0.28, -0.44, 0.10);
            addVfxRing(0.88, 1.02, ['#FFE168', '#D1B3FF', '#FFF5B8'], 6, true);
        } else if (outfit === 'chef_hat') {
            // 甜点厨师帽：白色宽帽箍 + 蓬松五瓣云朵厨师帽冠 + 红色小领结装饰
            const chef = new Node('甜点厨师帽');
            chef.layer = Layers.Enum.DEFAULT;
            root.addChild(chef);
            chef.setPosition(0, 0.44, 0.02);
            chef.setRotationFromEuler(-6, 0, 0);
            this.shape(chef, 'cylinder', '#F4F1EA', [0, 0.06, 0], [1.22, 0.24, 1.18]);
            this.shape(chef, 'cylinder', '#E44D48', [0, -0.03, 0], [1.24, 0.08, 1.20]);
            // 蓬松云朵帽顶
            this.shape(chef, 'sphere', '#FFFFFF', [0, 0.42, 0], [0.88, 0.62, 0.86]);
            for (let i = 0; i < 6; i++) {
                const rad = (i * 60) * Math.PI / 180;
                this.shape(chef, 'sphere', '#FFFDF8', [Math.cos(rad) * 0.42, 0.34, Math.sin(rad) * 0.40], [0.56, 0.48, 0.54]);
            }
            // 正前红蝴蝶结
            this.shape(chef, 'sphere', '#E44D48', [-0.11, -0.02, 0.61], [0.16, 0.11, 0.08], [0, 0, 14]);
            this.shape(chef, 'sphere', '#E44D48', [0.11, -0.02, 0.61], [0.16, 0.11, 0.08], [0, 0, -14]);
            this.shape(chef, 'sphere', '#FF8E88', [0, -0.02, 0.63], [0.09, 0.09, 0.08]);
        } else if (outfit === 'cherry_beret') {
            // 樱桃贝雷帽：复古酒红微斜羊毛贝雷帽 + 小帽蒂 + 侧边双樱桃绿叶饰扣
            const beret = new Node('樱桃贝雷帽');
            beret.layer = Layers.Enum.DEFAULT;
            root.addChild(beret);
            beret.setPosition(-0.04, 0.46, 0.02);
            beret.setRotationFromEuler(-6, 0, 10);
            this.shape(beret, 'cylinder', '#A93246', [0, 0, 0], [1.22, 0.12, 1.18]);
            this.shape(beret, 'sphere', '#C93B52', [0, 0.18, 0], [1.46, 0.44, 1.38]);
            this.shape(beret, 'cylinder', '#8F2638', [0, 0.42, 0], [0.08, 0.14, 0.08], [0, 0, -12]);
            // 右前侧双红樱桃与嫩绿叶
            this.shape(beret, 'sphere', '#E62E43', [0.46, 0.06, 0.48], [0.18, 0.18, 0.16]);
            this.shape(beret, 'sphere', '#FF6B7B', [0.42, 0.10, 0.54], [0.05, 0.05, 0.04]);
            this.shape(beret, 'sphere', '#D9243A', [0.60, 0.02, 0.40], [0.17, 0.17, 0.15]);
            this.shape(beret, 'sphere', '#58B454', [0.54, 0.20, 0.44], [0.18, 0.08, 0.05], [0, 0, 28]);
            this.shape(beret, 'sphere', '#6EC666', [0.44, 0.22, 0.46], [0.16, 0.07, 0.05], [0, 0, -24]);
        } else if (outfit === 'explorer_hat') {
            // 探险家圆帽：卡其宽檐探险帽 + 棕皮带 + 金扣 + 绿色小羽毛
            const exp = new Node('探险家圆帽');
            exp.layer = Layers.Enum.DEFAULT;
            root.addChild(exp);
            exp.setPosition(0, 0.44, 0.02);
            exp.setRotationFromEuler(-7, 0, 0);
            this.shape(exp, 'cylinder', '#D8B476', [0, 0, 0], [1.62, 0.07, 1.54]);
            this.shape(exp, 'sphere', '#CFA764', [0, 0.22, 0], [1.14, 0.56, 1.10]);
            this.shape(exp, 'cylinder', '#7A4E2A', [0, 0.08, 0], [1.17, 0.12, 1.13]);
            // 金色皮带扣
            this.shape(exp, 'box', '#F4C446', [0, 0.08, 0.58], [0.18, 0.14, 0.06]);
            this.shape(exp, 'box', '#7A4E2A', [0, 0.08, 0.60], [0.10, 0.08, 0.05]);
            // 左侧绿叶羽毛
            this.shape(exp, 'sphere', '#62B65A', [-0.52, 0.26, 0.18], [0.12, 0.34, 0.06], [0, 0, 28]);
            this.shape(exp, 'sphere', '#9BE082', [-0.55, 0.34, 0.19], [0.09, 0.20, 0.05], [0, 0, 32]);
        } else if (outfit === 'sakura_aura') {
            // 限定·樱花仙子环：粉金樱花浮空花冠 + 8朵立体樱花 + 动态旋转花瓣星光特效环
            const crown = new Node('樱花仙子环');
            crown.layer = Layers.Enum.DEFAULT;
            root.addChild(crown);
            crown.setPosition(0, 0.52, 0.02);
            crown.setRotationFromEuler(10, 0, 0);
            this.shape(crown, 'torus', '#FFD480', [0, 0, 0], [1.22, 0.12, 1.16]);
            for (let i = 0; i < 8; i++) {
                const deg = i * 45;
                const rad = deg * Math.PI / 180;
                const fl = new Node('樱花-' + i);
                fl.layer = Layers.Enum.DEFAULT;
                crown.addChild(fl);
                fl.setPosition(Math.sin(rad) * 0.65, 0.04, Math.cos(rad) * 0.62);
                fl.setRotationFromEuler(-10, deg, 0);
                this.shape(fl, 'sphere', '#FFE27A', [0, 0, 0.04], [0.07, 0.07, 0.04]);
                for (let p = 0; p < 5; p++) {
                    const pr = (p * 72) * Math.PI / 180;
                    this.shape(fl, 'sphere', p % 2 === 0 ? '#FFB5CE' : '#FFD6E6', [Math.cos(pr) * 0.085, Math.sin(pr) * 0.085, 0.015], [0.10, 0.10, 0.045]);
                }
            }
            // 头顶浮空樱花光环 + 旋转飘落樱花瓣特效环
            this.shape(root, 'torus', '#FFB8D2', [0, 1.04, 0], [0.84, 0.14, 0.78], [6, 0, 0]);
            addVfxRing(0.86, 0.92, ['#FFB0CC', '#FFD8E8', '#FFE47A', '#FFFFFF'], 8, false);
        } else if (outfit === 'star_wings') {
            // 限定·星辰精灵翼：星空靛蓝+亮金流光双翼（带实时扇动枢轴）+ 环绕金色星辰特效环
            this.shape(root, 'sphere', '#FFE066', [0, 0.96, -0.32], [0.16, 0.24, 0.10]);
            for (const side of [-1, 1]) {
                const piv = new Node(side < 0 ? '左精灵翼' : '右精灵翼');
                piv.layer = Layers.Enum.DEFAULT;
                root.addChild(piv);
                piv.setPosition(0, 0.96, -0.32);
                // 星空上主翼（+side * 38° 上扬）
                this.shape(piv, 'sphere', '#4D6BE6', [side * 0.86, 0.36, -0.02], [0.84, 0.44, 0.07], [8, -side * 16, side * 38]);
                this.shape(piv, 'sphere', '#9CC4FF', [side * 0.74, 0.30, 0.02], [0.56, 0.26, 0.06], [8, -side * 16, side * 38]);
                this.shape(piv, 'sphere', '#FFE168', [side * 1.12, 0.54, 0.0], [0.22, 0.14, 0.06], [8, -side * 16, side * 44]);
                // 星光下副翼
                this.shape(piv, 'sphere', '#6886F2', [side * 0.64, -0.14, -0.05], [0.56, 0.30, 0.06], [8, -side * 14, -side * 24]);
                this.shape(piv, 'sphere', '#FFE168', [side * 0.78, -0.26, -0.02], [0.18, 0.14, 0.055], [8, -side * 14, -side * 28]);
            }
            addVfxRing(1.06, 1.12, ['#FFE168', '#9CC4FF', '#FFFFFF', '#FFD24D'], 8, true);
        } else if (outfit === 'rainbow_cloud') {
            // 限定·彩虹云朵冠：头顶蓬松白云枕 + 五色彩虹拱门 + 金星顶饰 + 七彩星光公转特效环
            const cloud = new Node('彩虹云朵冠');
            cloud.layer = Layers.Enum.DEFAULT;
            root.addChild(cloud);
            cloud.setPosition(0, 0.76, 0.02);
            // 蓬松白云底座
            this.shape(cloud, 'sphere', '#FFFFFF', [0, 0, 0], [0.68, 0.30, 0.48]);
            this.shape(cloud, 'sphere', '#F5FAFF', [-0.30, -0.02, 0.04], [0.44, 0.26, 0.38]);
            this.shape(cloud, 'sphere', '#F5FAFF', [0.30, -0.02, 0.04], [0.44, 0.26, 0.38]);
            // 五色彩虹拱门（半圆弧点阵拼合）
            const archColors = ['#FF7B89', '#FFB85C', '#FFE46B', '#7CE09B', '#7CC6FF'];
            archColors.forEach((col, band) => {
                const radR = 0.56 - band * 0.065;
                for (let k = 0; k <= 8; k++) {
                    const ang = (k / 8) * Math.PI;
                    this.shape(cloud, 'sphere', col, [Math.cos(ang) * radR, 0.06 + Math.sin(ang) * radR * 0.86, -0.02], [0.095, 0.095, 0.095]);
                }
            });
            // 拱顶金星
            this.shape(cloud, 'box', '#FFE066', [0, 0.62, 0.02], [0.22, 0.07, 0.06]);
            this.shape(cloud, 'box', '#FFE066', [0, 0.62, 0.02], [0.07, 0.22, 0.06]);
            addVfxRing(1.02, 0.88, ['#FF8DA1', '#FFE066', '#7CE09B', '#7CC6FF', '#D2A6FF'], 7, true);
        }
        return root;
    }

    private animateOutfitVfx(outfitNode: Node | null | undefined, t: number) {
        if (!outfitNode || !isValid(outfitNode, true)) return;
        const vfx = outfitNode.getChildByName('限定特效环');
        if (vfx && isValid(vfx, true)) {
            vfx.setRotationFromEuler(Math.sin(t * 1.9) * 8, (t * 68) % 360, Math.cos(t * 1.6) * 6);
            vfx.children.forEach((ch, idx) => {
                const s = 0.88 + Math.sin(t * 4.6 + idx * 1.1) * 0.24;
                ch.setScale(s, s, s);
            });
        }
        const wingL = outfitNode.getChildByName('左精灵翼');
        const wingR = outfitNode.getChildByName('右精灵翼');
        if (wingL && isValid(wingL, true) && wingR && isValid(wingR, true)) {
            const flap = Math.sin(t * 5.2) * 14;
            wingL.setRotationFromEuler(0, flap, 0);
            wingR.setRotationFromEuler(0, -flap, 0);
        }
    }

    private buildCoatVfxNode(coat: CoatId, rig: ActorRig): Node | null {
        const themes: Partial<Record<CoatId, {
            ringOuter: string; ringInner: string; ringAccent?: string;
            particles: string[]; shape: 'star' | 'petal' | 'crystal' | 'orb' | 'mixed';
            count: number; hasHaloCrown?: boolean; haloColor?: string;
        }>> = {
            prince_suit: {
                ringOuter: '#FFE278', ringInner: '#94CEFF',
                particles: ['#FFF6B0', '#FFE066', '#94CEFF', '#FFFFFF', '#FFD24D'],
                shape: 'star', count: 12,
            },
            fairy_dress: {
                ringOuter: '#FFB8DA', ringInner: '#E2C2FF',
                particles: ['#FFB8D9', '#E0B8FF', '#FFF2A6', '#FFFFFF', '#A8E8FF'],
                shape: 'mixed', count: 12,
            },
            starlight_mage: {
                ringOuter: '#FFD85E', ringInner: '#8E7BFF', ringAccent: '#5D47C8',
                particles: ['#FFE47A', '#B59CFF', '#7CE8FF', '#FFFFFF', '#FFD04D'],
                shape: 'star', count: 14, hasHaloCrown: true, haloColor: '#FFE066',
            },
            frost_crystal: {
                ringOuter: '#9CEBFF', ringInner: '#FFFFFF', ringAccent: '#6BC4FF',
                particles: ['#D8F8FF', '#8EE6FF', '#FFFFFF', '#B2D8FF', '#6CC6FF'],
                shape: 'crystal', count: 14, hasHaloCrown: true, haloColor: '#B8F2FF',
            },
            phoenix_hanfu: {
                ringOuter: '#FFCA4B', ringInner: '#FF6B57', ringAccent: '#FFE885',
                particles: ['#FFE46B', '#FF845C', '#FFF5C2', '#FF5B4D', '#FFD24D'],
                shape: 'orb', count: 14, hasHaloCrown: true, haloColor: '#FFD65A',
            },
            sakura_kimono: {
                ringOuter: '#FFABC8', ringInner: '#FFE49E', ringAccent: '#FFD6E6',
                particles: ['#FF9EC0', '#FFD2E2', '#FFF4B8', '#FFFFFF', '#FFB8D2'],
                shape: 'petal', count: 15, hasHaloCrown: true, haloColor: '#FFC4DA',
            },
        };
        const cfg = themes[coat];
        if (!cfg || !isValid(rig.modelNode, true)) return null;
        const root = new Node('服装限定特效-' + coat);
        root.layer = Layers.Enum.DEFAULT;
        rig.modelNode.addChild(root);
        // 限定特效使用自发光 unlit 材质，杜绝背光发暗，呈现晶莹通透的发光特效质感
        const vfxShape = (parent: Node, kind: 'box' | 'sphere' | 'cylinder' | 'cone' | 'torus', hex: string, pos: [number, number, number], scale: [number, number, number], rot: [number, number, number] = [0, 0, 0]) => {
            const node = this.shape(parent, kind, hex, pos, scale, rot);
            const mr = node.getComponent(MeshRenderer);
            if (mr) {
                const key = 'unlit:' + hex;
                let mat = this.materials.get(key);
                if (!mat) {
                    mat = new Material();
                    mat.initialize({ effectName: 'builtin-unlit' });
                    mat.setProperty('mainColor', this.color(hex));
                    this.materials.set(key, mat);
                }
                mr.material = mat;
            }
            return node;
        };

        // 1) 脚底多层魔法流光阵（紧贴地面 y=0.04，带外环星点符文，不遮挡四肢）
        const baseRing = new Node('服装底光环');
        baseRing.layer = Layers.Enum.DEFAULT;
        root.addChild(baseRing);
        baseRing.setPosition(0, 0.04, 0);
        vfxShape(baseRing, 'torus', cfg.ringOuter, [0, 0, 0], [1.44, 0.032, 1.48]);
        vfxShape(baseRing, 'torus', cfg.ringInner, [0, 0.018, 0], [1.24, 0.026, 1.28]);
        if (cfg.ringAccent) {
            vfxShape(baseRing, 'torus', cfg.ringAccent, [0, 0.032, 0], [1.04, 0.018, 1.08]);
            for (let k = 0; k < 6; k++) {
                const ang = (k / 6) * Math.PI * 2;
                vfxShape(baseRing, 'sphere', cfg.ringOuter, [Math.cos(ang) * 0.72, 0.03, Math.sin(ang) * 0.72], [0.095, 0.05, 0.095]);
            }
        }

        // 2) 环绕全身的专属限定 3D 粒子环（星芒/冰晶棱镜/祥云金珠/漫天樱瓣）
        const ring = new Node('服装星光环');
        ring.layer = Layers.Enum.DEFAULT;
        root.addChild(ring);
        ring.setPosition(0, 0.68, 0);
        for (let i = 0; i < cfg.count; i++) {
            const rad = (i / cfg.count) * Math.PI * 2;
            const r = 0.98 + (i % 2) * 0.22;
            const px = Math.cos(rad) * r;
            const pz = Math.sin(rad) * r;
            const py = ((i % 3) - 1) * 0.30;
            const col = cfg.particles[i % cfg.particles.length];
            const spark = new Node('服装星粒-' + i);
            spark.layer = Layers.Enum.DEFAULT;
            ring.addChild(spark);
            spark.setPosition(px, py, pz);
            if (cfg.shape === 'star' || (cfg.shape === 'mixed' && i % 2 === 0)) {
                vfxShape(spark, 'box', col, [0, 0, 0], [0.22, 0.048, 0.048]);
                vfxShape(spark, 'box', col, [0, 0, 0], [0.048, 0.22, 0.048]);
                vfxShape(spark, 'box', col, [0, 0, 0], [0.048, 0.048, 0.22]);
            } else if (cfg.shape === 'crystal') {
                // 双锥菱形冰晶 + 横向雪花星芒
                vfxShape(spark, 'cone', col, [0, 0.085, 0], [0.115, 0.17, 0.115]);
                vfxShape(spark, 'cone', col, [0, -0.085, 0], [0.115, 0.17, 0.115], [180, 0, 0]);
                vfxShape(spark, 'box', '#FFFFFF', [0, 0, 0], [0.20, 0.034, 0.034]);
            } else if (cfg.shape === 'orb') {
                // 祥云金珠 + 十字暖芒
                vfxShape(spark, 'sphere', col, [0, 0, 0], [0.13, 0.13, 0.13]);
                if (i % 2 === 0) {
                    vfxShape(spark, 'box', '#FFF8C8', [0, 0, 0], [0.24, 0.036, 0.036]);
                    vfxShape(spark, 'box', '#FFF8C8', [0, 0, 0], [0.036, 0.24, 0.036]);
                }
            } else {
                // 立体飘舞樱瓣 / 花灵瓣
                vfxShape(spark, 'sphere', col, [0, 0, 0], [0.17, 0.13, 0.05], [22, i * 36, 30]);
                if (i % 3 === 0) {
                    vfxShape(spark, 'sphere', '#FFF7D0', [0.05, 0.03, 0.02], [0.075, 0.075, 0.045]);
                }
            }
        }

        // 3) 高阶限定专属：左右外侧双组交替「周期绽放消散」3D 烟花/花爆特效（避开脸部与所有帽饰/天使光环，绽放后轻盈消散再于另一侧轮替重现）
        if (cfg.hasHaloCrown && cfg.haloColor) {
            const burstRoot = new Node('服装绽放特效');
            burstRoot.layer = Layers.Enum.DEFAULT;
            root.addChild(burstRoot);
            for (let b = 0; b < 2; b++) {
                const cluster = new Node('绽放簇-' + b);
                cluster.layer = Layers.Enum.DEFAULT;
                burstRoot.addChild(cluster);
                // 中心瞬间闪光核
                const core = new Node('绽放光核');
                core.layer = Layers.Enum.DEFAULT;
                cluster.addChild(core);
                vfxShape(core, 'sphere', '#FFFFFF', [0, 0, 0], [0.16, 0.16, 0.16]);
                vfxShape(core, 'box', cfg.haloColor, [0, 0, 0], [0.34, 0.04, 0.04]);
                vfxShape(core, 'box', cfg.haloColor, [0, 0, 0], [0.04, 0.34, 0.04]);
                // 8 枚放射状飞散主题粒子（星芒/冰晶/金火/樱瓣）
                for (let j = 0; j < 8; j++) {
                    const pNode = new Node('绽放粒-' + j);
                    pNode.layer = Layers.Enum.DEFAULT;
                    cluster.addChild(pNode);
                    const pCol = cfg.particles[(j + b * 2) % cfg.particles.length];
                    if (cfg.shape === 'star') {
                        vfxShape(pNode, 'box', pCol, [0, 0, 0], [0.16, 0.036, 0.036]);
                        vfxShape(pNode, 'box', pCol, [0, 0, 0], [0.036, 0.16, 0.036]);
                        vfxShape(pNode, 'box', '#FFFFFF', [0, 0, 0], [0.036, 0.036, 0.16]);
                    } else if (cfg.shape === 'crystal') {
                        vfxShape(pNode, 'cone', pCol, [0, 0.055, 0], [0.075, 0.11, 0.075]);
                        vfxShape(pNode, 'cone', pCol, [0, -0.055, 0], [0.075, 0.11, 0.075], [180, 0, 0]);
                    } else if (cfg.shape === 'orb') {
                        vfxShape(pNode, 'sphere', pCol, [0, 0, 0], [0.095, 0.095, 0.095]);
                        vfxShape(pNode, 'box', '#FFF8C8', [0, 0, 0], [0.18, 0.028, 0.028]);
                        vfxShape(pNode, 'box', '#FFF8C8', [0, 0, 0], [0.028, 0.18, 0.028]);
                    } else {
                        vfxShape(pNode, 'sphere', pCol, [0, 0, 0], [0.14, 0.10, 0.04], [20, j * 45, 28]);
                    }
                }
            }
        }
        return root;
    }

    private animateCoatVfx(coatVfxNode: Node | null | undefined, t: number) {
        if (!coatVfxNode || !isValid(coatVfxNode, true)) return;
        const baseRing = coatVfxNode.getChildByName('服装底光环');
        if (baseRing && isValid(baseRing, true)) {
            const pulse = 1 + Math.sin(t * 3.1) * 0.06;
            baseRing.setScale(pulse, 1, pulse);
            baseRing.setRotationFromEuler(0, (t * 34) % 360, 0);
        }
        const ring = coatVfxNode.getChildByName('服装星光环');
        if (ring && isValid(ring, true)) {
            ring.setRotationFromEuler(Math.sin(t * 1.6) * 6, (-t * 58) % 360, Math.cos(t * 1.4) * 6);
            ring.children.forEach((ch, idx) => {
                const s = 0.74 + Math.sin(t * 5.8 + idx * 1.35) * 0.36;
                ch.setScale(s, s, s);
                const p = ch.position;
                const baseY = ((idx % 3) - 1) * 0.24;
                ch.setPosition(p.x, baseY + Math.sin(t * 2.9 + idx * 0.9) * 0.10, p.z);
            });
        }
        const burstRoot = coatVfxNode.getChildByName('服装绽放特效');
        if (burstRoot && isValid(burstRoot, true)) {
            // 两组外侧绽放簇交替在左上方/右上方外侧空域爆开并轻盈消散，完全不挡脸、不碰头顶帽饰
            const anchors: [number, number, number][] = [
                [-1.12, 1.24, -0.08],
                [1.14, 1.12, -0.10],
            ];
            const cycleSec = 2.4;
            for (let b = 0; b < 2; b++) {
                const cluster = burstRoot.getChildByName('绽放簇-' + b);
                if (!cluster || !isValid(cluster, true)) continue;
                const phase = ((t / cycleSec) + b * 0.5) % 1; // 0..1
                // 每次轮回轻微变换一点高度与方位，让绽放更自然灵动
                const round = Math.floor((t / cycleSec) + b * 0.5);
                const [ax, ay, az] = anchors[b];
                const ox = ax + Math.sin(round * 2.1 + b) * 0.10;
                const oy = ay + Math.cos(round * 1.7 + b) * 0.14;
                cluster.setPosition(ox, oy, az);

                // 0.00~0.76 活跃绽放与消散，0.76~1.00 静默等待下一次绽放
                const active = phase < 0.76;
                cluster.active = active;
                if (!active) continue;
                const u = phase / 0.76; // 0..1

                // 中心光核：前 25% 瞬间爆亮后迅速收束消失
                const core = cluster.getChildByName('绽放光核');
                if (core && isValid(core, true)) {
                    const cs = u < 0.12 ? (u / 0.12) * 1.15 : u < 0.30 ? (1 - (u - 0.12) / 0.18) * 1.15 : 0;
                    core.active = cs > 0.02;
                    if (core.active) {
                        core.setScale(cs, cs, cs);
                        core.setRotationFromEuler(0, 0, u * 180);
                    }
                }

                // 8 枚放射粒子：先疾速外扩（easeOutCubic），随后伴随轻微重力飘落并平滑缩小至消失
                const spread = (1 - Math.pow(1 - Math.min(1, u * 1.15), 3)) * 0.48;
                const dropY = -0.26 * u * u;
                const pScale = u < 0.16 ? (u / 0.16) * 1.15 : Math.max(0, (1 - (u - 0.16) / 0.84)) * 1.15;
                for (let j = 0; j < 8; j++) {
                    const pNode = cluster.getChildByName('绽放粒-' + j);
                    if (!pNode || !isValid(pNode, true)) continue;
                    pNode.active = pScale > 0.02;
                    if (!pNode.active) continue;
                    const ang = (j / 8) * Math.PI * 2 + (round % 3) * 0.28;
                    const radial = spread * (j % 2 === 0 ? 1.0 : 0.72);
                    pNode.setPosition(
                        Math.cos(ang) * radial,
                        Math.sin(ang) * radial + dropY,
                        Math.sin(ang * 2) * radial * 0.25,
                    );
                    pNode.setScale(pScale, pScale, pScale);
                    pNode.setRotationFromEuler(u * 160 + j * 30, u * 220 + j * 45, u * 120);
                }
            }
        }
    }

    /** 受伤 3D 外观：额头交叉创可贴 + 卡通红肿小包 + 头顶旋转头晕小星星，让庭院与主页一眼看出受伤需要治疗 */
    private buildInjuryNode(injured: boolean, rig: ActorRig): Node | null {
        if (!injured || !isValid(rig.head, true)) return null;
        const root = new Node('宠物受伤外观');
        root.layer = Layers.Enum.DEFAULT;
        rig.head.addChild(root);

        // 1) 左额头交叉白色创可贴
        const band = new Node('受伤创可贴');
        band.layer = Layers.Enum.DEFAULT;
        root.addChild(band);
        band.setPosition(-0.24, 0.34, 0.74);
        band.setRotationFromEuler(-14, -18, 12);
        this.shape(band, 'box', '#FFF8E8', [0, 0, 0], [0.34, 0.11, 0.04], [0, 0, 32]);
        this.shape(band, 'box', '#FFF8E8', [0, 0, 0.005], [0.34, 0.11, 0.04], [0, 0, -32]);
        this.shape(band, 'box', '#F0C596', [0, 0, 0.014], [0.12, 0.12, 0.03]);
        this.shape(band, 'box', '#E04D48', [0, 0, 0.022], [0.075, 0.024, 0.02]);
        this.shape(band, 'box', '#E04D48', [0, 0, 0.022], [0.024, 0.075, 0.02]);

        // 2) 右侧卡通红肿小包
        this.shape(root, 'sphere', '#F26464', [0.28, 0.56, 0.36], [0.24, 0.20, 0.22]);
        this.shape(root, 'sphere', '#FFA4A4', [0.25, 0.62, 0.42], [0.09, 0.07, 0.07]);

        // 3) 头顶旋转头晕小星星环（即使庭院宠物众多也能一眼识别）
        const dizzy = new Node('头晕星环');
        dizzy.layer = Layers.Enum.DEFAULT;
        root.addChild(dizzy);
        dizzy.setPosition(0, 0.94, 0.04);
        for (let i = 0; i < 4; i++) {
            const rad = (i / 4) * Math.PI * 2;
            const st = new Node('晕星-' + i);
            st.layer = Layers.Enum.DEFAULT;
            dizzy.addChild(st);
            st.setPosition(Math.cos(rad) * 0.52, Math.sin(rad * 2) * 0.06, Math.sin(rad) * 0.52);
            const col = i % 2 === 0 ? '#FFE04D' : '#FF8A5C';
            this.shape(st, 'box', col, [0, 0, 0], [0.16, 0.042, 0.042]);
            this.shape(st, 'box', col, [0, 0, 0], [0.042, 0.16, 0.042]);
        }
        return root;
    }

    private animateInjuryNode(injuryNode: Node | null | undefined, t: number) {
        if (!injuryNode || !isValid(injuryNode, true)) return;
        const dizzy = injuryNode.getChildByName('头晕星环');
        if (dizzy && isValid(dizzy, true)) {
            dizzy.setRotationFromEuler(8, (t * 145) % 360, Math.sin(t * 3.5) * 8);
        }
    }

    private setLayerRecursive(node: Node, layer: number) {
        node.layer = layer;
        node.children.forEach(child => this.setLayerRecursive(child, layer));
    }

    private clearProfilePreview() {
        if (this.previewStage && isValid(this.previewStage, true)) {
            this.previewStage.active = false;
            this.previewStage.removeFromParent();
            this.previewStage.destroy();
        }
        this.previewStage = null;
        this.previewVisual = null;
        this.previewRig = null;
        this.previewLoadedKey = '';
        if (this.previewCamera && isValid(this.previewCamera, true)) this.previewCamera.enabled = false;
    }

    private async syncProfilePreview(petId: number, force = false) {
        const pet = this.data.pets.find(p => p.id === petId);
        if (!pet || this.page !== 'profile') { this.clearProfilePreview(); return; }
        const key = pet.id + ':' + pet.outfit + ':' + pet.coat + ':' + (this.isPetInjured(pet) ? '1' : '0');
        if (!force && this.previewLoadedKey === key && this.previewRig && isValid(this.previewRig.modelNode, true)) return;
        // 同一只伙伴仅切换装扮或毛色时，直接原位更新装扮与材质，绝不销毁重建舞台，杜绝闪烁与跳动。
        if (!force && this.previewLoadedKey.startsWith(pet.id + ':') && this.previewRig && isValid(this.previewRig.modelNode, true)) {
            const pRig = this.previewRig;
            if (pRig.outfitNode && isValid(pRig.outfitNode, true)) {
                pRig.outfitNode.active = false;
                pRig.outfitNode.removeFromParent();
                pRig.outfitNode.destroy();
            }
            pRig.outfitNode = this.buildOutfitNode(pet.outfit, pRig);
            if (pRig.outfitNode) this.setLayerRecursive(pRig.outfitNode, this.previewLayer);
            if (pRig.coatVfxNode && isValid(pRig.coatVfxNode, true)) {
                pRig.coatVfxNode.active = false;
                pRig.coatVfxNode.removeFromParent();
                pRig.coatVfxNode.destroy();
            }
            pRig.coatVfxNode = this.buildCoatVfxNode(pet.coat, pRig);
            if (pRig.coatVfxNode) this.setLayerRecursive(pRig.coatVfxNode, this.previewLayer);
            if (pRig.injuryNode && isValid(pRig.injuryNode, true)) {
                pRig.injuryNode.active = false;
                pRig.injuryNode.removeFromParent();
                pRig.injuryNode.destroy();
            }
            pRig.injuryNode = this.buildInjuryNode(this.isPetInjured(pet), pRig);
            if (pRig.injuryNode) this.setLayerRecursive(pRig.injuryNode, this.previewLayer);
            this.previewLoadedKey = key;
            const skinTex = await this.loadPetSkin(BREEDS[pet.id].skin);
            if (skinTex && isValid(this, true) && this.previewRig === pRig && isValid(pRig.modelNode, true)) {
                const mat = await this.getCompositePetMaterial(BREEDS[pet.id].skin, pet.coat, skinTex);
                if (isValid(this, true) && this.previewRig === pRig && isValid(pRig.modelNode, true)) {
                    pRig.renderers.forEach(r => { if (isValid(r, true)) r.setSharedMaterial(mat, 0); });
                }
            }
            return;
        }
        const breed = BREEDS[pet.id];
        const rigKey = this.petRigKey(breed);
        const [rig, skinTexture, shadowTex] = await Promise.all([
            this.loadPetRig(rigKey),
            this.loadPetSkin(breed.skin),
            this.loadShadowTexture(),
        ]);
        if (!rig || !skinTexture || !isValid(this, true) || this.page !== 'profile' || this.profilePetId !== petId) return;
        const material = await this.getCompositePetMaterial(breed.skin, pet.coat, skinTexture);
        if (!isValid(this, true) || this.page !== 'profile' || this.profilePetId !== petId) return;
        this.clearProfilePreview();
        const stage = new Node('宠物主页3D舞台');
        this.node.addChild(stage);
        stage.setPosition(0, 0, 0);
        const visual = new Node('预览重心');
        stage.addChild(visual);
        const faceMaterial = this.getPetSkinMaterial(breed.skin, 'original', skinTexture);
        const modelNode = new Node('预览卡通模型');
        visual.addChild(modelNode);
        const renderers: MeshRenderer[] = [];
        const addPart = (parent: Node, name: string, part: RigPartName, pivot?: [number, number, number]) => {
            const node = new Node(name);
            parent.addChild(node);
            if (pivot) node.setPosition(pivot[0], pivot[1], pivot[2]);
            const renderer = node.addComponent(MeshRenderer);
            renderer.mesh = rig.meshes[part];
            // 五官始终使用原版无叠色材质，确保换肤时眼睛清亮闪耀不发脏。
            renderer.setSharedMaterial(part === 'face' ? faceMaterial : material, 0);
            if (part !== 'face') renderers.push(renderer);
            return node;
        };
        addPart(modelNode, '身体', 'body');
        const head = addPart(modelNode, '头部', 'head', rig.pivots.head);
        addPart(head, '五官', 'face');
        const earL = addPart(head, '左耳', 'earL', rig.pivots.earL);
        const earR = addPart(head, '右耳', 'earR', rig.pivots.earR);
        const legFL = addPart(modelNode, '左前腿', 'legFL', rig.pivots.legFL);
        const legFR = addPart(modelNode, '右前腿', 'legFR', rig.pivots.legFR);
        const legBL = addPart(modelNode, '左后腿', 'legBL', rig.pivots.legBL);
        const legBR = addPart(modelNode, '右后腿', 'legBR', rig.pivots.legBR);
        const tail = addPart(modelNode, '尾巴', 'tail', rig.pivots.tail);
        let shadow: Node | null = null;
        if (shadowTex) {
            let smesh = this.meshes.get('pet:shadow');
            if (!smesh) {
                smesh = utils.createMesh(primitives.plane({ width: 1.9, length: 2.15, widthSegments: 1, lengthSegments: 1 }));
                this.meshes.set('pet:shadow', smesh);
            }
            let smat = this.materials.get('pet:shadow');
            if (!smat) {
                smat = new Material();
                smat.initialize({ effectName: 'builtin-unlit', technique: 1, defines: { USE_TEXTURE: true } });
                smat.setProperty('mainTexture', shadowTex);
                smat.setProperty('mainColor', this.color(C.white));
                this.materials.set('pet:shadow', smat);
            }
            shadow = new Node('预览阴影');
            stage.addChild(shadow);
            shadow.setSiblingIndex(0);
            shadow.setPosition(0, 0.02, -0.02);
            const sr = shadow.addComponent(MeshRenderer);
            sr.mesh = smesh; sr.setSharedMaterial(smat, 0);
            sr.shadowCastingMode = 0; sr.receiveShadow = 0;
        }
        const actorRig: ActorRig = {
            kind: breed.kind, uprightEars: rigKey !== 'dog', modelNode, head, earL, earR, legFL, legFR, legBL, legBR, tail,
            shadow, outfitNode: null, coatVfxNode: null, injuryNode: null, renderers, pivots: rig.pivots,
        };
        actorRig.outfitNode = this.buildOutfitNode(pet.outfit, actorRig);
        actorRig.coatVfxNode = this.buildCoatVfxNode(pet.coat, actorRig);
        actorRig.injuryNode = this.buildInjuryNode(this.isPetInjured(pet), actorRig);
        this.setLayerRecursive(stage, this.previewLayer);
        this.previewStage = stage;
        this.previewVisual = visual;
        this.previewRig = actorRig;
        this.previewLoadedKey = key;
        this.updateProfilePreview(0.016);
    }

    private updateProfilePreview(dt: number) {
        if (!this.previewCamera || !isValid(this.previewCamera, true)) return;
        const active = this.page === 'profile' && !this.dialog && !this.gmPanel && !!this.previewRig && !!this.previewStage &&
            isValid(this.previewStage, true) && !!this.previewViewportNode && isValid(this.previewViewportNode, true);
        if (!active) {
            this.previewCamera.enabled = false;
            return;
        }
        this.previewCamera.enabled = true;

        // 柔和待机动画：呼吸缩放、轻缓转体展示装扮、歪头张望、耳部微弹与连续平滑摇尾。
        const rig = this.previewRig!;
        const isCat = rig.kind === 'cat';
        this.previewTime += dt;
        const t = this.previewTime;
        const breath = Math.sin(t * (isCat ? 2.2 : 2.7)) * 0.02;
        let hopY = 0;
        if (this.previewHop > 0) {
            this.previewHop = Math.max(0, this.previewHop - dt);
            hopY = Math.sin((this.previewHop / 0.55) * Math.PI) * 0.22;
        }
        const sy = 1 + breath + (hopY > 0 ? Math.sin((this.previewHop / 0.55) * Math.PI * 2) * 0.05 : 0);
        const sxz = 1 / Math.sqrt(Math.max(0.88, sy));
        const idleYaw = this.previewDragYaw + Math.sin(t * 0.72) * 14;
        this.previewStage!.setRotationFromEuler(0, idleYaw, 0);
        if (this.previewVisual && isValid(this.previewVisual, true)) {
            this.previewVisual.setPosition(0, hopY, 0);
            this.previewVisual.setScale(sxz, sy, sxz);
        }
        if (isValid(rig.head, true)) {
            const headYaw = Math.sin(t * 1.05) * 11;
            const headPitch = Math.sin(t * 2.2) * 2.8 - (hopY > 0 ? 6 : 0);
            const headRoll = Math.sin(t * 0.82) * 6.5;
            rig.head.setRotationFromEuler(headPitch, headYaw, headRoll);
            if (rig.uprightEars) {
                const earWiggle = Math.sin(t * 1.9) * 2.8;
                rig.earL.setRotationFromEuler(0, 0, earWiggle);
                rig.earR.setRotationFromEuler(0, 0, -earWiggle);
            } else {
                const flap = 2.5 + Math.sin(t * 2.7) * 2.5 + hopY * 45;
                rig.earL.setRotationFromEuler(0, 0, flap);
                rig.earR.setRotationFromEuler(0, 0, -flap);
            }
            const wagFreq = isCat ? 2.5 : 4.6;
            this.previewTailPhase = (this.previewTailPhase + dt * wagFreq) % (Math.PI * 2);
            const wagAmp = isCat ? 15 : 22;
            rig.tail.setRotationFromEuler((isCat ? 4 : 5) * Math.cos(this.previewTailPhase), Math.sin(this.previewTailPhase) * wagAmp, 0);
            if (rig.shadow && isValid(rig.shadow, true)) {
                const sc = Math.max(0.76, 1 - hopY * 0.6);
                rig.shadow.setScale(sc, 1, sc);
            }
            this.animateOutfitVfx(rig.outfitNode, t);
            this.animateCoatVfx(rig.coatVfxNode, t);
            this.animateInjuryNode(rig.injuryNode, t);
        }
    }

    private async refreshPetAppearance(petId: number) {
        const actor = this.actors.find(a => a.pet.id === petId);
        const pet = this.data.pets.find(p => p.id === petId);
        if (!pet) return;
        const skinTex = await this.loadPetSkin(BREEDS[petId].skin);
        if (!isValid(this, true)) return;
        const mat = skinTex ? await this.getCompositePetMaterial(BREEDS[petId].skin, pet.coat, skinTex) : null;
        if (!isValid(this, true)) return;
        if (actor) {
            actor.pet = pet;
            const rig = actor.rig;
            if (rig && isValid(rig.modelNode, true)) {
                if (rig.outfitNode && isValid(rig.outfitNode, true)) {
                    rig.outfitNode.active = false;
                    rig.outfitNode.removeFromParent();
                    rig.outfitNode.destroy();
                }
                rig.outfitNode = this.buildOutfitNode(pet.outfit, rig);
                if (rig.coatVfxNode && isValid(rig.coatVfxNode, true)) {
                    rig.coatVfxNode.active = false;
                    rig.coatVfxNode.removeFromParent();
                    rig.coatVfxNode.destroy();
                }
                rig.coatVfxNode = this.buildCoatVfxNode(pet.coat, rig);
                if (rig.injuryNode && isValid(rig.injuryNode, true)) {
                    rig.injuryNode.active = false;
                    rig.injuryNode.removeFromParent();
                    rig.injuryNode.destroy();
                }
                rig.injuryNode = this.buildInjuryNode(this.isPetInjured(pet), rig);
                if (mat) rig.renderers.forEach(r => { if (isValid(r, true)) r.setSharedMaterial(mat, 0); });
            }
        }
        // 主页 3D 预览原位无跳动替换装扮与毛色，保持待机动画连续平滑不闪烁、不弹跳。
        if (this.page === 'profile' && this.profilePetId === petId) {
            const pRig = this.previewRig;
            if (pRig && isValid(pRig.modelNode, true)) {
                if (pRig.outfitNode && isValid(pRig.outfitNode, true)) {
                    pRig.outfitNode.active = false;
                    pRig.outfitNode.removeFromParent();
                    pRig.outfitNode.destroy();
                }
                pRig.outfitNode = this.buildOutfitNode(pet.outfit, pRig);
                if (pRig.outfitNode) this.setLayerRecursive(pRig.outfitNode, this.previewLayer);
                if (pRig.coatVfxNode && isValid(pRig.coatVfxNode, true)) {
                    pRig.coatVfxNode.active = false;
                    pRig.coatVfxNode.removeFromParent();
                    pRig.coatVfxNode.destroy();
                }
                pRig.coatVfxNode = this.buildCoatVfxNode(pet.coat, pRig);
                if (pRig.coatVfxNode) this.setLayerRecursive(pRig.coatVfxNode, this.previewLayer);
                if (pRig.injuryNode && isValid(pRig.injuryNode, true)) {
                    pRig.injuryNode.active = false;
                    pRig.injuryNode.removeFromParent();
                    pRig.injuryNode.destroy();
                }
                pRig.injuryNode = this.buildInjuryNode(this.isPetInjured(pet), pRig);
                if (pRig.injuryNode) this.setLayerRecursive(pRig.injuryNode, this.previewLayer);
                if (mat) pRig.renderers.forEach(r => { if (isValid(r, true)) r.setSharedMaterial(mat, 0); });
                this.previewLoadedKey = pet.id + ':' + pet.outfit + ':' + pet.coat + ':' + (this.isPetInjured(pet) ? '1' : '0');
            } else {
                void this.syncProfilePreview(petId, true);
            }
        }
    }

    private async attachPetModel(actor: Actor, fallback: Node) {
        const b = BREEDS[actor.pet.id];
        const rigKey = this.petRigKey(b);
        const [rig, skinTexture, shadowTex] = await Promise.all([
            this.loadPetRig(rigKey),
            this.loadPetSkin(b.skin),
            this.loadShadowTexture(),
        ]);
        if (!rig || !skinTexture || !isValid(this, true) || !isValid(actor.node, true) || !isValid(fallback, true)) return;
        let modelNode: Node | null = null;
        try {
            const material = await this.getCompositePetMaterial(b.skin, actor.pet.coat, skinTexture);
            if (!isValid(this, true) || !isValid(actor.node, true) || !isValid(fallback, true)) return;
            const faceMaterial = this.getPetSkinMaterial(b.skin, 'original', skinTexture);
            modelNode = new Node('卡通可动模型'); modelNode.layer = Layers.Enum.DEFAULT;
            actor.visual.addChild(modelNode);
            const renderers: MeshRenderer[] = [];
            const addMeshPart = (parent: Node, name: string, part: RigPartName, pivot?: [number, number, number]) => {
                const node = new Node(name); node.layer = Layers.Enum.DEFAULT;
                parent.addChild(node);
                if (pivot) node.setPosition(pivot[0], pivot[1], pivot[2]);
                const renderer = node.addComponent(MeshRenderer);
                renderer.mesh = rig.meshes[part];
                renderer.setSharedMaterial(part === 'face' ? faceMaterial : material, 0);
                if (part !== 'face') renderers.push(renderer);
                return node;
            };
            addMeshPart(modelNode, '身体', 'body');
            const head = addMeshPart(modelNode, '头部', 'head', rig.pivots.head);
            addMeshPart(head, '五官', 'face');
            const earL = addMeshPart(head, '左耳', 'earL', rig.pivots.earL);
            const earR = addMeshPart(head, '右耳', 'earR', rig.pivots.earR);
            const legFL = addMeshPart(modelNode, '左前腿', 'legFL', rig.pivots.legFL);
            const legFR = addMeshPart(modelNode, '右前腿', 'legFR', rig.pivots.legFR);
            const legBL = addMeshPart(modelNode, '左后腿', 'legBL', rig.pivots.legBL);
            const legBR = addMeshPart(modelNode, '右后腿', 'legBR', rig.pivots.legBR);
            const tail = addMeshPart(modelNode, '尾巴', 'tail', rig.pivots.tail);
            const shadow = this.attachPetShadow(actor, shadowTex);
            const actorRig: ActorRig = {
                kind: b.kind, uprightEars: rigKey !== 'dog', modelNode, head, earL, earR, legFL, legFR, legBL, legBR, tail,
                shadow, outfitNode: null, coatVfxNode: null, injuryNode: null, renderers, pivots: rig.pivots,
            };
            actorRig.outfitNode = this.buildOutfitNode(actor.pet.outfit, actorRig);
            actorRig.coatVfxNode = this.buildCoatVfxNode(actor.pet.coat, actorRig);
            actorRig.injuryNode = this.buildInjuryNode(this.isPetInjured(actor.pet), actorRig);
            actor.rig = actorRig;
            fallback.active = false;
            fallback.destroy();
        } catch {
            modelNode?.destroy();
            this.toast(b.name + '模型暂不可用，已保留原有伙伴');
        }
    }

    private spawnPet(pet: Pet) {
        if (pet.dead || pet.lost) return;
        const b = BREEDS[pet.id], cat = b.kind === 'cat';
        const root = new Node(b.name); this.world.addChild(root);
        const col = pet.id % 4, row = Math.floor(pet.id / 4);
        root.setPosition(-2.4 + col * 1.6, 0, -2.5 + row * 3.6 + (col % 2 ? 0.55 : -0.35));
        root.setScale(this.petNodeScale, this.petNodeScale, this.petNodeScale);
        const visual = new Node('重心摆动'); root.addChild(visual);
        const n = new Node('Fallback'); visual.addChild(n);
        this.shape(n, 'sphere', b.color, [0, 0.64, -0.1], [1.42, 1.24, 1.5]);
        this.shape(n, 'sphere', b.color, [0, 1.06, 0.54], [1.62, 1.46, 1.38]);
        for (const x of [-0.4, 0.4]) for (const z of [-0.48, 0.43]) {
            this.shape(n, 'sphere', b.color, [x, 0.17, z], [0.38, 0.18, 0.4]);
            this.shape(n, 'sphere', '#F8E8D1', [x, 0.1, z + 0.07], [0.4, 0.18, 0.46]);
        }
        for (const side of [-1, 1]) {
            this.shape(n, 'sphere', b.accent, [side * (cat ? 0.46 : 0.66), cat ? 1.76 : 1.22, 0.56],
                cat ? [0.43, 0.53, 0.35] : [0.43, 0.82, 0.48], [0, 0, side * (cat ? -22 : 15)]);
            if (cat) this.shape(n, 'sphere', '#E8ADA4', [side * 0.46, 1.79, 0.72], [0.23, 0.32, 0.08], [0, 0, -side * 22]);
            this.shape(n, 'sphere', '#303A35', [side * 0.28, 1.3, 1.13], [0.14, 0.19, 0.09]);
            this.shape(n, 'sphere', '#FFFFFF', [side * 0.28 - 0.025, 1.35, 1.175], [0.045, 0.055, 0.03]);
            this.shape(n, 'sphere', '#E6AC9C', [side * 0.43, 1.09, 1.11], [0.22, 0.12, 0.065]);
            this.shape(n, 'sphere', '#F7E6D0', [side * 0.14, 1.03, 1.15], [cat ? 0.32 : 0.4, 0.28, cat ? 0.22 : 0.36]);
        }
        this.shape(n, 'sphere', cat ? '#BD8881' : '#4F4B43', [0, 1.12, cat ? 1.29 : 1.35], [0.17, 0.12, 0.11]);
        this.shape(n, 'sphere', '#71584C', [0, 0.98, 1.28], [0.09, 0.045, 0.055]);
        this.shape(n, 'sphere', b.accent, [0, 0.85, -0.93], cat ? [0.3, 0.86, 0.32] : [0.46, 0.46, 0.48], [-25, 0, 0]);
        if (cat) this.shape(n, 'sphere', b.accent, [0, 1.22, -1.08], [0.38, 0.34, 0.33]);
        const actor: Actor = {
            node: root, visual, pet, target: root.position.clone(),
            timer: 0.25 + (pet.id % 3) * 0.45, walkAge: 0, phase: Math.random() * Math.PI * 2,
            speed: 0, idleTime: Math.random() * 10, lookYaw: 0, lookTilt: 0,
            lookTimer: 1.2 + Math.random() * 2.0, facing: (Math.random() - 0.5) * 60,
        };
        root.setRotationFromEuler(0, actor.facing!, 0);
        this.actors.push(actor);
        this.syncActorVisibility();
        // 卡通可动 3D 模型就绪后替换几何 Fallback，加载失败不影响点击与照顾。
        void this.attachPetModel(actor, n);
    }

    private makeUI() {
        this.ui = new Node('庭院界面'); this.node.addChild(this.ui); this.ui.layer = Layers.Enum.UI_2D;
        this.ui.addComponent(UITransform);
        const cameraNode = new Node('界面相机'); this.node.addChild(cameraNode); cameraNode.setPosition(0, 0, 1000);
        this.uiCamera = cameraNode.addComponent(Camera); this.uiCamera.projection = Camera.ProjectionType.ORTHO;
        this.uiCamera.visibility = Layers.Enum.UI_2D; this.uiCamera.priority = 10;
        this.uiCamera.clearFlags = Camera.ClearFlag.DEPTH_ONLY; this.uiCamera.near = 0.1; this.uiCamera.far = 2000;
        const canvas = this.ui.addComponent(Canvas); canvas.cameraComponent = this.uiCamera;
        this.top = this.uiNode(this.ui, '顶栏', 0, 0, 1024, 140);
        this.bottom = this.uiNode(this.ui, '底栏', 0, 0, 1080, 180);
        const note = this.uiNode(this.ui, '提示', 0, 0, 980, 66);
        this.notice = this.text(note, '点击庭院里的猫猫狗狗，开始照顾它们', 0, 0, 950, 54, 27, C.ink);
        const daily = this.uiNode(this.ui, '每日任务入口', 390, 650, 190, 174);
        this.intercept(daily); this.pressFeedback(daily);
        this.dailySprite(daily, 'task', 0, 26, 108, 98, false, '每日入口图标');
        this.navCaption(daily, '任务', 0);
        this.drawRedDot(daily, '任务入口红点', -38, 62, 13);
        daily.on(Node.EventType.TOUCH_END, () => this.open('daily'), this);

        // 冒险日记入口：位于每日任务入口正下方
        const diary = this.uiNode(this.ui, '冒险日记入口', 390, 490, 190, 174);
        this.intercept(diary); this.pressFeedback(diary);
        const diaryIcon = this.uiNode(diary, '日记入口图标', 0, 26, 98, 98).addComponent(Sprite);
        diaryIcon.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/adventure/diary-icon/spriteFrame', SpriteFrame, (e, f) => { if (!e && f && isValid(diaryIcon, true)) diaryIcon.spriteFrame = f; });
        this.navCaption(diary, '日记', 1);
        diary.on(Node.EventType.TOUCH_END, () => this.open('diary'), this);

        // 后院纪念角入口：位于冒险日记下方，有离世伙伴或已购/已立墓碑时自动开放
        const memorial = this.uiNode(this.ui, '后院纪念角入口', 390, 330, 190, 174);
        this.intercept(memorial); this.pressFeedback(memorial);
        const memIcon = this.uiNode(memorial, '纪念角入口图标', 0, 26, 98, 98).addComponent(Sprite);
        memIcon.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/memorial/entry-icon/spriteFrame', SpriteFrame, (e, f) => { if (!e && f && isValid(memIcon, true)) memIcon.spriteFrame = f; });
        this.navCaption(memorial, '纪念角', 2);
        memorial.on(Node.EventType.TOUCH_END, () => this.open('memorial'), this);
        this.refreshMemorialEntry();
        this.refreshYardDebuffBanner();
        this.applyYardCamera();
        this.refreshTaskRedDots();

        // 庭院布置入口：位于左侧上方，与右侧「任务」入口水平对齐
        const layoutBtn = this.uiNode(this.ui, '庭院布置入口', -390, 650, 190, 174);
        this.intercept(layoutBtn); this.pressFeedback(layoutBtn);
        const layIcon = this.uiNode(layoutBtn, '布置入口图标', 0, 26, 98, 98).addComponent(Sprite);
        layIcon.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/furniture/cat_bed_basic/spriteFrame', SpriteFrame, (e, f) => { if (!e && f && isValid(layIcon, true)) layIcon.spriteFrame = f; });
        this.navCaption(layoutBtn, '布置', 3);
        layoutBtn.on(Node.EventType.TOUCH_END, () => this.open('layout'), this);

        // 每日签到入口：位于左侧「布置」正下方，与右侧「日记」水平对齐，可领取时显示红点
        const signInBtn = this.uiNode(this.ui, '每日签到入口', -390, 490, 190, 174);
        this.intercept(signInBtn); this.pressFeedback(signInBtn);
        const signInIcon = this.uiNode(signInBtn, '签到入口图标', 0, 26, 102, 102).addComponent(Sprite);
        signInIcon.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/signin/icon/spriteFrame', SpriteFrame, (e, f) => { if (!e && f && isValid(signInIcon, true)) signInIcon.spriteFrame = f; });
        this.navCaption(signInBtn, '签到', 4);
        this.drawRedDot(signInBtn, '签到入口红点', 44, 62, 13);
        signInBtn.on(Node.EventType.TOUCH_END, () => this.open('signin'), this);

        // 游戏设置入口：位于左侧「签到」正下方，与右侧「纪念角」水平对齐
        const settingsBtn = this.uiNode(this.ui, '游戏设置入口', -390, 330, 190, 174);
        this.intercept(settingsBtn); this.pressFeedback(settingsBtn);
        const settingsIcon = this.uiNode(settingsBtn, '设置入口图标', 0, 26, 100, 100).addComponent(Sprite);
        settingsIcon.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/settings/icon/spriteFrame', SpriteFrame, (e, f) => { if (!e && f && isValid(settingsIcon, true)) settingsIcon.spriteFrame = f; });
        this.navCaption(settingsBtn, '设置', 0);
        settingsBtn.on(Node.EventType.TOUCH_END, () => this.open('settings'), this);

        // 萌宠训练营入口：位于左侧「设置」正下方
        const sportsBtn = this.uiNode(this.ui, '萌宠训练营入口', -390, 152, 190, 174);
        this.intercept(sportsBtn); this.pressFeedback(sportsBtn);
        const sportsIcon = this.uiNode(sportsBtn, '训练营入口图标', 0, 26, 104, 104).addComponent(Sprite);
        sportsIcon.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/sports/sport-hub/spriteFrame', SpriteFrame, (e, f) => { if (!e && f && isValid(sportsIcon, true)) sportsIcon.spriteFrame = f; });
        this.navCaption(sportsBtn, '训练营', 0);
        sportsBtn.on(Node.EventType.TOUCH_END, () => this.open('sports'), this);

        // GM 预览调试悬浮入口：仅在 enableGm=true 时创建，默认隐藏，连续点击屏幕 5 下后显示；Release(enableGm=false) 彻底不创建且点击无效
        if (this.enableGm) {
            const gm = this.uiNode(this.ui, 'GM调试入口', -440, 730, 104, 46);
            const gmg = gm.addComponent(Graphics);
            gmg.fillColor = new Color(92, 58, 36, 215); gmg.strokeColor = this.color('#F5C86B'); gmg.lineWidth = 3;
            gmg.roundRect(-52, -23, 104, 46, 23); gmg.fill(); gmg.stroke();
            const gmLbl = this.text(gm, 'GM 调试', 0, 0, 96, 36, 20, '#FFF6DC');
            gmLbl.isBold = true; gmLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            this.intercept(gm); this.pressVisualFeedback(gm, gm.children.slice());
            gm.on(Node.EventType.TOUCH_END, () => this.toggleGmPanel(), this);
            gm.active = false;
            if (typeof window !== 'undefined' && window.addEventListener) {
                window.addEventListener('pointerdown', this.onGmScreenTap, { passive: true });
            }
            input.on(Input.EventType.TOUCH_START, this.onGmScreenTap, this);
        }

        this.layout(); this.renderHeader(); this.renderNav(); this.refreshTaskRedDots();
    }

    private uiNode(parent: Node, name: string, x: number, y: number, w: number, h: number): Node {
        const n = new Node(name); n.layer = Layers.Enum.UI_2D; parent.addChild(n); n.setPosition(x, y, 0);
        n.addComponent(UITransform).setContentSize(w, h); return n;
    }
    private async skin(n: Node, key: string) {
        const size = n.getComponent(UITransform)!.contentSize;
        const background = this.uiNode(n, '皮肤', 0, 0, size.width, size.height);
        background.setSiblingIndex(0);
        const sprite = background.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.type = Sprite.Type.SLICED;
        let loading = this.skins.get(key);
        if (!loading) {
            loading = new Promise<SpriteFrame | null>(resolve => {
                resources.load('art/skin/' + key + '/spriteFrame', SpriteFrame, (error, frame) => resolve(error ? null : frame));
            });
            this.skins.set(key, loading);
        }
        const frame = await loading;
        if (!frame || !isValid(this, true) || !isValid(n, true) || !isValid(background, true) || !isValid(sprite, true)) return;
        sprite.spriteFrame = frame;
        n.getComponent(Graphics)?.clear();
    }
    private card(n: Node, fill = C.cream, radius = 28) {
        const size = n.getComponent(UITransform)!.contentSize;
        const g = n.getComponent(Graphics) || n.addComponent(Graphics); g.clear(); g.fillColor = this.color(fill);
        g.roundRect(-size.width / 2, -size.height / 2, size.width, size.height, radius); g.fill();
        if (n.name === '友好相遇' || n.name === '已获得' || n.name === '数值' || n.name === '每日任务面板' || n.name.startsWith('每日任务-')) return;
        const key = n.name === '底栏' ? (this.petSelected && (this.page === 'pet' || this.page === 'bag') ? 'dock' : 'navdock') : n.name === '顶栏' || n.name === '宠物状态' ? 'status' :
            n.name === '操作卡片' ? 'panel' : size.height <= 24 ? 'trough' :
            n.parent === this.bottom || size.width / size.height < 2 ? 'tile' : 'button';
        void this.skin(n, key);
    }
    private intercept(n: Node) {
        n.addComponent(BlockInputEvents);
        const block = (e: EventTouch) => { this.blockedUntil = Date.now() + 350; e.propagationStopped = true; };
        n.on(Node.EventType.TOUCH_START, block, this); n.on(Node.EventType.TOUCH_END, block, this); n.on(Node.EventType.TOUCH_CANCEL, block, this);
    }
    private text(parent: Node, value: string, x: number, y: number, w: number, h: number, font = 28, color = C.ink): Label {
        // 手机竖屏（390~430px）全局小字可读性增强：小字自动放大并加粗，保持 SHRINK 防裁切
        const boost = font <= 16 ? 5 : font <= 20 ? 4 : font <= 24 ? 3 : font <= 27 ? 2 : 0;
        const size = font + boost;
        const boxH = Math.max(h, size + 6);
        const n = this.uiNode(parent, '文字', x, y, w, boxH), l = n.addComponent(Label);
        l.string = value; l.fontSize = size; l.lineHeight = size + 7; l.color = this.color(color);
        if (font <= 26) {
            l.isBold = true;
            l.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        }
        l.horizontalAlign = Label.HorizontalAlign.CENTER; l.verticalAlign = Label.VerticalAlign.CENTER;
        l.overflow = Label.Overflow.SHRINK; return l;
    }
    private button(parent: Node, title: string, x: number, y: number, w: number, h: number, action: () => void, fill = C.green, font = 28) {
        const n = this.uiNode(parent, title, x, y, w, h); this.card(n, fill, 22); this.intercept(n);
        this.text(n, title, 0, 0, w - 18, h - 8, font, C.ink);
        this.pressFeedback(n);
        n.on(Node.EventType.TOUCH_END, (event: EventTouch) => { event.propagationStopped = true; this.blockedUntil = Date.now() + 350; SoundManager.playSfx('click'); action(); }, this);
        return n;
    }
    private clearRecruitBackground() {
        if (this.recruitBackground && isValid(this.recruitBackground, true)) {
            this.recruitBackground.active = false;
            this.recruitBackground.removeFromParent();
            this.recruitBackground.destroy();
        }
        this.recruitBackground = null;
        this.recruitLabels = []; this.recruitProgress = null; this.recruitBadge = null; this.recruitResult = null;
    }
    private clear(n: Node) {
        if (n === this.ui) this.clearRecruitBackground();
        for (const child of n.children.slice()) { child.active = false; child.removeFromParent(); child.destroy(); }
        n.getComponent(Graphics)?.clear();
    }
    private pressFeedback(n: Node) {
        // 命中区域、文字和底栏不动，只相对图标原有缩放播放反馈。
        const baseScales = new Map<Node, Vec3>();
        const animate = (scale: number, duration: number) => {
            const target = n.children.find(child => child.name === '照顾图标' || (child.name.startsWith('主城素材-') && !child.name.endsWith('selected') && !child.name.includes('label')));
            if (!target) return;
            if (!baseScales.has(target)) baseScales.set(target, target.scale.clone());
            const base = baseScales.get(target)!;
            Tween.stopAllByTarget(target);
            tween(target).to(duration, { scale: new Vec3(base.x * scale, base.y * scale, base.z) }, { easing: 'quadOut' }).start();
        };
        n.on(Node.EventType.TOUCH_START, () => animate(0.94, 0.06), this);
        n.on(Node.EventType.TOUCH_END, () => animate(1, 0.12), this);
        n.on(Node.EventType.TOUCH_CANCEL, () => animate(1, 0.10), this);
        n.on(Node.EventType.NODE_DESTROYED, () => Tween.stopAllByTarget(n));
    }
    private adaptResolution() {
        // 移动端软键盘弹出时会短暂压扁视口高度，编辑期间锁定分辨率策略防止界面突然翻转歪斜
        if (this.activeEditCount > 0) return;
        const frame = view.getFrameSize();
        const policy = frame.width / frame.height < 1080 / 1920 ? ResolutionPolicy.FIXED_WIDTH : ResolutionPolicy.FIXED_HEIGHT;
        if (this.resolutionPolicy === policy) return;
        view.setDesignResolutionSize(1080, 1920, policy);
        this.resolutionPolicy = policy;
    }
    private resolutionPolicy: number | null = null;
    private activeEditCount = 0;

    private resetBrowserViewportScroll() {
        if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
            try { window.scrollTo(0, 0); } catch {}
        }
        if (typeof document !== 'undefined') {
            try {
                if (document.documentElement) {
                    document.documentElement.scrollTop = 0;
                    document.documentElement.scrollLeft = 0;
                }
                if (document.body) {
                    document.body.scrollTop = 0;
                    document.body.scrollLeft = 0;
                }
                const gd = document.getElementById('GameDiv');
                if (gd) { gd.scrollTop = 0; gd.scrollLeft = 0; }
                const ccDiv = document.getElementById('Cocos3dGameContainer');
                if (ccDiv) { ccDiv.scrollTop = 0; ccDiv.scrollLeft = 0; }
            } catch {}
        }
    }

    private alignEditBoxDomInput(editBox: EditBox) {
        if (typeof document === 'undefined' || !isValid(editBox?.node, true)) return;
        const impl = (editBox as unknown as { _impl?: { _edTxt?: HTMLElement } })._impl;
        const el = impl?._edTxt || (document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement ? document.activeElement : null);
        if (!el) return;
        // 将原生 DOM <input> 透明固定在屏内安全点（fontSize=16 防 iOS 自动缩放），
        // 真实输入文字直接由 Cocos 自己的 textLabel 渲染在奶油白框正中央，彻底杜绝任何机型上的文字飘出框外问题！
        el.style.position = 'fixed';
        el.style.transform = 'none';
        el.style.webkitTransform = 'none';
        el.style.transformOrigin = '0 0';
        el.style.left = '50%';
        el.style.top = '30%';
        el.style.bottom = 'auto';
        el.style.right = 'auto';
        el.style.width = '2px';
        el.style.height = '24px';
        el.style.opacity = '0.001';
        el.style.fontSize = '16px';
        el.style.color = 'transparent';
        el.style.caretColor = 'transparent';
        el.style.background = 'transparent';
        el.style.border = 'none';
        el.style.outline = 'none';
        el.style.padding = '0';
        el.style.margin = '0';
        el.style.pointerEvents = 'none';
    }

    private bindEditBoxKeyboardAdaptation(editBox: EditBox) {
        const patchImpl = () => {
            const impl = (editBox as unknown as { _impl?: { _updateMatrix?: () => void; _updateSize?: () => void; _edTxt?: HTMLElement } })._impl;
            if (!impl) return;
            impl._updateMatrix = () => { this.alignEditBoxDomInput(editBox); };
            impl._updateSize = () => { this.alignEditBoxDomInput(editBox); };
            this.alignEditBoxDomInput(editBox);
        };
        patchImpl();
        this.scheduleOnce(() => { if (isValid(editBox?.node, true)) patchImpl(); }, 0);

        let isEditing = false;
        let caretVisible = true;
        const syncCanvasText = () => {
            if (!isValid(editBox?.node, true)) return;
            const txt = editBox.textLabel;
            const ph = editBox.placeholderLabel;
            const val = editBox.string || '';
            if (txt && isValid(txt.node, true)) {
                txt.node.active = true;
                txt.string = isEditing ? (val + (caretVisible ? '|' : ' ')) : val;
            }
            if (ph && isValid(ph.node, true)) {
                ph.node.active = !isEditing && val.length === 0;
            }
        };
        const blinkCaret = () => {
            if (!isEditing || !isValid(editBox?.node, true)) return;
            caretVisible = !caretVisible;
            syncCanvasText();
        };

        const onBegan = () => {
            if (isEditing) return;
            isEditing = true;
            caretVisible = true;
            this.activeEditCount++;
            patchImpl();
            if (this.activeEditCount === 1) {
                try { view.resizeWithBrowserSize(false); } catch {}
            }
            this.resetBrowserViewportScroll();
            syncCanvasText();
            this.schedule(blinkCaret, 0.52);
            if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(() => {
                    if (isValid(this, true) && isEditing) {
                        this.alignEditBoxDomInput(editBox);
                        this.resetBrowserViewportScroll();
                        syncCanvasText();
                    }
                });
            }
            this.scheduleOnce(() => {
                if (isValid(this, true) && isEditing) {
                    this.alignEditBoxDomInput(editBox);
                    this.resetBrowserViewportScroll();
                    syncCanvasText();
                }
            }, 0.12);
        };
        const onChanged = () => {
            if (!isEditing) return;
            caretVisible = true;
            this.alignEditBoxDomInput(editBox);
            syncCanvasText();
        };
        const onEnded = () => {
            if (!isEditing) return;
            isEditing = false;
            this.unschedule(blinkCaret);
            syncCanvasText();
            this.activeEditCount = Math.max(0, this.activeEditCount - 1);
            if (this.activeEditCount === 0) {
                this.resetBrowserViewportScroll();
                this.scheduleOnce(() => {
                    if (!isValid(this, true) || this.activeEditCount > 0) return;
                    try { view.resizeWithBrowserSize(true); } catch {}
                    this.resetBrowserViewportScroll();
                    const size = view.getVisibleSize();
                    if (size.width !== this.width || size.height !== this.height) this.layout();
                }, 0.25);
            }
        };
        editBox.node.on(EditBox.EventType.EDITING_DID_BEGAN, onBegan, this);
        editBox.node.on(EditBox.EventType.TEXT_CHANGED, onChanged, this);
        editBox.node.on(EditBox.EventType.EDITING_DID_ENDED, onEnded, this);
        editBox.node.on(EditBox.EventType.EDITING_RETURN, onEnded, this);
    }

    private chromeBounds() {
        // Cocos 返回的是已转换的 UI 坐标，不能再乘 DPR 或设计缩放。
        const safe = sys.getSafeAreaRect(false);
        const left = Math.max(-this.width / 2, safe.x - this.width / 2);
        const right = Math.min(this.width / 2, safe.x + safe.width - this.width / 2);
        const bottom = Math.max(-this.height / 2, safe.y - this.height / 2);
        let top = Math.min(this.height / 2, safe.y + safe.height - this.height / 2);
        const host = globalThis as unknown as { innerWidth?: number; tap?: { getMenuButtonBoundingClientRect?: () => { bottom: number }; getSystemInfoSync?: () => { windowWidth?: number } } };
        if (host.tap) {
            // 胶囊接口不可用时仍预留 100 CSS px，覆盖截图中位于货币栏下方的胶囊。
            let capsuleBottom = 100;
            let viewportWidth = host.innerWidth || 0;
            try {
                const info = host.tap.getSystemInfoSync?.();
                viewportWidth = info?.windowWidth || viewportWidth;
                const rect = host.tap.getMenuButtonBoundingClientRect?.();
                if (rect && Number.isFinite(rect.bottom) && rect.bottom > 0) capsuleBottom = rect.bottom;
            } catch { /* 宿主接口不可用时使用保守胶囊带。 */ }
            const units = viewportWidth > 0 ? this.width / viewportWidth : this.width / view.getFrameSize().width;
            top = Math.min(top, this.height / 2 - (capsuleBottom + 8) * units);
        }
        return { left, right, bottom, top };
    }

    private layoutChrome() {
        const bounds = this.chromeBounds();
        const center = (bounds.left + bounds.right) / 2;
        const scale = Math.min(1, (bounds.right - bounds.left - 32) / 1080);
        this.top.setScale(scale, scale, 1);
        this.top.setPosition(center, bounds.top - 114 * scale - 12, 0);
        this.bottom.setScale(scale, scale, 1);
        this.bottom.setPosition(center, bounds.bottom + 90 * scale, 0);
        const sideTop = bounds.top - 228 * scale - 24;
        const leftNames = ['庭院布置入口', '每日签到入口', '游戏设置入口', '萌宠训练营入口'];
        const rightNames = ['每日任务入口', '冒险日记入口', '后院纪念角入口'];
        [leftNames, rightNames].forEach((names, side) => names.forEach((name, row) => {
            this.ui.getChildByName(name)?.setPosition(side ? bounds.right - 111 : bounds.left + 111, sideTop - 87 - row * 178, 0);
        }));
    }

    private layoutProfileContent(scale: number) {
        if (!this.sheet) return;
        const viewport = this.sheet.getChildByName('主页安全可视区');
        if (!viewport) return;
        const bounds = this.chromeBounds();
        const top = Math.min(920, (bounds.top - 12) / scale);
        const bottom = Math.max(-920, (bounds.bottom + 12) / scale);
        viewport.setPosition(0, (top + bottom) / 2, 0);
        viewport.getComponent(UITransform)!.setContentSize(1040, top - bottom);
        const content = viewport.getChildByName('主页安全滚动内容')!;
        content.setPosition(0, (top - bottom) / 2, 0);
    }

    private layout() {
        this.adaptResolution();
        const size = view.getVisibleSize(); this.width = size.width; this.height = size.height;
        this.ui.getComponent(UITransform)!.setContentSize(this.width, this.height);
        this.uiCamera.orthoHeight = this.height / 2;
        this.layoutChrome();
        this.ui.getChildByName('GM调试入口')?.setPosition(-Math.min(this.width / 2 - 72, 416), this.height / 2 - 744, 0);
        this.layoutGmPanel();
        if (this.page !== 'home' && Date.now() > this.noticeUntil && this.notice) {
            this.notice.string = '';
            this.notice.node.parent?.getComponent(Graphics)?.clear();
        }
        this.layoutNotice();
        this.refreshYardDebuffBanner();
        this.layoutDialog();
        this.layoutBackground();
        if (this.recruitBackground) {
            const cover = Math.max(this.width / 1080, this.height / 1920);
            this.recruitBackground.getComponent(UITransform)!.setContentSize(1080 * cover, 1920 * cover);
        }
        if (this.worldCamera && !this.worldCamera.node) {
            this.worldCamera.orthoHeight = Math.max(13.0, 13.0 * this.height / 1920);
        }
        if (this.sheet) {
            this.sheet.setPosition(
                0,
                this.page === 'layout' ? -this.height / 2 + 185 : this.page === 'pet' ? -this.height / 2 + 350 : this.page === 'shop' ? -this.height / 2 + 850 : -this.height / 2 + 640,
                0
            );
            if (this.page === 'layout') {
                const lscale = Math.min(1, (this.width - 24) / 1020);
                this.sheet.setScale(lscale, lscale, 1);
            }
            if (this.page === 'recruit') {
                this.sheet.setPosition(0, -10, 0);
                const scale = Math.min(1, (this.width - 40) / 1000, (this.height - 430) / 1560);
                this.sheet.setScale(scale, scale, 1);
            }
            if (this.page === 'album') {
                // 图鉴全屏铺满（与招募页一致覆盖至底部主城导航栏后方，不显示顶栏人物头像与货币）
                this.sheet.setPosition(0, 0, 0);
                const scale = Math.min(this.width / 1080, this.height / 1920);
                this.sheet.setScale(scale, scale, 1);
                const bg = this.sheet.getChildByName('图鉴正式大底板');
                if (bg) {
                    const cover = Math.max(this.width / 1080, this.height / 1920) / scale;
                    bg.getComponent(UITransform)!.setContentSize(1080 * cover, 1920 * cover);
                    const artTop = this.height / (2 * scale);
                    bg.setPosition(0, artTop - 960 * cover, 0);
                    this.sheet.getChildByName('图鉴标题')?.setPosition(0, artTop - 137 * cover, 0);
                }
                const bounds = this.chromeBounds();
                this.sheet.getChildByName('收起图鉴')?.setPosition(Math.min(462, bounds.right / scale - 64), Math.min(832, bounds.top / scale - 64), 0);
        } else if (this.page === 'profile' || this.page === 'login' || this.page === 'loading') {
            this.sheet.setPosition(0, 0, 0);
            const bounds = this.chromeBounds();
            const centerX = this.page === 'profile' ? (bounds.left + bounds.right) / 2 : 0;
            const scale = Math.min(this.width / 1080, this.height / 1920, this.page === 'profile' ? (bounds.right - bounds.left) / 1080 : Infinity);
            this.sheet.setScale(scale, scale, 1);
            this.sheet.setPosition(centerX, 0, 0);
            const bg = this.sheet.getChildByName(this.page === 'profile' ? '宠物主页底板' : this.page === 'loading' ? '加载背景图' : '登录背景图');
            if (bg) {
                // 背景独立 cover，避免为铺满屏幕而把整页交互内容一起裁切。
                const cover = Math.max(this.width / 1080, this.height / 1920) / scale;
                bg.getComponent(UITransform)!.setContentSize(1080 * cover, 1920 * cover);
                bg.setPosition(-centerX / scale, 0, 0);
            }
            if (this.page === 'profile') this.layoutProfileContent(scale);
        } else if (this.page === 'sports') {
            this.sheet.setPosition(0, 0, 0);
            const scale = Math.min(this.width / 1080, this.height / 1920);
            this.sheet.setScale(scale, scale, 1);
            const bg = this.sheet.getChildByName('训练营背景') || this.sheet.getChildByName('赛场背景');
            if (bg) {
                const cover = Math.max(this.width / 1080, this.height / 1920) / scale;
                bg.setScale(cover, cover, 1);
            }
        } else if (this.page === 'adventure') {
                this.sheet.setPosition(0, 0, 0);
                this.sheet.setScale(1, 1, 1);
                const logCard = this.sheet.getChildByName('冒险左上实时日志卡');
                if (logCard) {
                    // 日志位于货币顶栏下方，避免覆盖顶栏与胶囊安全带。
                    const bounds = this.chromeBounds();
                    const topScale = this.top.scale.y;
                    logCard.setPosition(bounds.left + 24 + 185, this.top.position.y - 114 * topScale - 24 - 196, 0);
                }
                const chestBox = this.sheet.getChildByName('冒险右侧宝箱区');
                if (chestBox) chestBox.setPosition(Math.min(this.width / 2 - 122, 386), -this.height / 2 + 520, 0);
            } else if (this.page === 'shop' || this.page === 'daily' || this.page === 'signin' || this.page === 'settings' || this.page === 'bag' || this.page === 'diary' || this.page === 'memorial') {
                this.sheet.setPosition(0, this.page === 'shop' ? -6 : -10, 0);
            }
            if (this.page === 'shop' || this.page === 'daily' || this.page === 'signin' || this.page === 'settings' || this.page === 'bag' || this.page === 'diary' || this.page === 'memorial') {
                const pw = (this.page === 'daily' || this.page === 'signin' || this.page === 'settings') ? 1024 : this.page === 'shop' ? 960 : 921;
                const ph = (this.page === 'daily' || this.page === 'signin' || this.page === 'settings') ? 1400 : this.page === 'shop' ? 1260 : 1390;
                const maxScale = this.page === 'shop' ? 1.06 : 1;
                const padW = this.page === 'shop' ? 24 : 40;
                const padH = this.page === 'shop' ? 370 : 420;
                const scale = Math.min(maxScale, (this.width - padW) / pw, (this.height - padH) / ph);
                this.sheet.setScale(scale, scale, 1);
            }
        }
    }
    private loadPetAvatar(skinKey: string): Promise<SpriteFrame | null> {
        let loading = this.petAvatars.get(skinKey);
        if (!loading) {
            loading = new Promise<SpriteFrame | null>(resolve => {
                resources.load('pets/avatars/' + skinKey + '/spriteFrame', SpriteFrame, (error, frame) => {
                    if (!isValid(this, true)) { resolve(null); return; }
                    resolve(error || !frame ? null : frame);
                });
            });
            this.petAvatars.set(skinKey, loading);
        }
        return loading;
    }

    private petAvatar(parent: Node, id: number, x: number, y: number, size: number, locked = false) {
        const b = BREEDS[id];
        const n = this.uiNode(parent, '伙伴头像-' + b.kind + '-' + id, x, y, size, size);
        const g = n.addComponent(Graphics);
        g.fillColor = this.color(locked ? '#9CA2AC' : C.cream); g.circle(0, 0, size * 0.48); g.fill();
        // 同步创建头像图层，异步只赋值 spriteFrame，避免刷新时节点增删引起界面跳动。
        const art = this.uiNode(n, '伙伴头像图', 0, 0, size, size);
        const sprite = art.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        // 未解锁采用柔和灰调而非纯黑，保留宠物轮廓与表情辨识度。
        sprite.color = locked ? new Color(156, 162, 172, 240) : this.color(C.white);
        void this.loadPetAvatar(b.skin).then(frame => {
            if (!frame || !isValid(this, true) || !isValid(sprite, true)) return;
            sprite.spriteFrame = frame;
            if (isValid(g, true)) g.clear();
        });
        if (locked) {
            const overlay = this.uiNode(n, '未解锁遮罩', 0, 0, size, size), mask = overlay.addComponent(Graphics);
            // 柔和半透明灰雾遮罩，完整覆盖圆形边缘且能清晰看到底层宠物造型。
            mask.fillColor = new Color(108, 114, 126, 78); mask.circle(0, 0, size * 0.495); mask.fill();
            // 精致小锁置于右下角徽章位，不遮挡小猫小狗脸蛋。
            const lx = size * 0.27, ly = -size * 0.27, lr = size * 0.17;
            mask.fillColor = new Color(64, 72, 86, 215); mask.circle(lx, ly, lr); mask.fill();
            mask.strokeColor = this.color('#FFF0C8'); mask.lineWidth = Math.max(2, size * 0.028);
            mask.arc(lx, ly + lr * 0.20, lr * 0.36, 0, Math.PI, false); mask.stroke();
            mask.fillColor = this.color('#F5C86B'); mask.roundRect(lx - lr * 0.48, ly - lr * 0.56, lr * 0.96, lr * 0.72, lr * 0.16); mask.fill();
            mask.fillColor = this.color('#5C3B1E'); mask.circle(lx, ly - lr * 0.20, lr * 0.13); mask.fill();
        }
        return n;
    }

    private headerArt(parent: Node, key: string) {
        const image = this.uiNode(parent, '顶部素材-' + key, 0, 0, parent.getComponent(UITransform)!.width, parent.getComponent(UITransform)!.height);
        const sprite = image.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/header/' + key + '/spriteFrame', SpriteFrame, (error, frame) => {
            if (!error && frame && isValid(sprite, true)) sprite.spriteFrame = frame;
        });
    }

    private headerText(parent: Node, value: string, x: number, y: number, w: number, h: number, font: number) {
        const label = this.text(parent, value, x, y, w, h, font, '#58351D');
        label.isBold = true; label.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        label.enableOutline = true; label.outlineColor = this.color('#FFF2CC'); label.outlineWidth = 1.5;
        return label;
    }

    private currencyPlus(parent: Node, currency: 'gems' | 'coins', x: number) {
        const plus = this.uiNode(parent, '加号-' + currency, x, 0, 76, 90);
        plus.getComponent(UITransform)!.setContentSize(48, 49);
        this.headerArt(plus, 'plus');
        const art = plus.children[0];
        const animate = (scale: number, duration: number) => {
            Tween.stopAllByTarget(art);
            tween(art).to(duration, { scale: new Vec3(scale, scale, 1) }, { easing: 'backOut' }).start();
        };
        this.intercept(plus);
        plus.on(Node.EventType.TOUCH_START, () => animate(0.86, 0.07), this);
        plus.on(Node.EventType.TOUCH_CANCEL, () => animate(1, 0.14), this);
        plus.on(Node.EventType.TOUCH_END, () => animate(1, 0.16), this);
        plus.on(Node.EventType.TOUCH_END, () => {
            if (currency === 'coins') this.showCoinDialog();
            else this.showGemDialog();
        }, this);
    }

    private closeDialog() {
        this.nightThiefTarget = null;
        SoundManager.stopTransientSfx();
        if (!this.dialog) return;
        const wasEditing = this.activeEditCount > 0;
        this.activeEditCount = 0;
        this.dialog.active = false;
        this.dialog.removeFromParent();
        this.dialog.destroy();
        this.dialog = null;
        this.blockedUntil = Date.now() + 350;
        if (wasEditing) {
            this.resetBrowserViewportScroll();
            this.scheduleOnce(() => {
                if (!isValid(this, true) || this.activeEditCount > 0) return;
                try { view.resizeWithBrowserSize(true); } catch {}
                this.resetBrowserViewportScroll();
                const size = view.getVisibleSize();
                if (size.width !== this.width || size.height !== this.height) this.layout();
            }, 0.25);
        }
    }

    private layoutDialog() {
        if (!this.dialog) return;
        this.dialog.getComponent(UITransform)!.setContentSize(this.width, this.height);
        const shade = this.dialog.getComponent(Graphics)!;
        shade.clear(); shade.fillColor = new Color(0, 0, 0, 165);
        shade.rect(-this.width / 2, -this.height / 2, this.width, this.height); shade.fill();
        const panel = this.dialog.getChildByName('通用弹窗面板') || this.dialog.getChildByName('更换头像面板');
        if (!panel) return;
        const bounds = this.chromeBounds();
        const safeW = Math.max(320, bounds.right - bounds.left - 32);
        const safeH = Math.max(320, bounds.top - bounds.bottom - 32);
        const panelHeight = panel.getComponent(UITransform)!.height;
        const panelWidth = panel.getComponent(UITransform)!.width;
        const scale = Math.min(1, safeW / panelWidth, safeH / panelHeight);
        panel.setScale(scale, scale, 1);
        const centerX = (bounds.left + bounds.right) / 2;
        const baseY = (bounds.top + bounds.bottom) / 2;
        panel.setPosition(centerX, baseY, 0);
    }

    private showDialog(title: string, body: string,
        actions: [DialogAction] | [DialogAction, DialogAction],
        reward?: { amount: number; currency: Currency; description: string }) {
        if (this.dialog) return;
        const overlay = this.uiNode(this.ui, '通用弹窗遮罩', 0, 0, this.width, this.height);
        this.dialog = overlay;
        overlay.addComponent(Graphics); this.intercept(overlay);
        const ratio = 900 / 1116;
        const panel = this.uiNode(overlay, '通用弹窗面板', 0, 0, 900, 904 * ratio);
        this.intercept(panel);
        const art = this.uiNode(panel, '弹窗底板', 0, 0, 900, 904 * ratio);
        const sprite = art.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/dialog/panel/spriteFrame', SpriteFrame, (error, frame) => {
            if (!error && frame && isValid(sprite, true)) sprite.spriteFrame = frame;
        });
        // Pillow行列检测：1116×904底板的连续浅色内框为[78,370]–[1038,770]。
        // 标题独立落在猫狗中间的木牌（源图中央 y=260..300），不占正文内区。
        // 内容整体上移35设计单位；金币、钻石及其他通用弹窗共用布局。
        const content = this.uiNode(panel, '弹窗安全内容', 0, (452 - 572.5) * ratio + 35, 896 * ratio, 395 * ratio);
        const heading = this.headerText(panel, title, 0, (452 - 226) * ratio, 460 * ratio, 62 * ratio, 40);
        heading.node.name = '弹窗独立标题';
        const bodyLabel = this.text(content, body, 0, reward ? 47 : 48, 840 * ratio, reward ? 30 : 210, reward ? 28 : 30, '#4E2F1A');
        bodyLabel.node.name = '弹窗正文';
        if (!reward) {
            bodyLabel.isBold = true;
            bodyLabel.lineHeight = 34;
            bodyLabel.enableOutline = true; bodyLabel.outlineColor = this.color('#FFF8E2'); bodyLabel.outlineWidth = 2;
        }
        if (reward) {
            bodyLabel.lineHeight = 30;
            const row = this.uiNode(content, '弹窗奖励行', 0, 9, 124, 36);
            const amount = this.headerText(row, String(reward.amount), -24, 0, 76, 36, 32);
            amount.node.name = '弹窗奖励数量';
            const isCoin = reward.currency === 'coins';
            const icon = this.uiNode(row, isCoin ? '弹窗奖励金币' : '弹窗奖励钻石', 43, 0, 38, 38 * (isCoin ? 348 / 341 : 315 / 353));
            const rewardSprite = icon.addComponent(Sprite); rewardSprite.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load('art/header/' + (isCoin ? 'coin-icon' : 'diamond-icon') + '/spriteFrame', SpriteFrame, (error, frame) => {
                if (error || !frame || !isValid(this, true) || !isValid(icon, true) || !isValid(rewardSprite, true)) return;
                rewardSprite.spriteFrame = frame;
                icon.getComponent(UITransform)!.setContentSize(38, 38 * frame.rect.height / frame.rect.width);
            });
            const description = this.text(content, reward.description, 0, -27, 840 * ratio, 25, 24, C.muted);
            description.lineHeight = 25;
            description.node.name = '弹窗任务说明';
        }
        actions.forEach((action, i) => {
            const x = actions.length === 1 ? 0 : (i === 0 ? -230 : 230) * ratio;
            const button = this.shopArt(content, 'buy', x, -160 * ratio, 380 * ratio, 380 * ratio * 120 / 321);
            button.name = '弹窗按钮-' + action.title;
            if (action.cost) {
                this.headerText(button, action.title, -52, 0, 150, 50 * ratio, 26);
                this.addPriceTag(button, action.cost.currency, action.cost.amount, 62, 0, 28);
            } else {
                this.headerText(button, action.title, 0, 0, 300 * ratio, 50 * ratio, 28);
            }
            this.shopButton(button, action.run);
        });
        const close = this.shopArt(panel, 'close', 480 * ratio, (452 - 270) * ratio, 71 * ratio, 72 * ratio);
        this.shopButton(close, () => this.closeDialog());
        this.layoutDialog();
    }

    /** 通用「货币图标 + 数字」价格标签：所有涉及金币/钻石消耗或获得的按钮与面板统一使用 */
    private addPriceTag(parent: Node, currency: Currency, amount: number, x: number, y: number, size = 30, textColor: string = '#FFFFFF') {
        const tag = this.uiNode(parent, '价格标签-' + currency, x, y, size * 3.8, size + 6);
        const icon = this.uiNode(tag, '价格图标', -size * 1.0, 0, size, size);
        const sp = icon.addComponent(Sprite); sp.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/header/' + (currency === 'coins' ? 'coin-icon' : 'diamond-icon') + '/spriteFrame', SpriteFrame, (e, f) => {
            if (!e && f && isValid(sp, true) && isValid(icon, true)) {
                sp.spriteFrame = f;
                const asp = f.rect.width / Math.max(1, f.rect.height);
                icon.getComponent(UITransform)!.setContentSize(asp >= 1 ? size : size * asp, asp >= 1 ? size / asp : size);
            }
        });
        const lbl = this.text(tag, String(amount), size * 0.72, 0, size * 2.5, size + 8, Math.round(size * 1.06), textColor);
        lbl.isBold = true; lbl.horizontalAlign = Label.HorizontalAlign.LEFT; lbl.node.name = '价格数字';
        lbl.enableOutline = true; lbl.outlineColor = this.color('#5B3412'); lbl.outlineWidth = 2.5;
        return tag;
    }

    /** 浮动图标+数字获得/消耗提示（大字号动态加宽，杜绝缩小看不清），自动上浮淡出 */
    public showRewardToast(rewards: RewardGrantItem[], label = '获得') {
        if (label.includes('自动使用') && this.data?.settings?.floatToast === false) return;
        const list = rewards.filter(r => r.amount !== 0).slice(0, 4);
        if (!list.length || !this.ui || !isValid(this.ui, true)) return;
        const old = this.ui.getChildByName('浮动奖励提示');
        if (old && isValid(old, true)) { old.active = false; old.removeFromParent(); old.destroy(); }
        const labelW = Math.max(116, Math.min(340, label.length * 36 + 28));
        const cellW = 180, w = Math.min(980, labelW + 26 + list.length * cellW), h = 92;
        const pill = this.uiNode(this.ui, '浮动奖励提示', 0, this.height / 2 - 380, w, h);
        const g = pill.addComponent(Graphics);
        g.fillColor = new Color(68, 40, 20, 244); g.roundRect(-w / 2, -h / 2, w, h, 30); g.fill();
        g.strokeColor = this.color('#F5CC6C'); g.lineWidth = 3.5; g.roundRect(-w / 2, -h / 2, w, h, 30); g.stroke();
        const l = this.text(pill, label, -w / 2 + 16 + labelW / 2, 0, labelW, 52, 34, '#FFE896');
        l.isBold = true; l.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        l.enableOutline = true; l.outlineColor = this.color('#3B200B'); l.outlineWidth = 3;
        list.forEach((rw, i) => {
            const x = -w / 2 + 20 + labelW + i * cellW + cellW / 2 - 8;
            if (rw.kind === 'coins' || rw.kind === 'gems') {
                this.addPriceTag(pill, rw.kind, rw.amount, x, 0, 40, '#FFF8E2');
            } else {
                const path = rw.kind === 'item' ? `art/items/${rw.itemId}` : `art/care/${rw.careType === 'food' ? 'feed' : rw.careType === 'soap' ? 'clean' : 'play'}`;
                const ic = this.uiNode(pill, '获得图标', x - 44, 0, 54, 54);
                const sp = ic.addComponent(Sprite); sp.sizeMode = Sprite.SizeMode.CUSTOM;
                resources.load(path + '/spriteFrame', SpriteFrame, (e, f) => { if (!e && f && isValid(sp, true)) sp.spriteFrame = f; });
                const numTxt = rw.amount < 0 ? `${rw.amount}` : `×${rw.amount}`;
                const n = this.text(pill, numTxt, x + 28, 0, 92, 50, 38, rw.amount < 0 ? '#FFD4A8' : '#FFF8E2');
                n.isBold = true; n.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
                n.enableOutline = true; n.outlineColor = this.color('#3B200B'); n.outlineWidth = 3;
            }
        });
        const op = pill.addComponent(UIOpacity); op.opacity = 0;
        pill.setSiblingIndex(this.ui.children.length - 1);
        tween(op).to(0.18, { opacity: 255 }).delay(1.6).to(0.4, { opacity: 0 }).call(() => { if (isValid(pill, true)) pill.destroy(); }).start();
        tween(pill).by(2.2, { position: new Vec3(0, 48, 0) }).start();
    }

    public setRewardedVideoProvider(provider: RewardedVideoProvider | null) {
        if (this.rewardedVideoDestroyed || this.rewardedVideoProvider === provider) return;
        this.rewardedVideoGeneration++;
        if (this.rewardedVideoTimer !== null) clearTimeout(this.rewardedVideoTimer);
        this.rewardedVideoTimer = null;
        this.rewardedVideoPending = false;
        const previous = this.rewardedVideoProvider;
        this.rewardedVideoProvider = provider;
        try { previous?.destroy?.(); } catch {}
    }

    /** 统一激励视频入口：未接入 SDK 时仅提示，不发放任何奖励；接入后完整观看才回调 */
    private requestRewardedAd(onCompleted: () => void, failPrefix: string) {
        if (this.rewardedVideoDestroyed) return;
        if (this.rewardedVideoPending) { this.toast('广告播放中，请勿重复请求'); return; }
        const provider = this.rewardedVideoProvider;
        if (!provider) { this.toast('激励视频暂未接入'); return; }
        const generation = ++this.rewardedVideoGeneration;
        this.rewardedVideoPending = true;
        let settled = false;
        const finish = (result: RewardedVideoResult) => {
            if (settled || generation !== this.rewardedVideoGeneration || this.rewardedVideoDestroyed) return;
            settled = true;
            if (this.rewardedVideoTimer !== null) clearTimeout(this.rewardedVideoTimer);
            this.rewardedVideoTimer = null;
            this.rewardedVideoPending = false;
            if (!isValid(this, true)) return;
            if (result !== 'completed') {
                this.toast(result === 'cancelled' ? '未完整观看广告，' + failPrefix : '广告播放失败，' + failPrefix);
                return;
            }
            onCompleted();
        };
        this.rewardedVideoTimer = setTimeout(() => finish('failed'), 185000);
        try { provider.show(finish); } catch { finish('failed'); }
    }

    /** 通用道具/货币槽位背景图（6 套品质/主题底框：general/heal/gem/epic/coin/rainbow） */
    private itemSlotBg(parent: Node, theme: SlotBgTheme, w: number, h: number, name = '奖励卡底图') {
        const bg = this.uiNode(parent, name, 0, 0, w, h);
        const sp = bg.addComponent(Sprite); sp.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load(`art/ui/item-bg-${theme}/spriteFrame`, SpriteFrame, (e, f) => {
            if (!e && f && isValid(sp, true)) sp.spriteFrame = f;
        });
        return bg;
    }

    /** 6 阶品质槽位底框映射：金币与钻石同为传说璀璨金，其他道具按实际效果总值分配品质阶梯 */
    private itemQualityTheme(def?: ItemDefinition | null): SlotBgTheme {
        if (!def) return 'general';
        const fx = def.effects || {};
        const power = Math.max(0, fx.hunger || 0) + Math.max(0, fx.clean || 0) + Math.max(0, fx.energy || 0)
            + Math.max(0, fx.joy || 0) + Math.max(0, fx.health || 0);
        if (power >= 95) return 'coin';
        if (power >= 75) return 'epic';
        if (power >= 55) return 'gem';
        if (power >= 40) return 'heal';
        return 'general';
    }

    private rewardSlotTheme(rw: RewardGrantItem): SlotBgTheme {
        if (rw.kind === 'gems' || rw.kind === 'coins') return 'coin';
        if (rw.kind === 'care') return 'general';
        return this.itemQualityTheme(findItem(rw.itemId));
    }

    /** 通用图标+数字奖励领取弹窗（金币、钻石、道具统一可视化展示，配通用道具槽位底图与大号清晰字样） */
    public showRewardGrantDialog(title: string, rewards: RewardGrantItem[], subtitle?: string, buttonText = '太棒了') {
        const list = rewards.filter(r => r.amount > 0);
        if (!list.length) return;
        SoundManager.playSfx('reward');
        if (this.dialog) this.closeDialog();
        this.showDialog(title, '', [{ title: buttonText, run: () => this.closeDialog() }]);
        const panel = this.dialog?.getChildByName('通用弹窗面板');
        const content = panel?.getChildByName('弹窗安全内容');
        if (!content) return;
        const bodyNode = content.getChildByName('弹窗正文');
        if (bodyNode) bodyNode.active = false;

        if (subtitle) {
            const sub = this.text(content, subtitle, 0, list.length > 4 ? 136 : 120, 680, 30, 24, '#6E4A2C');
            sub.isBold = true;
            sub.node.name = '奖励弹窗副标题';
        }

        const displayList = list.slice(0, 8);
        const rows = Math.ceil(displayList.length / 4);
        const slotSize = rows === 1 ? 134 : 94;
        const gapX = rows === 1 ? 26 : 52;
        const rowPitch = 128;
        const startY = rows === 1 ? (subtitle ? 26 : 38) : (subtitle ? 68 : 80);

        const strip = this.uiNode(content, '通用奖励图标网格', 0, 0, 680, 300);
        displayList.forEach((rw, idx) => {
            const r = Math.floor(idx / 4);
            const rowCount = Math.min(4, displayList.length - r * 4);
            const c = idx % 4;
            const x = (c - (rowCount - 1) / 2) * (slotSize + gapX);
            const y = startY - r * rowPitch;

            const card = this.uiNode(strip, `奖励图标卡-${idx}`, x, y, slotSize, slotSize);
            this.itemSlotBg(card, this.rewardSlotTheme(rw), slotSize, slotSize, '奖励卡底图');

            // 图标区
            const iconSize = rows === 1 ? 74 : 54;
            const iconY = rows === 1 ? 10 : 8;
            const iconNode = this.uiNode(card, '奖励图标', 0, iconY, iconSize, iconSize);
            const sp = iconNode.addComponent(Sprite); sp.sizeMode = Sprite.SizeMode.CUSTOM;
            let spritePath = '';
            let nameText = '';
            let qtyText = '';
            if (rw.kind === 'coins') {
                spritePath = 'art/header/coin-icon/spriteFrame';
                nameText = '金币';
                qtyText = `+${rw.amount}`;
            } else if (rw.kind === 'gems') {
                spritePath = 'art/header/diamond-icon/spriteFrame';
                nameText = '钻石';
                qtyText = `+${rw.amount}`;
            } else if (rw.kind === 'care') {
                spritePath = `art/care/${rw.careType === 'food' ? 'feed' : rw.careType === 'soap' ? 'clean' : 'play'}/spriteFrame`;
                nameText = rw.careType === 'food' ? '通用食物' : rw.careType === 'soap' ? '清洁包' : '陪玩球';
                qtyText = `×${rw.amount}`;
            } else {
                const def = findItem(rw.itemId);
                spritePath = `art/items/${rw.itemId}/spriteFrame`;
                nameText = def?.name || rw.itemId;
                qtyText = `×${rw.amount}`;
            }
            resources.load(spritePath, SpriteFrame, (err, frame) => {
                if (!err && frame && isValid(sp, true) && isValid(iconNode, true)) {
                    sp.spriteFrame = frame;
                    const aspect = frame.rect.width / Math.max(1, frame.rect.height);
                    const w = aspect >= 1 ? iconSize : iconSize * aspect;
                    const h = aspect >= 1 ? iconSize / aspect : iconSize;
                    iconNode.getComponent(UITransform)!.setContentSize(w, h);
                }
            });

            // 槽位底部醒目大号描边数字（清晰不遮挡图标）
            const qLbl = this.text(card, qtyText, 0, rows === 1 ? -40 : -28, slotSize - 12, rows === 1 ? 34 : 28, rows === 1 ? 28 : 23, C.white);
            qLbl.isBold = true; qLbl.enableOutline = true; qLbl.outlineColor = this.color('#4A2B12'); qLbl.outlineWidth = 3.5;
            qLbl.node.name = '奖励数量';

            // 物品名称置于槽位外下方干净米底上，大号加粗清晰易读
            const nLbl = this.text(card, nameText, 0, rows === 1 ? -86 : -62, slotSize + 36, rows === 1 ? 30 : 26, rows === 1 ? 24 : 20, '#4E2F1A');
            nLbl.isBold = true; nLbl.overflow = Label.Overflow.SHRINK; nLbl.enableWrapText = false;
            nLbl.node.name = '奖励名称';
        });

        // 按钮微调到底部居中，确保名称与按钮之间零重叠
        const okBtn = content.getChildByName('弹窗按钮-' + buttonText);
        if (okBtn) {
            okBtn.setPosition(0, rows === 1 ? -150 : -184);
            if (rows > 1) okBtn.setScale(0.80, 0.80, 1);
        }
    }

    private showGemDialog() {
        this.showDialog('获取钻石', '完整观看广告可获得', [
            { title: '看广告', run: () => this.watchRewardedVideo('gems') },
            { title: '做任务', run: () => this.open('daily') }
        ], { amount: VIDEO_REWARDS.gems, currency: 'gems', description: '也可完成每日照顾与冒险任务，手动领取奖励' });
    }

    private showCoinDialog() {
        this.showDialog('获取金币', '完整观看广告可获得', [
            { title: '看广告', run: () => this.watchRewardedVideo('coins') },
            { title: '去冒险', run: () => this.open('adventure') }
        ], { amount: VIDEO_REWARDS.coins, currency: 'coins', description: '也可前往林间寻宝，每次获得80金币' });
    }

    private showAvatarDialog() {
        if (this.dialog) return;
        const ownedIds = new Set(this.data.pets.map(p => p.id));
        let selectedId = ownedIds.has(this.data.avatar) ? this.data.avatar : (this.data.pets[0]?.id ?? 0);

        const overlay = this.uiNode(this.ui, '通用弹窗遮罩', 0, 0, this.width, this.height);
        this.dialog = overlay;
        overlay.addComponent(Graphics); this.intercept(overlay);

        const panelW = 880, panelH = Math.round(880 * 1154 / 900);
        const panel = this.uiNode(overlay, '更换头像面板', 0, 0, panelW, panelH);
        this.intercept(panel);
        const art = this.uiNode(panel, '更换头像底板', 0, 0, panelW, panelH);
        const sprite = art.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/header/avatar-picker-panel/spriteFrame', SpriteFrame, (error, frame) => {
            if (!error && frame && isValid(sprite, true)) sprite.spriteFrame = frame;
        });

        // 顶部木牌标题（居中落在双爪印之间的弧形木牌上）
        const heading = this.text(panel, '更换头像', 0, 474, 420, 62, 44, '#FFF9E8');
        heading.isBold = true; heading.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        heading.enableOutline = true; heading.outlineColor = this.color('#6D3B18'); heading.outlineWidth = 4;
        heading.node.name = '弹窗独立标题';

        // 右上角关闭按钮
        const close = this.shopArt(panel, 'close', 382, 444, 72, 73);
        this.shopButton(close, () => this.closeDialog());

        // 副标题说明
        const sub = this.text(panel, '点击已解锁伙伴更换头像（已解锁 ' + ownedIds.size + '/' + BREEDS.length + '）', 0, 366, 720, 34, 24, '#7A5130');
        sub.isBold = true; sub.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        // 4列可滚动猫狗头像网格（适配全部 18 只及以上伙伴，未解锁自动灰显并上锁）
        const refreshers: Array<() => void> = [];
        const refreshAll = () => refreshers.forEach(fn => fn());

        const avVpW = 736, avVpH = 612;
        const avVp = this.uiNode(panel, '头像选择视口', 0, 22, avVpW, avVpH);
        avVp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const avRows = Math.ceil(BREEDS.length / 4);
        const avTotalH = Math.max(avVpH, avRows * 196 + 24);
        const avGrid = this.uiNode(avVp, '头像选择网格', 0, avVpH / 2, avVpW, avTotalH);
        avGrid.getComponent(UITransform)!.setAnchorPoint(0.5, 1);
        const avScroll = avVp.addComponent(ScrollView);
        avScroll.content = avGrid; avScroll.horizontal = false; avScroll.vertical = true;
        avScroll.cancelInnerEvents = true; avScroll.elastic = true;

        BREEDS.forEach((breed, idx) => {
            const col = idx % 4, row = Math.floor(idx / 4);
            const x = (col - 1.5) * 172;
            const y = -102 - row * 196;
            const owned = ownedIds.has(breed.id);
            const slot = this.uiNode(avGrid, '头像选项-' + breed.id, x, y, 156, 182);
            const cardBg = slot.addComponent(Graphics);
            this.petAvatar(slot, breed.id, 0, 22, 112, !owned);

            const badgeNode = this.uiNode(slot, '头像状态标', 0, -28, 82, 26);
            const badgeBg = badgeNode.addComponent(Graphics);
            const badgeLbl = this.text(badgeNode, '', 0, 0, 78, 24, 16, C.white);
            badgeLbl.isBold = true; badgeLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

            const nameLbl = this.text(slot, owned ? this.petDisplayName(breed.id) : breed.name, 0, -64, 148, 30, 22, owned ? '#58351D' : '#8A8680');
            nameLbl.isBold = true; nameLbl.overflow = Label.Overflow.CLAMP;
            nameLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

            const redraw = () => {
                const isEquipped = this.data.avatar === breed.id;
                const isSelected = selectedId === breed.id;
                cardBg.clear();
                cardBg.fillColor = this.color(!owned ? '#EDEAE3' : isSelected ? '#FFF3C4' : '#FFFBF0');
                cardBg.strokeColor = this.color(!owned ? '#C4BCB0' : isSelected ? '#E69924' : isEquipped ? '#38A169' : '#D9BE98');
                cardBg.lineWidth = isSelected ? 4.5 : 2.5;
                cardBg.roundRect(-78, -91, 156, 182, 20);
                cardBg.fill(); cardBg.stroke();

                badgeBg.clear();
                if (!owned) {
                    badgeNode.active = true;
                    badgeBg.fillColor = this.color('#7B828E');
                    badgeBg.roundRect(-38, -13, 76, 26, 13); badgeBg.fill();
                    badgeLbl.string = '未解锁';
                } else if (isEquipped) {
                    badgeNode.active = true;
                    badgeBg.fillColor = this.color('#2F9E44');
                    badgeBg.roundRect(-38, -13, 76, 26, 13); badgeBg.fill();
                    badgeLbl.string = '使用中';
                } else if (isSelected) {
                    badgeNode.active = true;
                    badgeBg.fillColor = this.color('#E08E1B');
                    badgeBg.roundRect(-38, -13, 76, 26, 13); badgeBg.fill();
                    badgeLbl.string = '已选中';
                } else {
                    badgeNode.active = false;
                }
            };
            refreshers.push(redraw);
            redraw();

            this.intercept(slot); this.pressVisualFeedback(slot);
            slot.on(Node.EventType.TOUCH_END, () => {
                if (!owned) {
                    this.toast('尚未解锁「' + breed.name + '」，请先通过招募获得！');
                    return;
                }
                selectedId = breed.id;
                refreshAll();
            }, this);
        });

        // 底部确认 / 取消按钮
        const okBtn = this.shopArt(panel, 'buy', -158, -396, 270, 270 * 120 / 321);
        okBtn.name = '弹窗按钮-确认更换';
        this.headerText(okBtn, '确认更换', 0, 0, 220, 44, 28);
        this.shopButton(okBtn, () => {
            if (!ownedIds.has(selectedId)) return;
            if (this.data.avatar === selectedId) {
                this.closeDialog();
                return;
            }
            this.data.avatar = selectedId;
            if (this.persist()) {
                this.renderHeader();
                if (this.page === 'album' && this.profilePetId !== null) this.refreshProfileInPlace();
                this.closeDialog();
                this.toast('已更换头像为「' + this.petDisplayName(selectedId) + '」');
            }
        });

        const cancelBtn = this.shopArt(panel, 'buy', 158, -396, 270, 270 * 120 / 321);
        cancelBtn.name = '弹窗按钮-取消';
        this.headerText(cancelBtn, '取消', 0, 0, 220, 44, 28);
        this.shopButton(cancelBtn, () => this.closeDialog());

        this.layoutDialog();
    }

    private watchRewardedVideo(currency: Currency) {
        const currencyName = currency === 'coins' ? '金币' : '钻石';
        const amount = VIDEO_REWARDS[currency];
        this.requestRewardedAd(() => {
            if (this.data[currency] > 100000000 - amount) { this.toast(currencyName + '接近存储上限，无法领取本次奖励'); return; }
            const balance = this.data[currency], lastSeen = this.data.lastSeen, dirty = this.dirty;
            this.data[currency] += amount;
            if (!this.persist()) {
                this.data[currency] = balance; this.data.lastSeen = lastSeen; this.dirty = dirty;
                this.toast('奖励保存失败，已回滚本次' + currencyName + '奖励');
                return;
            }
            this.renderHeader();
            this.showRewardGrantDialog('获得广告奖励', [{ kind: currency, amount }], '完整观看广告，奖励已到账！');
        }, '未获得' + currencyName);
    }

    private renderHeader() {
        if (this.header && isValid(this.header.profile, true)) {
            const h = this.header;
            const lvInfo = calcPlayerLevelInfo(this.data.xp);
            h.level.string = lvInfo.maxed ? 'Lv.' + lvInfo.level + ' MAX' : 'Lv.' + lvInfo.level;
            h.xp.string = lvInfo.maxed ? 'MAX' : `${lvInfo.currentXp} / ${lvInfo.needXp}`;
            h.fill.fillRange = lvInfo.progress;
            h.gems.string = String(this.data.gems);
            h.coins.string = String(this.data.coins);
            if (h.avatar !== this.data.avatar) {
                h.profile.getChildByName('伙伴头像-' + BREEDS[h.avatar].kind + '-' + h.avatar)?.destroy();
                this.petAvatar(h.profile, this.data.avatar, -161, 0, 126);
                h.profile.children[h.profile.children.length - 1].setSiblingIndex(0);
                h.avatar = this.data.avatar;
            }
            return;
        }
        this.top.getComponent(UITransform)!.setContentSize(1024, 228);
        if (!this.top.getComponent(BlockInputEvents)) this.intercept(this.top);
        const lvInfo = calcPlayerLevelInfo(this.data.xp);
        const profile = this.uiNode(this.top, '头像等级经验', -276, 17, 470, 150);
        // profile.png 圆形透明窗口为 112.2×115.3（中心 x=-161.2），头像设为 126 严丝合缝铺满无缺口。
        this.petAvatar(profile, this.data.avatar, -161, 0, 126);
        this.headerArt(profile, 'profile');
        this.intercept(profile);
        profile.on(Node.EventType.TOUCH_END, () => this.showAvatarDialog(), this);
        const levelLabel = this.headerText(profile, lvInfo.maxed ? 'Lv.' + lvInfo.level + ' MAX' : 'Lv.' + lvInfo.level, -32, 25, 136, 36, 26);
        const track = this.uiNode(profile, '独立经验槽', 65, -17, 290, 50);
        this.headerArt(track, 'xp-track');
        // Both sprites share the exact canvas; xp-fit alpha is the trough's inner contour.
        const bar = this.uiNode(profile, '顶部经验进度', 65, -17, 290, 50);
        const fill = bar.addComponent(Sprite); fill.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/header/xp-fit/spriteFrame', SpriteFrame, (error, frame) => {
            if (error || !frame || !isValid(fill, true)) return;
            // FILLED UV updates require a valid frame in Creator 3.8.8.
            fill.spriteFrame = frame;
            fill.type = Sprite.Type.FILLED; fill.fillType = Sprite.FillType.HORIZONTAL;
            fill.fillStart = 0; fill.fillRange = calcPlayerLevelInfo(this.data.xp).progress;
        });
        const xpLabel = this.headerText(profile, lvInfo.maxed ? 'MAX' : `${lvInfo.currentXp} / ${lvInfo.needXp}`, 65, -17, 262, 28, 18);
        xpLabel.color = this.color('#FFF8DF'); xpLabel.outlineColor = this.color('#704121'); xpLabel.outlineWidth = 2;
        // Align to the rectangular info plate, not the taller circular avatar rim.
        // Native 1x transforms avoid nested fractional scaling of icons and text.
        const diamond = this.uiNode(this.top, '钻石栏', 83, 28, 220, 81);
        this.headerArt(diamond, 'currency-panel');
        const gemIcon = this.uiNode(diamond, '独立钻石', -78, 0, 60, 53.5); this.headerArt(gemIcon, 'diamond-icon');
        const gemsLabel = this.headerText(diamond, String(this.data.gems), -1, 0, 100, 44, 28);
        this.currencyPlus(diamond, 'gems', 80);
        const coin = this.uiNode(this.top, '金币栏', 333, 28, 220, 81);
        this.headerArt(coin, 'currency-panel');
        const coinIcon = this.uiNode(coin, '独立金币', -78, 0, 56, 57.2); this.headerArt(coinIcon, 'coin-icon');
        const coinsLabel = this.headerText(coin, String(this.data.coins), -1, 0, 100, 44, 28);
        this.currencyPlus(coin, 'coins', 80);
        this.header = { profile, avatar: this.data.avatar, level: levelLabel, xp: xpLabel, fill, gems: gemsLabel, coins: coinsLabel };
    }
    private updateSelectionRing() {
        const actor = this.petSelected && (this.page === 'pet' || this.page === 'bag') ? this.actors.find(a => a.pet.id === this.selected && !a.pet.adventuring && !a.pet.dead && !a.pet.lost && isValid(a.node, true)) : null;
        if (!actor) { if (this.selectionRing) this.selectionRing.active = false; return; }
        if (!this.selectionRing) {
            const ring = new Node('选中宠物光圈'); ring.layer = Layers.Enum.DEFAULT; this.world.addChild(ring);
            const renderer = ring.addComponent(MeshRenderer);
            const mesh = utils.createMesh(primitives.torus(0.62, 0.025, { radialSegments: 8, tubularSegments: 64 }));
            this.meshes.set('selection-ring', mesh); renderer.mesh = mesh;
            const material = new Material(); material.initialize({ effectName: 'builtin-unlit' });
            material.setProperty('mainColor', this.color('#FFE3A1'));
            this.materials.set('selection-ring', material); renderer.setSharedMaterial(material, 0);
            renderer.shadowCastingMode = 0; renderer.receiveShadow = 0;
            this.selectionRing = ring;
        }
        this.selectionRing.active = true;
        const position = actor.node.position;
        this.selectionRing.setPosition(position.x, 0.035, position.z);
    }

    private async loadCareIcon(sprite: Sprite, name: string) {
        let loading = this.careIcons.get(name);
        if (!loading) {
            loading = new Promise<SpriteFrame | null>(resolve => {
                resources.load('art/' + (['feed', 'clean', 'rest', 'play', 'heal', 'bag'].indexOf(name) !== -1 ? 'care/' : 'nav/') + name + '/spriteFrame', SpriteFrame, (error, frame) => resolve(error ? null : frame));
            });
            this.careIcons.set(name, loading);
        }
        const frame = await loading;
        if (frame && isValid(this, true) && isValid(sprite, true)) sprite.spriteFrame = frame;
    }

    private renderCareNav() {
        const items: [string, string, () => void][] = [
            ['feed', '喂养', () => this.care('food')],
            ['clean', '清洁', () => this.care('soap')],
            ['rest', '休息', () => this.care('rest')],
            ['play', '陪玩', () => this.care('toy')],
            ['heal', '治疗', () => this.care('medicine')],
            ['bag', '背包', () => { if (this.page !== 'bag') this.open('bag'); }],
        ];
        void this.navArt(this.bottom, 'dock', 0, 8, 1236, 248);
        items.forEach(([icon, title, action], i) => {
            const button = this.uiNode(this.bottom, '照顾-' + icon, -430 + i * 172, 0, 166, 174);
            this.intercept(button); this.pressFeedback(button);
            void this.navArt(button, 'selected', 0, 4, 142, 146);
            button.getChildByName('主城素材-selected')!.active = this.careSelected === icon;
            const image = this.uiNode(button, '照顾图标', 0, 26, 86, 86).addComponent(Sprite);
            image.sizeMode = Sprite.SizeMode.CUSTOM; void this.loadCareIcon(image, icon);
            void this.navArt(button, 'label' + (i % 5), 0, -48, 146, 48);
            this.headerText(button, title, 0, -48, 136, 38, 28);
            button.on(Node.EventType.TOUCH_END, () => {
                this.careSelected = icon;
                for (const item of this.bottom.children) {
                    const ring = item.getChildByName('主城素材-selected');
                    if (ring) ring.active = item === button;
                }
                action();
            }, this);
        });
    }

    private async navArt(parent: Node, key: string, x: number, y: number, width: number, height: number) {
        const node = this.uiNode(parent, '主城素材-' + key, x, y, width, height);
        const sprite = node.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/nav/' + key + '/spriteFrame', SpriteFrame, (error, frame) => {
            if (error || !frame || !isValid(node, true)) return;
            const ratio = Math.min(width / frame.originalSize.width, height / frame.originalSize.height);
            node.getComponent(UITransform)!.setContentSize(frame.originalSize.width * ratio, frame.originalSize.height * ratio);
            sprite.spriteFrame = frame;
        });
    }

    private navCaption(button: Node, name: string, index: number) {
        void this.navArt(button, 'label' + index, 0, -48, 160, 49);
        const title = this.text(button, name, 0, -48, 148, 40, 30, '#49301E');
        title.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        title.isBold = true;
        title.enableOutline = true;
        title.outlineColor = this.color('#FFF3D5');
        title.outlineWidth = 2;
    }

    private renderNav() {
        const careMode = this.petSelected && (this.page === 'pet' || this.page === 'bag');
        if (careMode && this.bottom.getChildByName('照顾-feed')) {
            for (const button of this.bottom.children) {
                const ring = button.getChildByName('主城素材-selected');
                if (ring) ring.active = button.name === '照顾-' + this.careSelected;
            }
            return;
        }
        const existingHome = this.bottom.getChildByName('导航-home');
        const navPage: Page = this.page === 'profile' ? 'album' : this.page;
        if (!careMode && existingHome) {
            for (const button of this.bottom.children) {
                if (!button.name.startsWith('导航-')) continue;
                const selected = button.getChildByName('主城素材-selected');
                if (selected) selected.active = button.name === '导航-' + navPage;
            }
            return;
        }
        this.clear(this.bottom); if (!this.bottom.getComponent(BlockInputEvents)) this.intercept(this.bottom);
        if (careMode) { this.renderCareNav(); return; }
        void this.navArt(this.bottom, 'dock', 0, 8, 1236, 248);
        const items: [Page, string][] = [['home', '主城'], ['recruit', '招募'], ['adventure', '冒险'], ['album', '图鉴'], ['shop', '商店']];
        items.forEach(([page, name], i) => {
            const active = navPage === page;
            const button = this.uiNode(this.bottom, '导航-' + page, -408 + i * 204, 0, 190, 174);
            this.intercept(button);
            this.pressFeedback(button);
            button.on(Node.EventType.TOUCH_END, () => {
                if (this.page !== page) this.open(page);
            }, this);
            void this.navArt(button, 'selected', 0, 4, 154, 150);
            button.getChildByName('主城素材-selected')!.active = active;
            void this.navArt(button, page, 0, 26, 108, 98);
            this.navCaption(button, name, i);
        });
    }
    private dailyScroll: ScrollView | null = null;
    private dailyScrollOffset = 0;
    private dailyRows = new Map<DailyTaskId | 'pack', (daily: DailyState) => void>();

    private updateDailyRows(daily = this.dailyCandidate().daily) {
        this.dailyRows.forEach(refresh => refresh(daily));
    }

    private animatePanelOpen() {
        const panel = this.sheet;
        if (!panel || !isValid(panel, true)) return;
        const base = panel.scale.clone();
        const opacity = panel.getComponent(UIOpacity) || panel.addComponent(UIOpacity);
        opacity.opacity = 0;
        panel.setScale(base.x * 0.97, base.y * 0.97, base.z);
        tween(opacity).to(0.16, { opacity: 255 }).start();
        tween(panel).to(0.18, { scale: base }, { easing: 'quadOut' }).start();
    }

    private retirePanel(panel: Node) {
        Tween.stopAllByTarget(panel);
        const opacity = panel.getComponent(UIOpacity) || panel.addComponent(UIOpacity);
        Tween.stopAllByTarget(opacity);
        // 退出层不再参与点击；快速切换也不能让旧面板拦截新页面。
        const mute = (node: Node) => {
            node.targetOff(this);
            const blocker = node.getComponent(BlockInputEvents);
            if (blocker) blocker.enabled = false;
            node.children.forEach(mute);
        };
        mute(panel);
        tween(opacity).to(0.10, { opacity: 0 }).call(() => {
            if (isValid(panel, true)) { panel.removeFromParent(); panel.destroy(); }
        }).start();
    }

    private open(page: Page) {
        if (page === this.page && this.sheet && isValid(this.sheet, true) && (page === 'bag' || page === 'shop' || page === 'daily' || page === 'recruit' || page === 'adventure')) {
            if (page === 'recruit') this.updateRecruit();
            else if (page === 'bag') this.updateBag();
            else if (page === 'shop') this.updateShopLabels();
            else if (page === 'adventure') { this.ensureAdventureBackground(); this.updateAdventureLabel(); }
            else this.updateDailyRows();
            return;
        }
        if (this.page === 'daily' && page === 'daily' && this.dailyScroll && isValid(this.dailyScroll, true)) {
            this.dailyScrollOffset = Math.max(0, Math.min(110, this.dailyScroll.getScrollOffset().y));
        } else {
            this.dailyScrollOffset = 0;
        }
        this.clearNightEffects();
        this.brooms.forEach(b => { if (isValid(b.node, true)) b.node.destroy(); });
        this.brooms = [];
        this.dailyScroll = null;
        this.dailyRows.clear();
        this.resetYardGestureState();
        this.closeDialog();
        if (page === 'pet' && this.page === 'pet' && this.sheet?.name === '宠物状态' && isValid(this.sheet, true)) {
            this.petSelected = true;
            this.renderPet(); this.updateSelectionRing(); this.renderNav(); this.layoutNotice();
            return;
        }
        this.clearRecruitBackground();
        if (page !== 'profile') { this.previewViewportNode = null; this.clearProfilePreview(); }
        const prevPage = this.page;
        this.page = page; this.adventureLabel = null;
        const onLoginFlow = page === 'login' || (page === 'settings' && this.settingsReturnPage === 'login');
        SoundManager.setBgmMode(onLoginFlow ? 'none' : page === 'adventure' ? 'adventure' : 'home');
        if (prevPage !== page && page !== 'home' && page !== 'login') SoundManager.playSfx('click');
        if (this.world && isValid(this.world, true)) this.world.active = !onLoginFlow;
        this.syncActorVisibility();
        if (page === 'pet') this.petSelected = true;
        if (page === 'home') { this.petSelected = false; this.careSelected = ''; }
        if (this.sheet) {
            this.retirePanel(this.sheet);
            this.sheet = null;
        }
        this.updateSelectionRing(); this.renderNav();
        if (this.page !== 'home' && Date.now() > this.noticeUntil && this.notice) {
            this.notice.string = '';
            this.notice.node.parent?.getComponent(Graphics)?.clear();
        }
        this.layoutNotice();
        const dailyEntry = this.ui.getChildByName('每日任务入口');
        if (dailyEntry) dailyEntry.active = page === 'home';
        const diaryEntry = this.ui.getChildByName('冒险日记入口');
        if (diaryEntry) diaryEntry.active = page === 'home';
        const layoutEntry = this.ui.getChildByName('庭院布置入口');
        if (layoutEntry) layoutEntry.active = page === 'home';
        const signInEntry = this.ui.getChildByName('每日签到入口');
        if (signInEntry) signInEntry.active = page === 'home';
        const settingsEntry = this.ui.getChildByName('游戏设置入口');
        if (settingsEntry) settingsEntry.active = page === 'home';
        const sportsEntry = this.ui.getChildByName('萌宠训练营入口');
        if (sportsEntry) sportsEntry.active = page === 'home';
        if (page !== 'sports') {
            this.sportMatch = null;
            this.sportHubRefs = null;
        this.clearSportArena3D();
        }
        this.refreshMemorialEntry();
        this.refreshYardDebuffBanner();
        this.applyYardCamera();
        this.refreshTaskRedDots();
        const hideChrome = page === 'login' || page === 'loading' || (page === 'settings' && this.settingsReturnPage === 'login');
        this.refreshGmEntryVisibility();
        if (this.top) this.top.active = !hideChrome && page !== 'album' && page !== 'profile';
        if (this.bottom) this.bottom.active = !hideChrome && page !== 'profile' && page !== 'layout' && page !== 'sports';
        if (page !== 'layout') this.selectedFurnitureUid = null;
        this.syncYardFurniture();
        if (page !== 'adventure') {
            this.clearAdventureBackground();
            this.clearAdventureEventFx();
            this.advChestAura = null; this.advChestSprite = null; this.advChestBadge = null;
            this.advTimerLabel = null;
        }
        if (page === 'login') {
            this.sheet = this.uiNode(this.ui, '登录全屏界面', 0, 0, 1080, 1920);
            this.intercept(this.sheet);
            this.renderLogin();
            this.layout();
            return;
        }
        if (page === 'loading') {
            this.sheet = this.uiNode(this.ui, '加载全屏界面', 0, 0, 1080, 1920);
            this.intercept(this.sheet);
            this.renderLoading();
            this.layout();
            return;
        }
        if (page === 'home') { this.settingsReturnPage = 'home'; this.checkMainCityAlerts(); return; }
        if (page === 'layout') {
            this.sheet = this.uiNode(this.ui, '庭院布置面板', 0, -this.height / 2 + 185, 1020, 350);
            this.intercept(this.sheet);
            this.renderLayoutPanel();
            this.layout();
            return;
        }
        if (page === 'adventure') {
            this.sheet = this.uiNode(this.ui, '冒险挂机全屏层', 0, 0, this.width, this.height);
            this.renderAdventure(); this.layout();
            this.placeAdventureFormation(true);
            if (this.bottom) this.bottom.setSiblingIndex(this.ui.children.length - 1);
            // 若刚切入冒险界面前 4.5 秒内正好发生了冒险事件，立即在对应小猫小狗位置补播特效
            if (this.recentAdvEvent && !this.recentAdvEvent.played && (Date.now() - this.recentAdvEvent.at) <= 4500) {
                this.recentAdvEvent.played = true;
                this.playAdventureEventFx(this.recentAdvEvent.petId, this.recentAdvEvent.type);
            }
            return;
        }
        if (page === 'diary') {
            this.sheet = this.uiNode(this.ui, '冒险日记面板', 0, -10, 921, 1390);
            this.intercept(this.sheet); this.renderAdventureDiary(); this.layout(); this.animatePanelOpen(); return;
        }
        if (page === 'memorial') {
            this.sheet = this.uiNode(this.ui, '后院纪念角面板', 0, -10, 921, 1390);
            this.intercept(this.sheet); this.renderMemorialCorner(); this.layout(); this.animatePanelOpen(); return;
        }
        if (page === 'sports') {
            this.sheet = this.uiNode(this.ui, '萌宠训练营全屏层', 0, 0, this.width, this.height);
            this.intercept(this.sheet); this.renderSportsHub(); this.layout(); return;
        }
        if (page === 'recruit') {
            this.sheet = this.uiNode(this.ui, '招募面板', 0, 0, 1000, 1560);
            this.intercept(this.sheet); this.renderRecruit(); this.layout(); this.animatePanelOpen(); return;
        }
        if (page === 'bag') {
            this.sheet = this.uiNode(this.ui, '背包面板', 0, -10, 921, 1390);
            this.intercept(this.sheet); this.renderBag(); this.layout(); this.animatePanelOpen(); return;
        }
        if (page === 'daily') {
            this.sheet = this.uiNode(this.ui, '每日任务面板', 0, -10, 1024, 1400);
            this.intercept(this.sheet); this.renderDaily(); this.layout(); this.animatePanelOpen(); return;
        }
        if (page === 'signin') {
            this.sheet = this.uiNode(this.ui, '每日签到面板', 0, -10, 1024, 1400);
            this.intercept(this.sheet); this.renderSignIn(); this.layout(); this.animatePanelOpen(); return;
        }
        if (page === 'settings') {
            this.sheet = this.uiNode(this.ui, '游戏设置面板', 0, -10, 1024, 1400);
            this.intercept(this.sheet); this.renderSettings(); this.layout(); this.animatePanelOpen(); return;
        }
        if (page === 'shop') {
            this.sheet = this.uiNode(this.ui, '商店摊位', 0, -this.height / 2 + 850, 900, 1300);
            this.intercept(this.sheet); this.renderShop(); this.layout(); this.animatePanelOpen(); return;
        }
        if (page === 'album') {
            this.sheet = this.uiNode(this.ui, '伙伴图鉴面板', 0, 0, 1080, 1920);
            this.intercept(this.sheet); this.renderAlbum(); this.layout();
            if (this.bottom) this.bottom.setSiblingIndex(this.ui.children.length - 1);
            this.animatePanelOpen(); return;
        }
        if (page === 'profile') {
            this.sheet = this.uiNode(this.ui, '宠物主页面板', 0, 0, 1080, 1920);
            this.intercept(this.sheet); this.renderProfile(); this.layout(); this.animatePanelOpen(); return;
        }
        if (page === 'pet') {
            this.sheet = this.uiNode(this.ui, '宠物状态', 0, -this.height / 2 + 356, 960, 334);
            this.headerArt(this.sheet, 'pet-status-pill'); this.intercept(this.sheet);
            const goProfile = this.uiNode(this.sheet, '宠物状态进主页', 332, 82, 118, 42);
            const gpb = goProfile.addComponent(Graphics);
            gpb.fillColor = this.color('#FFD666'); gpb.strokeColor = this.color('#8A562C'); gpb.lineWidth = 2.5;
            gpb.roundRect(-59, -21, 118, 42, 21); gpb.fill(); gpb.stroke();
            const gpl = this.text(goProfile, '主页 ›', 0, 0, 108, 30, 21, '#5B3418');
            gpl.isBold = true; gpl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            this.intercept(goProfile); this.pressVisualFeedback(goProfile, goProfile.children.slice());
            goProfile.on(Node.EventType.TOUCH_END, () => this.openProfile(this.selected), this);
            this.renderPet();
            this.animatePanelOpen();
            return;
        }
        this.sheet = this.uiNode(this.ui, '操作卡片', 0, -this.height / 2 + 640, 1024, 866); this.card(this.sheet); this.intercept(this.sheet);
        const titles: Record<string, string> = { pet: this.petDisplayName(this.selected) + '的小日常', recruit: '遇见新的毛茸茸', adventure: '任务区 · 林间寻宝', album: '伙伴图鉴', shop: '庭院补给铺', bag: '我的背包' };
        this.text(this.sheet, titles[page], -60, 363, 760, 64, 40);
        this.button(this.sheet, '收起', 405, 363, 150, 66, () => this.open('home'), C.pale, 27);
        if (page === 'adventure') this.renderAdventure();
        this.animatePanelOpen();
    }

    private renderPet() {
        const p = this.data.pets.find(v => v.id === this.selected && !v.dead);
        if (!p || !this.sheet) return;

        // 顶部信息行：宠物名字 + 真实阶位星级图标 + 彩色性格标签 + 生病/疲惫警示标签
        const hdrName = '状态卡顶部信息行';
        const dispName = this.petDisplayName(this.selected);
        const trait = PET_TRAITS[p.trait];
        const statusFlag = p.health < 30 ? '生病中' : p.energy <= 0 ? '疲惫' : '';
        const hdrKey = `${p.id}|${dispName}|${p.star}|${p.trait}|${statusFlag}`;
        const existingHdr = this.sheet.getChildByName(hdrName);
        if (!existingHdr || (existingHdr as any)._hdrKey !== hdrKey) {
            if (existingHdr) existingHdr.destroy();
            const hdr = this.uiNode(this.sheet, hdrName, 0, 82, 540, 44);
            (hdr as any)._hdrKey = hdrKey;
            const nameW = Math.min(168, Math.max(76, dispName.length * 27 + 6));
            const nameLeft = -134;
            const nameLbl = this.text(hdr, dispName, nameLeft + nameW / 2, 0, nameW, 36, 25, '#5E3A1E');
            nameLbl.isBold = true; nameLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            nameLbl.overflow = Label.Overflow.CLAMP;
            nameLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            nameLbl.node.name = '宠物标题';

            // 星级图标徽章（使用与图鉴/主页一致的 6 阶星级图标）
            const starCenterX = nameLeft + nameW + 30;
            this.starTierBadge(hdr, p.star, starCenterX, 0, 30);

            // 性格彩色胶囊标签
            const traitW = 104;
            const traitCenterX = starCenterX + (p.star % 5 === 0 ? 74 : 92);
            this.pillBadge(hdr, trait.name, traitCenterX, 0, traitW, 32, trait.color || '#3B8EA5', '#FFFFFF', 18);

            // 生病/疲惫彩色警示标签
            if (statusFlag) {
                const flagW = statusFlag.length >= 3 ? 78 : 62;
                const flagX = traitCenterX + traitW / 2 + 8 + flagW / 2;
                if (flagX + flagW / 2 <= 264) {
                    this.pillBadge(hdr, statusFlag, flagX, 0, flagW, 30, '#E05246', '#FFFFFF', 16);
                }
            }
        }

        // 左侧绿色圆框内的宠物头像（可点击直接进入宠物主页）
        const avHolderName = '状态卡宠物头像';
        const existingAv = this.sheet.getChildByName(avHolderName);
        if (!existingAv || (existingAv as any)._petId !== p.id) {
            if (existingAv) existingAv.destroy();
            const holder = this.uiNode(this.sheet, avHolderName, -316, 0, 232, 232);
            (holder as any)._petId = p.id;
            this.petAvatar(holder, p.id, 0, 0, 224);
            this.intercept(holder); this.pressVisualFeedback(holder);
            holder.on(Node.EventType.TOUCH_END, () => this.openProfile(p.id), this);
        }

        // 5 项扁平可爱图标 + 饱满圆角胶囊彩色进度条
        const specs: { name: string; icon: string; value: number; fill: string; lowFill: string; ix: number; bx: number; bw: number; bh: number; y: number; nx: number }[] = [
            { name: '饱腹', icon: 'stat-hunger', value: p.hunger, fill: '#F59E1D', lowFill: '#E05246', ix: -116, bx: -4, bw: 176, bh: 24, y: 30, nx: 108 },
            { name: '洁净', icon: 'stat-clean', value: p.clean, fill: '#45B6E5', lowFill: '#E05246', ix: 158, bx: 270, bw: 176, bh: 24, y: 30, nx: 384 },
            { name: '体力', icon: 'stat-energy', value: p.energy, fill: '#E8B923', lowFill: '#E05246', ix: -116, bx: -4, bw: 176, bh: 24, y: -24, nx: 108 },
            { name: '心情', icon: 'stat-joy', value: p.joy, fill: '#F26D7D', lowFill: '#E05246', ix: 158, bx: 270, bw: 176, bh: 24, y: -24, nx: 384 },
            { name: '健康', icon: 'stat-health', value: p.health, fill: '#6AB836', lowFill: '#E05246', ix: -116, bx: 132, bw: 448, bh: 26, y: -78, nx: 384 },
        ];

        const drawPillBar = (g: Graphics, w: number, h: number, ratio: number, fillHex: string) => {
            g.clear();
            const r = h / 2;
            // 柔和米灰底槽
            g.fillColor = this.color('#D8CCB8');
            g.roundRect(-w / 2, -h / 2, w, h, r); g.fill();
            // 彩色胶囊填充
            const clamped = Math.max(0, Math.min(1, ratio));
            if (clamped > 0.01) {
                const fw = Math.max(h, w * clamped);
                g.fillColor = this.color(fillHex);
                g.roundRect(-w / 2, -h / 2, fw, h, r); g.fill();
                // 顶部柔和光泽高光条
                g.fillColor = new Color(255, 255, 255, 65);
                g.roundRect(-w / 2 + 4, 2, Math.max(6, fw - 8), h * 0.28, r * 0.5); g.fill();
            }
        };

        specs.forEach(s => {
            const fillColor = s.value < 30 ? s.lowFill : s.fill;
            const existing = this.sheet!.getChildByName(s.name + '-进度')?.getComponent(Graphics);
            if (existing) {
                drawPillBar(existing, s.bw, s.bh, s.value / 100, fillColor);
                const num = this.sheet!.getChildByName(s.name + '-数字')?.getComponent(Label);
                if (num) {
                    num.string = String(Math.round(s.value));
                    num.color = this.color(s.value < 30 ? '#C93832' : '#6A472B');
                }
                return;
            }
            const iconNode = this.uiNode(this.sheet!, s.name + '-图标', s.ix, s.y, 38, 38);
            this.headerArt(iconNode, s.icon);
            const barNode = this.uiNode(this.sheet!, s.name + '-进度', s.bx, s.y, s.bw, s.bh);
            const barG = barNode.addComponent(Graphics);
            drawPillBar(barG, s.bw, s.bh, s.value / 100, fillColor);
            const numLbl = this.text(this.sheet!, String(Math.round(s.value)), s.nx, s.y, 52, 30, 21, s.value < 30 ? '#C93832' : '#6A472B');
            numLbl.isBold = true; numLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            numLbl.node.name = s.name + '-数字';
        });
    }
    private care(item: ItemCategory | 'rest') {
        if (item === 'rest') {
            this.applyCare(null, 'rest');
            return;
        }
        // 已在背包界面内点击分类时，仍切换背包筛选方便自由挑选道具
        if (this.page === 'bag') {
            const changed = this.bagFilter !== item;
            this.bagFilter = item;
            if (changed) this.bagPage = 0;
            this.updateBag();
            return;
        }
        // 在宠物互动界面直接消耗对应品类道具（优先消耗基础常规道具，再按低价优先消耗背包道具），免进背包更便捷；库存不足自动跳转商店购买
        if (!this.petSelected) { this.toast('请先选择要照顾的伙伴'); return; }
        const p = this.data.pets.find(pet => pet.id === this.selected && !pet.dead);
        if (!p) return;
        if (item !== 'medicine' && this.data[item] > 0) {
            this.applyCare(this.legacyItem(item), item);
            return;
        }
        const kind = BREEDS[p.id].kind;
        const candidates = ITEM_CATALOG
            .filter(def => def.category === item && itemApplies(def, kind) && (this.data.itemInventory[def.id] || 0) > 0)
            .sort((a, b) => (a.currency === b.currency ? a.price - b.price : (a.currency === 'coins' ? -1 : 1)));
        if (candidates.length > 0) {
            this.applyCare(candidates[0], null);
            return;
        }
        const catNames: Record<ItemCategory, string> = { food: '喂养', soap: '清洁', toy: '陪玩', medicine: '治疗' };
        this.shopTab = 'items';
        this.open('shop');
        this.toast('暂无可用的' + catNames[item] + '道具，已为你跳转商店购买！');
    }

    private legacyItem(key: ItemCategory): ItemDefinition {
        const names: Record<ItemCategory, string> = { food: '营养餐', soap: '清洁包', toy: '陪玩球', medicine: '急救包' };
        return { id: key, name: names[key], appliesTo: 'both', currency: 'coins', price: 0,
            effects: key === 'food' ? { hunger: 40 } : key === 'soap' ? { clean: 40 } : key === 'medicine' ? { health: 35 } : { joy: 40, energy: -8 },
            category: key, weight: 0, limit: 0 };
    }

    private applyCare(item: ItemDefinition | null, legacy: ItemCategory | 'rest' | null = null) {
        if (!this.petSelected) { this.toast('请先选择要照顾的伙伴'); return; }
        const p = this.data.pets.find(pet => pet.id === this.selected && !pet.dead);
        if (!p) return;
        const catCheck = legacy === 'rest' ? 'rest' : item?.category;
        if (p.energy <= 0 && catCheck !== 'rest' && catCheck !== 'medicine') {
            this.toast(this.petDisplayName(p.id) + ' 太疲惫了，请先让它休息恢复活力！');
            return;
        }
        if (item && !itemApplies(item, BREEDS[p.id].kind)) { this.toast('这个道具不适合当前伙伴'); return; }
        const count = legacy && legacy !== 'rest' && legacy !== 'medicine' ? this.data[legacy] : item ? (this.data.itemInventory[item.id] || 0) : 0;
        if (legacy !== 'rest' && count <= 0) { this.toast('库存不足，去补给铺看看吧'); return; }
        const effects = item ? item.effects : { energy: 35 };
        const stats = Object.keys(effects) as PetStat[];
        if (stats.filter(stat => effects[stat]! > 0).every(stat => p[stat] >= 100)) {
            this.toast('相关状态已满，本次未消耗道具'); return;
        }
        const wasSick = p.health < 30;
        const wasInjured = this.isPetInjured(p);
        const nextPet = { ...p };
        const traits = this.getPetTraits(p);
        const foodBonus = traits.reduce((a, t) => a + (t.foodBonus || 0), 0);
        const restBonus = traits.reduce((a, t) => a + (t.restBonus || 0), 0);
        const playBonus = traits.reduce((a, t) => a + (t.playBonus || 0), 0);
        const traitXpBonus = traits.reduce((a, t) => a + (t.xpBonus || 0), 0);
        stats.forEach(stat => {
            let delta = effects[stat]!;
            if (delta > 0) {
                if (stat === 'hunger' && (legacy === 'food' || item?.category === 'food') && foodBonus) {
                    delta = Math.round(delta * (1 + foodBonus));
                } else if (stat === 'energy' && legacy === 'rest' && restBonus) {
                    delta = Math.round(delta * (1 + restBonus));
                } else if (stat === 'joy' && (legacy === 'toy' || item?.category === 'toy') && playBonus) {
                    delta = Math.round(delta * (1 + playBonus));
                }
            }
            nextPet[stat] = Math.max(0, Math.min(100, p[stat] + delta));
        });
        if (catCheck === 'medicine' || nextPet.health >= 70) nextPet.injured = false;
        const outfitXp = PET_OUTFITS.find(o => o.id === p.outfit)?.xpBonus || 0;
        const coatXp = PET_COATS.find(co => co.id === p.coat)?.xpBonus || 0;
        const xpGain = Math.round(15 * (1 + starXpBonus(p.star) + traitXpBonus + outfitXp + coatXp));
        const oldLv = calcPlayerLevelInfo(this.data.xp).level;
        const xp = Math.min(MAX_PLAYER_XP, this.data.xp + xpGain);
        const newLv = calcPlayerLevelInfo(xp).level;
        const levels = Math.max(0, newLv - oldLv);
        let lvCoins = 0, lvGems = 0, milestoneLv = 0;
        for (let lv = oldLv + 1; lv <= newLv; lv++) {
            const rw = levelMilestoneReward(lv);
            if (rw.isMilestone) milestoneLv = lv;
            else { lvCoins += rw.coins; lvGems += rw.gems; }
        }
        const candidate: Save = { ...this.dailyCandidate(), xp,
            coins: Math.min(100000000, this.data.coins + lvCoins),
            gems: Math.min(100000000, this.data.gems + lvGems),
            pets: this.data.pets.map(pet => pet.id === p.id ? nextPet : pet),
            itemInventory: { ...this.data.itemInventory } };
        if (candidate.achievements && newLv > (candidate.achievements.counts.level || 0)) {
            candidate.achievements.counts.level = newLv;
        }
        if (legacy && legacy !== 'rest' && legacy !== 'medicine') candidate[legacy]--;
        else if (item) candidate.itemInventory[item.id] = count - 1;
        const category = legacy === 'rest' ? 'rest' : item?.category;
        if (category === 'medicine') {
            recordDaily(candidate.daily, 'heal');
            recordAchievement(candidate.achievements!, 'heal');
        } else if (category) {
            recordDaily(candidate.daily, category === 'food' ? (BREEDS[p.id].kind === 'cat' ? 'feedCat' : 'feedDog') : category === 'soap' ? 'clean' : category === 'toy' ? 'play' : 'rest');
            recordAchievement(candidate.achievements!, category === 'food' ? 'feed' : category === 'soap' ? 'clean' : category === 'toy' ? 'play' : 'rest');
        }
        if (!this.commitShop(candidate)) return;
        const actor = this.actors.find(a => a.pet.id === p.id);
        if (actor) { actor.pet = nextPet; actor.timer = -1.2; actor.tailExcite = 1; }
        if (wasInjured !== this.isPetInjured(nextPet)) void this.refreshPetAppearance(p.id);
        this.renderHeader();
        if (this.page === 'bag') this.updateBag(); else if (this.page === 'pet') this.open('pet');
        if (legacy && legacy !== 'rest' && legacy !== 'medicine') {
            this.showRewardToast([{ kind: 'care', careType: legacy, amount: -1 }], '使用');
        } else if (item && legacy !== 'rest') {
            this.showRewardToast([{ kind: 'item', itemId: item.id, amount: -1 }], '使用');
        }
        if (category === 'medicine') {
            SoundManager.playSfx('heal');
            this.toast(wasSick && nextPet.health >= 30 ? '治疗成功！' + this.petDisplayName(p.id) + ' 恢复健康啦！' : '使用「' + (item?.name || '治疗') + '」，健康度 +' + (effects.health || 0));
        } else {
            if (category === 'food') SoundManager.playSfx('eat');
            else if (category === 'soap') SoundManager.playSfx('bath');
            else if (category === 'rest') SoundManager.playSfx('sleep');
            else if (category === 'toy') SoundManager.playSfx(BREEDS[p.id].kind === 'cat' ? 'cat_meow' : 'dog_bark');
            this.toast((item ? '使用「' + item.name + '」' : '休息完成') + '，经验 +' + xpGain + (levels > 0 ? `，升至 Lv.${newLv}！` : ''));
        }
        if (milestoneLv > 0 && !this.dialog) {
            this.showLevelMilestoneDialog(milestoneLv);
        }
    }
    private gainXP(amount: number) {
        const oldLv = calcPlayerLevelInfo(this.data.xp).level;
        this.data.xp = Math.min(MAX_PLAYER_XP, this.data.xp + amount);
        const newLv = calcPlayerLevelInfo(this.data.xp).level;
        if (this.data.achievements && newLv > (this.data.achievements.counts.level || 0)) {
            this.data.achievements.counts.level = newLv;
        }
        let milestoneLv = 0;
        for (let lv = oldLv + 1; lv <= newLv; lv++) {
            const rw = levelMilestoneReward(lv);
            if (rw.isMilestone) milestoneLv = lv;
            else {
                this.data.gems = Math.min(100000000, this.data.gems + rw.gems);
                this.data.coins = Math.min(100000000, this.data.coins + rw.coins);
            }
        }
        if (milestoneLv > 0 && !this.dialog && this.ui && isValid(this.ui, true)) {
            this.showLevelMilestoneDialog(milestoneLv);
        }
    }

    public showLevelMilestoneDialog(level: number) {
        const rw = levelMilestoneReward(level);
        const titleName = playerLevelTitle(level);
        const grant = (mult: 1 | 3) => {
            const c = this.dailyCandidate();
            const addCoins = rw.coins * mult;
            const addGems = rw.gems * mult;
            c.coins = Math.min(100000000, c.coins + addCoins);
            c.gems = Math.min(100000000, c.gems + addGems);
            if (!this.commitShop(c)) return;
            this.closeDialog();
            this.renderHeader();
            SoundManager.playSfx('happy');
            this.showRewardToast([{ kind: 'coins', amount: addCoins }, { kind: 'gems', amount: addGems }], mult === 3 ? `Lv.${level} 3倍礼` : `Lv.${level} 升级礼`);
        };
        this.showDialog(
            `🎉 达成 Lv.${level} 里程碑！`,
            `恭喜晋升【${titleName}】（最高 Lv.${MAX_PLAYER_LEVEL}）！\n里程碑礼包：金币 +${rw.coins}、钻石 +${rw.gems}\n看广告可立享 3 倍暴击：金币 +${rw.coins * 3}、钻石 +${rw.gems * 3}！`,
            [
                {
                    title: '看广告 3 倍领',
                    run: () => {
                        if (this.rewardedVideoPending) { this.toast('广告播放中，请勿重复请求'); return; }
                        this.requestRewardedAd(() => grant(3), '广告未完整观看，可重试或直接领取基础奖励');
                    },
                },
                { title: '直接领取', run: () => grant(1) },
            ],
        );
        const closeBtn = this.dialog?.getChildByName('通用弹窗面板')?.getChildByName('商店素材-close');
        if (closeBtn) {
            closeBtn.off(Node.EventType.TOUCH_END);
            this.shopButton(closeBtn, () => grant(1));
        }
    }
    private recruitArt(parent: Node, key: string, x: number, y: number, w: number, h: number) {
        const node = this.uiNode(parent, '招募素材-' + key, x, y, w, h);
        const sprite = node.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/recruit/' + key + '/spriteFrame', SpriteFrame, (error, frame) => {
            if (error || !frame || !isValid(sprite, true)) return;
            sprite.spriteFrame = frame;
            if (key !== 'background') {
                const size = frame.originalSize;
                const fit = Math.min(w / size.width, h / size.height);
                node.getComponent(UITransform)!.setContentSize(size.width * fit, size.height * fit);
            }
        });
        return node;
    }

    private recruitButton(parent: Node, title: string, key: string, x: number, y: number, w: number, h: number, action: () => void) {
        const node = this.uiNode(parent, '招募按钮-' + title, x, y, w, h);
        this.recruitArt(node, key, 0, 0, w, h);
        if (title) {
            const label = this.dailyText(node, title, 0, 0, w - 20, h - 12, 27);
            resources.load('art/recruit/' + key + '/spriteFrame', SpriteFrame, (error, frame) => {
                if (error || !frame || !isValid(label, true)) return;
                const size = frame.originalSize, fit = Math.min(w / size.width, h / size.height);
                label.node.getComponent(UITransform)!.setContentSize(size.width * fit * 0.75, size.height * fit * 0.50);
            });
        }
        this.intercept(node); this.pressVisualFeedback(node);
        node.on(Node.EventType.TOUCH_END, action, this);
        return node;
    }

    private recruitTransaction(mode: 'single' | 'ten' | 'reward') {
        const now = Date.now();
        if (this.recruitBusy || now - this.recruitClickTime < 600) { this.toast('操作太快啦，请稍候'); return; }
        this.recruitClickTime = now;
        this.recruitBusy = true;
        try {
            const state = this.data.recruit;
            let count: number, cost = 0, total = state.total, claimed = state.claimed;
            if (mode === 'reward') {
                const next = nextMilestone(claimed);
                if (next > total) { this.toast('尚未达到下一档累计奖励'); return; }
                // 每次领取最早未领档位，可连续补领；高水位确保此前档位不会重发。
                claimed = next; count = RECRUIT_CONFIG.rewardCopies;
            } else {
                const config = RECRUIT_CONFIG[mode];
                count = config.count; cost = config.cost; total += count;
                if (this.data.gems < cost) { this.showGemDialog(); return; }
            }
            if (total > RECRUIT_CONFIG.maxTotal) { this.toast('招募次数已达安全上限'); return; }
            const ids = drawRecruit(BREEDS.map((_, id) => id), count);
            const recruit = grantRecruit(state, ids, total, claimed, mode, now);
            if (!recruit) { this.toast('本体库存已达安全上限，本次未扣费'); return; }
            const pets = this.data.pets.slice();
            const added: Pet[] = [];
            const toSpawn: Pet[] = [];
            const revivedIds = new Set<number>();
            ids.forEach(id => {
                const idx = pets.findIndex(p => p.id === id);
                if (idx === -1) {
                    const pet = this.makePet(id);
                    pets.push(pet); added.push(pet); toSpawn.push(pet);
                } else if (pets[idx].dead || pets[idx].lost) {
                    // 已有品种若此前已离世或走失，再次招募到该品种时立即满状态回到庭院（保留星级与装扮，且同品种仅显示一只）
                    const restored: Pet = {
                        ...pets[idx],
                        dead: false, lost: false, adventuring: false, adventureReturnAt: undefined,
                        health: 100, hunger: 85, clean: 85, energy: 90, joy: 85,
                    };
                    pets[idx] = restored;
                    if (!revivedIds.has(id)) { revivedIds.add(id); toSpawn.push(restored); }
                }
            });
            const base = this.dailyCandidate(now);
            if (revivedIds.size > 0) {
                (base.adventureLogs || []).forEach(l => {
                    if (revivedIds.has(l.petId) && (l.type === 'lost' || l.type === 'death_trafficker' || l.type === 'death_sick')) l.resolved = true;
                });
            }
            const candidate = { ...base, gems: this.data.gems - cost, pets, recruit };
            recordDaily(candidate.daily, 'recruit', ids.length);
            recordAchievement(candidate.achievements!, 'recruit', ids.length);
            if (!this.commitShop(candidate)) return;
            toSpawn.forEach(p => {
                const existingActor = this.actors.find(a => a.pet.id === p.id);
                if (!existingActor) this.spawnPet(p);
                else { existingActor.pet = p; existingActor.dying = 0; existingActor.node.active = true; }
            });
            if (toSpawn.length > 0) this.allDeadPrompted = false;
            this.syncActorVisibility();
            this.refreshMemorialEntry();
        this.refreshYardDebuffBanner();
        this.applyYardCamera();
        this.refreshTaskRedDots();
            this.renderHeader(); this.updateRecruit();
            const hasHighRarity = added.length > 0 || ids.some(id => BREEDS[id]?.rarity === 'epic' || BREEDS[id]?.rarity === 'legend');
            SoundManager.playSfx(hasHighRarity ? 'recruit_ssr' : 'recruit_draw');
            if (this.ui && isValid(this.ui, true) && (mode !== 'reward' || !this.dialog)) {
                this.showRecruitResultDialog(mode, ids, new Set(added.map(p => p.id)), claimed);
            } else {
                this.toast(mode === 'reward' ? '已领取累计' + claimed + '次奖励' : '招募成功，本体已保留');
            }
        } finally { this.recruitBusy = false; }
    }

    public watchRecruitFreeDrawAd() {
        if (this.rewardedVideoPending) { this.toast('广告播放中，请勿重复请求'); return; }
        this.requestRewardedAd(() => {
            const now = Date.now();
            const pool = BREEDS.map((_, i) => i);
            const ids = drawRecruit(pool, 1);
            const recruit = grantRecruit(this.data.recruit, ids, this.data.recruit.total + 1, this.data.recruit.claimed, 'single', now);
            if (!recruit) return;
            const pets = this.data.pets.map(p => ({ ...p }));
            const added: Pet[] = [];
            const toSpawn: Pet[] = [];
            ids.forEach(id => {
                const idx = pets.findIndex(p => p.id === id);
                if (idx === -1) {
                    const pet = this.makePet(id);
                    pets.push(pet); added.push(pet); toSpawn.push(pet);
                }
            });
            const base = this.dailyCandidate(now);
            const candidate = { ...base, pets, recruit };
            recordDaily(candidate.daily, 'recruit', 1);
            recordAchievement(candidate.achievements!, 'recruit', 1);
            if (!this.commitShop(candidate)) return;
            toSpawn.forEach(p => {
                if (!this.actors.some(a => a.pet.id === p.id)) this.spawnPet(p);
            });
            if (toSpawn.length > 0) this.allDeadPrompted = false;
            this.syncActorVisibility();
            this.refreshMemorialEntry();
            this.refreshYardDebuffBanner();
            this.refreshTaskRedDots();
            this.renderHeader();
            if (this.page === 'recruit') this.updateRecruit();
            SoundManager.playSfx('recruit_ssr');
            if (this.ui && isValid(this.ui, true)) {
                this.showRecruitResultDialog('single', ids, new Set(added.map(p => p.id)), 0);
            }
        }, '广告未完整观看，未触发免费招募');
    }

    public watchRecruitRerollAd() {
        if (this.rewardedVideoPending) { this.toast('广告播放中，请勿重复请求'); return; }
        this.requestRewardedAd(() => {
            const now = Date.now();
            const srPlusPool = BREEDS.map((_, i) => i).filter(i => BREEDS[i].rarity !== 'R');
            const pool = srPlusPool.length ? srPlusPool : BREEDS.map((_, i) => i);
            const ids = drawRecruit(pool, 1);
            const recruit = grantRecruit(this.data.recruit, ids, this.data.recruit.total + 1, this.data.recruit.claimed, 'single', now);
            if (!recruit) return;
            const pets = this.data.pets.map(p => ({ ...p }));
            const added: Pet[] = [];
            const toSpawn: Pet[] = [];
            ids.forEach(id => {
                const idx = pets.findIndex(p => p.id === id);
                if (idx === -1) {
                    const pet = this.makePet(id);
                    pets.push(pet); added.push(pet); toSpawn.push(pet);
                }
            });
            const base = this.dailyCandidate(now);
            const candidate = { ...base, pets, recruit };
            recordDaily(candidate.daily, 'recruit', 1);
            recordAchievement(candidate.achievements!, 'recruit', 1);
            if (!this.commitShop(candidate)) return;
            toSpawn.forEach(p => {
                if (!this.actors.some(a => a.pet.id === p.id)) this.spawnPet(p);
            });
            if (toSpawn.length > 0) this.allDeadPrompted = false;
            this.syncActorVisibility();
            this.refreshMemorialEntry();
            this.refreshYardDebuffBanner();
            this.refreshTaskRedDots();
            this.renderHeader();
            if (this.page === 'recruit') this.updateRecruit();
            SoundManager.playSfx('recruit_ssr');
            if (this.ui && isValid(this.ui, true)) {
                this.showRecruitResultDialog('single', ids, new Set(added.map(p => p.id)), 0, true);
            }
        }, '广告未完整观看，未触发保底 SR+ 重抽');
    }

    private showRecruitResultDialog(mode: 'single' | 'ten' | 'reward', ids: number[], newIds: Set<number>, claimedMilestone = 0, fromAdReroll = false) {
        if (this.dialog) this.closeDialog();
        const isTen = ids.length > 1;
        const isSingleR = mode === 'single' && ids.length === 1 && !fromAdReroll && BREEDS[ids[0]]?.rarity === 'R';
        const title = mode === 'reward' ? '累计' + claimedMilestone + '次奖励' : isTen ? '十连招募结果' : fromAdReroll ? '重抽保底 SR+！' : '招募成功！';
        const actions: [{ title: string; run: () => void }] | [{ title: string; run: () => void }, { title: string; run: () => void }] =
            mode === 'reward'
                ? [{ title: '开心收下', run: () => this.closeDialog() }]
                : isSingleR
                    ? [
                        { title: '看广告重抽SR+', run: () => { this.closeDialog(); this.watchRecruitRerollAd(); } },
                        { title: '开心收下', run: () => this.closeDialog() },
                    ]
                    : [
                        { title: isTen ? '再抽10次' : '再抽1次', run: () => { this.recruitClickTime = 0; this.closeDialog(); this.recruitTransaction(mode); } },
                        { title: '开心收下', run: () => this.closeDialog() },
                    ];
        this.showDialog(title, '', actions);
        if (!this.dialog) return;

        const panel = this.dialog.getChildByName('通用弹窗面板')!;
        const panelW = isTen ? 980 : 900;
        const ratio = panelW / 1116;
        const panelH = isTen ? 1360 : 1080;
        panel.getComponent(UITransform)!.setContentSize(panelW, panelH);
        const art = panel.getChildByName('弹窗底板')!;
        const sprite = art.getComponent(Sprite)!;
        resources.load('art/dialog/panel/spriteFrame', SpriteFrame, (error, frame) => {
            if (error || !frame || !isValid(sprite, true)) return;
            const sliced = frame.clone();
            sliced.insetTop = 370; sliced.insetBottom = 134;
            sliced.insetLeft = 78; sliced.insetRight = 78;
            sprite.spriteFrame = sliced; sprite.type = Sprite.Type.SLICED;
            art.getComponent(UITransform)!.setContentSize(1116, panelH / ratio);
            art.setScale(ratio, ratio, 1);
        });
        panel.getChildByName('弹窗独立标题')!.setPosition(0, panelH / 2 - 226 * ratio);
        panel.getChildByName('商店素材-close')?.setPosition(480 * ratio, panelH / 2 - 310 * ratio);

        const content = panel.getChildByName('弹窗安全内容')!;
        content.setPosition(0, 0);
        content.getComponent(UITransform)!.setContentSize(isTen ? 840 : 750, panelH - 360);
        content.getChildByName('弹窗正文')!.active = false;

        const state = this.data.recruit;
        if (!isTen) {
            const id = ids[0];
            const b = BREEDS[id];
            const rarity = RARITY_INFO[b.rarity];
            const trait = PET_TRAITS[b.defaultTrait];
            const isNew = newIds.has(id);
            const copies = state.copies[id] || 0;

            const cardW = 304, cardH = 328;
            const card = this.uiNode(content, '招募结果卡片-' + id, 0, 56, cardW, cardH);
            this.albumArt(card, 'card-' + b.rarity.toLowerCase(), 0, 0, cardW, cardH, '图鉴卡片底框', false);
            const badgeH = b.rarity === 'SSSR' ? 72 : 64;
            this.albumArt(card, 'rarity-' + b.rarity.toLowerCase(), -102, 112, 60, badgeH, '稀有度徽章-' + b.rarity);

            const tag = this.uiNode(card, '招募结果状态标', 24, 116, 108, 32);
            const tg = tag.addComponent(Graphics);
            tg.fillColor = this.color(isNew ? '#E55243' : '#4F9B58');
            tg.roundRect(-54, -16, 108, 32, 16); tg.fill();
            const tagLbl = this.text(tag, isNew ? 'NEW 新伙伴' : '本体 +1', 0, 0, 104, 26, 16, '#FFFDF5');
            tagLbl.isBold = true; tagLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

            this.petAvatar(card, id, 0, 15, 148, false);
            const nameLbl = this.dailyText(card, b.name, 0, -114, 184, 38, 27);
            nameLbl.color = this.color('#49301E');
            card.setScale(0.76, 0.76, 1);
            tween(card).to(0.18, { scale: new Vec3(1.04, 1.04, 1) }, { easing: 'quadOut' }).to(0.1, { scale: new Vec3(1, 1, 1) }).start();

            const info = this.uiNode(content, '招募单抽详情条', 0, -172, 620, 96);
            const ig = info.addComponent(Graphics);
            ig.fillColor = this.color('#FFF8EB'); ig.strokeColor = this.color('#DCC097'); ig.lineWidth = 2.5;
            ig.roundRect(-310, -48, 620, 96, 18); ig.fill(); ig.stroke();
            const line1Text = (b.kind === 'cat' ? '猫咪' : '狗狗') + ' · ' + rarity.label + (isNew ? '  ·  新伙伴已入驻庭院！' : '  ·  已保留升星本体（现有 ×' + copies + '）');
            const line1 = this.text(info, line1Text, isNew ? -48 : 0, 21, isNew ? 480 : 590, 30, 20, rarity.badgeBg);
            line1.isBold = true; line1.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            if (isNew) this.diamondBadge(info, b.unlockGems, 236, 21, 104, 28, '#E05744', '#FFFDF5', 15);
            const line2 = this.text(info, '性格·' + trait.name + '  ' + trait.summary, 0, -19, 590, 28, 19, '#6C4D33');
            line2.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        } else {
            const sssrCount = ids.filter(id => BREEDS[id].rarity === 'SSSR').length;
            const ssrCount = ids.filter(id => BREEDS[id].rarity === 'SSR').length;
            const srCount = ids.filter(id => BREEDS[id].rarity === 'SR').length;
            const rCount = ids.length - sssrCount - ssrCount - srCount;
            const summary = '共获 ' + ids.length + ' 位伙伴' + (newIds.size > 0 ? ' · 新解锁 ' + newIds.size + ' 位' : '') + ' · SSSR×' + sssrCount + ' SSR×' + ssrCount + ' SR×' + srCount + ' R×' + rCount;
            this.dailyText(content, summary, 0, 354, 820, 40, 24);

            // 4+4+2 舒展大卡排布（192×212），稀有度徽章、NEW/+1 标、头像与名称全部清晰易读
            const cardW = 192, cardH = 212, gapX = 14, gapY = 16;
            const seenNew = new Set<number>();
            ids.forEach((id, idx) => {
                const b = BREEDS[id];
                const row = idx < 4 ? 0 : idx < 8 ? 1 : 2;
                const rowCols = row < 2 ? 4 : 2;
                const col = row === 0 ? idx : row === 1 ? idx - 4 : idx - 8;
                const x = (col - (rowCols - 1) / 2) * (cardW + gapX);
                const y = 210 - row * (cardH + gapY);
                const isFirstNew = newIds.has(id) && !seenNew.has(id);
                if (isFirstNew) seenNew.add(id);

                const card = this.uiNode(content, '招募结果卡片-' + idx + '-' + id, x, y, cardW, cardH);
                this.albumArt(card, 'card-' + b.rarity.toLowerCase(), 0, 0, cardW, cardH, '图鉴卡片底框', false);
                const badgeH = b.rarity === 'SSSR' ? 50 : 44;
                this.albumArt(card, 'rarity-' + b.rarity.toLowerCase(), -63, 73, 42, badgeH, '稀有度徽章-' + b.rarity);

                const pillW = isFirstNew ? 68 : 54;
                const tag = this.uiNode(card, '招募结果状态标', 14, 75, pillW, 26);
                const tg = tag.addComponent(Graphics);
                tg.fillColor = this.color(isFirstNew ? '#E55243' : '#4F9B58');
                tg.roundRect(-pillW / 2, -13, pillW, 26, 13); tg.fill();
                const tagLbl = this.text(tag, isFirstNew ? 'NEW' : '+1', 0, 0, pillW - 6, 22, 16, '#FFFDF5');
                tagLbl.isBold = true; tagLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

                this.petAvatar(card, id, 0, 10, 98, false);
                const nameLbl = this.dailyText(card, b.name, 0, -73, 134, 28, 20);
                nameLbl.color = this.color('#49301E');
                card.setScale(0.75, 0.75, 1);
                tween(card).delay(idx * 0.035).to(0.15, { scale: new Vec3(1.05, 1.05, 1) }, { easing: 'quadOut' }).to(0.09, { scale: new Vec3(1, 1, 1) }).start();
            });

            const foot = this.text(content, newIds.size > 0 ? '新解锁伙伴已入驻庭院，前往图鉴可领取钻石奖励！' : '所有重复伙伴已自动保留为升星本体', 0, -384, 780, 32, 22, '#7C5A3E');
            foot.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        }

        const btnY = isTen ? -468 : -314;
        actions.forEach((action, i) => {
            const btn = content.getChildByName('弹窗按钮-' + action.title)!;
            btn.setPosition(actions.length === 1 ? 0 : (i === 0 ? -206 : 206), btnY);
            btn.off(Node.EventType.TOUCH_START); btn.off(Node.EventType.TOUCH_CANCEL); btn.off(Node.EventType.TOUCH_END);
            const btnArt = this.shopArt(btn, 'buy', 0, 0, 380 * ratio, 380 * ratio * 120 / 321);
            btnArt.setSiblingIndex(0);
            btn.getComponent(Sprite)!.enabled = false;
            this.pressVisualFeedback(btn, btn.children.slice());
            btn.on(Node.EventType.TOUCH_END, action.run, this);
        });
        this.layoutDialog();
    }

    public showRecruitRulesDialog() {
        if (this.dialog) this.closeDialog();
        this.showDialog('招募规则与概率公示', '', [{ title: '我知道了', run: () => this.closeDialog() }]);
        const panel = this.dialog?.getChildByName('通用弹窗面板');
        const content = panel?.getChildByName('弹窗安全内容');
        if (!content) return;
        const bodyNode = content.getChildByName('弹窗正文');
        if (bodyNode) bodyNode.active = false;

        const total = Math.max(1, BREEDS.length);
        const cnt = (r: 'SSSR' | 'SSR' | 'SR' | 'R') => BREEDS.filter(b => b.rarity === r).length;
        const pct = (n: number) => (n * 100 / total).toFixed(1) + '%';
        const perBreed = (100 / total).toFixed(2) + '%';

        const lines = [
            `• 卡池共有 ${total} 种猫狗，每种宠物抽中概率均为 ${perBreed}`,
            `• 传说 SSSR 共 ${cnt('SSSR')} 种：总概率 ${pct(cnt('SSSR'))}  ·  史诗 SSR 共 ${cnt('SSR')} 种：总概率 ${pct(cnt('SSR'))}`,
            `• 稀有 SR 共 ${cnt('SR')} 种：总概率 ${pct(cnt('SR'))}  ·  普通 R 共 ${cnt('R')} 种：总概率 ${pct(cnt('R'))}`,
            '• 招募费用：单抽 300 钻石，十连 2700 钻石（享 9 折优惠）',
            '• 重复获得自动转为该宠物本体，用于「宠物升星」；累计达标可领额外本体奖励',
        ];
        lines.forEach((txt, i) => {
            const lbl = this.text(content, txt, 0, 148 - i * 54, 660, 48, 21, i === 1 ? '#B8560C' : '#4E2912');
            lbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            lbl.enableWrapText = true;
            lbl.lineHeight = 27;
            lbl.isBold = true;
            lbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        });
        const okBtn = content.getChildByName('弹窗按钮-我知道了');
        if (okBtn) {
            okBtn.setPosition(0, -182, 0);
            okBtn.setScale(0.86, 0.86, 1);
        }
    }

    public showRecruitHistoryDialog() {
        const list = (this.data.recruit.history || []).slice(0, 50);
        if (this.dialog) this.closeDialog();
        this.showDialog('招募记录（最近50条）', '', [{ title: '我知道了', run: () => this.closeDialog() }]);
        const panel = this.dialog?.getChildByName('通用弹窗面板');
        const content = panel?.getChildByName('弹窗安全内容');
        if (!content) return;
        const bodyNode = content.getChildByName('弹窗正文');
        if (bodyNode) bodyNode.active = false;

        if (!list.length) {
            const empty = this.text(content, '暂无招募记录，快去招募可爱毛孩子吧！', 0, 20, 620, 80, 26, '#7A5434');
            empty.isBold = true; empty.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            return;
        }

        const vpW = 660, vpH = 290;
        const rowH = 54, gap = 8;
        const totalH = Math.max(vpH, list.length * (rowH + gap) + 12);
        const vp = this.uiNode(content, '招募记录可视窗口', 0, 40, vpW, vpH);
        const vbg = vp.addComponent(Graphics);
        vbg.fillColor = this.color('#F5E8CE');
        vbg.strokeColor = this.color('#D8B886');
        vbg.lineWidth = 2.5;
        vbg.roundRect(-vpW / 2, -vpH / 2, vpW, vpH, 18); vbg.fill(); vbg.stroke();
        vp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;

        const scNode = this.uiNode(vp, '招募记录滚动内容', 0, vpH / 2, vpW, totalH);
        scNode.getComponent(UITransform)!.setAnchorPoint(0.5, 1);
        const scroll = vp.addComponent(ScrollView);
        scroll.content = scNode; scroll.horizontal = false; scroll.vertical = true;
        scroll.cancelInnerEvents = true; scroll.elastic = true; scroll.inertia = true;

        const pad2 = (n: number) => ('0' + n).slice(-2);
        const srcName: Record<'single' | 'ten' | 'reward', string> = { single: '单抽', ten: '十连', reward: '累计奖励' };

        list.forEach((entry, idx) => {
            const b = BREEDS[entry.id];
            const ry = -rowH / 2 - 6 - idx * (rowH + gap);
            const row = this.uiNode(scNode, '记录行-' + idx, 0, ry, vpW - 20, rowH);
            const rg = row.addComponent(Graphics);
            rg.fillColor = this.color(idx % 2 === 0 ? '#FFFDF6' : '#FAF0DC');
            rg.roundRect(-(vpW - 20) / 2, -rowH / 2, vpW - 20, rowH, 12); rg.fill();

            const d = new Date(entry.time);
            const timeStr = `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
            const idxLbl = this.text(row, `#${idx + 1}`, -284, 0, 56, 32, 20, '#8C6B4E');
            idxLbl.isBold = true; idxLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

            const timeLbl = this.text(row, timeStr, -182, 0, 148, 32, 19, '#7A5B40');
            timeLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

            const srcColor = entry.source === 'ten' ? '#D97B1E' : entry.source === 'reward' ? '#3C8C52' : '#6A83B5';
            this.pillBadge(row, srcName[entry.source], -52, 0, 94, 30, srcColor, C.white, 17);

            const rarityInfo = b ? RARITY_INFO[b.rarity] : null;
            const nameColor = b?.rarity === 'SSSR' ? '#C96A0E' : b?.rarity === 'SSR' ? '#8C3EC9' : b?.rarity === 'SR' ? '#2E72C4' : '#4E2912';
            const petTxt = b ? `${b.name} (${rarityInfo?.label || b.rarity})` : `伙伴 #${entry.id}`;
            const petLbl = this.text(row, petTxt, 152, 0, 290, 36, 22, nameColor);
            petLbl.isBold = true; petLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            petLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        });
        scroll.scrollToTop(0);
        // 将「我知道了」按钮下移至底部居中，与滚动记录区完全分离不遮挡
        const okBtn = content.getChildByName('弹窗按钮-我知道了');
        if (okBtn) {
            okBtn.setPosition(0, -182, 0);
            okBtn.setScale(0.86, 0.86, 1);
        }
    }

    private showRecruitRewards() {
        if (this.dialog) return;
        this.showDialog('累计招募奖励', '', [
            { title: '领取奖励', run: () => this.recruitTransaction('reward') },
            { title: '关闭', run: () => this.closeDialog() }
        ]);
        if (!this.dialog) return;
        const panel = this.dialog.getChildByName('通用弹窗面板')!;
        const ratio = 900 / 1116;
        panel.getComponent(UITransform)!.setContentSize(900, 1100);
        const art = panel.getChildByName('弹窗底板')!;
        const sprite = art.getComponent(Sprite)!;
        // 只拉伸浅色中段，保留顶饰、木牌和底部边框原比例；不修改共享frame。
        resources.load('art/dialog/panel/spriteFrame', SpriteFrame, (error, frame) => {
            if (error || !frame || !isValid(sprite, true)) return;
            const sliced = frame.clone();
            sliced.insetTop = 370; sliced.insetBottom = 134;
            sliced.insetLeft = 78; sliced.insetRight = 78;
            sprite.spriteFrame = sliced; sprite.type = Sprite.Type.SLICED;
            art.getComponent(UITransform)!.setContentSize(1116, 1100 / ratio);
            art.setScale(ratio, ratio, 1);
        });
        panel.getChildByName('弹窗独立标题')!.setPosition(0, 550 - 226 * ratio);
        panel.getChildByName('商店素材-close')?.setPosition(480 * ratio, 550 - 310 * ratio);
        const content = panel.getChildByName('弹窗安全内容')!;
        content.setPosition(0, 0);
        content.getComponent(UITransform)!.setContentSize(720, 690);
        content.getChildByName('弹窗正文')!.active = false;
        this.dailyText(content, '', 0, 210, 680, 44, 32).node.name = '累计招募当前次数';
        const viewport = this.uiNode(content, '累计奖励可视窗口', 0, -15, 700, 350);
        viewport.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const rows = this.uiNode(viewport, '累计奖励滚动内容', 0, 175, 700, 0);
        rows.getComponent(UITransform)!.setAnchorPoint(0.5, 1);
        const scroll = viewport.addComponent(ScrollView);
        scroll.content = rows; scroll.horizontal = false; scroll.vertical = true;
        scroll.cancelInnerEvents = true; scroll.elastic = false; scroll.inertia = false;
        this.dailyText(content, '每档奖励：随机宠物本体 ×1', 0, -224, 690, 34, 26);
        this.dailyText(content, '100次后每100次一档 · 按顺序领取 · 上滑查看更多', 0, -261, 700, 32, 24);
        content.getChildByName('弹窗按钮-领取奖励')!.setPosition(-186, -340);
        content.getChildByName('弹窗按钮-关闭')!.setPosition(186, -340);
        for (const [name, action] of [
            ['弹窗按钮-领取奖励', () => this.recruitTransaction('reward')],
            ['弹窗按钮-关闭', () => this.closeDialog()]
        ] as const) {
            const button = content.getChildByName(name)!;
            button.off(Node.EventType.TOUCH_START); button.off(Node.EventType.TOUCH_CANCEL); button.off(Node.EventType.TOUCH_END);
            const art = this.shopArt(button, 'buy', 0, 0, 380 * ratio, 380 * ratio * 120 / 321);
            art.setSiblingIndex(0);
            button.getComponent(Sprite)!.enabled = false;
            this.pressVisualFeedback(button, button.children.slice());
            button.on(Node.EventType.TOUCH_END, action, this);
        }
        this.appendRecruitRewardRows(rows, 0);
        scroll.node.on(ScrollView.EventType.SCROLL_TO_BOTTOM, () => {
            const count = rows.children.filter(n => n.name.startsWith('累计招募档位-')).length;
            this.appendRecruitRewardRows(rows, count);
            this.updateRecruitRewards();
        }, this);
        this.updateRecruitRewards();
        this.layoutDialog();
    }

    private appendRecruitRewardRows(rows: Node, start: number) {
        // 每批12档，最多120行；继续翻页覆盖极端存档，而不是创建上万个节点。
        const existing = rows.children.filter(n => n.name.startsWith('累计招募档位-'));
        if (existing.length >= 120) return;
        const base = Number(rows.name.split(':')[1] || 0);
        const targetAt = (index: number) => index < 3 ? [10, 30, 50][index] : (index - 2) * 100;
        const end = Math.min(start + 12, 120);
        let added = 0;
        for (let index = start; index < end; index++) {
            const target = targetAt(base + index);
            if (target > RECRUIT_CONFIG.maxTotal) break;
            added++;
            const row = this.uiNode(rows, '累计招募档位-' + target, 0, -68 - index * 146, 700, 136);
            this.dailySprite(row, 'row-clean', 0, 0, 700, 136, true, '累计奖励行板');
            this.recruitArt(row, 'chest', -288, 5, 76, 72);
            this.dailyText(row, '累计招募' + target + '次', -76, 39, 310, 34, 29, true).node.name = '档位标题';
            this.dailyText(row, '随机宠物本体 ×1', -76, 2, 310, 32, 25, true);
            this.dailyText(row, '', -76, -33, 310, 30, 24, true).node.name = '档位进度';
            this.dailyText(row, '', 254, 5, 140, 38, 27).node.name = '档位状态';
        }
        rows.getComponent(UITransform)!.setContentSize(700, (start + added) * 146);
        if (start + added === 120 && targetAt(base + 120) <= RECRUIT_CONFIG.maxTotal) {
            const more = this.dailyButton(rows, '查看后续档位', 0, -120 * 146 - 38, 320, 68, () => {
                rows.children.slice().forEach(child => child.destroy());
                rows.removeAllChildren();
                rows.name = '累计奖励滚动内容:' + (base + 120);
                this.appendRecruitRewardRows(rows, 0);
                rows.parent!.getComponent(ScrollView)!.scrollToTop(0);
                this.updateRecruitRewards();
            });
            more.name = '累计奖励后续档位';
            rows.getComponent(UITransform)!.setContentSize(700, 120 * 146 + 80);
        }
    }

    private updateRecruitRewards() {
        if (!this.dialog) return;
        const panel = this.dialog.getChildByName('通用弹窗面板');
        if (panel?.getChildByName('弹窗独立标题')?.getComponent(Label)?.string !== '累计招募奖励') return;
        const content = panel.getChildByName('弹窗安全内容')!;
        const state = this.data.recruit, next = nextMilestone(state.claimed);
        content.getChildByName('累计招募当前次数')!.getComponent(Label)!.string = '当前累计招募 ' + state.total + ' 次';
        const rows = content.getChildByName('累计奖励可视窗口')!.getComponent(ScrollView)!.content!;
        rows.children.filter(n => n.name.startsWith('累计招募档位-')).forEach(row => {
            const target = Number(row.name.slice('累计招募档位-'.length));
            const claimed = state.claimed >= target, ready = state.total >= target;
            row.getChildByName('档位进度')!.getComponent(Label)!.string = '进度 ' + Math.min(state.total, target) + ' / ' + target;
            const status = row.getChildByName('档位状态')!.getComponent(Label)!;
            status.string = claimed ? '已领取' : ready ? '可领取' : '未完成';
            status.color = this.statusColor(claimed || ready);
        });
        const button = content.getChildByName('弹窗按钮-领取奖励')!;
        const label = button.children.find(n => n.getComponent(Label))!.getComponent(Label)!;
        label.string = state.total >= next ? '领取' + next + '次奖励' : '未达标';
        label.color = this.statusColor(state.total >= next);
    }

    private recruitPoolOrder(): number[] {
        const rank: Record<'SSSR' | 'SSR' | 'SR' | 'R', number> = { SSSR: 0, SSR: 1, SR: 2, R: 3 };
        return BREEDS.map(b => b.id).sort((a, b) => rank[BREEDS[a].rarity] - rank[BREEDS[b].rarity] || a - b);
    }

    private showRecruitPoolDialog(focusBreedId?: number) {
        if (this.dialog) return;
        this.showDialog('招募卡池详情', '', [
            { title: '知道了', run: () => this.closeDialog() }
        ]);
        if (!this.dialog) return;
        const panel = this.dialog.getChildByName('通用弹窗面板')!;
        const ratio = 900 / 1116;
        panel.getComponent(UITransform)!.setContentSize(900, 1120);
        const art = panel.getChildByName('弹窗底板')!;
        const sprite = art.getComponent(Sprite)!;
        resources.load('art/dialog/panel/spriteFrame', SpriteFrame, (error, frame) => {
            if (error || !frame || !isValid(sprite, true)) return;
            const sliced = frame.clone();
            sliced.insetTop = 370; sliced.insetBottom = 134;
            sliced.insetLeft = 78; sliced.insetRight = 78;
            sprite.spriteFrame = sliced; sprite.type = Sprite.Type.SLICED;
            art.getComponent(UITransform)!.setContentSize(1116, 1120 / ratio);
            art.setScale(ratio, ratio, 1);
        });
        panel.getChildByName('弹窗独立标题')!.setPosition(0, 560 - 226 * ratio);
        panel.getChildByName('商店素材-close')?.setPosition(480 * ratio, 560 - 310 * ratio);

        const content = panel.getChildByName('弹窗安全内容')!;
        content.setPosition(0, 0);
        content.getComponent(UITransform)!.setContentSize(740, 720);
        content.getChildByName('弹窗正文')!.active = false;

        this.dailyText(content, '共 ' + BREEDS.length + ' 位猫狗伙伴 · 左右滑动卡片查看详情', 0, 232, 700, 38, 25);
        const sub = this.dailyText(content, '所有伙伴等权抽取 · 重复伙伴自动转为本体用于升星', 0, 194, 700, 30, 20);
        sub.color = this.color('#876447'); sub.outlineWidth = 0;

        const viewW = 716, viewH = 420;
        const viewport = this.uiNode(content, '招募卡池可视窗口', 0, -28, viewW, viewH);
        viewport.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const track = this.uiNode(viewport, '招募卡池滚动内容', -viewW / 2, 0, viewW, viewH);
        track.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        const scroll = viewport.addComponent(ScrollView);
        scroll.content = track; scroll.horizontal = true; scroll.vertical = false;
        scroll.cancelInnerEvents = true; scroll.elastic = true; scroll.inertia = true;

        const order = this.recruitPoolOrder();
        const slotW = 282, slotH = 408, gap = 20, pad = 16;
        const pitch = slotW + gap;
        const totalW = Math.max(viewW, pad * 2 + order.length * slotW + (order.length - 1) * gap);
        track.getComponent(UITransform)!.setContentSize(totalW, viewH);

        order.forEach((id, idx) => {
            const b = BREEDS[id];
            const rarity = RARITY_INFO[b.rarity];
            const trait = PET_TRAITS[b.defaultTrait];
            const copies = this.data.recruit.copies[id] || 0;
            const owned = this.data.pets.some(p => p.id === id);
            const x = pad + slotW / 2 + idx * pitch;
            const slot = this.uiNode(track, '卡池详情卡片-' + id, x, 0, slotW, slotH);

            // 上半部分：原版手绘稀有度图鉴卡片（零变形）
            const cardW = 274, cardH = 296;
            const cardBox = this.uiNode(slot, '卡池图鉴卡面', 0, 50, cardW, cardH);
            this.albumArt(cardBox, 'card-' + b.rarity.toLowerCase(), 0, 0, cardW, cardH, '图鉴卡片底框', false);
            const badgeH = b.rarity === 'SSSR' ? 66 : 58;
            this.albumArt(cardBox, 'rarity-' + b.rarity.toLowerCase(), -92, 101, 55, badgeH, '稀有度徽章-' + b.rarity);

            // 右上拥有/本体胶囊（居中落在左上徽章与右上星星之间，不压星角）
            const pill = this.uiNode(cardBox, '卡池拥有状态', 22, 105, 96, 28);
            const pg = pill.addComponent(Graphics);
            pg.fillColor = this.color(owned ? '#4F9B58' : '#8B7460');
            pg.roundRect(-48, -14, 96, 28, 14); pg.fill();
            const pillLbl = this.text(pill, owned ? '本体 ×' + copies : '未获得', 0, 0, 90, 24, 16, '#FFFDF5');
            pillLbl.isBold = true; pillLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

            // 中央头像 + 骨头铭牌名称
            this.petAvatar(cardBox, id, 0, 14, 134, false);
            const nameLbl = this.dailyText(cardBox, b.name, 0, -102, 164, 34, 24);
            nameLbl.color = this.color('#49301E');

            // 下半部分：紧凑详情卡条（品类/稀有度、图鉴首获钻石、性格词条）
            const info = this.uiNode(slot, '卡池详情信息条', 0, -152, 274, 88);
            const ig = info.addComponent(Graphics);
            ig.fillColor = this.color('#FFF8EB'); ig.strokeColor = this.color('#DCC097'); ig.lineWidth = 2.5;
            ig.roundRect(-137, -44, 274, 88, 16); ig.fill(); ig.stroke();
            const meta = this.text(info, (b.kind === 'cat' ? '猫咪' : '狗狗') + ' · ' + rarity.label, -48, 19, 164, 28, 18, rarity.badgeBg);
            meta.isBold = true; meta.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            this.diamondBadge(info, b.unlockGems, 80, 19, 92, 25, '#E05744', '#FFFDF5', 14);
            const traitLbl = this.text(info, '性格·' + trait.name + '  ' + trait.summary, 0, -18, 258, 28, 16, '#6C4D33');
            traitLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        });

        // 左右快捷翻卡箭头（兼顾触屏滑动与鼠标轻点翻页）
        const maxScroll = Math.max(0, totalW - viewW);
        const nudge = (dir: number) => {
            const cur = scroll.getScrollOffset().x;
            const next = Math.max(0, Math.min(maxScroll, -cur + dir * pitch));
            scroll.scrollToOffset(new Vec2(next, 0), 0.22);
        };
        for (const [label, dir, ax] of [['‹', -1, -356], ['›', 1, 356]] as const) {
            const arrow = this.uiNode(content, dir < 0 ? '卡池左滑按钮' : '卡池右滑按钮', ax, -28, 46, 72);
            const ag = arrow.addComponent(Graphics);
            ag.fillColor = new Color(111, 72, 43, 195);
            ag.roundRect(-23, -36, 46, 72, 23); ag.fill();
            const txt = this.text(arrow, label, 0, 2, 40, 48, 36, '#FFF8E8');
            txt.isBold = true;
            this.intercept(arrow); this.pressVisualFeedback(arrow);
            arrow.on(Node.EventType.TOUCH_END, () => nudge(dir), this);
        }

        if (focusBreedId !== undefined) {
            const idx = order.indexOf(focusBreedId);
            if (idx >= 0) {
                const centerX = pad + slotW / 2 + idx * pitch;
                const target = Math.max(0, Math.min(maxScroll, centerX - viewW / 2));
                scroll.scrollToOffset(new Vec2(target, 0), 0);
            } else {
                scroll.scrollToLeft(0);
            }
        } else {
            scroll.scrollToLeft(0);
        }

        const closeBtn = content.getChildByName('弹窗按钮-知道了')!;
        closeBtn.setPosition(0, -334);
        closeBtn.off(Node.EventType.TOUCH_START); closeBtn.off(Node.EventType.TOUCH_CANCEL); closeBtn.off(Node.EventType.TOUCH_END);
        const btnArt = this.shopArt(closeBtn, 'buy', 0, 0, 380 * ratio, 380 * ratio * 120 / 321);
        btnArt.setSiblingIndex(0);
        closeBtn.getComponent(Sprite)!.enabled = false;
        this.pressVisualFeedback(closeBtn, closeBtn.children.slice());
        closeBtn.on(Node.EventType.TOUCH_END, () => this.closeDialog(), this);
        this.layoutDialog();
    }

    private updateRecruit() {
        this.updateRecruitRewards();
        const state = this.data.recruit;
        this.recruitCards.forEach(item => {
            const count = state.copies[item.id] || 0;
            item.countLabel.string = '×' + count;
            if (isValid(item.pill, true)) {
                item.pill.clear();
                item.pill.fillColor = this.color(count > 0 ? '#4F9B58' : '#8B7460');
                item.pill.roundRect(-29, -12, 58, 24, 12);
                item.pill.fill();
            }
        });
        const next = nextMilestone(state.claimed), ready = state.total >= next;
        if (this.recruitProgress) this.recruitProgress.string = state.total + ' / ' + next;
        const rewardHint = this.sheet?.getChildByName('领取招募累计奖励')?.getChildByName('招募奖励说明')?.getComponent(Label);
        if (rewardHint) rewardHint.string = ready ? '已达标，点击领取\n获得1只伙伴本体' : '再招募 ' + (next - state.total) + ' 次\n达标送1只伙伴本体';
        if (this.recruitBadge) this.recruitBadge.active = ready;
        const fill = this.sheet?.getChildByName('领取招募累计奖励')?.getChildByName('招募累计进度填充')?.getComponent(Sprite);
        if (fill) fill.fillRange = Math.min(1, state.total / next);
        if (this.recruitResult) {
            const counts = BREEDS.map((b, id) => ({ name: b.name, count: state.recent.filter(value => value === id).length })).filter(item => item.count);
            this.recruitResult.string = counts.length ? '最近获得：' + counts.map(item => item.name + '×' + item.count).join('、') : '重复伙伴保留本体供升星 · 现含' + BREEDS.length + '种猫狗';
        }
    }

    private renderRecruit() {
        const panel = this.sheet!;
        this.recruitLabels = [];
        this.recruitCards = [];
        // 背景独立于正文缩放，位于货币与底栏后方，且不拦截输入。
        this.recruitBackground = this.recruitArt(this.ui, 'background', 0, 0, 1080, 1920);
        this.recruitBackground.setSiblingIndex(0);
        // 招牌向左移并与左上玩家头像左缘对齐（(-236-300)*0.9551 ≈ -512 ≈ 头像框左缘 -511）。
        this.recruitArt(panel, 'title', -236, 606, 600, 230);
        // 按1536源图真实内区映射：主牌与下方副条独立定位，居中落入木牌与丝带框内。
        this.dailyText(panel, '猫狗招募', -236, 632, 400, 78, 62, false, true).node.name = '招募大标题';
        this.dailyText(panel, '与可爱的毛孩子相遇吧！', -236, 536, 350, 29, 24).node.name = '招募标题描述';
        // 招募奖励整个功能面板向右移，与左侧招牌形成舒展对称留白，不遮挡中央猫狗立绘。
        const reward = this.uiNode(panel, '领取招募累计奖励', 388, 592, 300, 222);
        this.recruitArt(reward, 'description', 0, 0, 300, 222);
        void this.navArt(reward, 'label0', 22, 52, 152, 64);
        this.recruitArt(reward, 'chest', -86, 52, 40, 38);
        this.dailyText(reward, '招募奖励', 22, 54, 118, 30, 24).node.name = '招募奖励标题';
        const hint = this.dailyText(reward, '', 0, -8, 228, 52, 20);
        hint.node.name = '招募奖励说明'; hint.enableWrapText = true;
        const track = this.recruitArt(reward, 'progress-track', -18, -66, 204, 204 * 120 / 588);
        track.name = '招募累计进度槽';
        // 填充仅适配内槽，右侧留出独立放大镜图标位避免压槽出框。
        const bar = this.uiNode(reward, '招募累计进度填充', -18, -66, 182, 22);
        const fill = bar.addComponent(Sprite); fill.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/header/xp-fit/spriteFrame', SpriteFrame, (error, frame) => {
            if (error || !frame || !isValid(fill, true)) return;
            fill.spriteFrame = frame; fill.type = Sprite.Type.FILLED;
            fill.fillType = Sprite.FillType.HORIZONTAL; fill.fillStart = 0;
            fill.fillRange = Math.min(1, this.data.recruit.total / nextMilestone(this.data.recruit.claimed));
        });
        this.intercept(reward); this.pressVisualFeedback(reward);
        reward.on(Node.EventType.TOUCH_END, () => this.recruitTransaction('reward'), this);
        this.recruitBadge = this.recruitArt(reward, 'badge', 131, 92, 40, 43);
        this.recruitBadge.active = false;
        this.recruitProgress = this.dailyText(reward, '', -18, -66, 156, 32, 22);
        this.recruitProgress.node.name = '招募累计进度文字';
        const search = this.uiNode(reward, '查看累计招募奖励', 108, -66, 48, 48);
        this.recruitArt(search, 'search', 0, 0, 42, 42);
        this.intercept(search); this.pressVisualFeedback(search);
        search.on(Node.EventType.TOUCH_END, () => this.showRecruitRewards(), this);

        // 招募记录通用按钮：位于「招募奖励」正下方，点击弹窗查看最近 50 条招募历史
        const historyBtn = this.dailyButton(panel, '招募记录', 388, 438, 224, 60, () => this.showRecruitHistoryDialog(), 24);
        historyBtn.name = '查看招募记录按钮';
        // 招募规则按钮：位于「招募记录」正下方，点击查看完整招募概率与规则说明
        const rulesBtn = this.dailyButton(panel, '招募规则', 388, 368, 224, 58, () => this.showRecruitRulesDialog(), 24);
        rulesBtn.name = '查看招募规则按钮';
        // P0 高转化广告位：招募页「看广告免费单抽 1 次」醒目按钮
        const freeAdBtn = this.uiNode(panel, '看广告免费单抽按钮', 0, -196, 396, 62);
        const fbg = freeAdBtn.addComponent(Graphics);
        fbg.fillColor = new Color(235, 118, 42, 245);
        fbg.roundRect(-198, -31, 396, 62, 31); fbg.fill();
        fbg.lineWidth = 3; fbg.strokeColor = new Color(255, 238, 186, 255);
        fbg.roundRect(-198, -31, 396, 62, 31); fbg.stroke();
        const flbl = this.text(freeAdBtn, '▶ 看广告免费单抽 1 次', 0, 0, 360, 40, 26, '#FFFDF5');
        flbl.isBold = true;
        this.intercept(freeAdBtn); this.pressVisualFeedback(freeAdBtn);
        freeAdBtn.on(Node.EventType.TOUCH_END, () => this.watchRecruitFreeDrawAd(), this);

        // 两个固定热区只缩放内部美术，价格使用原有钻石图标。
        const single = this.recruitButton(panel, '', 'normal', -240, -334, 460, 216, () => this.recruitTransaction('single'));
        single.name = '招募按钮-普通招募 · 300钻 / 1次';
        const ten = this.recruitButton(panel, '', 'advanced', 240, -334, 460, 216, () => this.recruitTransaction('ten'));
        ten.name = '招募按钮-高级招募 · 2700钻 / 10次';
        for (const [node, cost, count] of [[single, '300', '1'], [ten, '2700', '10']] as const) {
            const diamond = this.uiNode(node, '招募价格钻石', -64, 64, 44, 44 * 315 / 353);
            this.headerArt(diamond, 'diamond-icon');
            this.dailyText(node, '×' + cost, 30, 64, 140, 38, 30);
            this.dailyText(node, '招募' + count + '次', 0, 2, 300, 62, 46, false, true);
            this.dailyText(node, '随机获得伙伴本体', 0, -50, 285, 28, 22);
        }
        this.recruitArt(ten, 'discount', 170, 80, 96, 32);
        this.dailyText(ten, '9折', 170, 81, 62, 26, 22).node.name = '十抽9折文字牌';
        const preview = this.uiNode(panel, '招募预览横栏', 0, -594, 964, 296);
        const previewArt = this.uiNode(preview, '招募预览半透明底板', 0, 0, 964, 296);
        const previewFill = previewArt.addComponent(Graphics);
        previewFill.fillColor = new Color(111, 72, 43, 185);
        previewFill.roundRect(-482, -148, 964, 296, 26); previewFill.fill();
        this.dailyText(preview, '宠物预览', -340, 112, 220, 38, 28, true).node.name = '宠物预览标题';
        const swipeHint = this.text(preview, '左右滑动卡片浏览 · 点击看详情', -20, 112, 340, 28, 19, '#FFF3DC');
        swipeHint.node.name = '招募预览滑动提示';
        swipeHint.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        swipeHint.outlineColor = this.color('#4A2B14'); swipeHint.outlineWidth = 1.5;
        const details = this.uiNode(preview, '查看招募卡池', 368, 112, 200, 56);
        void this.navArt(details, 'label0', 0, 0, 168, 62);
        this.dailyText(details, '查看详情 ›', 0, 2, 132, 30, 23);
        this.intercept(details); this.pressVisualFeedback(details, details.children.slice());
        details.on(Node.EventType.TOUCH_END, () => this.showRecruitPoolDialog(), this);

        // 招募预览采用正式手绘稀有度图鉴卡片 + 横向流畅滑动条，展示全部 12 位猫狗伙伴。
        const viewW = 928, viewH = 204;
        const viewport = this.uiNode(preview, '招募预览可视窗口', 0, -28, viewW, viewH);
        viewport.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const strip = this.uiNode(viewport, '招募预览滚动内容', -viewW / 2, 0, viewW, viewH);
        strip.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        const previewScroll = viewport.addComponent(ScrollView);
        previewScroll.content = strip; previewScroll.horizontal = true; previewScroll.vertical = false;
        previewScroll.cancelInnerEvents = true; previewScroll.elastic = true; previewScroll.inertia = true;

        const order = this.recruitPoolOrder();
        const cardW = 172, cardH = 186, gap = 12, pad = 10;
        const totalW = Math.max(viewW, pad * 2 + order.length * cardW + (order.length - 1) * gap);
        strip.getComponent(UITransform)!.setContentSize(totalW, viewH);

        order.forEach((id, idx) => {
            const b = BREEDS[id];
            const x = pad + cardW / 2 + idx * (cardW + gap);
            const card = this.uiNode(strip, '招募本体-' + id, x, 0, cardW, cardH);
            this.albumArt(card, 'card-' + b.rarity.toLowerCase(), 0, 0, cardW, cardH, '图鉴卡片底框', false);
            const badgeH = b.rarity === 'SSSR' ? 45 : 40;
            this.albumArt(card, 'rarity-' + b.rarity.toLowerCase(), -58, 65, 38, badgeH, '稀有度徽章-' + b.rarity);
            const pillNode = this.uiNode(card, '招募本体数标签', 12, 67, 58, 24);
            const pill = pillNode.addComponent(Graphics);
            const countLabel = this.text(pillNode, '×0', 0, 0, 54, 22, 15, '#FFFDF5');
            countLabel.isBold = true; countLabel.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            this.petAvatar(card, id, 0, 9, 86, false);
            const nameLabel = this.dailyText(card, b.name, 0, -64, 114, 26, 17);
            nameLabel.color = this.color('#49301E');
            this.pressVisualFeedback(card, card.children.slice());
            this.scrollTap(card, () => this.showRecruitPoolDialog(id));
            this.recruitLabels.push(countLabel);
            this.recruitCards.push({ id, pill, countLabel });
        });
        previewScroll.scrollToLeft(0);

        // 最近招募记录已迁至「招募记录」弹窗（展示最近 50 条），避免底部文字溢出遮挡画面
        this.recruitResult = null;
        // 招募页局部减弱浅色描边，其他界面保持原样。
        const soften = (node: Node) => {
            if (node.name === '招募本体数标签' || node.name === '招募预览滑动提示') return;
            const label = node.getComponent(Label);
            if (label) label.outlineWidth = 1;
            node.children.forEach(soften);
        };
        soften(panel);
        this.updateRecruit();
    }
    private albumArt(parent: Node, key: string, x: number, y: number, w: number, h: number, name = '图鉴素材-' + key, sliced = false) {
        const node = this.uiNode(parent, name, x, y, w, h);
        const sprite = node.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        if (sliced) sprite.type = Sprite.Type.SLICED;
        const request = {};
        this.spriteRequests.set(sprite, request);
        resources.load('art/album/' + key + '/spriteFrame', SpriteFrame, (error, frame) => {
            if (error || !frame || !isValid(node, true) || !isValid(sprite, true) || this.spriteRequests.get(sprite) !== request) return;
            sprite.spriteFrame = frame;
            if (sliced) {
                // 等比缩放九宫格节点，防止高分辨率圆角贴图在较矮的页签/横卡上被纵向压扁成尖角。
                const scale = Math.min(1, w / frame.originalSize.width, h / frame.originalSize.height);
                node.getComponent(UITransform)!.setContentSize(w / scale, h / scale);
                node.setScale(scale, scale, 1);
            }
        });
        return node;
    }

    private closeGmPanel() {
        if (!this.gmPanel) return;
        this.gmPanel.active = false;
        this.gmPanel.removeFromParent();
        this.gmPanel.destroy();
        this.gmPanel = null;
        this.blockedUntil = Date.now() + 300;
    }

    private layoutGmPanel() {
        if (!this.gmPanel || !isValid(this.gmPanel, true)) return;
        this.gmPanel.getComponent(UITransform)!.setContentSize(this.width, this.height);
        const shade = this.gmPanel.getComponent(Graphics)!;
        shade.clear(); shade.fillColor = new Color(0, 0, 0, 150);
        shade.rect(-this.width / 2, -this.height / 2, this.width, this.height); shade.fill();
        const card = this.gmPanel.getChildByName('GM卡片');
        if (card) {
            const scale = Math.min(1, (this.width - 40) / 860, (this.height - 80) / 1180);
            card.setScale(scale, scale, 1);
        }
    }

    private refreshGmEntryVisibility() {
        const gmEntry = this.ui?.getChildByName('GM调试入口');
        if (!gmEntry) return;
        const hideChrome = this.page === 'login' || this.page === 'loading' || (this.page === 'settings' && this.settingsReturnPage === 'login');
        gmEntry.active = this.enableGm && this.gmUnlocked && !hideChrome && this.page !== 'album' && this.page !== 'profile' && this.page !== 'layout';
    }

    private onGmScreenTap = () => {
        if (!this.enableGm || this.gmUnlocked) return;
        const now = Date.now();
        if (now - this.gmLastTapAt < 30) return;
        if (now - this.gmLastTapAt > 1200) this.gmTapCount = 0;
        this.gmLastTapAt = now;
        this.gmTapCount++;
        if (this.gmTapCount >= 5) {
            this.gmUnlocked = true;
            this.gmTapCount = 0;
            this.refreshGmEntryVisibility();
            this.toast('已解锁 GM 调试入口');
        }
    };

    public toggleGmPanel() {
        if (!this.enableGm || !this.gmUnlocked) return;
        if (this.gmPanel) { this.closeGmPanel(); return; }
        const overlay = this.uiNode(this.ui, 'GM调试面板', 0, 0, this.width, this.height);
        this.gmPanel = overlay;
        overlay.addComponent(Graphics); this.intercept(overlay);
        const card = this.uiNode(overlay, 'GM卡片', 0, 0, 860, 1120);
        this.intercept(card);
        const bg = card.addComponent(Graphics);
        bg.fillColor = this.color('#FFF9EC'); bg.strokeColor = this.color('#B87B44'); bg.lineWidth = 6;
        bg.roundRect(-430, -560, 860, 1120, 32); bg.fill(); bg.stroke();
        this.dailyText(card, 'GM 预览调试面板', 0, 500, 480, 54, 38);
        const closeBtn = this.bagButton(card, '关闭', 330, 500, 120, 52, () => this.closeGmPanel());
        closeBtn.name = '关闭GM按钮';

        const refreshVisible = () => {
            this.renderHeader();
            if (this.page === 'album') this.renderAlbumGrid();
            else if (this.page === 'profile') this.refreshProfileInPlace();
            else if (this.page === 'pet') this.renderPet();
            else if (this.page === 'bag') this.updateBag();
            else if (this.page === 'recruit') this.updateRecruit();
            else if (this.page === 'adventure') this.updateAdventureLabel();
            else if (this.page === 'shop') this.updateShopLabels();
        };
        const activePetId = () => (this.page === 'profile' ? this.profilePetId : this.selected);

        const actions: [string, () => void][] = [
            ['钻石 +10000', () => {
                const c = this.dailyCandidate();
                c.gems = Math.min(100000000, c.gems + 10000);
                if (this.commitShop(c)) { refreshVisible(); this.toast('GM：钻石 +10000'); }
            }],
            ['金币 +10000', () => {
                const c = this.dailyCandidate();
                c.coins = Math.min(100000000, c.coins + 10000);
                if (this.commitShop(c)) { refreshVisible(); this.toast('GM：金币 +10000'); }
            }],
            ['解锁全部 ' + BREEDS.length + ' 伙伴', () => {
                const c = this.dailyCandidate();
                const owned = new Set(c.pets.map(p => p.id));
                const added: Pet[] = [];
                const copies = { ...c.recruit.copies };
                BREEDS.forEach(b => {
                    if (!owned.has(b.id)) {
                        const np = this.makePet(b.id, 78, 84, 88, 82);
                        c.pets = [...c.pets, np];
                        added.push(np);
                        copies[b.id] = Math.max(1, copies[b.id] || 0);
                    }
                });
                c.recruit = { ...c.recruit, copies };
                if (this.commitShop(c)) {
                    added.forEach(p => this.spawnPet(p));
                    refreshVisible();
                    this.toast('GM：已解锁全部 ' + BREEDS.length + ' 只伙伴');
                }
            }],
            ['全伙伴本体 +5', () => {
                const c = this.dailyCandidate();
                const copies = { ...c.recruit.copies };
                BREEDS.forEach(b => { copies[b.id] = Math.min(999, (copies[b.id] || 0) + 5); });
                c.recruit = { ...c.recruit, copies };
                if (this.commitShop(c)) { refreshVisible(); this.toast('GM：全伙伴升星本体 +5'); }
            }],
            ['当前伙伴升 1 星', () => {
                const pid = activePetId();
                const pet = this.data.pets.find(p => p.id === pid);
                if (!pet) { this.toast('请先选中已解锁伙伴'); return; }
                const nextStar = Math.min(MAX_PET_STAR, pet.star + 1);
                const ownedOutfits = pet.ownedOutfits.slice();
                if (nextStar >= 3 && !ownedOutfits.includes('gold_crown')) ownedOutfits.push('gold_crown');
                const nextPet: Pet = { ...pet, star: nextStar, ownedOutfits };
                const c = this.dailyCandidate();
                c.pets = c.pets.map(p => p.id === pid ? nextPet : p);
                if (this.commitShop(c)) {
                    const a = this.actors.find(x => x.pet.id === pid);
                    if (a) a.pet = nextPet;
                    refreshVisible();
                    this.toast('GM：' + this.petDisplayName(pid) + ' 已升至 ' + nextStar + ' 星');
                }
            }],
            ['重置图鉴领奖', () => {
                const c = this.dailyCandidate();
                c.albumClaimed = {};
                if (this.commitShop(c)) { refreshVisible(); this.toast('GM：图鉴解锁钻石已可重新领取'); }
            }],
            ['全伙伴状态回满', () => {
                const c = this.dailyCandidate();
                c.pets = c.pets.map(p => ({ ...p, hunger: 100, clean: 100, energy: 100, joy: 100 }));
                if (this.commitShop(c)) {
                    c.pets.forEach(p => { const a = this.actors.find(x => x.pet.id === p.id); if (a) a.pet = p; });
                    refreshVisible(); this.toast('GM：全部伙伴状态已回满 100');
                }
            }],
            ['全状态降到 50', () => {
                const c = this.dailyCandidate();
                c.pets = c.pets.map(p => ({ ...p, hunger: 50, clean: 50, energy: 50, joy: 50 }));
                if (this.commitShop(c)) {
                    c.pets.forEach(p => { const a = this.actors.find(x => x.pet.id === p.id); if (a) a.pet = p; });
                    refreshVisible(); this.toast('GM：全部状态已设为 50（偏低状态）');
                }
            }],
            ['全状态归 0', () => {
                const c = this.dailyCandidate();
                c.pets = c.pets.map(p => ({ ...p, hunger: 0, clean: 0, energy: 0, joy: 0 }));
                if (this.commitShop(c)) {
                    c.pets.forEach(p => { const a = this.actors.find(x => x.pet.id === p.id); if (a) a.pet = p; });
                    refreshVisible(); this.toast('GM：全部状态已归 0（危急气泡测试）');
                }
            }],
            ['触发相遇气泡', () => {
                this.closeGmPanel();
                this.open('home');
                this.actors.slice(0, 4).forEach((a, i) => this.showSocialBubble(a, i % 2 === 0 ? -1 : 1));
                this.toast('GM：已触发庭院相遇气泡');
            }],
            ['当前宠全装扮皮肤', () => {
                const pid = activePetId();
                const pet = this.data.pets.find(p => p.id === pid);
                if (!pet) { this.toast('请先选中已解锁伙伴'); return; }
                const allOutfits = PET_OUTFITS.map(o => o.id);
                const allCoats = PET_COATS.map(co => co.id);
                const nextPet: Pet = { ...pet, ownedOutfits: allOutfits, ownedCoats: allCoats };
                const c = this.dailyCandidate();
                c.pets = c.pets.map(p => p.id === pid ? nextPet : p);
                if (this.commitShop(c)) {
                    const a = this.actors.find(x => x.pet.id === pid);
                    if (a) a.pet = nextPet;
                    refreshVisible(); this.toast('GM：已为' + this.petDisplayName(pid) + '解锁全部装扮与服装皮肤');
                }
            }],
            ['全伙伴随机换装', () => {
                const outfits = PET_OUTFITS.filter(o => o.id !== 'none').map(o => o.id);
                const coats = PET_COATS.filter(co => co.id !== 'original').map(co => co.id);
                const c = this.dailyCandidate();
                c.pets = c.pets.map((p, idx) => {
                    const o = outfits[idx % outfits.length];
                    const co = coats[idx % coats.length];
                    const ownedOutfits = Array.from(new Set<OutfitId>([...p.ownedOutfits, o]));
                    const ownedCoats = Array.from(new Set<CoatId>([...p.ownedCoats, co]));
                    return { ...p, outfit: o, coat: co, ownedOutfits, ownedCoats };
                });
                if (this.commitShop(c)) {
                    c.pets.forEach(p => { void this.refreshPetAppearance(p.id); });
                    refreshVisible(); this.toast('GM：已为全部伙伴换上随机装扮与皮肤');
                }
            }],
            ['全道具 +5 / 经验+100', () => {
                const c = this.dailyCandidate();
                const inv = { ...c.itemInventory };
                ITEM_CATALOG.forEach(item => { inv[item.id] = Math.min(9999, (inv[item.id] || 0) + 5); });
                c.itemInventory = inv;
                c.food += 5; c.soap += 5; c.toy += 5;
                c.xp = Math.min(100000000, c.xp + 100);
                if (this.commitShop(c)) { refreshVisible(); this.toast('GM：全道具 +5，玩家经验 +100'); }
            }],
            ['冒险快进+6小时', () => {
                const c = this.dailyCandidate();
                c.adventureIdleStart = Math.max(0, (c.adventureIdleStart || Date.now()) - 6 * 3600000);
                if (this.commitShop(c)) {
                    const p0 = this.data.pets.find(p => !p.dead && !p.lost);
                    if (p0) this.triggerAdventureOutcome(p0, rollAdventureEvent(this.petDisplayName(p0.id), BREEDS[p0.id].kind, p0.health, p0.joy));
                    refreshVisible(); this.toast('GM：挂机冒险快进 +6 小时，快去开宝箱看日记！');
                }
            }],
            ['庭院拉便便', () => {
                const alive = this.actors.find(a => !a.pet.dead && !a.dying);
                const x = alive ? alive.node.position.x : 0.2;
                const z = alive ? alive.node.position.z : 1.4;
                this.spawnYardPoop(alive ? alive.pet.id : 0, x, z);
                this.closeGmPanel();
                this.open('home');
                this.toast('GM：庭院出现一坨便便，点击即可清理！');
            }],
            ['当前宠生病(健康20)', () => {
                const pid = activePetId();
                const c = this.dailyCandidate();
                const pet = c.pets.find(p => p.id === pid && !p.dead);
                if (!pet) { this.toast('请先选中存活伙伴'); return; }
                pet.health = 20; pet.clean = 18; pet.hunger = 15;
                if (this.commitShop(c)) {
                    const a = this.actors.find(x => x.pet.id === pid);
                    if (a) a.pet = pet;
                    refreshVisible(); this.toast('GM：' + this.petDisplayName(pid) + ' 健康度已设为 20（生病中）');
                }
            }],
            ['触发死亡鬼魂演示', () => {
                const pid = activePetId();
                const pet = this.data.pets.find(p => p.id === pid && !p.dead);
                if (!pet) { this.toast('请先选中存活伙伴'); return; }
                this.closeGmPanel();
                this.open('home');
                this.triggerPetDeath(pet);
            }],
            ['复活全部伙伴', () => {
                const c = this.dailyCandidate();
                let revived = 0;
                c.pets = c.pets.map(p => {
                    if (!p.dead) return p;
                    revived++;
                    return { ...p, dead: false, injured: false, health: 100, hunger: 85, clean: 85, energy: 90, joy: 85 };
                });
                if (this.commitShop(c)) {
                    c.pets.forEach(p => {
                        if (!this.actors.some(a => a.pet.id === p.id)) this.spawnPet(p);
                    });
                    refreshVisible(); this.toast(revived > 0 ? 'GM：已复活 ' + revived + ' 只伙伴并满血回归！' : 'GM：全部伙伴均健在');
                }
            }],
            ['全部家具 +1', () => {
                const c = this.dailyCandidate();
                const inv = { ...(c.furnitureInventory || {}) };
                FURNITURE_CATALOG.forEach(f => { inv[f.id] = (inv[f.id] || 0) + 1; });
                c.furnitureInventory = inv;
                if (this.commitShop(c)) {
                    refreshVisible();
                    this.toast('GM：全部 ' + FURNITURE_CATALOG.length + ' 款家具/装饰均已 +1 存入仓库！');
                }
            }],
            ['模拟激励视频通过', () => {
                if (!DEBUG) return;
                if (this.rewardedVideoProvider instanceof TapTapRewardedVideoProvider) {
                    this.setRewardedVideoProvider({ show: cb => cb('completed') });
                    this.toast('GM：已开启调试广告模拟');
                } else {
                    this.setRewardedVideoProvider(new TapTapRewardedVideoProvider());
                    this.toast('GM：已恢复 TapTap 真实广告');
                }
            }],
            ['全宠去睡觉(Zzz)', () => {
                const c = this.dailyCandidate();
                c.pets = c.pets.map(p => p.dead || p.lost || p.adventuring ? p : { ...p, energy: 18 });
                if (this.commitShop(c)) {
                    this.closeGmPanel();
                    this.open('home');
                    const animActors = this.page === 'adventure' ? [...this.actors, ...this.advGuestActors] : this.actors;
            animActors.forEach(a => {
                        const updated = this.data.pets.find(p => p.id === a.pet.id);
                        if (updated) a.pet = updated;
                        if (!a.pet.dead && !a.pet.lost && !a.pet.adventuring) {
                            a.activity = undefined;
                            this.tryStartFurnitureActivity(a);
                        }
                    });
                    this.toast('GM：已将体力降至 18，猫狗正自动前往猫窝/狗窝睡觉！');
                }
            }],
            ['触发庭院打架', () => {
                this.closeGmPanel();
                this.open('home');
                const alive = this.actors.filter(a => isValid(a.node, true) && a.node.active && !a.pet.dead && !a.pet.lost && !a.pet.adventuring);
                if (alive.length < 2) { this.toast('庭院至少需要 2 只在场伙伴才能打架'); return; }
                const a = alive[0], b = alive[1];
                a.activity = undefined; b.activity = undefined;
                if (isValid(a.visual, true)) a.visual.active = true;
                if (isValid(b.visual, true)) b.visual.active = true;
                a.node.setPosition(-0.4, 0, 1.4); b.node.setPosition(0.4, 0, 1.4);
                this.triggerYardFight(a, b);
            }],
            ['触发猫狗拆家', () => {
                this.closeGmPanel();
                this.open('home');
                if (!this.triggerYardWreck()) this.toast('庭院暂无可拆的家具或伙伴');
            }],
            ['重置今日签到', () => {
                const c = this.dailyCandidate();
                c.signIn = { ...(c.signIn || newSignIn()), lastSignDay: -1, todayAdClaimed: false, todayBaseGems: 0 };
                if (this.commitShop(c)) {
                    this.refreshTaskRedDots();
                    if (this.page === 'signin' && this.sheet && isValid(this.sheet, true)) {
                        this.sheet.removeAllChildren(); this.renderSignIn();
                    }
                    this.toast('GM：已重置今日签到状态，可立即测试下一天签到！');
                }
            }],
        ];

        actions.forEach(([title, run], idx) => {
            const col = idx % 2, row = Math.floor(idx / 2);
            const x = col === 0 ? -195 : 195;
            const y = 420 - row * 78;
            const btn = this.bagButton(card, title, x, y, 360, 66, run);
            btn.name = 'GM按钮-' + title;
        });

        const resetBtn = this.bagButton(card, '清空存档重置初始态', 0, -492, 460, 68, () => {
            const fresh = this.fresh();
            if (!this.commitShop(fresh)) return;
            const animActors = this.page === 'adventure' ? [...this.actors, ...this.advGuestActors] : this.actors;
            animActors.forEach(a => { if (isValid(a.node, true)) a.node.destroy(); });
            this.actors = [];
            this.data.pets.forEach(p => this.spawnPet(p));
        this.scheduleOnce(() => { if (isValid(this, true)) this.checkMainCityAlerts(); }, 0.35);
            this.selected = 0; this.petSelected = false;
            this.closeGmPanel();
            this.open('home');
            this.renderHeader();
            this.toast('GM：已重置为初始庭院存档');
        });
        resetBtn.name = 'GM重置存档按钮';
        const rLbl = resetBtn.getChildByName('文字')?.getComponent(Label);
        if (rLbl) rLbl.color = this.statusColor(false);

        this.layoutGmPanel();
    }

    private scrollTap(node: Node, action: () => void) {
        let start: Vec2 | null = null;
        let moved = false;
        node.on(Node.EventType.TOUCH_START, (event: EventTouch) => {
            start = event.getUILocation().clone(); moved = false;
            this.blockedUntil = Date.now() + 350;
        }, this);
        node.on(Node.EventType.TOUCH_MOVE, (event: EventTouch) => {
            if (start && Vec2.distance(start, event.getUILocation()) > 12) moved = true;
        }, this);
        node.on(Node.EventType.TOUCH_CANCEL, () => { start = null; moved = true; }, this);
        node.on(Node.EventType.TOUCH_END, (event: EventTouch) => {
            this.blockedUntil = Date.now() + 350;
            const tap = start && !moved && Vec2.distance(start, event.getUILocation()) <= 12;
            start = null;
            if (tap) { SoundManager.playSfx('click'); action(); }
        }, this);
    }

    private currencyIcon(parent: Node, currency: Currency, x: number, y: number, size: number) {
        const key = currency === 'gems' ? 'diamond-icon' : 'coin-icon';
        const aspect = currency === 'gems' ? 315 / 353 : 348 / 341;
        const w = aspect >= 1 ? size / aspect : size;
        const h = aspect >= 1 ? size : size * aspect;
        const node = this.uiNode(parent, '货币图标-' + currency, x, y, w, h);
        this.headerArt(node, key);
        return node;
    }

    private loadOutfitIcon(sprite: Sprite, id: string) {
        let loading = this.outfitIcons.get(id);
        if (!loading) {
            loading = new Promise<SpriteFrame | null>(resolve => {
                resources.load('art/outfits/' + id + '/spriteFrame', SpriteFrame, (error, frame) => {
                    if (!isValid(this, true)) { resolve(null); return; }
                    resolve(error || !frame ? null : frame);
                });
            });
            this.outfitIcons.set(id, loading);
        }
        void loading.then(frame => {
            if (frame && isValid(this, true) && isValid(sprite, true)) sprite.spriteFrame = frame;
        });
    }

    private pillBadge(parent: Node, text: string, x: number, y: number, w: number, h: number, bg: string, fg = C.white, font = 18) {
        const node = this.uiNode(parent, '标签-' + text, x, y, w, h);
        const g = node.addComponent(Graphics);
        g.fillColor = this.color(bg);
        g.roundRect(-w / 2, -h / 2, w, h, h / 2); g.fill();
        const label = this.text(node, text, 0, 0, w - 8, h - 2, font, fg);
        label.isBold = true; label.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        return node;
    }

    private diamondBadge(parent: Node, amount: number, x: number, y: number, w: number, h: number, bg: string, fg = C.white, font = 17) {
        const node = this.uiNode(parent, '钻石标签-' + amount, x, y, w, h);
        const g = node.addComponent(Graphics);
        g.fillColor = this.color(bg);
        g.roundRect(-w / 2, -h / 2, w, h, h / 2); g.fill();
        this.currencyIcon(node, 'gems', -w / 2 + 19, 0, 22);
        const label = this.text(node, '+' + amount, 10, 0, w - 34, h - 2, font, fg);
        label.isBold = true; label.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        return node;
    }

    private starTierBadge(parent: Node, star: number, x: number, y: number, size: number) {
        // 每 5 星进阶一阶图标：5★金星(star-1)、10★蓝星(star-2)、15★紫星(star-3)、20★粉星(star-4)、25★金冠(star-5)、30★羽翼皇冠(star-6)。
        // 整 5 星时仅显示一颗对应阶位星标；中间星级旁标注当前星数。
        const s = Math.max(1, Math.floor(star));
        const tier = Math.max(1, Math.min(6, Math.ceil(s / 5)));
        const aspect = tier === 6 ? 202 / 150 : tier === 5 ? 158 / 150 : 150 / 148;
        const iconW = Math.round(size * aspect);
        const showNum = s % 5 !== 0;
        const wrap = this.uiNode(parent, '星级图标-' + s, x, y, showNum ? iconW + 34 : iconW, size);
        this.albumArt(wrap, 'star-' + tier, showNum ? -14 : 0, 0, iconW, size, '星阶图标-' + tier);
        if (showNum) {
            const num = this.dailyText(wrap, String(s), iconW / 2 - 2, 0, 36, size, Math.max(16, Math.round(size * 0.56)));
            num.color = this.color('#D9781E');
        }
        return wrap;
    }

    public openProfile(petId: number, tab: 'overview' | 'star' | 'outfit' = 'overview') {
        if (!this.data.pets.some(p => p.id === petId)) {
            this.toast('尚未解锁该伙伴，去招募看看吧');
            this.open('recruit');
            return;
        }
        this.profilePetId = petId;
        this.profileTab = tab;
        this.open('profile');
    }

    public claimAlbumReward(petId: number): boolean {
        const breed = BREEDS[petId];
        if (!breed || !this.data.pets.some(p => p.id === petId)) {
            this.toast('请先解锁该伙伴'); return false;
        }
        if (this.data.albumClaimed[petId]) {
            this.toast('已领取过该伙伴的图鉴解锁奖励'); return false;
        }
        const reward = breed.unlockGems;
        if (this.data.gems > 100000000 - reward) {
            this.toast('钻石接近存储上限，暂时无法领取'); return false;
        }
        const candidate: Save = {
            ...this.dailyCandidate(),
            gems: this.data.gems + reward,
            albumClaimed: { ...this.data.albumClaimed, [petId]: true },
        };
        if (!this.commitShop(candidate)) return false;
        this.renderHeader();
        if (this.page === 'profile') this.refreshProfileInPlace();
        else if (this.page === 'album') this.renderAlbumGrid();
        this.showRewardGrantDialog('图鉴解锁奖励', [{ kind: 'gems', amount: reward }], `解锁「${breed.name}」图鉴专属奖励`);
        return true;
    }

    public upgradePetStar(petId: number): boolean {
        const pet = this.data.pets.find(p => p.id === petId);
        if (!pet) { this.toast('尚未解锁该伙伴'); return false; }
        const req = STAR_REQUIREMENTS[pet.star];
        if (!req || pet.star >= MAX_PET_STAR) { this.toast('已达到最高星级 ★' + MAX_PET_STAR); return false; }
        const totalCopies = this.data.recruit.copies[petId] || 1;
        const extraCopies = Math.max(0, totalCopies - 1);
        if (extraCopies < req.extraCopies) {
            this.toast('多余本体不足（需要 ' + req.extraCopies + ' 个，可前往招募获得）'); return false;
        }
        if (this.data.coins < req.coins) {
            this.showCoinDialog(); return false;
        }
        const nextStar = req.nextStar;
        const ownedOutfits = pet.ownedOutfits.slice();
        let crownUnlocked = false;
        if (nextStar >= 3 && !ownedOutfits.includes('gold_crown')) {
            ownedOutfits.push('gold_crown');
            crownUnlocked = true;
        }
        const nextPet: Pet = { ...pet, star: nextStar, ownedOutfits };
        const nextRecruit: RecruitState = {
            ...this.data.recruit,
            copies: { ...this.data.recruit.copies, [petId]: totalCopies - req.extraCopies },
        };
        const candidate: Save = {
            ...this.dailyCandidate(),
            coins: this.data.coins - req.coins,
            pets: this.data.pets.map(p => p.id === petId ? nextPet : p),
            recruit: nextRecruit,
        };
        recordAchievement(candidate.achievements!, 'star');
        if (!this.commitShop(candidate)) return false;
        const actor = this.actors.find(a => a.pet.id === petId);
        if (actor) { actor.pet = nextPet; actor.timer = -1.3; }
        this.renderHeader();
        const spProf0 = getOrCreatePetSportProfile(this.ensureSportsSave(), petId);
        const oldSportPow = calcPetOverallSportPower(BREEDS[petId].rarity, pet.star, spProf0, false);
        const newSportPow = calcPetOverallSportPower(BREEDS[petId].rarity, nextStar, spProf0, false);
        const powGain = Math.max(0, newSportPow - oldSportPow);
        if (this.page === 'profile') this.refreshProfileInPlace();
        this.toast(`${this.petDisplayName(petId)} 升至 ★${nextStar}！运动战力 +${powGain}（现 ${newSportPow}）` + (crownUnlocked ? '，并免费解锁【星光小皇冠】！' : ''));
        return true;
    }

    public renamePet(petId: number, rawName: string): boolean {
        const pet = this.data.pets.find(p => p.id === petId);
        if (!pet) return false;
        const clean = sanitizeNickname(rawName);
        if (!clean) { this.toast('请输入新名字（1~8个字）'); return false; }
        if (clean === this.petDisplayName(petId)) { this.toast('新名字和当前名字一样哦'); return false; }
        const used = pet.renameCount || 0;
        const cost = used === 0 ? 0 : 100;
        if (cost > 0 && this.data.gems < cost) {
            this.closeDialog();
            this.showGemDialog();
            return false;
        }
        const nextPet: Pet = { ...pet, nickname: clean, renameCount: used + 1 };
        const candidate: Save = {
            ...this.dailyCandidate(),
            gems: this.data.gems - cost,
            pets: this.data.pets.map(p => p.id === petId ? nextPet : p),
        };
        if (!this.commitShop(candidate)) return false;
        const actor = this.actors.find(a => a.pet.id === petId);
        if (actor) actor.pet = nextPet;
        this.renderHeader();
        if (this.page === 'profile') this.refreshProfileInPlace();
        else if (this.page === 'pet') this.renderPet();
        else if (this.page === 'album') this.renderAlbumGrid();
        this.toast(cost > 0 ? '已改名为「' + clean + '」（消耗 100 钻石）' : '首次免费改名为「' + clean + '」');
        return true;
    }

    public selectPetOutfit(petId: number, outfitId: OutfitId): boolean {
        const pet = this.data.pets.find(p => p.id === petId);
        const def = PET_OUTFITS.find(o => o.id === outfitId);
        if (!pet || !def) return false;
        let owned = pet.ownedOutfits.includes(outfitId) || (def.freeAtStar !== undefined && pet.star >= def.freeAtStar);
        let coins = this.data.coins, gems = this.data.gems;
        const ownedOutfits = pet.ownedOutfits.slice();
        const outInv = { ...(this.data.outfitInventory || {}) };
        let usedBag = false;
        if (!owned) {
            if ((outInv[outfitId] || 0) > 0) {
                outInv[outfitId] = outInv[outfitId] - 1;
                owned = true;
                usedBag = true;
            } else if (def.unlockMode === 'ad') {
                this.unlockOutfitByAd(outfitId, petId);
                return false;
            } else if (def.currency === 'coins') {
                if (coins < def.price) { this.showCoinDialog(); return false; }
                coins -= def.price;
                owned = true;
            } else {
                if (gems < def.price) { this.showGemDialog(); return false; }
                gems -= def.price;
                owned = true;
            }
        }
        if (owned && !ownedOutfits.includes(outfitId)) ownedOutfits.push(outfitId);
        const nextPet: Pet = { ...pet, outfit: outfitId, ownedOutfits };
        const candidate: Save = {
            ...this.dailyCandidate(),
            coins, gems, outfitInventory: outInv,
            pets: this.data.pets.map(p => p.id === petId ? nextPet : p),
        };
        if (!this.commitShop(candidate)) return false;
        void this.refreshPetAppearance(petId);
        this.renderHeader();
        if (this.page === 'profile') this.refreshProfileInPlace();
        this.toast(usedBag ? `使用背包库存为${this.petDisplayName(petId)}免费解锁「${def.name}」` : '已为' + this.petDisplayName(petId) + '换上「' + def.name + '」');
        return true;
    }

    public selectPetCoat(petId: number, coatId: CoatId): boolean {
        const pet = this.data.pets.find(p => p.id === petId);
        const def = PET_COATS.find(c => c.id === coatId);
        if (!pet || !def) return false;
        let owned = pet.ownedCoats.includes(coatId);
        let coins = this.data.coins, gems = this.data.gems;
        const ownedCoats = pet.ownedCoats.slice();
        const coatInv = { ...(this.data.coatInventory || {}) };
        let usedBag = false;
        if (!owned) {
            if ((coatInv[coatId] || 0) > 0) {
                coatInv[coatId] = coatInv[coatId] - 1;
                owned = true;
                usedBag = true;
            } else if (def.unlockMode === 'ad') {
                this.unlockCoatByAd(coatId, petId);
                return false;
            } else if (def.currency === 'coins') {
                if (coins < def.price) { this.showCoinDialog(); return false; }
                coins -= def.price;
                owned = true;
            } else {
                if (gems < def.price) { this.showGemDialog(); return false; }
                gems -= def.price;
                owned = true;
            }
            if (owned) ownedCoats.push(coatId);
        }
        const nextPet: Pet = { ...pet, coat: coatId, ownedCoats };
        const candidate: Save = {
            ...this.dailyCandidate(),
            coins, gems, coatInventory: coatInv,
            pets: this.data.pets.map(p => p.id === petId ? nextPet : p),
        };
        if (!this.commitShop(candidate)) return false;
        void this.refreshPetAppearance(petId);
        this.renderHeader();
        if (this.page === 'profile') this.refreshProfileInPlace();
        this.toast(usedBag ? `使用背包库存为${this.petDisplayName(petId)}免费解锁「${def.name}」` : '已换上皮肤「' + def.name + '」');
        return true;
    }

    private showRenameDialog(petId: number) {
        if (this.dialog) return;
        const pet = this.data.pets.find(p => p.id === petId);
        if (!pet) return;
        const isFree = (pet.renameCount || 0) === 0;
        let editBox: EditBox | null = null;
        this.showDialog('改名', '', [
            { title: '确认', run: () => {
                const val = editBox ? editBox.string : '';
                if (this.renamePet(petId, val)) this.closeDialog();
            } },
            { title: '取消', run: () => this.closeDialog() },
        ]);
        if (!this.dialog) return;
        const content = this.dialog.getChildByName('通用弹窗面板')?.getChildByName('弹窗安全内容');
        if (!content) return;
        const body = content.getChildByName('弹窗正文');
        if (body) body.active = false;

        // 顶部引导提示
        const tip = this.text(content, '请输入新的宠物名称（最多8个字）', 0, 102, 640, 34, 24, '#6E4627');
        tip.isBold = true; tip.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        // 原生 EditBox 单行输入框：先将节点置为 inactive 再挂载组件并配置 inputMode=SINGLE_LINE，
        // 避免 addComponent 立即触发 onLoad 按默认 InputMode.ANY 创建多行 <textarea> 且强行设为顶对齐。
        const boxNode = this.uiNode(content, '改名输入框', 0, 32, 540, 70);
        boxNode.active = false;
        const bg = boxNode.addComponent(Graphics);
        bg.fillColor = this.color('#FFFDF7'); bg.strokeColor = this.color('#B88652'); bg.lineWidth = 3.5;
        bg.roundRect(-270, -35, 540, 70, 18); bg.fill(); bg.stroke();

        const txtNode = this.uiNode(boxNode, 'TEXT_LABEL', -268, 35, 536, 70);
        txtNode.getComponent(UITransform)!.setAnchorPoint(0, 1);
        const txtLbl = txtNode.addComponent(Label);
        txtLbl.fontSize = 28; txtLbl.lineHeight = 36; txtLbl.color = this.color('#4E2F1A');
        txtLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
        txtLbl.verticalAlign = Label.VerticalAlign.CENTER;
        txtLbl.overflow = Label.Overflow.CLAMP;
        txtLbl.enableWrapText = false;
        txtLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        const phNode = this.uiNode(boxNode, 'PLACEHOLDER_LABEL', -268, 35, 536, 70);
        phNode.getComponent(UITransform)!.setAnchorPoint(0, 1);
        const phLbl = phNode.addComponent(Label);
        phLbl.fontSize = 26; phLbl.lineHeight = 36; phLbl.color = this.color('#A99278');
        phLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
        phLbl.verticalAlign = Label.VerticalAlign.CENTER;
        phLbl.overflow = Label.Overflow.CLAMP;
        phLbl.enableWrapText = false;
        phLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        editBox = boxNode.addComponent(EditBox);
        editBox.inputMode = EditBox.InputMode.SINGLE_LINE;
        editBox.returnType = EditBox.KeyboardReturnType.DONE;
        editBox.textLabel = txtLbl;
        editBox.placeholderLabel = phLbl;
        editBox.maxLength = 8;
        editBox.placeholder = '点击输入新名字（1~8字）';
        editBox.string = this.petDisplayName(petId);
        boxNode.active = true;
        this.bindEditBoxKeyboardAdaptation(editBox);

        // 费用说明行：未改过名显示「首次改名免费」，已改过名仅显示「本次改名消耗 [💎] 100」（拆分为独立节点避免图标与文字重叠）
        if (isFree) {
            const costLbl = this.text(content, '首次改名免费', 0, -34, 600, 34, 24, '#228B3C');
            costLbl.isBold = true; costLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        } else {
            const costRow = this.uiNode(content, '改名费用提示行', 0, -34, 600, 36);
            const canAfford = this.data.gems >= 100;
            const col = canAfford ? '#228B3C' : '#C93832';
            const preLbl = this.text(costRow, '本次改名消耗', -56, 0, 170, 34, 24, col);
            preLbl.isBold = true; preLbl.horizontalAlign = Label.HorizontalAlign.RIGHT;
            preLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            this.currencyIcon(costRow, 'gems', 48, 0, 28);
            const numLbl = this.text(costRow, '100', 100, 0, 72, 34, 24, col);
            numLbl.isBold = true; numLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            numLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        }
    }

    private renderAlbum() {
        const panel = this.sheet!;
        // 全屏铺满图鉴底板（1080×1920，参考招募页无缝铺至底栏后方，不显示上方头像与货币栏）
        this.albumArt(panel, 'panel', 0, 0, 1080, 1920, '图鉴正式大底板');
        // 标题居中落在顶部猫耳黄色标题牌内（1536×2752 -> 1080×1920，标题牌中心 y=+823）
        this.dailyText(panel, '宠物图鉴', 0, 823, 440, 72, 48, false, true).node.name = '图鉴标题';
        const close = this.uiNode(panel, '收起图鉴', 462, 832, 104, 104);
        this.dailySprite(close, 'close', 0, 0, 92, 92, false, '关闭图标');
        this.shopButton(close, () => this.open('home'));

        // 顶部奶油横条内展示收集进度 + 待领解锁钻汇总（避开左侧手绘小猫爪印与右侧逗猫棒）
        const summaryRow = this.uiNode(panel, '图鉴收集统计行', 66, 660, 680, 44);
        const summary = this.dailyText(summaryRow, '', 0, 0, 680, 40, 25);
        summary.node.name = '图鉴收集统计';
        const summaryGem = this.currencyIcon(summaryRow, 'gems', 120, 0, 28);
        summaryGem.name = '图鉴汇总钻石图标';
        summaryGem.active = false;

        // 分类筛选页签：全部 / 猫咪 / 狗狗（位于内层奶油框顶部 y=+558）
        const tabs: [string, 'all' | Kind, string][] = [
            ['全部(' + BREEDS.length + ')', 'all', 'icon-all'],
            ['猫咪(' + BREEDS.filter(b => b.kind === 'cat').length + ')', 'cat', 'icon-cat'],
            ['狗狗(' + BREEDS.filter(b => b.kind === 'dog').length + ')', 'dog', 'icon-dog'],
        ];
        tabs.forEach(([title, filter, iconKey], i) => {
            const tab = this.uiNode(panel, '图鉴筛选-' + filter, -264 + i * 264, 558, 238, 60);
            this.albumArt(tab, this.albumFilter === filter ? 'tab-active' : 'tab-normal', 0, 0, 238, 60, '页签底图', false);
            this.albumArt(tab, iconKey, -72, 0, 36, 32, '页签图标-' + filter);
            const label = this.dailyText(tab, title, 18, 0, 150, 40, 24);
            label.node.name = '页签文字';
            this.intercept(tab); this.pressVisualFeedback(tab, tab.children.slice());
            tab.on(Node.EventType.TOUCH_END, () => {
                if (this.albumFilter === filter) return;
                this.albumFilter = filter;
                this.renderAlbumGrid();
            }, this);
        });

        // 内层圆角奶油区滚动网格（y=-490..+506，完整保留底部小猫简笔画、猫砂盆与主城底栏空间）
        const viewport = this.uiNode(panel, '图鉴可视窗口', 0, 8, 880, 996);
        viewport.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const content = this.uiNode(viewport, '图鉴滚动内容', 0, 498, 880, 996);
        content.getComponent(UITransform)!.setAnchorPoint(0.5, 1);
        const scroll = viewport.addComponent(ScrollView);
        scroll.content = content; scroll.horizontal = false; scroll.vertical = true;
        scroll.cancelInnerEvents = true; scroll.elastic = false; scroll.inertia = false;

        this.renderAlbumGrid();
    }

    private loadPetPortrait(skinKey: string): Promise<SpriteFrame | null> {
        let loading = this.petPortraits.get(skinKey);
        if (!loading) {
            loading = new Promise<SpriteFrame | null>(resolve => {
                resources.load('pets/portraits/' + skinKey + '/spriteFrame', SpriteFrame, (error, frame) => {
                    if (!isValid(this, true)) { resolve(null); return; }
                    resolve(error || !frame ? null : frame);
                });
            });
            this.petPortraits.set(skinKey, loading);
        }
        return loading;
    }

    private petPortrait(parent: Node, id: number, x: number, y: number, size: number, locked = false) {
        const b = BREEDS[id];
        const n = this.uiNode(parent, '伙伴立绘-' + b.kind + '-' + id, x, y, size, size);
        const art = this.uiNode(n, '伙伴头像图', 0, 0, size, size);
        const sprite = art.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        if (locked) sprite.color = new Color(156, 162, 172, 255);
        void this.loadPetPortrait(b.skin).then(frame => {
            if (!isValid(n, true) || !isValid(sprite, true)) return;
            if (frame) sprite.spriteFrame = frame;
        });
        if (locked) {
            const lock = this.uiNode(n, '未解锁遮罩', size * 0.28, -size * 0.28, 42, 42);
            const lg = lock.addComponent(Graphics);
            lg.fillColor = new Color(68, 72, 82, 220);
            lg.circle(0, 0, 20); lg.fill();
            lg.strokeColor = this.color('#F5E6C8'); lg.lineWidth = 3;
            lg.arc(0, 4, 6.5, 0, Math.PI, false); lg.stroke();
            lg.fillColor = this.color('#F5C85B');
            lg.roundRect(-8.5, -10, 17, 13, 3.5); lg.fill();
            lg.fillColor = new Color(68, 72, 82, 255);
            lg.circle(0, -3.5, 2.3); lg.fill();
        }
        return n;
    }

    private renderAlbumGrid() {
        if (this.page !== 'album' || !this.sheet || !isValid(this.sheet, true)) return;
        const panel = this.sheet;
        const unclaimedGems = this.data.pets.reduce((sum, p) => sum + (this.data.albumClaimed[p.id] ? 0 : BREEDS[p.id].unlockGems), 0);
        const summaryRow = panel.getChildByName('图鉴收集统计行');
        const summary = summaryRow?.getChildByName('图鉴收集统计')?.getComponent(Label);
        const summaryGem = summaryRow?.getChildByName('图鉴汇总钻石图标');
        if (summary) {
            summary.string = unclaimedGems > 0
                ? '已收集 ' + this.data.pets.length + ' / ' + BREEDS.length + '  ·  可领奖励       +' + unclaimedGems
                : '已收集 ' + this.data.pets.length + ' / ' + BREEDS.length + '  ·  点击已解锁伙伴进入主页';
            summary.color = unclaimedGems > 0 ? this.statusColor(true) : this.color('#5B3E26');
        }
        if (summaryGem) {
            summaryGem.active = unclaimedGems > 0;
            summaryGem.setPosition(120, 0, 0);
        }
        (['all', 'cat', 'dog'] as const).forEach(filter => {
            const tabNode = panel.getChildByName('图鉴筛选-' + filter);
            const bgSprite = tabNode?.getChildByName('页签底图')?.getComponent(Sprite);
            if (bgSprite) this.updateShopSprite(bgSprite, 'art/album/' + (this.albumFilter === filter ? 'tab-active' : 'tab-normal'));
            const label = tabNode?.getChildByName('页签文字')?.getComponent(Label);
            if (label) label.color = this.color(this.albumFilter === filter ? '#49301E' : '#856547');
        });
        const viewport = panel.getChildByName('图鉴可视窗口');
        const content = viewport?.getChildByName('图鉴滚动内容');
        if (!content) return;
        content.children.slice().forEach(child => { child.active = false; child.removeFromParent(); child.destroy(); });

        const list = BREEDS.filter(b => this.albumFilter === 'all' || b.kind === this.albumFilter);
        // 参考竖版长条图鉴卡片（268×360）：上方稀有度底色框 + 全身立绘 + 全星级展示 + 可升星/领奖红点标签 + 底部白条名字
        const cols = 3, cardW = 268, cardH = 360, gapX = 20, gapY = 20;
        const rows = Math.max(1, Math.ceil(list.length / cols));
        const totalH = Math.max(996, rows * (cardH + gapY) + 16);
        content.getComponent(UITransform)!.setContentSize(880, totalH);
        viewport!.getComponent(ScrollView)!.scrollToTop(0);

        const rarityTint: Record<'R' | 'SR' | 'SSR' | 'SSSR', string> = { R: '#E0F1DB', SR: '#E0EBFC', SSR: '#EFE4FC', SSSR: '#FFF0C2' };

        list.forEach((b, idx) => {
            const col = idx % cols, row = Math.floor(idx / cols);
            const x = (col - 1) * (cardW + gapX);
            const y = -(cardH / 2 + 8 + row * (cardH + gapY));
            const pet = this.data.pets.find(p => p.id === b.id);
            const owned = !!pet;
            const rarity = RARITY_INFO[b.rarity];
            const canClaim = owned && !this.data.albumClaimed[b.id];
            const req = pet ? STAR_REQUIREMENTS[pet.star] : undefined;
            const extraCopies = Math.max(0, (this.data.recruit.copies[b.id] || 0) - 1);
            const canUpgrade = !!pet && !!req && extraCopies >= req.extraCopies && this.data.coins >= req.coins;

            const card = this.uiNode(content, '图鉴卡片-' + b.id, x, y, cardW, cardH);
            // 竖版圆角白底外框 + 深棕手绘描边
            const cg = card.addComponent(Graphics);
            cg.fillColor = this.color('#FFFDF8');
            cg.strokeColor = this.color(owned ? '#6E4226' : '#96938E');
            cg.lineWidth = 3.5;
            cg.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 22);
            cg.fill(); cg.stroke();
            // 上方稀有度柔和底色区（承载全身立绘与所有星级）
            cg.fillColor = this.color(owned ? rarityTint[b.rarity] : '#E2E5EB');
            cg.roundRect(-cardW / 2 + 12, -cardH / 2 + 66, cardW - 24, cardH - 78, 16);
            cg.fill();

            // 左上角：手绘立体稀有度徽章
            const badgeH = b.rarity === 'SSSR' ? 62 : 56;
            this.albumArt(card, 'rarity-' + b.rarity.toLowerCase(), -92, 134, 54, badgeH, '稀有度徽章-' + b.rarity);

            // 右上角：待领图鉴钻显示醒目「领奖」提醒胶囊+红点（引导进主页领奖）；未解锁显示首获钻石
            if (canClaim) {
                const claimTag = this.uiNode(card, '图鉴领奖提醒-' + b.id, 72, 134, 96, 44);
                const tg = claimTag.addComponent(Graphics);
                tg.fillColor = this.color('#E55243'); tg.strokeColor = this.color('#FFFDF5'); tg.lineWidth = 2.5;
                tg.roundRect(-48, -22, 96, 44, 22); tg.fill(); tg.stroke();
                this.currencyIcon(claimTag, 'gems', -26, 0, 26);
                const tLbl = this.text(claimTag, '领奖', 16, 0, 56, 30, 20, '#FFFDF5');
                tLbl.isBold = true; tLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
                // 右上小红点
                tg.fillColor = this.color('#FF3B30'); tg.circle(42, 18, 8); tg.fill();
            } else if (!owned) {
                this.diamondBadge(card, b.unlockGems, 68, 138, 96, 28, '#8E8B86', '#FFF8EC', 15);
            }

            // 中央：全新手绘全身猫狗立绘（未解锁为清晰柔和灰雾+小锁）
            this.petPortrait(card, b.id, 0, 36, 186, !owned);

            // 立绘下方：完整展示当前阶位所有星级（1~5颗金/蓝/紫/粉星或皇冠，绝不省略！）
            if (owned && pet) {
                const tier = Math.max(1, Math.min(6, Math.ceil(pet.star / 5)));
                const litCount = ((pet.star - 1) % 5) + 1;
                const starAspect = tier === 6 ? 202 / 150 : tier === 5 ? 158 / 150 : 150 / 148;
                const starSize = 36;
                const starW = Math.round(starSize * starAspect);
                const step = Math.min(40, Math.round(starW + 4));
                const startX = -((litCount - 1) * step) / 2;
                const starRow = this.uiNode(card, '图鉴全星级行-' + b.id, 0, -82, 236, 42);
                for (let s = 0; s < litCount; s++) {
                    this.albumArt(starRow, 'star-' + tier, startX + s * step, 0, starW, starSize, '卡片星标-' + s);
                }
                // 可升星提醒标签 + 红点（位于星级右侧偏上，完全复刻参考图）
                if (canUpgrade) {
                    const upTag = this.uiNode(card, '图鉴可升星标签-' + b.id, 78, -42, 88, 32);
                    const ug = upTag.addComponent(Graphics);
                    ug.fillColor = this.color('#E55243'); ug.strokeColor = this.color('#FFFDF5'); ug.lineWidth = 2;
                    ug.roundRect(-44, -16, 88, 32, 16); ug.fill(); ug.stroke();
                    const uLbl = this.text(upTag, '可升星', 0, 0, 80, 26, 18, '#FFFDF5');
                    uLbl.isBold = true; uLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
                    ug.fillColor = this.color('#FF3B30'); ug.circle(40, 14, 7); ug.fill();
                }
            } else {
                const lockHint = this.text(card, '未解锁', 0, -82, 140, 28, 19, '#7A7E86');
                lockHint.isBold = true; lockHint.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            }

            // 底部白条：居中展示清晰大号伙伴名称
            const nameLabel = this.text(card, owned ? this.petDisplayName(b.id) : b.name, 0, -146, 220, 38, 26, owned ? '#4E2F1A' : '#6A6762');
            nameLabel.isBold = true; nameLabel.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

            this.pressVisualFeedback(card, card.children.slice());
            this.scrollTap(card, () => {
                if (owned) this.openProfile(b.id);
                else { this.toast(b.name + '（' + rarity.label + '）尚未解锁，快去招募遇见它吧'); this.open('recruit'); }
            });
        });
    }

    private renderProfile() {
        const panel = this.sheet!;
        const pet = this.data.pets.find(p => p.id === this.profilePetId);
        if (!pet) { this.open('album'); return; }
        // 全屏温馨宠物房间背景（1080×1920，猫爬架、木柜、发光爪印地毯、食盆、橙色背包）
        this.albumArt(panel, 'profile-bg', 0, 0, 1080, 1920, '宠物主页底板');
        const viewport = this.uiNode(panel, '主页安全可视区', 0, 0, 1040, 1840);
        viewport.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const content = this.uiNode(viewport, '主页安全滚动内容', 0, 920, 1040, 1840);
        content.getComponent(UITransform)!.setAnchorPoint(0.5, 1);
        const scroll = viewport.addComponent(ScrollView);
        scroll.content = content; scroll.horizontal = false; scroll.vertical = true;
        scroll.cancelInnerEvents = true; scroll.elastic = false; scroll.inertia = false;
        const contentPanel = this.uiNode(content, '主页内容坐标层', 0, -920, 1040, 1840);

        // 中央发光地毯上的实时 3D 宠物展示舞台（扩大至 580×560 视野，确保巫师帽/光环/翅膀/披风全貌完整呈现）
        const stageBox = this.uiNode(contentPanel, '宠物3D预览舞台', 0, 335, 580, 560);
        const stageView = this.uiNode(stageBox, '宠物3D预览画面', 0, 0, 560, 560);
        const stageSprite = stageView.addComponent(Sprite);
        stageSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        if (this.previewFrame) stageSprite.spriteFrame = this.previewFrame;
        this.intercept(stageBox);
        let dragLastX: number | null = null, dragged = false;
        stageBox.on(Node.EventType.TOUCH_START, (e: EventTouch) => { dragLastX = e.getUILocation().x; dragged = false; }, this);
        stageBox.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
            const x = e.getUILocation().x;
            if (dragLastX !== null && Math.abs(x - dragLastX) > 2) {
                this.previewDragYaw += (x - dragLastX) * 0.7;
                dragged = true;
            }
            dragLastX = x;
        }, this);
        stageBox.on(Node.EventType.TOUCH_END, () => {
            if (!dragged) this.previewHop = 0.55;
            dragLastX = null;
        }, this);
        stageBox.on(Node.EventType.TOUCH_CANCEL, () => { dragLastX = null; }, this);
        this.previewViewportNode = stageBox;

        // 动态 UI 层（顶栏、名称星级、右侧性格词条、宠物切换箭头、中间升星区、底部装扮衣帽间、底栏状态条）
        this.uiNode(contentPanel, '主页动态层', 0, 0, 1080, 1920);
        this.previewDragYaw = -16;
        this.refreshProfileInPlace();
    }

    private refreshProfileInPlace() {
        if (this.page !== 'profile' || !this.sheet || !isValid(this.sheet, true)) return;
        const pet = this.data.pets.find(p => p.id === this.profilePetId);
        if (!pet) { this.open('album'); return; }
        const breed = BREEDS[pet.id];
        const rarity = RARITY_INFO[breed.rarity];
        const trait = PET_TRAITS[pet.trait];
        const claimed = !!this.data.albumClaimed[pet.id];
        void this.syncProfilePreview(pet.id);

        const layer = this.sheet.getChildByName('主页安全可视区')!.getChildByName('主页安全滚动内容')!.getChildByName('主页内容坐标层')!.getChildByName('主页动态层')!;
        layer.children.slice().forEach(c => { c.active = false; c.removeFromParent(); c.destroy(); });

        const drawCard = (parent: Node, name: string, x: number, y: number, w: number, h: number, fill: string, stroke = '#6E4226', line = 4, r = 26) => {
            const n = this.uiNode(parent, name, x, y, w, h);
            const g = n.addComponent(Graphics);
            g.fillColor = this.color(fill); g.strokeColor = this.color(stroke); g.lineWidth = line;
            g.roundRect(-w / 2, -h / 2, w, h, r); g.fill();
            if (line > 0) g.stroke();
            return n;
        };

        // 1) 顶部栏：左上圆角黄底返回按钮 + 右上金币/钻石暗棕胶囊（对齐参考图顶部）
        const back = drawCard(layer, '返回图鉴按钮', -442, 862, 92, 92, '#FFD768', '#6E4226', 4, 24);
        const backLbl = this.dailyText(back, '‹', -2, 4, 60, 66, 56);
        backLbl.color = this.color('#5B3418');
        this.intercept(back); this.pressVisualFeedback(back);
        back.on(Node.EventType.TOUCH_END, () => this.open('album'), this);

        for (const [currency, px, val, openDlg] of [
            ['coins', 136, this.data.coins, () => this.showCoinDialog()],
            ['gems', 386, this.data.gems, () => this.showGemDialog()],
        ] as const) {
            const pill = drawCard(layer, '主页货币-' + currency, px, 862, 224, 64, '#6A462B', '#4D2E18', 3, 32);
            this.currencyIcon(pill, currency, -72, 0, 44);
            const num = this.text(pill, String(val), 22, 0, 146, 44, 30, '#FFF8E8');
            num.isBold = true; num.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            this.intercept(pill); this.pressVisualFeedback(pill);
            pill.on(Node.EventType.TOUCH_END, openDlg, this);
        }

        // 2) 中上方：稀有度徽章 + 宠物名称胶囊 + 红色改名按钮 + 五星展示行（去掉原参考图左侧升星角标）
        const badgeH = breed.rarity === 'SSSR' ? 68 : 60;
        this.albumArt(layer, 'rarity-' + breed.rarity.toLowerCase(), -224, 766, 58, badgeH, '主页稀有度徽章-' + breed.rarity);
        const namePill = drawCard(layer, '宠物名称胶囊', -6, 766, 336, 74, '#FFF6DC', '#B98C5A', 3, 37);
        const nameLbl = this.dailyText(namePill, this.petDisplayName(pet.id), 0, 0, 310, 52, 40);
        nameLbl.color = this.color('#4E2F1A');
        const renameBtn = drawCard(layer, '宠物改名按钮', 234, 766, 114, 54, '#E05744', '#7C2B1E', 3, 27);
        const renLbl = this.text(renameBtn, '改名', 0, 0, 96, 36, 26, '#FFFDF5');
        renLbl.isBold = true; renLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        this.intercept(renameBtn); this.pressVisualFeedback(renameBtn);
        renameBtn.on(Node.EventType.TOUCH_END, () => this.showRenameDialog(pet.id), this);

        // 高清晰手绘星级展示条：5 槽手绘爪星/皇冠图标（空槽 star-empty，点亮槽按 5★一阶显示金/蓝/紫/粉星及金/羽翼皇冠）
        const curTier = Math.max(1, Math.min(6, Math.ceil(pet.star / 5)));
        const litCount = ((pet.star - 1) % 5) + 1;
        const starsPill = drawCard(layer, '宠物星级展示行', 0, 680, 412, 66, '#FFF7E2', '#B98C5A', 3, 33);
        const starAspect = curTier === 6 ? 202 / 150 : curTier === 5 ? 158 / 150 : 150 / 148;
        for (let s = 1; s <= 5; s++) {
            const sx = -152 + (s - 1) * 58;
            const filled = s <= litCount;
            const iconKey = filled ? ('star-' + curTier) : 'star-empty';
            const iconH = 48;
            const iconW = filled ? Math.round(iconH * starAspect) : 48;
            this.albumArt(starsPill, iconKey, sx, 0, iconW, iconH, '星级槽-' + s);
        }
        const starBadge = drawCard(starsPill, '星级数字标', 148, 0, 82, 40, '#F3A93A', '#6E4226', 2, 20);
        const sbLbl = this.text(starBadge, pet.star + '星', 0, 0, 74, 30, 22, '#FFFDF5');
        sbLbl.isBold = true; sbLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        // 左侧紧凑实用胶囊：设为头像 + 领解锁钻（不占中央地毯、无左侧升星大标）
        const avTitle = this.data.avatar === pet.id ? '当前头像 ✓' : '设为头像';
        const setAv = drawCard(layer, '设为头像按钮', -404, 650, 168, 46, this.data.avatar === pet.id ? '#E6F5E3' : '#FFF7E4', '#8B5E38', 2.5, 23);
        const avLbl = this.text(setAv, avTitle, 0, 0, 156, 30, 21, this.data.avatar === pet.id ? '#228B3C' : '#5E3A1E');
        avLbl.isBold = true; avLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        this.intercept(setAv); this.pressVisualFeedback(setAv);
        setAv.on(Node.EventType.TOUCH_END, () => {
            if (this.data.avatar === pet.id) return;
            this.data.avatar = pet.id;
            if (this.persist()) { this.renderHeader(); this.refreshProfileInPlace(); this.toast('已换上' + this.petDisplayName(pet.id) + '的头像'); }
        }, this);

        if (!claimed) {
            const claimBtn = drawCard(layer, '领取图鉴解锁钻', -404, 586, 168, 48, '#E05744', '#7C2B1E', 2.5, 24);
            this.currencyIcon(claimBtn, 'gems', -50, 0, 26);
            const cLbl = this.text(claimBtn, '领 +' + breed.unlockGems, 20, 0, 108, 30, 20, '#FFFDF5');
            cLbl.isBold = true; cLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            this.intercept(claimBtn); this.pressVisualFeedback(claimBtn);
            claimBtn.on(Node.EventType.TOUCH_END, () => this.claimAlbumReward(pet.id), this);
        }

        // 3) 右侧独立「性格词条」浮卡（支持多条性格词条展示，2~3 条彩色徽章 + 汇总效果）
        const petTraits = this.getPetTraits(pet);
        const traitCardH = petTraits.length >= 3 ? 286 : 254;
        const traitCard = drawCard(layer, '性格词条浮卡', 392, 526, 212, traitCardH, '#FFF9EA', '#6E4226', 4, 24);
        const traitHead = drawCard(traitCard, '性格词条卡头', 0, traitCardH / 2 - 28, 204, 50, '#F7CC6B', '#6E4226', 0, 20);
        const thLbl = this.dailyText(traitHead, '性格词条', 0, 0, 180, 34, 24);
        thLbl.color = this.color('#573218');
        petTraits.forEach((trDef, ti) => {
            const py = traitCardH / 2 - 76 - ti * 40;
            const pill = this.pillBadge(traitCard, trDef.name, 0, py, 174, 34, trDef.tagColor, '#FFFDF5', 19);
            pill.name = '性格词条-' + ti;
        });
        const sumY = traitCardH / 2 - 76 - petTraits.length * 40 - 20;
        const trSum = this.text(traitCard, petTraits.map(t => t.summary).join('\n'), 0, sumY, 188, 92, 16, '#6A4426');
        trSum.enableWrapText = true; trSum.lineHeight = 22; trSum.isBold = true;
        trSum.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        // 3b) 左侧独立「运动属性」浮卡：拉低至 y=248，彻底避开上方「设为头像 / 领钻石 / 冒险中 / 受伤」全部状态标签！
        const spSave = this.ensureSportsSave();
        const spProf = getOrCreatePetSportProfile(spSave, pet.id);
        const spStats = calcPetFiveSportStats(breed.rarity, pet.star, spProf, pet.id);
        const spPower = calcPetOverallSportPower(breed.rarity, pet.star, spProf, false);
        const spStarPct = Math.max(0, (pet.star - 1) * 12);
        const spCardY = 248;
        const spCardH = 264;
        const spCard = drawCard(layer, '运动属性浮卡', -392, spCardY, 212, spCardH, '#FFF9EA', '#6E4226', 4, 24);
        const spHead = drawCard(spCard, '运动属性卡头', 0, spCardH / 2 - 24, 204, 44, '#F7CC6B', '#6E4226', 0, 20);
        const sphLbl = this.dailyText(spHead, '运动属性', 0, 0, 180, 30, 22);
        sphLbl.color = this.color('#573218');
        const spPowLbl = this.text(spCard, `战力 ${spPower} (★+${spStarPct}%)`, 0, spCardH / 2 - 62, 198, 26, 17, '#D45A26');
        spPowLbl.isBold = true; spPowLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        const statLines = [
            `速度 ${spStats.speed}   弹跳 ${spStats.jump}`,
            `敏捷 ${spStats.agility}   耐力 ${spStats.stamina}`,
            `力量 ${spStats.power}   运动Lv.${spProf.level}`,
        ];
        const spListLbl = this.text(spCard, statLines.join('\n'), 0, -4, 196, 94, 17, '#5E3A1E');
        spListLbl.enableWrapText = true; spListLbl.lineHeight = 26; spListLbl.isBold = true;
        spListLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        const goSpBtn = drawCard(spCard, '宠物页去参赛按钮', 0, -spCardH / 2 + 30, 172, 42, '#E56C47', '#6E3219', 2.5, 20);
        const goSpLbl = this.text(goSpBtn, '去运动会 ▶', 0, 0, 158, 28, 19, '#FFFDF5');
        goSpLbl.isBold = true; goSpLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        this.intercept(goSpBtn); this.pressVisualFeedback(goSpBtn);
        goSpBtn.on(Node.EventType.TOUCH_END, () => {
            this.sportPetId = pet.id;
            this.open('sports');
        }, this);

        // 3c) 左侧状态徽章：外出冒险中 / 受伤中醒目标识（位于领钻下方、运动属性浮卡上方，绝不重叠）
        if (pet.adventuring) {
            const remainSec = pet.adventureReturnAt ? Math.max(1, Math.ceil((pet.adventureReturnAt - Date.now()) / 1000)) : 0;
            const advBadge = drawCard(layer, '宠物状态徽章-冒险中', -404, claimed ? 586 : 522, 168, 46, '#2C8EA8', '#175466', 2.5, 23);
            const abLbl = this.text(advBadge, remainSec > 0 ? '冒险中 ' + remainSec + 's' : '冒险中', 0, 0, 156, 28, 20, '#FFFDF5');
            abLbl.isBold = true; abLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        } else if (this.isPetInjured(pet)) {
            const injBadge = drawCard(layer, '宠物状态徽章-受伤中', -404, claimed ? 586 : 522, 168, 48, '#E04D48', '#7A201C', 2.5, 24);
            const ijLbl = this.text(injBadge, '受伤中 · 需治疗', 0, 0, 158, 30, 19, '#FFFDF5');
            ijLbl.isBold = true; ijLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        }

        // 4) 地毯下方宠物快捷切换条（◀ 宠物名 ▶，支持直接左右切已解锁伙伴）
        const ownedPets = this.data.pets;
        const curIdx = ownedPets.findIndex(p => p.id === pet.id);
        const switchRow = this.uiNode(layer, '宠物切换行', 0, 24, 440, 58);
        const switchName = this.dailyText(switchRow, this.petDisplayName(pet.id), 0, 0, 260, 46, 36);
        switchName.color = this.color('#4E2F1A');
        if (ownedPets.length > 1) {
            for (const [sym, dir, ax] of [['◀', -1, -168], ['▶', 1, 168]] as const) {
                const arr = drawCard(switchRow, dir < 0 ? '切换上一只' : '切换下一只', ax, 0, 54, 54, '#FFD15C', '#6E4226', 3, 16);
                const aLbl = this.text(arr, sym, 0, 2, 44, 42, 28, '#5B3418');
                aLbl.isBold = true;
                this.intercept(arr); this.pressVisualFeedback(arr);
                arr.on(Node.EventType.TOUCH_END, () => {
                    const nextPet = ownedPets[(curIdx + dir + ownedPets.length) % ownedPets.length];
                    this.profilePetId = nextPet.id;
                    this.refreshProfileInPlace();
                }, this);
            }
        }

        // 5) 中间大卡片：伙伴升星区（去掉“升级”字样，横向三栏：星级跃升 | 消耗材料 | 大号橙色升星按钮）
        const starCard = drawCard(layer, '升星区卡片', 0, -166, 984, 276, '#FFF9EA', '#6E4226', 5, 28);
        const starTag = drawCard(starCard, '升星区标题条', -308, 102, 276, 52, '#E99B48', '#6E4226', 3, 18);
        const stTitle = this.text(starTag, '宠物升星', 0, 0, 250, 36, 26, '#FFFDF5');
        stTitle.isBold = true; stTitle.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        const req = STAR_REQUIREMENTS[pet.star];
        const totalCopies = this.data.recruit.copies[pet.id] || 1;
        const extraCopies = Math.max(0, totalCopies - 1);
        const curXp = Math.round(starXpBonus(pet.star) * 100);
        const curAdv = Math.round(starAdventureBonus(pet.star) * 100);

        // 左栏：当前星级 -> 下一星级（配对应阶位手绘星标）+ 星级加成
        const lvPill = drawCard(starCard, '星级跃升条', -296, 20, 316, 62, '#FDECC2', '#DFB66E', 2, 18);
        if (req) {
            const nextTier = Math.max(1, Math.min(6, Math.ceil(req.nextStar / 5)));
            this.albumArt(lvPill, 'star-' + curTier, -118, 0, 36, 36, '当前阶星标');
            const lvLbl = this.dailyText(lvPill, pet.star + '星  ➔  ' + req.nextStar + '星', 0, 0, 194, 40, 27);
            lvLbl.color = this.color('#5B3418');
            this.albumArt(lvPill, 'star-' + nextTier, 118, 0, 36, 36, '下阶星标');
        } else {
            this.albumArt(lvPill, 'star-6', -92, 0, 44, 34, '满星阶星标');
            const lvLbl = this.dailyText(lvPill, '已满星 ' + MAX_PET_STAR + '星', 26, 0, 200, 40, 27);
            lvLbl.color = this.color('#D9781E');
        }

        const nextSportPow = req ? calcPetOverallSportPower(breed.rarity, req.nextStar, spProf, false) : spPower;
        const sportPowDiff = Math.max(0, nextSportPow - spPower);
        const bonusPill = drawCard(starCard, '星级加成条', -296, -62, 316, 72, '#FDECC2', '#DFB66E', 2, 18);
        const bonusStr = req
            ? `运动战力 ${spPower}→${nextSportPow} (+${sportPowDiff})\n经验+${Math.round(starXpBonus(req.nextStar) * 100)}% · 寻宝+${Math.round(starAdventureBonus(req.nextStar) * 100)}%`
            : `运动战力 ${spPower}（满星巅峰）\n照顾经验 +${curXp}% · 寻宝 +${curAdv}%`;
        const bLbl = this.text(bonusPill, bonusStr, 0, 0, 302, 58, 18, '#5B3418');
        bLbl.isBold = true; bLbl.enableWrapText = true; bLbl.lineHeight = 24;
        bLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        // 中栏 + 右栏：消耗材料与大号橙色升星按钮
        const matBox = drawCard(starCard, '升星材料底框', 174, -14, 566, 206, '#FCECC8', '#E5C384', 2, 22);
        const matHead = this.text(matBox, req ? '消耗材料' : '伙伴已达最高星级', -154, 72, 240, 34, 24, '#5B3418');
        matHead.isBold = true; matHead.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        if (req) {
            const copyOk = extraCopies >= req.extraCopies;
            const coinOk = this.data.coins >= req.coins;
            this.albumArt(matBox, 'icon-all', -222, 14, 42, 38, '本体爪印图标');
            const c1 = this.text(matBox, '本体 ' + extraCopies + ' / ' + req.extraCopies, -96, 14, 196, 36, 26, copyOk ? '#228B3C' : '#C93832');
            c1.isBold = true; c1.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            this.currencyIcon(matBox, 'coins', -222, -48, 40);
            const c2 = this.text(matBox, '× ' + req.coins, -108, -48, 176, 36, 26, coinOk ? '#228B3C' : '#C93832');
            c2.isBold = true; c2.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

            const tipText = req.nextStar === 3
                ? `3★送皇冠 · 战力+${sportPowDiff}`
                : (req.nextStar % 5 === 0 ? `${req.nextStar}★进阶新星标 · 战力+${sportPowDiff}` : `运动全属性 +12%（+${sportPowDiff}）`);
            const tip = this.text(matBox, tipText, 152, 62, 248, 30, 18, '#C84B1C');
            tip.isBold = true; tip.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

            const upBtn = drawCard(matBox, '立即升星按钮', 152, -22, 212, 92, (copyOk && coinOk) ? '#F37A2D' : '#C99E76', '#6E3212', 4, 24);
            const upLbl = this.text(upBtn, '升星', 0, 0, 180, 48, 36, '#FFFDF5');
            upLbl.isBold = true; upLbl.outlineColor = this.color('#6E3212'); upLbl.outlineWidth = 2;
            upLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            this.intercept(upBtn); this.pressVisualFeedback(upBtn);
            upBtn.on(Node.EventType.TOUCH_END, () => this.upgradePetStar(pet.id), this);
        } else {
            const maxNote = this.text(matBox, '★' + MAX_PET_STAR + ' 羽翼皇冠满阶，实力已达巅峰！', 0, -18, 520, 42, 25, '#228B3C');
            maxNote.isBold = true; maxNote.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        }

        // 6) 下方大卡片：原第一张参考图的「互动区」按要求改为「装扮衣帽间」（横向滑动卡片 + 3D装扮 / 服装换肤双切）
        const wardCard = drawCard(layer, '装扮衣帽间卡片', 0, -504, 984, 344, '#FFF9EA', '#6E4226', 5, 28);
        const wardTag = drawCard(wardCard, '装扮区标题条', -308, 134, 276, 52, '#E99B48', '#6E4226', 3, 18);
        const wTitle = this.text(wardTag, '装扮衣帽间', 0, 0, 250, 36, 26, '#FFFDF5');
        wTitle.isBold = true; wTitle.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        // 装扮卡片右上双切页签：3D 装扮 | 服装换肤
        for (const [label, key, tx] of [['3D 装扮', 'outfit', 164], ['服装换肤', 'coat', 356]] as const) {
            const active = this.profileWardrobeTab === key;
            const subTab = drawCard(wardCard, '衣帽间切页-' + key, tx, 134, 174, 48, active ? '#FFD25A' : '#F3E3C2', '#6E4226', 3, 24);
            const tLbl = this.text(subTab, label, 0, 0, 158, 32, 22, active ? '#4E2F1A' : '#856547');
            tLbl.isBold = true; tLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            this.intercept(subTab); this.pressVisualFeedback(subTab);
            subTab.on(Node.EventType.TOUCH_END, () => {
                if (this.profileWardrobeTab === key) return;
                this.profileWardrobeTab = key;
                this.refreshProfileInPlace();
            }, this);
        }

        // 横向可滑动装扮/皮肤卡片区
        const viewW = 928, viewH = 236;
        const viewport = this.uiNode(wardCard, '衣帽间可视窗口', 0, -24, viewW, viewH);
        viewport.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const strip = this.uiNode(viewport, '衣帽间滚动内容', -viewW / 2, 0, viewW, viewH);
        strip.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        const wScroll = viewport.addComponent(ScrollView);
        wScroll.content = strip; wScroll.horizontal = true; wScroll.vertical = false;
        wScroll.cancelInnerEvents = true; wScroll.elastic = true; wScroll.inertia = true;

        const cardW = 212, cardH = 220, gap = 16, pad = 10;
        if (this.profileWardrobeTab === 'outfit') {
            const totalW = Math.max(viewW, pad * 2 + PET_OUTFITS.length * cardW + (PET_OUTFITS.length - 1) * gap);
            strip.getComponent(UITransform)!.setContentSize(totalW, viewH);
            PET_OUTFITS.forEach((o, i) => {
                const x = pad + cardW / 2 + i * (cardW + gap);
                const equipped = pet.outfit === o.id;
                const owned = pet.ownedOutfits.includes(o.id) || (o.freeAtStar !== undefined && pet.star >= o.freeAtStar);
                const tile = drawCard(strip, '装扮项-' + o.id, x, 0, cardW, cardH, equipped ? '#EAF7E6' : '#FFFDF6', equipped ? '#469A50' : '#7D5132', equipped ? 4 : 3, 22);
                const iconBg = drawCard(tile, '装扮图标底', 0, 32, 178, 120, '#FBEFD7', '#E8D0A8', 1.5, 16);
                const iconNode = this.uiNode(iconBg, '装扮图标-' + o.id, 0, 0, 96, 96);
                const iconSprite = iconNode.addComponent(Sprite); iconSprite.sizeMode = Sprite.SizeMode.CUSTOM;
                this.loadOutfitIcon(iconSprite, o.id);
                if (o.limited) {
                    this.pillBadge(tile, '限定', -62, 82, 58, 24, '#D94343', C.white, 15);
                }
                if (equipped) {
                    const chk = drawCard(tile, '已穿戴勾', 76, 82, 40, 40, '#469A50', '#FFFDF5', 3, 20);
                    const cTxt = this.text(chk, '✓', 0, 0, 34, 34, 24, '#FFFDF5');
                    cTxt.isBold = true;
                }
                const nm = this.text(tile, o.name, 0, -48, 196, 30, 22, '#4E2F1A');
                nm.isBold = true; nm.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
                const bagCnt = (this.data.outfitInventory || {})[o.id] || 0;
                if (equipped || owned) {
                    const stPill = drawCard(tile, '装扮状态条', 0, -84, 156, 34, equipped ? '#469A50' : '#85C47B', '#FFFFFF', 0, 17);
                    const st = this.text(stPill, equipped ? '穿戴中 ✓' : '已拥有', 0, 0, 146, 28, 19, '#FFFDF5');
                    st.isBold = true; st.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
                } else if (bagCnt > 0) {
                    const stPill = drawCard(tile, '装扮背包解锁条', 0, -84, 166, 34, '#3B9E5A', '#FFFFFF', 0, 17);
                    const st = this.text(stPill, `背包×${bagCnt} 解锁`, 0, 0, 156, 28, 18, '#FFFDF5');
                    st.isBold = true; st.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
                } else if (o.unlockMode === 'ad') {
                    const stPill = drawCard(tile, '装扮广告条', 0, -84, 166, 34, '#D94343', '#FFFFFF', 0, 17);
                    const st = this.text(stPill, '限定·看广告', 0, 0, 156, 28, 18, '#FFFDF5');
                    st.isBold = true; st.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
                } else {
                    const affordable = (o.currency === 'coins' ? this.data.coins : this.data.gems) >= o.price;
                    const stPill = drawCard(tile, '装扮价格条', 0, -84, 156, 34, '#F7DE9C', '#D1A452', 1.5, 17);
                    this.currencyIcon(stPill, o.currency, -36, 0, 24);
                    const st = this.text(stPill, String(o.price), 22, 0, 96, 28, 21, affordable ? '#228B3C' : '#C93832');
                    st.isBold = true; st.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
                }
                this.pressVisualFeedback(tile, tile.children.slice());
                this.scrollTap(tile, () => this.selectPetOutfit(pet.id, o.id));
            });
        } else {
            const totalW = Math.max(viewW, pad * 2 + PET_COATS.length * cardW + (PET_COATS.length - 1) * gap);
            strip.getComponent(UITransform)!.setContentSize(totalW, viewH);
            PET_COATS.forEach((c, i) => {
                const x = pad + cardW / 2 + i * (cardW + gap);
                const equipped = pet.coat === c.id;
                const owned = pet.ownedCoats.includes(c.id);
                const tile = drawCard(strip, '毛色项-' + c.id, x, 0, cardW, cardH, equipped ? '#EAF7E6' : '#FFFDF6', equipped ? '#469A50' : '#7D5132', equipped ? 4 : 3, 22);
                const iconBg = drawCard(tile, '皮肤图标底', 0, 32, 178, 120, '#FBEFD7', '#E8D0A8', 1.5, 16);
                const skinIcon = this.uiNode(iconBg, '皮肤图标-' + c.id, 0, 0, 92, 92).addComponent(Sprite);
                skinIcon.sizeMode = Sprite.SizeMode.CUSTOM;
                this.loadOutfitIcon(skinIcon, c.icon);
                if (c.limited) {
                    this.pillBadge(tile, '限定', -62, 82, 58, 24, '#D94343', C.white, 15);
                }
                if (equipped) {
                    const chk = drawCard(tile, '已穿戴勾', 76, 82, 40, 40, '#469A50', '#FFFDF5', 3, 20);
                    const cTxt = this.text(chk, '✓', 0, 0, 34, 34, 24, '#FFFDF5');
                    cTxt.isBold = true;
                }
                const nm = this.text(tile, c.name, 0, -48, 196, 30, 22, '#4E2F1A');
                nm.isBold = true; nm.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
                const bagCnt = (this.data.coatInventory || {})[c.id] || 0;
                if (equipped || owned) {
                    const stPill = drawCard(tile, '皮肤状态条', 0, -84, 156, 34, equipped ? '#469A50' : '#85C47B', '#FFFFFF', 0, 17);
                    const st = this.text(stPill, equipped ? '穿戴中 ✓' : '已拥有', 0, 0, 146, 28, 19, '#FFFDF5');
                    st.isBold = true; st.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
                } else if (bagCnt > 0) {
                    const stPill = drawCard(tile, '皮肤背包解锁条', 0, -84, 166, 34, '#3B9E5A', '#FFFFFF', 0, 17);
                    const st = this.text(stPill, `背包×${bagCnt} 解锁`, 0, 0, 156, 28, 18, '#FFFDF5');
                    st.isBold = true; st.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
                } else if (c.unlockMode === 'ad') {
                    const stPill = drawCard(tile, '皮肤广告条', 0, -84, 166, 34, '#D94343', '#FFFFFF', 0, 17);
                    const st = this.text(stPill, '限定·看广告', 0, 0, 156, 28, 18, '#FFFDF5');
                    st.isBold = true; st.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
                } else {
                    const affordable = (c.currency === 'coins' ? this.data.coins : this.data.gems) >= c.price;
                    const stPill = drawCard(tile, '皮肤价格条', 0, -84, 156, 34, '#F7DE9C', '#D1A452', 1.5, 17);
                    this.currencyIcon(stPill, c.currency, -36, 0, 24);
                    const st = this.text(stPill, String(c.price), 22, 0, 96, 28, 21, affordable ? '#228B3C' : '#C93832');
                    st.isBold = true; st.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
                }
                this.pressVisualFeedback(tile, tile.children.slice());
                this.scrollTap(tile, () => this.selectPetCoat(pet.id, c.id));
            });
        }
        // 自动定位到当前穿戴的装扮/皮肤，点击穿戴或打开衣帽间都不会跳回最左侧！
        const activeIdx = this.profileWardrobeTab === 'outfit'
            ? Math.max(0, PET_OUTFITS.findIndex(o => o.id === pet.outfit))
            : Math.max(0, PET_COATS.findIndex(c => c.id === pet.coat));
        const itemCount = this.profileWardrobeTab === 'outfit' ? PET_OUTFITS.length : PET_COATS.length;
        const stripW = Math.max(viewW, pad * 2 + itemCount * cardW + (itemCount - 1) * gap);
        const maxOffsetX = Math.max(0, stripW - viewW);
        const targetOffsetX = Math.max(0, Math.min(maxOffsetX, pad + activeIdx * (cardW + gap) + cardW / 2 - viewW / 2));
        wScroll.scrollToOffset(new Vec2(targetOffsetX, 0), 0);

        // 7) 最底部状态汇总与照顾快捷条（冒险中显示冒险状态与跳转按钮，受伤中醒目标红）
        const footBar = drawCard(layer, '底部状态条', 0, -764, 580, 82, '#FFF8E8', '#6E4226', 4, 28);
        const injuredNow = this.isPetInjured(pet);
        const advRemain = pet.adventuring && pet.adventureReturnAt ? Math.max(1, Math.ceil((pet.adventureReturnAt - Date.now()) / 1000)) : 0;
        const statText = pet.dead
            ? '该伙伴已离开庭院（可在纪念角复活）'
            : pet.adventuring
                ? '正在外出冒险中' + (advRemain > 0 ? ' · 约 ' + advRemain + ' 秒归来' : '') + ' · 健康 ' + Math.round(pet.health)
                : (injuredNow ? '【受伤中】' : '') + '饱腹 ' + Math.round(pet.hunger) + ' · 洁净 ' + Math.round(pet.clean) + ' · 体力 ' + Math.round(pet.energy) + ' · 心情 ' + Math.round(pet.joy) + ' · 健康 ' + Math.round(pet.health);
        const sLbl = this.text(footBar, statText, -74, 0, 410, 34, 18, pet.dead || injuredNow || pet.health < 30 ? '#C93832' : pet.adventuring ? '#1D748E' : '#5E3A1E');
        sLbl.isBold = true; sLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        const careBtn = drawCard(footBar, '主页前往照顾', 206, 0, 134, 52, pet.adventuring ? '#74CFE8' : '#FFD25A', '#6E4226', 3, 20);
        const cbLbl = this.text(careBtn, pet.adventuring ? '看冒险 ›' : '去照顾 ›', 0, 0, 120, 32, 22, pet.adventuring ? '#10495C' : '#5B3418');
        cbLbl.isBold = true; cbLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        this.intercept(careBtn); this.pressVisualFeedback(careBtn);
        careBtn.on(Node.EventType.TOUCH_END, () => {
            if (pet.adventuring) { this.open('adventure'); return; }
            this.selected = pet.id; this.open('pet');
        }, this);
    }
    private shopArt(parent: Node, key: string, x: number, y: number, w: number, h: number) {
        const node = this.uiNode(parent, '商店素材-' + key, x, y, w, h);
        const sprite = node.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/shop/' + key + '/spriteFrame', SpriteFrame, (error, frame) => {
            if (!error && frame && isValid(sprite, true)) sprite.spriteFrame = frame;
        });
        return node;
    }

    private shopButton(node: Node, action: () => void) {
        this.intercept(node);
        let base: Vec3 | null = null;
        const restore = () => { if (base) { node.setScale(base); base = null; } };
        node.on(Node.EventType.TOUCH_START, () => {
            if (!base) base = node.scale.clone();
            node.setScale(base.x * 0.94, base.y * 0.94, base.z);
        }, this);
        node.on(Node.EventType.TOUCH_CANCEL, restore, this);
        node.on(Node.EventType.TOUCH_END, () => { restore(); SoundManager.playSfx('click'); action(); }, this);
    }

    private shopClick(cooldownMs = 160): boolean {
        const now = performance.now();
        if (now - this.shopClickTime < cooldownMs) return false;
        this.shopClickTime = now;
        return true;
    }

    private refreshShop() {
        if (!this.shopClick(350)) return;
        const now = Date.now(), shop = this.advanceShop(this.data.shop, now), cost = this.shopRefreshCost(shop);
        if (this.data.gems < cost) { this.showGemDialog(); return; }
        if (shop.revision >= Number.MAX_SAFE_INTEGER - 1 || shop.paidUsed >= Number.MAX_SAFE_INTEGER - 1) {
            this.toast('商店计数已达上限，无法刷新'); return;
        }
        const candidate: Save = { ...this.data, gems: this.data.gems - cost, lastSeen: now,
            shop: { ...shop, freeUsed: shop.freeUsed + (cost === 0 ? 1 : 0), paidUsed: shop.paidUsed + (cost > 0 ? 1 : 0),
                revision: shop.revision + 1, slots: drawShopSlots(shop.slots) } };
        if (!this.commitShop(candidate)) return;
        this.updateShopCards(); this.renderHeader(); if (cost) this.showRewardToast([{ kind: 'gems', amount: -cost }], '消耗'); else this.toast('免费刷新成功');
    }

    private buyShopItem(id: string) {
        if (!this.shopClick(160)) return;
        const item = findItem(id);
        if (!item) return;
        const now = Date.now(), shop = this.advanceShop(this.data.shop, now);
        const slot = shop.slots.find(entry => entry.id === id);
        if (!slot || slot.remaining <= 0) { this.toast('本轮限购已售罄，请刷新补给'); return; }
        if (this.data[item.currency] < item.price) {
            if (item.currency === 'gems') this.showGemDialog(); else this.showCoinDialog();
            return;
        }
        const count = this.data.itemInventory[id] || 0;
        if (count >= 100000000) { this.toast('背包已经装满啦'); return; }
        if (shop.revision >= Number.MAX_SAFE_INTEGER - 1) { this.toast('商店计数已达上限，无法购买'); return; }
        const base = this.dailyCandidate(now);
        const candidate: Save = { ...base, [item.currency]: this.data[item.currency] - item.price, lastSeen: now,
            itemInventory: { ...this.data.itemInventory, [id]: count + 1 },
            shop: { ...shop, revision: shop.revision + 1,
                slots: shop.slots.map(entry => entry.id === id ? { ...entry, remaining: entry.remaining - 1 } : entry) } };
        recordDaily(candidate.daily, 'shopBuy');
        recordAchievement(candidate.achievements!, 'shop');
        if (!this.commitShop(candidate)) return;
        this.updateShopLabels(); this.renderHeader(); this.toast('已购买' + item.name);
    }

    private statusColor(ready: boolean) {
        return this.color(ready ? '#268344' : '#C43D35');
    }

    private updateShopLabels() {
        if (this.page !== 'shop' || !this.sheet || !isValid(this.sheet, true)) return;
        const now = Date.now(), shop = this.advanceShop(this.data.shop, now), cost = this.shopRefreshCost(shop);
        const seconds = Math.max(0, Math.ceil(((shop.day + 1) * 86400000 - 8 * 3600000 - now) / 1000));
        const pad = (n: number) => ('0' + n).slice(-2);
        if (this.shopTimerLabel && isValid(this.shopTimerLabel, true)) {
            this.shopTimerLabel.string = Math.floor(seconds / 3600) + ':' + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60);
        }
        if (this.shopCostLabel && isValid(this.shopCostLabel, true)) {
            this.shopCostLabel.string = cost ? String(cost) : '免费刷新（' + (3 - shop.freeUsed) + '/3）';
            this.shopCostLabel.node.setPosition(cost ? -28 : 0, 0, 0);
            this.shopCostLabel.node.getComponent(UITransform)!.setContentSize(cost ? 112 : 268, 48);
        }
        if (this.shopCostIcon && isValid(this.shopCostIcon, true)) this.shopCostIcon.active = cost > 0;
        this.shopCards.forEach(card => {
            const slot = shop.slots.find(entry => entry.id === card.id);
            const remaining = slot?.remaining || 0;
            const owned = this.data.itemInventory[card.id] || 0;
            const item = findItem(card.id);
            const canBuy = !!item && remaining > 0 && this.data[item.currency] >= item.price;
            // 限购文字独立显示：可购买时绿色，无法购买（售罄或货币不足）时红色；与玩家持有数量分离，不再混用颜色。
            if (isValid(card.stock, true)) {
                card.stock.string = '限购 ' + remaining;
                card.stock.color = this.color(canBuy ? '#228B3C' : '#C93832');
            }
            if (isValid(card.owned, true)) {
                card.owned.string = '持有 ' + owned;
                card.owned.color = this.color('#6E533C');
            }
            if (item && isValid(card.price, true)) card.price.color = this.statusColor(canBuy);
        });
    }

    private updateShopSprite(sprite: Sprite, path: string) {
        const request = {};
        this.spriteRequests.set(sprite, request);
        // 保留上一张有效贴图直到新图就绪；过期请求不能覆盖新的 slot。
        resources.load(path + '/spriteFrame', SpriteFrame, (error, frame) => {
            if (!error && frame && isValid(sprite, true) && this.spriteRequests.get(sprite) === request) sprite.spriteFrame = frame;
        });
    }

    private updateShopCards() {
        if (this.page !== 'shop' || !this.sheet || !isValid(this.sheet, true)) return;
        this.shopCards.forEach((card, index) => {
            const item = findItem(this.data.shop.slots[index].id)!;
            if (card.id !== item.id) {
                const previous = findItem(card.id);
                card.id = item.id;
                card.title.string = item.name;
                card.species.string = this.speciesText(item);
                card.effect.string = effectText(item);
                card.price.string = String(item.price);
                card.icon.node.name = '道具图标-' + item.id;
                this.updateShopSprite(card.slotBg, 'art/ui/item-bg-' + this.itemQualityTheme(item));
                this.updateShopSprite(card.icon, 'art/items/' + item.id);
                if (!previous || previous.currency !== item.currency) {
                    const aspect = item.currency === 'coins' ? 348 / 341 : 315 / 353;
                    card.currency.node.getComponent(UITransform)!.setContentSize(38, 38 * aspect);
                    this.updateShopSprite(card.currency, 'art/header/' + (item.currency === 'coins' ? 'coin-icon' : 'diamond-icon'));
                }
            }
        });
        this.updateShopLabels();
    }

    private renderShop() {
        const panel = this.sheet!;
        this.shopCards = [];
        this.tombOwnedLabels.clear();
        // 全新宽敞手绘商店大底板（960×1260，内区奶油展柜宽 789×高 861，顶部空白木牌居中显示「商店」）
        this.shopArt(panel, 'stall', 0, 0, 960, 1260);
        const signTitle = this.headerText(panel, '商  店', 0, 428, 360, 62, 46);
        signTitle.node.name = '商店木牌标题';

        let tabItemsLbl!: Label;
        let tabOutfitsLbl!: Label;
        let tabFurnLbl!: Label;
        let tabTombLbl!: Label;
        const renderTabBody = () => {
            this.shopCards = [];
            this.tombOwnedLabels.clear();
            this.shopTimerLabel = null;
            this.shopCostLabel = null;
            this.shopCostIcon = null;
            const prevBody = panel.getChildByName('商店页签内容层');
            if (prevBody && isValid(prevBody, true)) { prevBody.removeFromParent(); prevBody.destroy(); }

            tabItemsLbl.color = this.color(this.shopTab === 'items' ? '#4E2C15' : '#8A6B4F');
            tabOutfitsLbl.color = this.color(this.shopTab === 'outfits' ? '#4E2C15' : '#8A6B4F');
            tabFurnLbl.color = this.color(this.shopTab === 'furniture' ? '#4E2C15' : '#8A6B4F');
            tabTombLbl.color = this.color(this.shopTab === 'tombstones' ? '#4E2C15' : '#8A6B4F');

            const body = this.uiNode(panel, '商店页签内容层', 0, 0, 960, 1260);
            const content = this.uiNode(body, '商店安全内容', 0, -165, 764, 830);

            if (this.shopTab === 'outfits') {
                this.renderShopOutfits(body, content);
                return;
            }
            if (this.shopTab === 'furniture') {
                this.renderShopFurniture(body, content);
                return;
            }
            if (this.shopTab === 'tombstones') {
                this.renderShopTombstones(body, content);
                return;
            }
            const goods = this.data.shop.slots.map(slot => findItem(slot.id)!);
            for (let i = 0; i < 6; i++) {
                const col = i % 3, row = Math.floor(i / 3);
                const card = this.shopArt(content, 'card', (col - 1) * 252, row === 0 ? 186 : -116, 240, 288);
                if (i >= goods.length) continue;
                const item = goods[i];
                const title = this.headerText(card, item.name, 0, 120, 224, 34, 26);
                title.lineHeight = 34; title.overflow = Label.Overflow.SHRINK; title.enableWrapText = false;
                const slotBox = this.uiNode(card, '商店道具品质槽', 0, 56, 98, 98);
                const slotBg = this.itemSlotBg(slotBox, this.itemQualityTheme(item), 98, 98, '商店道具底图').getComponent(Sprite)!;
                const icon = this.uiNode(slotBox, '道具图标-' + item.id, 0, 0, 86, 86).addComponent(Sprite);
                icon.sizeMode = Sprite.SizeMode.CUSTOM;
                const species = this.text(card, this.speciesText(item), 0, -4, 222, 26, 20, C.muted);
                species.lineHeight = 26; species.overflow = Label.Overflow.CLAMP;
                const effect = this.text(card, effectText(item), 0, -32, 224, 28, 21, C.ink);
                effect.isBold = true; effect.lineHeight = 28; effect.overflow = Label.Overflow.SHRINK; effect.enableWrapText = false;
                const stock = this.text(card, '', -52, -62, 110, 26, 21, '#228B3C');
                stock.node.name = '限购状态文字';
                stock.isBold = true; stock.lineHeight = 26; stock.overflow = Label.Overflow.CLAMP;
                const owned = this.text(card, '', 54, -62, 110, 26, 21, '#6E533C');
                owned.node.name = '持有数量文字';
                owned.isBold = true; owned.lineHeight = 26; owned.overflow = Label.Overflow.CLAMP;
                const buy = this.shopArt(card, 'buy', 0, -108, 172, 172 * 120 / 321);
                const price = this.headerText(buy, String(item.price), -24, 0, 98, 42, 32);
                price.lineHeight = 38; price.overflow = Label.Overflow.CLAMP;
                const currencyAspect = item.currency === 'coins' ? 348 / 341 : 315 / 353;
                const coin = this.uiNode(buy, '购买货币图标', 48, 0, 38, 38 * currencyAspect);
                const currency = coin.addComponent(Sprite); currency.sizeMode = Sprite.SizeMode.CUSTOM;
                const binding = { node: card, id: '', title, slotBg, icon, species, effect, stock, owned, price, currency };
                this.shopCards.push(binding);
                this.shopButton(buy, () => this.buyShopItem(binding.id));
            }
            const timer = this.uiNode(body, '商店倒计时条', -194, -526, 330, 80);
            const tg = timer.addComponent(Graphics);
            tg.fillColor = new Color(138, 92, 46, 48);
            tg.roundRect(-165, -44, 330, 80, 40); tg.fill();
            tg.fillColor = this.color('#F8E9CC');
            tg.strokeColor = this.color('#B98048');
            tg.lineWidth = 3.5;
            tg.roundRect(-165, -40, 330, 80, 40); tg.fill(); tg.stroke();
            tg.fillColor = new Color(255, 252, 240, 120);
            tg.roundRect(-152, 2, 304, 30, 15); tg.fill();
            this.shopArt(timer, 'clock', -116, 0, 40, 47);
            this.shopTimerLabel = this.text(timer, '', 22, 0, 224, 46, 32, '#5B3418');
            this.shopTimerLabel.isBold = true;
            this.shopTimerLabel.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            const refresh = this.shopArt(body, 'buy', 202, -526, 270, 270 * 120 / 321);
            this.shopCostLabel = this.headerText(refresh, '', 0, 0, 250, 46, 29);
            this.shopCostIcon = this.uiNode(refresh, '刷新钻石图标', 58, 0, 42, 42 * 315 / 353);
            this.headerArt(this.shopCostIcon, 'diamond-icon');
            this.shopButton(refresh, () => this.refreshShop());
            this.updateShopCards();
        };

        const switchShopTab = (next: 'items' | 'outfits' | 'furniture' | 'tombstones') => {
            if (this.shopTab === next) return;
            this.shopTab = next;
            // 原地切换页签内容层，不重建外框面板，彻底消除切页跳动
            renderTabBody();
        };
        const tabItems = this.shopArt(panel, 'tab', -276, 214, 174, 64);
        tabItems.name = '商店页签-道具';
        tabItemsLbl = this.headerText(tabItems, '道具', 0, 0, 140, 40, 26);
        this.shopButton(tabItems, () => switchShopTab('items'));

        const tabOutfits = this.shopArt(panel, 'tab', -92, 214, 174, 64);
        tabOutfits.name = '商店页签-装扮';
        tabOutfitsLbl = this.headerText(tabOutfits, '装扮', 0, 0, 140, 40, 26);
        this.shopButton(tabOutfits, () => switchShopTab('outfits'));

        const tabFurn = this.shopArt(panel, 'tab', 92, 214, 174, 64);
        tabFurn.name = '商店页签-家具';
        tabFurnLbl = this.headerText(tabFurn, '家具', 0, 0, 140, 40, 26);
        this.shopButton(tabFurn, () => switchShopTab('furniture'));

        const tabTomb = this.shopArt(panel, 'tab', 276, 214, 174, 64);
        tabTomb.name = '商店页签-墓碑';
        tabTombLbl = this.headerText(tabTomb, '墓碑', 0, 0, 140, 40, 26);
        this.shopButton(tabTomb, () => switchShopTab('tombstones'));

        const close = this.shopArt(panel, 'close', 392, 278, 82, 83);
        this.shopButton(close, () => this.open('home'));

        renderTabBody();
    }

    private renderShopFurniture(_body: Node, content: Node) {
        const tip = this.text(content, '购买猫窝、狗窝、食盆、游玩乐园与庭院装饰，前往「布置」自由摆放', 0, 326, 750, 28, 19, '#6E4B2F');
        tip.isBold = true; tip.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        const vp = this.uiNode(content, '家具商品滚动视口', 0, -22, 760, 648);
        vp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const rows = Math.ceil(FURNITURE_CATALOG.length / 3);
        const cardW = 240, cardH = 316, gapX = 12, gapY = 12;
        const totalH = Math.max(648, rows * (cardH + gapY) + 24);
        const grid = this.uiNode(vp, '家具商品网格', 0, 324, 760, totalH);
        grid.getComponent(UITransform)!.setAnchorPoint(0.5, 1);
        const scroll = vp.addComponent(ScrollView);
        scroll.content = grid; scroll.horizontal = false; scroll.vertical = true;
        scroll.cancelInnerEvents = true; scroll.elastic = true;

        const updaters: Array<() => void> = [];
        const refreshAll = () => updaters.forEach(fn => fn());

        FURNITURE_CATALOG.forEach((f, idx) => {
            const col = idx % 3, row = Math.floor(idx / 3);
            const x = (col - 1) * (cardW + gapX);
            const y = -12 - cardH / 2 - row * (cardH + gapY);
            const card = this.shopArt(grid, 'card', x, y, cardW, cardH);
            card.name = '家具商品卡-' + f.id;
            const title = this.headerText(card, f.name, 0, 128, 224, 30, 22);
            title.overflow = Label.Overflow.SHRINK; title.enableWrapText = false;

            const slotBox = this.uiNode(card, '家具图标槽', 0, 52, 114, 114);
            this.itemSlotBg(slotBox, f.slotTheme, 114, 114, '家具槽底图');
            const sp = this.uiNode(slotBox, '家具商品图标', 0, 2, 92, 92).addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load('art/furniture/' + f.id + '/spriteFrame', SpriteFrame, (e, frame) => {
                if (!e && frame && isValid(sp, true)) sp.spriteFrame = frame;
            });
            if (f.limited) this.pillBadge(card, '限定', 76, 98, 62, 24, '#D94343', C.white, 15);

            const effLbl = this.text(card, f.effectTag, 0, -24, 224, 24, 17, '#B85A18');
            effLbl.isBold = true; effLbl.overflow = Label.Overflow.SHRINK; effLbl.enableWrapText = false;

            const ownedLbl = this.text(card, '', 0, -52, 210, 24, 18, '#6E533C');
            ownedLbl.isBold = true;

            const buyBtn = this.shopArt(card, 'buy', 0, -108, 190, 66);
            buyBtn.name = f.unlockMode === 'ad' ? '家具广告按钮-' + f.id : '家具购买按钮-' + f.id;
            if (f.unlockMode === 'ad') {
                this.headerText(buyBtn, '看广告解锁', 0, 0, 176, 36, 22);
                this.shopButton(buyBtn, () => this.unlockFurnitureByAd(f.id, refreshAll));
            } else {
                this.addPriceTag(buyBtn, f.currency, f.price, 8, 0, 30, '#FFFFFF');
                this.shopButton(buyBtn, () => {
                    if (this.buyFurniture(f.id)) refreshAll();
                });
            }

            updaters.push(() => {
                const bag = (this.data.furnitureInventory || {})[f.id] || 0;
                const placed = (this.data.placedFurniture || []).filter(p => p.id === f.id).length;
                ownedLbl.string = `已摆 ${placed} · 仓库 ${bag}`;
                ownedLbl.color = this.color(bag + placed > 0 ? '#228B3C' : '#6E533C');
            });
        });
        refreshAll();
    }

    public buyFurniture(id: FurnitureId): boolean {
        const def = findFurniture(id);
        if (!def || def.unlockMode === 'ad') return false;
        if (def.currency === 'coins' && this.data.coins < def.price) { this.showCoinDialog(); return false; }
        if (def.currency === 'gems' && this.data.gems < def.price) { this.showGemDialog(); return false; }
        const c = this.dailyCandidate();
        if (def.currency === 'coins') c.coins -= def.price; else c.gems -= def.price;
        c.furnitureInventory = { ...(c.furnitureInventory || {}), [id]: ((c.furnitureInventory || {})[id] || 0) + 1 };
        recordDaily(c.daily, 'shopBuy');
        recordAchievement(c.achievements!, 'shop');
        recordAchievement(c.achievements!, 'furniture');
        if (!this.commitShop(c)) return false;
        this.renderHeader();
        if (def.price > 0) this.showRewardToast([{ kind: def.currency, amount: -def.price }], '消耗');
        this.toast(`已购入「${def.name}」存入家具仓库，点击主城「布置」即可摆放！`);
        return true;
    }

    public unlockFurnitureByAd(id: FurnitureId, onDone?: () => void) {
        const def = findFurniture(id);
        if (!def || def.unlockMode !== 'ad') return;
        this.requestRewardedAd(() => {
            const c = this.dailyCandidate();
            c.furnitureInventory = { ...(c.furnitureInventory || {}), [id]: ((c.furnitureInventory || {})[id] || 0) + 1 };
            if (!this.commitShop(c)) return;
            this.renderHeader();
            onDone?.();
            this.toast(`限定家具解锁成功！「${def.name}」已存入仓库，点击主城「布置」即可摆放`);
        }, '暂未解锁限定家具');
    }

    /** 同步庭院 3D 手绘家具模型与选中光环（仅主城/照顾/布置页显示，绝不泄漏到冒险页） */
    public syncYardFurniture() {
        if (!this.world || !isValid(this.world, true)) return;
        const showYard = this.page === 'home' || this.page === 'pet' || this.page === 'layout';
        if (!this.furnitureLayer || !isValid(this.furnitureLayer, true)) {
            this.furnitureLayer = new Node('庭院家具层');
            this.furnitureLayer.layer = Layers.Enum.DEFAULT;
            this.world.addChild(this.furnitureLayer);
        }
        this.furnitureLayer.active = showYard;
        // 布置模式下在草坪地面显示柔和金色可摆放区域框，直观标示宽敞活动与摆放边界
        let frame = this.furnitureLayer.getChildByName('布置区域框');
        if (!frame) {
            frame = new Node('布置区域框');
            frame.layer = Layers.Enum.DEFAULT;
            this.furnitureLayer.addChild(frame);
            const w = this.yardMaxX - this.yardMinX;
            const h = this.yardMaxZ - this.yardMinZ;
            const cx = (this.yardMinX + this.yardMaxX) * 0.5;
            const cz = (this.yardMinZ + this.yardMaxZ) * 0.5;
            this.shape(frame, 'box', '#FFE066', [cx, 0.03, this.yardMinZ], [w, 0.02, 0.09]);
            this.shape(frame, 'box', '#FFE066', [cx, 0.03, this.yardMaxZ], [w, 0.02, 0.09]);
            this.shape(frame, 'box', '#FFE066', [this.yardMinX, 0.03, cz], [0.09, 0.02, h]);
            this.shape(frame, 'box', '#FFE066', [this.yardMaxX, 0.03, cz], [0.09, 0.02, h]);
        }
        frame.active = this.page === 'layout';
        const placed = this.data?.placedFurniture || [];
        const activeUids = new Set(placed.map(p => p.uid));

        this.furnitureVisuals.forEach((v, uid) => {
            if (!activeUids.has(uid) || !isValid(v.node, true)) {
                if (isValid(v.node, true)) { v.node.active = false; v.node.destroy(); }
                this.furnitureVisuals.delete(uid);
            }
        });

        let quadMesh = this.meshes.get('furn:plane');
        if (!quadMesh) {
            const geom = primitives.plane({ width: 1, length: 1, widthSegments: 1, lengthSegments: 1 });
            if (geom.uvs) {
                for (let i = 1; i < geom.uvs.length; i += 2) geom.uvs[i] = 1 - geom.uvs[i];
            }
            quadMesh = utils.createMesh(geom);
            this.meshes.set('furn:plane', quadMesh);
        }
        let shadowMesh = this.meshes.get('furn:shadow');
        if (!shadowMesh) {
            shadowMesh = utils.createMesh(primitives.plane({ width: 1.5, length: 1.5, widthSegments: 1, lengthSegments: 1 }));
            this.meshes.set('furn:shadow', shadowMesh);
        }

        placed.forEach(pf => {
            const def = findFurniture(pf.id);
            if (!def) return;
            let vis = this.furnitureVisuals.get(pf.uid);
            if (!vis) {
                const root = new Node('庭院家具-' + pf.id + '-' + pf.uid);
                root.layer = Layers.Enum.DEFAULT;
                this.furnitureLayer!.addChild(root);

                const sz = def.radius * 2.45;
                // 地面柔和投影
                const sh = new Node('家具阴影');
                sh.layer = Layers.Enum.DEFAULT;
                root.addChild(sh);
                sh.setPosition(0, 0.015, 0.05);
                sh.setScale(sz * 0.62, 1, sz * 0.48);
                const sr = sh.addComponent(MeshRenderer);
                sr.mesh = shadowMesh!;
                void this.loadShadowTexture().then(stex => {
                    if (!stex || !isValid(sr, true)) return;
                    let smat = this.materials.get('pet:shadow');
                    if (!smat) {
                        smat = new Material();
                        smat.initialize({ effectName: 'builtin-unlit', technique: 1, defines: { USE_TEXTURE: true } });
                        smat.setProperty('mainTexture', stex);
                        smat.setProperty('mainColor', this.color(C.white));
                        this.materials.set('pet:shadow', smat);
                    }
                    sr.setSharedMaterial(smat, 0);
                });

                // 面向高俯视全院正交相机的手绘 2.5D 家具立牌（plane 沿 X 轴旋转 +24° 朝向相机且贴图正向不倒置）
                const card = new Node('家具画面');
                card.layer = Layers.Enum.DEFAULT;
                root.addChild(card);
                card.setPosition(0, sz * 0.30, 0);
                card.setRotationFromEuler(24, 0, 0);
                card.setScale(sz, 1, sz);
                const mr = card.addComponent(MeshRenderer);
                mr.mesh = quadMesh!;
                mr.shadowCastingMode = 0; mr.receiveShadow = 0;
                const matKey = 'furn:mat:' + def.id;
                const existingMat = this.materials.get(matKey);
                if (existingMat) {
                    mr.setSharedMaterial(existingMat, 0);
                } else {
                    resources.load('art/furniture/' + def.id + '/texture', Texture2D, (err, tex) => {
                        if (err || !tex || !isValid(mr, true)) return;
                        let mat = this.materials.get(matKey);
                        if (!mat) {
                            mat = new Material();
                            mat.initialize({ effectName: 'builtin-unlit', technique: 1, defines: { USE_TEXTURE: true } });
                            mat.setProperty('mainTexture', tex);
                            mat.setProperty('mainColor', this.color(C.white));
                            this.materials.set(matKey, mat);
                        }
                        mr.setSharedMaterial(mat, 0);
                    });
                }

                // 布置模式高亮选中圈
                const ring = this.shape(root, 'torus', '#44D672', [0, 0.05, 0], [sz * 0.85, 0.05, sz * 0.85]);
                ring.name = '家具选中圈';
                ring.active = false;

                // 限定家具专属 3D 动态特效（云朵梦境星光 / 摩天轮七彩星环 / 樱花凉亭落樱流光）
                const vfx = def.limited ? this.buildFurnitureVfxNode(def, root, sz) : null;

                // 3D 迷你耐久度条（家具产生磨损或布置选中时显示，绿 -> 橙 -> 红）
                const durBar = new Node('家具耐久条');
                durBar.layer = Layers.Enum.DEFAULT;
                root.addChild(durBar);
                durBar.setPosition(0, 0.08, sz * 0.44);
                this.shape(durBar, 'box', '#3B2818', [0, 0, 0], [1.04, 0.05, 0.14]);
                const durFill = this.shape(durBar, 'box', '#52C462', [0, 0.015, 0], [0.96, 0.05, 0.10]);
                durFill.name = '耐久填充';
                durBar.active = false;

                vis = { node: root, id: pf.id, ring, vfx, card, durBar, durFill };
                this.furnitureVisuals.set(pf.uid, vis);
            }
            vis.node.setPosition(pf.x, 0, pf.z);
            vis.ring.active = this.page === 'layout' && this.selectedFurnitureUid === pf.uid;
            const maxDur = furnitureMaxDurability(def);
            const curDur = pf.durability !== undefined ? pf.durability : maxDur;
            const ratio = Math.max(0.02, Math.min(1, curDur / maxDur));
            const showBar = curDur < maxDur || (this.page === 'layout' && this.selectedFurnitureUid === pf.uid);
            vis.durBar.active = showBar;
            if (showBar) {
                vis.durFill.setScale(0.96 * ratio, 0.05, 0.10);
                vis.durFill.setPosition(-0.48 * (1 - ratio), 0.015, 0);
                const colHex = ratio > 0.55 ? '#52C462' : ratio > 0.25 ? '#F2A93B' : '#E84C3D';
                const mr = vis.durFill.getComponent(MeshRenderer);
                if (mr) {
                    const mkey = 'dur:' + colHex;
                    let dmat = this.materials.get(mkey);
                    if (!dmat) {
                        dmat = new Material();
                        dmat.initialize({ effectName: 'builtin-unlit' });
                        dmat.setProperty('mainColor', this.color(colHex));
                        this.materials.set(mkey, dmat);
                    }
                    mr.setSharedMaterial(dmat, 0);
                }
            }
        });
    }

    /** 扣除家具耐久度：耐久归零时播放损坏特效并从庭院移除消失，释放场地空间 */
    public damageFurniture(uid: number, amount: number): { broken: boolean; remaining: number } {
        const list = this.data.placedFurniture || [];
        const pf = list.find(f => f.uid === uid);
        if (!pf) return { broken: false, remaining: 0 };
        const def = findFurniture(pf.id);
        if (!def) return { broken: false, remaining: 0 };
        const maxDur = furnitureMaxDurability(def);
        const curDur = pf.durability !== undefined ? pf.durability : maxDur;
        const nextDur = Math.max(0, Math.round(curDur - Math.max(1, amount)));
        if (nextDur <= 0) {
            // 家具彻底损坏消失
            this.spawnFurnitureWreckFx(pf.x, pf.z, true);
            this.data.placedFurniture = list.filter(f => f.uid !== uid);
            this.actors.forEach(a => {
                if (a.activity?.furnitureUid === uid) {
                    a.activity = undefined;
                    if (isValid(a.visual, true)) a.visual.active = true;
                }
            });
            if (this.selectedFurnitureUid === uid) this.selectedFurnitureUid = null;
            this.dirty = true;
            this.persist();
            this.syncYardFurniture();
            if (this.page === 'layout') this.renderLayoutPanel();
            if (this.page === 'home' || this.page === 'pet' || this.page === 'layout') {
                this.toast(`「${def.name}」耐久耗尽坏掉消失啦，快去布置或商店换新的吧！`);
            }
            return { broken: true, remaining: 0 };
        }
        pf.durability = nextDur;
        this.dirty = true;
        this.syncYardFurniture();
        // 仅原地刷新布置标题栏耐久文字，绝不销毁重建布置面板避免界面闪烁跳动
        if (this.page === 'layout') this.updateLayoutHeader();
        return { broken: false, remaining: nextDur };
    }

    /** 3D 家具拆家/损坏木屑烟尘特效（自动播放并销毁） */
    private spawnFurnitureWreckFx(x: number, z: number, broken: boolean) {
        if (!this.world || !isValid(this.world, true)) return;
        const root = new Node(broken ? '家具损坏特效' : '猫狗拆家特效');
        root.layer = Layers.Enum.DEFAULT;
        this.world.addChild(root);
        root.setPosition(x, 0.45, z);
        const cols = broken
            ? ['#D9A66C', '#B87A42', '#FFFFFF', '#FFE066', '#E85D4A']
            : ['#FFF8E6', '#E5C69A', '#FFE066', '#FFFFFF'];
        const count = broken ? 12 : 8;
        for (let i = 0; i < count; i++) {
            const rad = (i / count) * Math.PI * 2;
            const part = new Node('拆家粒子-' + i);
            part.layer = Layers.Enum.DEFAULT;
            root.addChild(part);
            const sz = broken ? 0.22 : 0.17;
            this.shape(part, i % 2 === 0 ? 'box' : 'sphere', cols[i % cols.length], [0, 0, 0], [sz, sz * 0.7, sz * 0.7]);
            const dist = broken ? 1.15 : 0.78;
            const peakY = broken ? 0.95 : 0.65;
            tween(part)
                .to(0.32, { position: new Vec3(Math.cos(rad) * dist * 0.6, peakY, Math.sin(rad) * dist * 0.6), scale: new Vec3(1.15, 1.15, 1.15) }, { easing: 'quadOut' })
                .to(0.38, { position: new Vec3(Math.cos(rad) * dist, -0.1, Math.sin(rad) * dist), scale: new Vec3(0.05, 0.05, 0.05) }, { easing: 'quadIn' })
                .start();
        }
        this.scheduleOnce(() => { if (isValid(root, true)) { root.active = false; root.destroy(); } }, 0.78);
    }

    /** 触发庭院「猫狗拆家」事件：调皮宠物冲向家具疯狂啃咬挠抓，晃动家具并扣除大额耐久（耐久归零直接坏掉消失） */
    public triggerYardWreck(preferredActor?: Actor, preferredPf?: PlacedFurniture): boolean {
        const placed = this.data.placedFurniture || [];
        if (!placed.length) return false;
        const alive = this.actors.filter(a => isValid(a.node, true) && a.node.active && !a.pet.dead && !a.pet.lost && !a.pet.adventuring && !a.dying);
        if (!alive.length) return false;

        // 优先挑选拆家高发性格（小暴脾气/爱玩/元气）或哈士奇/柴犬/柯基等调皮伙伴
        const weighted = alive.slice().sort((a, b) => {
            const score = (act: Actor) => {
                const traits = this.getPetTraits(act.pet);
                let s = Math.random();
                if (traits.some(t => t.id === 'hothead' || t.id === 'playful' || t.id === 'energetic')) s += 0.8;
                const sk = BREEDS[act.pet.id]?.skin || '';
                if (sk.includes('hashiqi') || sk.includes('keji') || sk.includes('chai')) s += 0.6;
                return s;
            };
            return score(b) - score(a);
        });
        const actor = preferredActor || weighted[0];
        // 若庭院摆了「猫爪布艺沙发」，调皮猫狗有 50% 概率优先冲去拆沙发！
        const sofaList = placed.filter(f => f.id === 'sofa_plush_basic');
        const pf = preferredPf || (sofaList.length && Math.random() < 0.5 ? sofaList[Math.floor(Math.random() * sofaList.length)] : placed[Math.floor(Math.random() * placed.length)]);
        const def = findFurniture(pf.id);
        if (!def) return false;

        // 让宠物瞬时凑到家具旁开始拆家动作
        actor.activity = undefined;
        if (isValid(actor.visual, true)) actor.visual.active = true;
        const off = def.entryOffset || [0, 0.52];
        actor.node.setPosition(pf.x + off[0], 0, pf.z + off[1]);
        actor.facing = Math.atan2(-off[0], -off[1]) * 180 / Math.PI;
        actor.socialUntil = this.socialTime + 1.8;
        actor.timer = -1.1;

        // 家具剧烈晃动反馈 + 3D 木屑烟尘特效 + 音效 + 搞笑气泡
        const vis = this.furnitureVisuals.get(pf.uid);
        if (vis && isValid(vis.card, true)) {
            const basePos = vis.card.position.clone();
            tween(vis.card)
                .to(0.06, { position: new Vec3(basePos.x - 0.16, basePos.y, basePos.z) })
                .to(0.06, { position: new Vec3(basePos.x + 0.16, basePos.y, basePos.z) })
                .to(0.06, { position: new Vec3(basePos.x - 0.12, basePos.y, basePos.z) })
                .to(0.06, { position: new Vec3(basePos.x + 0.12, basePos.y, basePos.z) })
                .to(0.06, { position: basePos })
                .start();
        }
        this.spawnFurnitureWreckFx(pf.x, pf.z, false);
        if (this.page === 'home' || this.page === 'pet') {
            SoundManager.playSfx('fight');
            const lines = ['拆家时间到！嘿嘿~', '这个咬起来好带劲！', '拆拆拆停不下来！', '挠两爪试试结不结实~'];
            this.showSocialBubble(actor, -1, lines[Math.floor(Math.random() * lines.length)]);
        }

        const dmg = 22 + Math.floor(Math.random() * 11); // 每次拆家消耗 22~32 耐久
        const res = this.damageFurniture(pf.uid, dmg);
        if (!res.broken && (this.page === 'home' || this.page === 'pet')) {
            const maxDur = furnitureMaxDurability(def);
            this.toast(`「${this.petDisplayName(actor.pet.id)}」拆了「${def.name}」！耐久 -${dmg}（剩余 ${res.remaining}/${maxDur}）`);
        }
        return true;
    }

    /** 为限定家具构建轻盈通透的 3D 实时动态特效（去掉厚重底盘，仅保留环绕闪烁星芒、微光萤火与飘浮樱花瓣） */
    private buildFurnitureVfxNode(def: FurnitureDef, parent: Node, sz: number): Node {
        const root = new Node('限定家具特效-' + def.id);
        root.layer = Layers.Enum.DEFAULT;
        parent.addChild(root);

        const isSakura = def.id === 'deco_swing_tree';
        const isFerris = def.id === 'play_park_ferris';
        const isSpa = def.id === 'bath_spa_limited';

        // 轻盈环绕星芒 / 飘浮樱花瓣 / 虹彩泡泡 / 微光光点（完全不遮挡草坪）
        const ring = new Node('家具特效环');
        ring.layer = Layers.Enum.DEFAULT;
        root.addChild(ring);
        ring.setPosition(0, sz * 0.44, 0);
        const colors = isSakura
            ? ['#FFB0CE', '#FFD6E8', '#FFE880', '#FFFFFF', '#FF98BF']
            : isSpa
                ? ['#9AE8FF', '#FFD1EC', '#D5B8FF', '#FFF6B8', '#FFFFFF', '#A8F5E8']
                : isFerris
                    ? ['#FF8DA8', '#FFE066', '#7CE09B', '#7CC6FF', '#D6A8FF', '#FFFFFF']
                    : ['#FFF4A8', '#FFE066', '#9CD6FF', '#FFFFFF', '#FFD24D'];
        const count = isSakura || isFerris || isSpa ? 16 : 14;
        for (let i = 0; i < count; i++) {
            const rad = (i / count) * Math.PI * 2;
            const r = sz * (0.46 + (i % 3) * 0.09);
            const py = ((i % 4) - 1.5) * (sz * 0.14);
            const col = colors[i % colors.length];
            const sp = new Node('家具粒子-' + i);
            sp.layer = Layers.Enum.DEFAULT;
            ring.addChild(sp);
            sp.setPosition(Math.cos(rad) * r, py, Math.sin(rad) * r);
            if (isSakura && i % 2 === 1) {
                // 轻盈飘落樱花瓣
                this.shape(sp, 'sphere', col, [0, 0, 0], [0.16, 0.11, 0.045], [24, i * 36, 30]);
            } else if (isSpa && i % 2 === 0) {
                // 梦幻虹彩飘浮温泉泡泡
                const bsz = 0.11 + (i % 3) * 0.035;
                this.shape(sp, 'sphere', col, [0, 0, 0], [bsz, bsz, bsz]);
            } else if (i % 3 === 2) {
                // 轻盈微光萤火小光珠
                this.shape(sp, 'sphere', col, [0, 0, 0], [0.09, 0.09, 0.09]);
            } else {
                // 闪耀立体十字星芒
                this.shape(sp, 'box', col, [0, 0, 0], [0.20, 0.042, 0.042]);
                this.shape(sp, 'box', col, [0, 0, 0], [0.042, 0.20, 0.042]);
                this.shape(sp, 'box', col, [0, 0, 0], [0.042, 0.042, 0.20]);
            }
        }
        return root;
    }

    private updateLimitedFurnitureVfx(t: number) {
        if (!this.furnitureLayer || !this.furnitureLayer.active) return;
        this.furnitureVisuals.forEach((vis, uid) => {
            const vfx = vis.vfx;
            if (!vfx || !isValid(vfx, true)) return;
            const ring = vfx.getChildByName('家具特效环');
            if (ring && isValid(ring, true)) {
                const isSakura = vis.id === 'deco_swing_tree';
                ring.setRotationFromEuler(Math.sin(t * 1.4 + uid) * 5, (t * (isSakura ? 34 : 46) + uid * 40) % 360, Math.cos(t * 1.2) * 5);
                ring.children.forEach((ch, idx) => {
                    const s = 0.65 + Math.sin(t * 5.0 + idx * 1.15 + uid) * 0.42;
                    ch.setScale(s, s, s);
                });
            }
        });
    }

    private furnitureMinSpacing(idA: FurnitureId, idB: FurnitureId): number {
        const rA = findFurniture(idA)?.radius ?? 1.0;
        const rB = findFurniture(idB)?.radius ?? 1.0;
        return (rA + rB) * 1.15;
    }

    private hasFurnitureOverlap(id: FurnitureId, x: number, z: number, ignoreUid?: number): boolean {
        const list = this.data?.placedFurniture || [];
        return list.some(f => f.uid !== ignoreUid && Math.hypot(x - f.x, z - f.z) < this.furnitureMinSpacing(id, f.id));
    }

    private findFreeFurnitureSpot(id: FurnitureId, preferX: number, preferZ: number, ignoreUid?: number): { x: number; z: number } | null {
        const r = Math.max(0.55, findFurniture(id)?.radius ?? 1.0);
        const minX = this.yardMinX + r, maxX = this.yardMaxX - r;
        const minZ = this.yardMinZ + r, maxZ = this.yardMaxZ - r;
        const clamp = (x: number, z: number) => ({
            x: Math.max(minX, Math.min(maxX, x)),
            z: Math.max(minZ, Math.min(maxZ, z)),
        });
        const start = clamp(preferX, preferZ);
        if (!this.hasFurnitureOverlap(id, start.x, start.z, ignoreUid)) return start;
        for (let dist = 0.6; dist <= 16.0; dist += 0.6) {
            for (let k = 0; k < 16; k++) {
                const ang = (k / 16) * Math.PI * 2;
                const cand = clamp(start.x + Math.cos(ang) * dist, start.z + Math.sin(ang) * dist);
                if (!this.hasFurnitureOverlap(id, cand.x, cand.z, ignoreUid)) return cand;
            }
        }
        return null;
    }

    public placeFurnitureFromBag(id: FurnitureId): boolean {
        const def = findFurniture(id);
        if (!def) return false;
        const bag = this.data.furnitureInventory || {};
        if ((bag[id] || 0) <= 0) {
            this.toast(`仓库中没有闲置的「${def.name}」，可前往商店「家具」页签购买`);
            return false;
        }
        const spot = this.findFreeFurnitureSpot(id, this.yardPanX, this.yardPanZ);
        if (!spot) {
            this.toast('庭院空位不足，请先收起部分家具后再摆放');
            return false;
        }
        const uid = ++this.furnitureNextUid;
        const { x, z } = spot;
        const c = this.dailyCandidate();
        c.furnitureInventory = { ...(c.furnitureInventory || {}), [id]: (bag[id] || 1) - 1 };
        c.placedFurniture = [...(c.placedFurniture || []), { uid, id, x, z }];
        recordDaily(c.daily, 'furniture');
        recordAchievement(c.achievements!, 'furniture');
        if (!this.commitShop(c)) return false;
        this.selectedFurnitureUid = uid;
        SoundManager.playSfx('place');
        this.syncYardFurniture();
        if (this.page === 'layout') this.renderLayoutPanel();
        this.toast(`已摆放「${def.name}」，按住家具拖动或点击空草坪可调整位置`);
        return true;
    }

    public movePlacedFurniture(uid: number, x: number, z: number, saveNow = true): boolean {
        const list = this.data.placedFurniture || [];
        const target = list.find(f => f.uid === uid);
        if (!target) return false;
        const def = findFurniture(target.id);
        const pad = Math.max(0.55, def?.radius ?? 1.0);
        const cx = Math.max(this.yardMinX + pad, Math.min(this.yardMaxX - pad, x));
        const cz = Math.max(this.yardMinZ + pad, Math.min(this.yardMaxZ - pad, z));
        if (this.hasFurnitureOverlap(target.id, cx, cz, uid)) {
            const now = Date.now();
            if (saveNow || now - this.lastFurnitureBlockToastAt > 900) {
                this.lastFurnitureBlockToastAt = now;
                this.toast('该位置已有其他家具，不能重叠摆放');
            }
            if (saveNow) this.persist();
            return false;
        }
        const next = list.map(f => f.uid === uid ? { ...f, x: cx, z: cz } : f);
        this.data.placedFurniture = next;
        this.dirty = true;
        // 同步更新正在前往或正在该家具中睡觉/吃饭/玩耍的伙伴目标与位置，彻底杜绝停在旧坐标！
        const off = def?.entryOffset || [0, 0.32];
        const nx = cx + off[0], nz = cz + off[1];
        this.actors.forEach(a => {
            if (a.activity?.furnitureUid !== uid) return;
            a.target.set(nx, 0, nz);
            if (a.activity.arrived && isValid(a.node, true)) {
                a.node.setPosition(nx, 0, nz);
            }
        });
        if (saveNow) { this.persist(); SoundManager.playSfx('place'); }
        this.syncYardFurniture();
        return true;
    }

    public recallSelectedFurniture(): boolean {
        if (this.selectedFurnitureUid === null) return false;
        const list = this.data.placedFurniture || [];
        const target = list.find(f => f.uid === this.selectedFurnitureUid);
        if (!target) return false;
        const def = findFurniture(target.id);
        const c = this.dailyCandidate();
        c.placedFurniture = list.filter(f => f.uid !== target.uid);
        c.furnitureInventory = { ...(c.furnitureInventory || {}), [target.id]: ((c.furnitureInventory || {})[target.id] || 0) + 1 };
        if (!this.commitShop(c)) return false;
        // 若有宠物正在该家具中活动，温柔结束活动并恢复可见
        this.actors.forEach(a => {
            if (a.activity?.furnitureUid === target.uid) {
                a.activity = undefined;
                if (isValid(a.visual, true)) a.visual.active = true;
            }
        });
        this.selectedFurnitureUid = null;
        this.syncYardFurniture();
        if (this.page === 'layout') this.renderLayoutPanel();
        this.toast(`已将「${def?.name || target.id}」收回家具仓库`);
        return true;
    }

    private updateLayoutHeader() {
        if (this.page !== 'layout' || !this.sheet || !isValid(this.sheet, true)) return;
        const selPf = this.selectedFurnitureUid !== null ? (this.data.placedFurniture || []).find(f => f.uid === this.selectedFurnitureUid) : null;
        const selDef = selPf ? findFurniture(selPf.id) : null;
        const selDurText = selPf && selDef
            ? `已选「${selDef.name}」 · 耐久 ${selPf.durability !== undefined ? selPf.durability : furnitureMaxDurability(selDef)}/${furnitureMaxDurability(selDef)}`
            : '庭院布置 · 按住家具拖动，或点草坪移动';
        const tLbl = this.sheet.getChildByName('布置标题文字')?.getComponent(Label);
        if (tLbl) tLbl.string = selDurText;
        const recBtn = this.sheet.getChildByName('收回家具按钮');
        const rbg = recBtn?.getComponent(Graphics);
        if (rbg) {
            rbg.clear();
            rbg.fillColor = this.color(selPf ? '#E05B4F' : '#C8BEB2');
            rbg.strokeColor = this.color('#6E3228'); rbg.lineWidth = 2.5;
            rbg.roundRect(-52, -24, 104, 48, 22); rbg.fill(); rbg.stroke();
        }
    }

    public showFurnitureRulesDialog() {
        this.showDialog('家具磨损与拆家规则', '', [{ title: '我知道了', run: () => this.closeDialog() }]);
        const panel = this.dialog?.getChildByName('通用弹窗面板');
        const content = panel?.getChildByName('弹窗安全内容');
        if (!content) return;
        const bodyNode = content.getChildByName('弹窗正文');
        if (bodyNode) bodyNode.active = false;

        const lines = [
            '• 耐久分档：金币家具 100 / 紫金钻石家具 160 / 限定彩框 260',
            '• 日常磨损：猫狗吃饭、清洁、玩耍、睡觉均会轻微消耗耐久',
            '• 猫狗拆家：庭院定时触发调皮拆家大幅扣耐久（最爱拆沙发！）',
            '• 损坏消失：耐久归零后家具会损坏消失，释放空间方便换新',
        ];
        lines.forEach((txt, i) => {
            const lbl = this.text(content, txt, 0, 140 - i * 64, 650, 56, 23, '#4E2912');
            lbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            lbl.enableWrapText = true;
            lbl.lineHeight = 30;
            lbl.isBold = true;
            lbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        });
        const okBtn = content.getChildByName('弹窗按钮-我知道了');
        if (okBtn) {
            okBtn.setPosition(0, -178, 0);
            okBtn.setScale(0.86, 0.86, 1);
        }
    }

    private renderLayoutPanel() {
        if (!this.sheet || !isValid(this.sheet, true)) return;
        this.sheet.removeAllChildren();
        const panel = this.sheet;
        const bg = panel.addComponent(Graphics);
        bg.clear();
        bg.fillColor = this.color('#FFF8E8'); bg.strokeColor = this.color('#8B5A34'); bg.lineWidth = 5;
        bg.roundRect(-510, -175, 1020, 350, 28); bg.fill(); bg.stroke();

        const title = this.text(panel, '', -260, 134, 430, 36, 20, '#5A361C');
        title.node.name = '布置标题文字';
        title.horizontalAlign = Label.HorizontalAlign.LEFT;
        title.isBold = true; title.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        // 家具磨损与拆家规则说明按钮
        const ruleBtn = this.uiNode(panel, '布置规则按钮', 26, 134, 98, 48);
        const ruleBg = ruleBtn.addComponent(Graphics);
        ruleBg.fillColor = this.color('#6E9CD8'); ruleBg.strokeColor = this.color('#385E8F'); ruleBg.lineWidth = 2.5;
        ruleBg.roundRect(-49, -24, 98, 48, 22); ruleBg.fill(); ruleBg.stroke();
        const ruleLbl = this.text(ruleBtn, '? 规则', 0, 0, 88, 30, 20, '#FFFDF5');
        ruleLbl.isBold = true; ruleLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        this.intercept(ruleBtn); this.pressVisualFeedback(ruleBtn);
        ruleBtn.on(Node.EventType.TOUCH_END, () => { SoundManager.playSfx('click'); this.showFurnitureRulesDialog(); }, this);

        // 快捷去家具商店按钮
        const shopBtn = this.uiNode(panel, '布置去商店按钮', 148, 134, 122, 48);
        const sbg = shopBtn.addComponent(Graphics);
        sbg.fillColor = this.color('#F5B841'); sbg.strokeColor = this.color('#7A481E'); sbg.lineWidth = 3;
        sbg.roundRect(-61, -24, 122, 48, 22); sbg.fill(); sbg.stroke();
        const sLbl = this.text(shopBtn, '买家具', 0, 0, 112, 30, 21, '#5A3214');
        sLbl.isBold = true; sLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        this.intercept(shopBtn); this.pressVisualFeedback(shopBtn);
        shopBtn.on(Node.EventType.TOUCH_END, () => { this.shopTab = 'furniture'; this.open('shop'); }, this);

        // 收回按钮（仅选中已摆放家具时高亮可点）
        const recBtn = this.uiNode(panel, '收回家具按钮', 278, 134, 104, 48);
        recBtn.addComponent(Graphics);
        const rLbl = this.text(recBtn, '收回', 0, 0, 92, 30, 21, '#FFFDF5');
        rLbl.isBold = true; rLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        this.intercept(recBtn); this.pressVisualFeedback(recBtn);
        recBtn.on(Node.EventType.TOUCH_END, () => this.recallSelectedFurniture(), this);

        // 完成布置按钮
        const doneBtn = this.uiNode(panel, '完成布置按钮', 402, 134, 108, 48);
        const dbg = doneBtn.addComponent(Graphics);
        dbg.fillColor = this.color('#42A858'); dbg.strokeColor = this.color('#236634'); dbg.lineWidth = 2.5;
        dbg.roundRect(-54, -24, 108, 48, 22); dbg.fill(); dbg.stroke();
        const dLbl = this.text(doneBtn, '完成', 0, 0, 92, 30, 22, '#FFFDF5');
        dLbl.isBold = true; dLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        this.intercept(doneBtn); this.pressVisualFeedback(doneBtn);
        doneBtn.on(Node.EventType.TOUCH_END, () => this.open('home'), this);

        this.updateLayoutHeader();

        // 横向可滑动家具栏（优先展示仓库有货或已摆放的家具）
        const viewW = 968, viewH = 236;
        const vp = this.uiNode(panel, '布置家具视口', 0, -28, viewW, viewH);
        vp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const strip = this.uiNode(vp, '布置家具条', -viewW / 2, 0, viewW, viewH);
        strip.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        const sv = vp.addComponent(ScrollView);
        sv.content = strip; sv.horizontal = true; sv.vertical = false;
        sv.cancelInnerEvents = true; sv.elastic = true;

        const bag = this.data.furnitureInventory || {};
        const placed = this.data.placedFurniture || [];
        const sorted = [...FURNITURE_CATALOG].sort((a, b) => {
            const sa = (bag[a.id] || 0) * 10 + placed.filter(p => p.id === a.id).length;
            const sb = (bag[b.id] || 0) * 10 + placed.filter(p => p.id === b.id).length;
            return sb - sa;
        });
        const cardW = 196, cardH = 216, gap = 14, pad = 10;
        const totalW = Math.max(viewW, pad * 2 + sorted.length * cardW + (sorted.length - 1) * gap);
        strip.getComponent(UITransform)!.setContentSize(totalW, viewH);

        sorted.forEach((f, idx) => {
            const x = pad + cardW / 2 + idx * (cardW + gap);
            const bagCnt = bag[f.id] || 0;
            const placedCnt = placed.filter(p => p.id === f.id).length;
            const tile = this.uiNode(strip, '布置家具项-' + f.id, x, 0, cardW, cardH);
            const tg = tile.addComponent(Graphics);
            tg.fillColor = this.color(bagCnt > 0 ? '#EAF7E6' : '#FFFDF6');
            tg.strokeColor = this.color(bagCnt > 0 ? '#469A50' : '#C9AE8B');
            tg.lineWidth = bagCnt > 0 ? 3.5 : 2.5;
            tg.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 20); tg.fill(); tg.stroke();

            const sp = this.uiNode(tile, '布置图标', 0, 32, 102, 102).addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load('art/furniture/' + f.id + '/spriteFrame', SpriteFrame, (e, frame) => {
                if (!e && frame && isValid(sp, true)) sp.spriteFrame = frame;
            });

            const nm = this.text(tile, f.name, 0, -40, 184, 28, 20, '#4E2F1A');
            nm.isBold = true; nm.overflow = Label.Overflow.SHRINK; nm.enableWrapText = false;
            nm.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

            const st = this.text(tile, bagCnt > 0 ? `点击摆放 (存${bagCnt})` : placedCnt > 0 ? `已摆 ×${placedCnt}` : '商店购买', 0, -76, 180, 28, 17, bagCnt > 0 ? '#228B3C' : placedCnt > 0 ? '#3A74B8' : '#8A6D52');
            st.isBold = true; st.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

            this.pressVisualFeedback(tile, tile.children.slice());
            this.scrollTap(tile, () => {
                if (bagCnt > 0) {
                    this.placeFurnitureFromBag(f.id);
                } else if (placedCnt > 0) {
                    const first = placed.find(p => p.id === f.id);
                    if (first) {
                        this.selectedFurnitureUid = first.uid;
                        this.syncYardFurniture();
                        this.updateLayoutHeader();
                        this.toast(`已选中庭院中的「${f.name}」，点击草坪任意位置即可移动`);
                    }
                } else {
                    this.shopTab = 'furniture';
                    this.open('shop');
                }
            });
        });
    }

    /** 宠物自动消耗 1 个匹配的照顾道具（食物、清洁或玩具），供猫盆/狗盆/猫砂盆/澡盆/乐园自主互动使用 */
    private autoConsumeCareItem(pet: Pet, category: 'food' | 'soap' | 'toy', bonusMult = 0): boolean {
        const kind = BREEDS[pet.id].kind;
        const legacyCount = this.data[category] || 0;
        let chosenItem: ItemDefinition | null = null;
        let chosenLegacy: 'food' | 'soap' | 'toy' | null = null;
        if (legacyCount > 0) {
            chosenItem = this.legacyItem(category);
            chosenLegacy = category;
        } else {
            chosenItem = ITEM_CATALOG.find(it => it.category === category && itemApplies(it, kind) && (this.data.itemInventory[it.id] || 0) > 0) || null;
        }
        if (!chosenItem) return false;
        const c = this.dailyCandidate();
        const target = c.pets.find(p => p.id === pet.id);
        if (!target) return false;
        if (chosenLegacy) c[chosenLegacy] = Math.max(0, c[chosenLegacy] - 1);
        else c.itemInventory = { ...c.itemInventory, [chosenItem.id]: Math.max(0, (c.itemInventory[chosenItem.id] || 1) - 1) };

        (Object.keys(chosenItem.effects) as PetStat[]).forEach(stat => {
            let d = chosenItem!.effects[stat]!;
            if (d > 0 && bonusMult > 0) d = Math.round(d * (1 + bonusMult));
            target[stat] = Math.max(0, Math.min(100, target[stat] + d));
        });
        c.xp = Math.min(100000000, c.xp + 12);
        recordDaily(c.daily, category === 'food' ? (kind === 'cat' ? 'feedCat' : 'feedDog') : category === 'soap' ? 'clean' : 'play');
        recordAchievement(c.achievements!, category === 'food' ? 'feed' : category === 'soap' ? 'clean' : 'play');
        if (!this.commitShop(c)) return false;
        const act = this.actors.find(a => a.pet.id === pet.id);
        if (act) act.pet = target;
        this.renderHeader();
        if (this.page === 'home' || this.page === 'pet') {
            if (category === 'food') SoundManager.playSfx('eat');
            else if (category === 'soap') SoundManager.playSfx('bath');
            else if (category === 'toy') SoundManager.playSfx(kind === 'cat' ? 'cat_meow' : 'dog_bark');
            if (chosenLegacy) this.showRewardToast([{ kind: 'care', careType: chosenLegacy, amount: -1 }], this.petDisplayName(pet.id) + ' 自动使用');
            else this.showRewardToast([{ kind: 'item', itemId: chosenItem.id, amount: -1 }], this.petDisplayName(pet.id) + ' 自动使用');
        }
        return true;
    }

    /** 检查是否应走向庭院家具（睡觉回体 / 吃盆 / 进乐园） */
    private tryStartFurnitureActivity(a: Actor): boolean {
        const placed = this.data?.placedFurniture || [];
        if (!placed.length) return false;
        const kind = BREEDS[a.pet.id].kind;
        const occupied = new Set(this.actors.filter(o => o !== a && o.activity).map(o => o.activity!.furnitureUid));
        const pickFurn = (cat: 'bed' | 'bowl' | 'clean' | 'park') => {
            const list = placed.filter(pf => {
                if (occupied.has(pf.uid)) return false;
                const def = findFurniture(pf.id);
                return !!def && def.category === cat && furnitureMatchesPet(def, kind);
            });
            return list.length ? list[Math.floor(Math.random() * list.length)] : null;
        };

        // 1) 没体力（<38）优先去猫窝/狗窝睡觉恢复，或体力 <70 偶发打盹（精确对准门洞/软垫前方，零穿模）
        if (a.pet.energy < 38 || (a.pet.energy < 70 && Math.random() < 0.22)) {
            const bed = pickFurn('bed');
            if (bed) {
                const off = findFurniture(bed.id)?.entryOffset || [0, 0.32];
                a.activity = { type: 'sleep', furnitureUid: bed.uid, until: this.socialTime + 26, tickAcc: 0, zzzTimer: 0.2, arrived: false };
                a.target.set(bed.x + off[0], 0, bed.z + off[1]);
                a.walkAge = 0;
                return true;
            }
        }
        // 2) 饥饿（<62）且有食物库存 -> 自主去猫盆/狗盆前吃饭
        const hasFood = (this.data.food || 0) > 0 || ITEM_CATALOG.some(it => it.category === 'food' && itemApplies(it, kind) && (this.data.itemInventory[it.id] || 0) > 0);
        if (a.pet.hunger < 62 && hasFood) {
            const bowl = pickFurn('bowl');
            if (bowl) {
                const off = findFurniture(bowl.id)?.entryOffset || [0, 0.56];
                a.activity = { type: 'eat', furnitureUid: bowl.uid, until: this.socialTime + 12, tickAcc: 0, zzzTimer: 0, arrived: false };
                a.target.set(bowl.x + off[0], 0, bowl.z + off[1]);
                a.walkAge = 0;
                return true;
            }
        }
        // 3) 清洁度 <68 -> 自主前往猫砂盆 / 暖木澡盆 / 智能猫砂舱 / 泡泡温泉池洗护清洁
        if (a.pet.clean < 68 && Math.random() < 0.55) {
            const cleanFurn = pickFurn('clean');
            if (cleanFurn) {
                const off = findFurniture(cleanFurn.id)?.entryOffset || [0, 0.52];
                a.activity = { type: 'clean', furnitureUid: cleanFurn.uid, until: this.socialTime + 12, tickAcc: 0, zzzTimer: 0, arrived: false };
                a.target.set(cleanFurn.x + off[0], 0, cleanFurn.z + off[1]);
                a.walkAge = 0;
                return true;
            }
        }
        // 4) 心情 <68 且体力充足 -> 自主进游玩乐园玩耍
        if (a.pet.joy < 68 && a.pet.energy >= 28 && Math.random() < 0.45) {
            const park = pickFurn('park');
            if (park) {
                const off = findFurniture(park.id)?.entryOffset || [0, 0.58];
                a.activity = { type: 'play', furnitureUid: park.uid, until: this.socialTime + 12, tickAcc: 0, zzzTimer: 0, arrived: false };
                a.target.set(park.x + off[0], 0, park.z + off[1]);
                a.walkAge = 0;
                return true;
            }
        }
        return false;
    }

    /** 生成睡眠飘浮 Zzz 特效气泡 */
    private spawnZzzBubble(actor: Actor) {
        if (this.page !== 'home' && this.page !== 'pet' && this.page !== 'layout') return;
        if (!isValid(this.ui, true) || !isValid(actor.node, true)) return;
        if (!this.bubbleLayer || !isValid(this.bubbleLayer, true)) {
            this.bubbleLayer = this.uiNode(this.ui, '伙伴相遇气泡层', 0, 0, this.width, this.height);
            this.bubbleLayer.setSiblingIndex(0);
        }
        const world = actor.node.worldPosition.clone(); world.y += 1.05;
        const screen = this.worldCamera.worldToScreen(world, new Vec3());
        if (screen.z < 0 || screen.z > 1) return;
        const uiWorld = this.uiCamera.screenToWorld(screen, new Vec3());
        const local = this.bubbleLayer.getComponent(UITransform)!.convertToNodeSpaceAR(uiWorld);

        const node = this.uiNode(this.bubbleLayer, '睡眠ZZZ特效', local.x, local.y + 18, 96, 48);
        const lbl = this.text(node, 'Zzz', 0, 0, 92, 44, 30, '#5B76C9');
        lbl.isBold = true; lbl.enableOutline = true; lbl.outlineColor = this.color('#FFFDF5'); lbl.outlineWidth = 3;
        lbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        node.addComponent(UIOpacity).opacity = 255;
        this.zzzBubbles.push({ node, x: local.x, y: local.y + 18, age: 0, duration: 1.75, driftX: 28 + Math.random() * 20 });
    }

    private updateZzzBubbles(dt: number) {
        if (!this.zzzBubbles.length) return;
        const show = this.page === 'home' || this.page === 'pet' || this.page === 'layout';
        const keep: typeof this.zzzBubbles = [];
        for (const z of this.zzzBubbles) {
            z.age += dt;
            if (z.age >= z.duration || !isValid(z.node, true)) {
                if (isValid(z.node, true)) { z.node.active = false; z.node.destroy(); }
                continue;
            }
            z.node.active = show;
            const p = z.age / z.duration;
            z.node.setPosition(z.x + Math.sin(p * Math.PI * 1.5) * 14 + z.driftX * p, z.y + p * 92, 0);
            const sc = 0.65 + p * 0.55;
            z.node.setScale(sc, sc, 1);
            const op = z.node.getComponent(UIOpacity);
            if (op) op.opacity = Math.round(255 * (p < 0.2 ? p / 0.2 : Math.max(0, 1 - (p - 0.2) / 0.8)));
            keep.push(z);
        }
        this.zzzBubbles = keep;
    }
    private speciesText(item: ItemDefinition) {
        return item.appliesTo === 'both' ? '猫狗通用' : item.appliesTo === 'cat' ? '猫咪专用' : '狗狗专用';
    }

    private itemIcon(parent: Node, id: string, x: number, y: number, size: number) {
        const image = this.uiNode(parent, '道具图标-' + id, x, y, size, size).addComponent(Sprite);
        image.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/items/' + id + '/spriteFrame', SpriteFrame, (error, frame) => {
            if (!error && frame && isValid(image, true)) image.spriteFrame = frame;
        });
    }

    private bagArt(parent: Node, key: string, x: number, y: number, w: number, h: number) {
        const node = this.uiNode(parent, '背包素材-' + key, x, y, w, h);
        const sprite = node.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.updateShopSprite(sprite, 'art/bag/' + key);
        return node;
    }

    private pressVisualFeedback(node: Node, visuals?: Node[]) {
        // 只缩放显示层，点击热区与布局节点不变；保留各素材九宫格自身缩放。
        let bases: { node: Node; scale: Vec3 }[] = [];
        const restore = () => {
            bases.forEach(entry => { if (isValid(entry.node, true)) entry.node.setScale(entry.scale); });
            bases = [];
        };
        node.on(Node.EventType.TOUCH_START, () => {
            if (bases.length) return;
            bases = (visuals ?? node.children).filter(n => isValid(n, true)).map(n => ({ node: n, scale: n.scale.clone() }));
            bases.forEach(entry => entry.node.setScale(entry.scale.x * 0.94, entry.scale.y * 0.94, entry.scale.z));
        }, this);
        node.on(Node.EventType.TOUCH_CANCEL, restore, this);
        node.on(Node.EventType.TOUCH_END, restore, this);
    }

    private bagButton(parent: Node, title: string, x: number, y: number, w: number, h: number, action: () => void) {
        const node = this.uiNode(parent, title, x, y, w, h);
        // 复用已确认的任务按钮九宫格，不再使用背包参考图裁出的临时按钮。
        this.dailySprite(node, 'button', 0, 0, w, h, true);
        this.dailyText(node, title, 0, 0, w - 18, h - 6, 24);
        this.intercept(node);
        this.pressVisualFeedback(node, node.children.slice());
        node.on(Node.EventType.TOUCH_END, action, this);
        return node;
    }

    private bagEntries() {
        return [
            ...ITEM_CATALOG.map(item => ({ item, count: this.data.itemInventory[item.id] || 0, legacy: null as ItemCategory | null })),
            ...(['food', 'soap', 'toy'] as ItemCategory[]).map(key => ({ item: this.legacyItem(key), count: this.data[key], legacy: key })),
        ].filter(entry => entry.count > 0 && (!this.bagFilter || entry.item.category === this.bagFilter) &&
            (!this.petSelected || itemApplies(entry.item, BREEDS[this.selected].kind)));
    }

    private updateBag() {
        if (this.page !== 'bag' || !this.sheet || !isValid(this.sheet, true)) return;
        const entries = this.bagEntries(), pages = Math.max(1, Math.ceil(entries.length / 6));
        this.bagPage = Math.max(0, Math.min(this.bagPage, pages - 1));
        if (this.bagPageLabel) this.bagPageLabel.string = (this.bagPage + 1) + ' / ' + pages;
        if (this.bagTargetLabel) {
            const pet = this.data.pets.find(p => p.id === this.selected);
            this.bagTargetLabel.string = this.petSelected && pet ? BREEDS[this.selected].name + ' · 饱腹' + Math.round(pet.hunger) + ' 洁净' + Math.round(pet.clean) + ' 体力' + Math.round(pet.energy) + ' 心情' + Math.round(pet.joy) : '请先选择伙伴 · 查看全部库存';
        }
        if (this.bagEmpty) this.bagEmpty.active = entries.length === 0;
        this.bagTabs.forEach(tab => tab.label.color = this.color(this.bagFilter === tab.category ? '#49301E' : '#94714F'));
        this.bagSlots.forEach((slot, index) => {
            const entry = entries[this.bagPage * 6 + index];
            slot.node.active = !!entry;
            if (!entry) { slot.entry = null; return; }
            const changed = slot.entry?.item.id !== entry.item.id;
            slot.entry = entry;
            slot.title.string = entry.item.name;
            slot.species.string = this.speciesText(entry.item);
            slot.effect.string = effectText(entry.item);
            slot.count.string = '持有 ×' + entry.count;
            slot.count.color = this.statusColor(entry.count > 0);
            const pet = this.data.pets.find(p => p.id === this.selected);
            const full = pet && (Object.keys(entry.item.effects) as PetStat[]).filter(stat => entry.item.effects[stat]! > 0).every(stat => pet[stat] >= 100);
            slot.use.string = !this.petSelected ? '先选伙伴' : full ? '状态已满' : '使用';
            if (changed) {
                const path = entry.legacy ? 'art/care/' + (entry.legacy === 'food' ? 'feed' : entry.legacy === 'soap' ? 'clean' : 'play') : 'art/items/' + entry.item.id;
                const theme: SlotBgTheme = entry.legacy ? 'general' : this.itemQualityTheme(entry.item);
                this.updateShopSprite(slot.slotBg, 'art/ui/item-bg-' + theme);
                this.updateShopSprite(slot.icon, path);
            }
        });
    }

    private renderBag() {
        const panel = this.sheet!;
        this.bagSlots = []; this.bagTabs = [];
        // 大底板直接复用任务页已清除内置行框的正式底图，只保留这一层。
        this.dailySprite(panel, 'panel-clean', 0, 0, 921, 1390, true, '背包任务大底板');
        // 标题与内容独立绘制。
        this.dailyText(panel, '我的背包', 0, 422, 370, 48, 38);
        const close = this.uiNode(panel, '收起背包', 380, 416, 84, 84);
        this.dailySprite(close, 'close', 0, 0, 78, 78);
        this.shopButton(close, () => this.open(this.petSelected ? 'pet' : 'home'));
        // 实际浅内区映射 x=-392.5..390.5、y=-659..341，内容不占顶部装饰。
        this.bagTargetLabel = this.dailyText(panel, '', 0, 302, 742, 40, 23);
        const filters: [string, ItemCategory | null][] = [['全部', null], ['喂养', 'food'], ['清洁', 'soap'], ['陪玩', 'toy'], ['治疗', 'medicine']];
        filters.forEach(([name, category], index) => {
            const tab = this.uiNode(panel, '背包分类-' + name, -304 + index * 152, 245, 142, 66);
            this.shopArt(tab, 'tab', 0, 0, 142, 66);
            const label = this.dailyText(tab, name, 0, 0, 126, 40, 24);
            this.bagTabs.push({ category, label });
            this.intercept(tab);
            this.pressVisualFeedback(tab, tab.children.slice());
            tab.on(Node.EventType.TOUCH_END, () => { this.bagFilter = category; this.bagPage = 0; this.updateBag(); }, this);
        });
        for (let i = 0; i < 6; i++) {
            const node = this.bagArt(panel, 'card', i % 2 ? 190 : -190, 98 - Math.floor(i / 2) * 244, 366, 230);
            node.name = '背包槽位-' + i;
            // 恢复原物品卡，本轮仅替换承载六格的大底板。
            const title = this.dailyText(node, '', 0, 76, 320, 33, 25);
            const slotBox = this.uiNode(node, '背包道具品质槽', -109, 12, 102, 102);
            const slotBg = this.itemSlotBg(slotBox, 'general', 102, 102, '背包道具底图').getComponent(Sprite)!;
            const iconNode = this.uiNode(slotBox, '背包道具图标', 0, 0, 82, 82);
            const icon = iconNode.addComponent(Sprite); icon.sizeMode = Sprite.SizeMode.CUSTOM;
            const species = this.dailyText(node, '', 43, 35, 210, 28, 20);
            const effect = this.dailyText(node, '', 43, -3, 210, 47, 19);
            effect.enableWrapText = true; effect.lineHeight = 22;
            const count = this.dailyText(node, '', -87, -62, 140, 30, 21);
            const binding = { node, entry: null, title, slotBg, icon, species, effect, count, use: null as unknown as Label } as typeof this.bagSlots[number];
            const use = this.bagButton(node, '使用', 76, -64, 140, 43, () => {
                if (binding.entry) this.applyCare(binding.entry.item, binding.entry.legacy);
            });
            binding.use = use.getChildByName('文字')!.getComponent(Label)!;
            this.bagSlots.push(binding);
        }
        this.bagEmpty = this.dailyText(panel, '暂无适用物资，可前往补给铺购买', 0, -50, 710, 70, 26).node;
        this.bagButton(panel, '上一页', -245, -540, 190, 58, () => { this.bagPage = Math.max(0, this.bagPage - 1); this.updateBag(); });
        this.bagPageLabel = this.dailyText(panel, '', 0, -540, 180, 40, 26);
        this.bagButton(panel, '下一页', 245, -540, 190, 58, () => { this.bagPage++; this.updateBag(); });
        this.bagButton(panel, '补充物资', -190, -608, 300, 64, () => this.open('shop'));
        this.bagButton(panel, this.petSelected ? '返回宠物' : '选择宠物', 190, -608, 300, 64, () => this.open(this.petSelected ? 'pet' : 'home'));
        this.updateBag();
    }
    private dailySprite(parent: Node, key: string, x: number, y: number, w: number, h: number, sliced = false, name = '每日任务底图') {
        const node = this.uiNode(parent, name, x, y, w, h);
        const sprite = node.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        if (sliced) sprite.type = Sprite.Type.SLICED;
        resources.load('art/daily/' + key + '/spriteFrame', SpriteFrame, (error, frame) => {
            if (error || !frame || !isValid(node, true)) return;
            sprite.spriteFrame = frame;
            if (sliced) {
                // 面板顶饰等比；任务行缩小厚边框并拉伸中心，为双行文字留出浅色内区。
                const scale = (key === 'panel' || key === 'panel-clean') ? w / frame.originalSize.width : (key === 'row' || key === 'row-clean') ? 0.24 : Math.min(1, h / frame.originalSize.height);
                node.getComponent(UITransform)!.setContentSize(w / scale, h / scale);
                node.setScale(scale, scale, 1);
            } else {
                const scale = Math.min(w / frame.originalSize.width, h / frame.originalSize.height);
                node.getComponent(UITransform)!.setContentSize(frame.originalSize.width * scale, frame.originalSize.height * scale);
            }
        });
        return node;
    }

    private dailyText(parent: Node, value: string, x: number, y: number, w: number, h: number, font = 28, left = false, bold = false): Label {
        const label = this.text(parent, value, x, y, w, h, font, '#49301E');
        label.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        label.isBold = true; label.lineHeight = label.fontSize + 6;
        label.horizontalAlign = left ? Label.HorizontalAlign.LEFT : Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.enableWrapText = false; label.overflow = Label.Overflow.SHRINK;
        label.enableOutline = true; label.outlineColor = this.color('#FFF3D5'); label.outlineWidth = 2;
        label.enableShadow = false;
        return label;
    }

    private dailyButton(parent: Node, title: string, x: number, y: number, w: number, h: number, action: () => void, font = 26) {
        const node = this.uiNode(parent, title, x, y, w, h);
        this.dailySprite(node, 'button', 0, 0, w, h, true);
        this.dailyText(node, title, 0, 0, w - 20, h - 10, font, false, true);
        this.pressVisualFeedback(node, node.children.slice());
        let start: Vec2 | null = null;
        let moved = false;
        node.on(Node.EventType.TOUCH_START, (event: EventTouch) => {
            start = event.getUILocation().clone(); moved = false;
            this.blockedUntil = Date.now() + 350;
        }, this);
        node.on(Node.EventType.TOUCH_MOVE, (event: EventTouch) => {
            if (start && Vec2.distance(start, event.getUILocation()) > 10) moved = true;
        }, this);
        node.on(Node.EventType.TOUCH_CANCEL, () => { start = null; moved = true; }, this);
        node.on(Node.EventType.TOUCH_END, (event: EventTouch) => {
            this.blockedUntil = Date.now() + 350;
            const tap = start && !moved && Vec2.distance(start, event.getUILocation()) <= 10;
            start = null;
            if (tap) { SoundManager.playSfx('click'); action(); }
        }, this);
        return node;
    }

    private claimDaily(id: DailyTaskId | 'pack') {
        const candidate = this.dailyCandidate();
        if (id === 'pack') {
            if (candidate.daily.packClaimed) { this.updateDailyRows(candidate.daily); return; }
            if ((Object.keys(DAILY_PACK) as ItemCategory[]).some(key => candidate[key] > 100000000 - DAILY_PACK[key])) {
                this.toast('物资接近存储上限，暂时无法领取'); return;
            }
            candidate.daily.packClaimed = true;
            (Object.keys(DAILY_PACK) as ItemCategory[]).forEach(key => candidate[key] += DAILY_PACK[key]);
        } else {
            const task = DAILY_TASKS.find(task => task.id === id)!;
            if (candidate.daily.claimed[id] || candidate.daily.progress[id] < task.target) { this.updateDailyRows(candidate.daily); return; }
            if (candidate[task.currency] > 100000000 - task.amount) { this.toast('货币接近存储上限，暂时无法领取'); return; }
            candidate.daily.claimed[id] = true; candidate[task.currency] += task.amount;
        }
        if (!this.commitShop(candidate)) return;
        this.renderHeader(); this.updateDailyRows();
        if (id === 'pack') {
            this.showRewardGrantDialog('每日补给礼包', [
                { kind: 'care', careType: 'food', amount: DAILY_PACK.food },
                { kind: 'care', careType: 'soap', amount: DAILY_PACK.soap },
                { kind: 'care', careType: 'toy', amount: DAILY_PACK.toy },
            ], '每日免费庭院照顾补给已收下！');
        } else {
            const task = DAILY_TASKS.find(t => t.id === id)!;
            this.showRewardGrantDialog('每日任务奖励', [{ kind: task.currency, amount: task.amount }], `完成任务：${task.title}`);
        }
    }

    private watchDailyRewardedVideo(id: DailyTaskId) {
        if (this.rewardedVideoPending) { this.toast('广告播放中，请勿重复请求'); return; }
        const task = DAILY_TASKS.find(task => task.id === id)!;
        const daily = this.dailyCandidate().daily;
        if (daily.adClaimed[id] || daily.progress[id] < task.target) { this.updateDailyRows(daily); return; }
        this.requestRewardedAd(() => {
            const candidate = this.dailyCandidate();
            // 使用当前余额与权益，不让旧日回调或播放期间的普通领取重复发奖。
            if (candidate.daily.day !== daily.day || candidate.daily.adClaimed[id] || candidate.daily.progress[id] < task.target) {
                this.updateDailyRows(candidate.daily); return;
            }
            const amount = task.amount * (candidate.daily.claimed[id] ? 1 : 2);
            if (candidate[task.currency] > 100000000 - amount) { this.toast('货币接近存储上限，暂时无法领取'); return; }
            candidate[task.currency] += amount;
            candidate.daily.claimed[id] = true;
            candidate.daily.adClaimed[id] = true;
            if (!this.commitShop(candidate)) return;
            this.renderHeader(); this.updateDailyRows();
            this.showRewardGrantDialog('每日双倍奖励', [{ kind: task.currency, amount }], `完成任务「${task.title}」双倍领取！`);
        }, '仍可普通领取');
    }

    private goDaily(id: DailyTaskId) {
        if (id === 'adventure') { this.open('adventure'); return; }
        if (id === 'shopBuy') { this.shopTab = 'items'; this.open('shop'); return; }
        if (id === 'recruit') { this.open('recruit'); return; }
        if (id === 'furniture') { this.open('layout'); return; }
        if (id === 'strayAdopt') { this.open('home'); this.toast('在庭院等待流浪访客来访，或派伙伴冒险带回吧！'); return; }
        const kind = id === 'feedCat' ? 'cat' : id === 'feedDog' ? 'dog' : null;
        const statKey = id === 'clean' ? 'clean' : id === 'play' ? 'joy' : id === 'rest' ? 'energy' : id === 'heal' ? 'health' : 'hunger';
        const pet = this.data.pets.find(p => !p.dead && (!kind || BREEDS[p.id].kind === kind) && p[statKey] < 100)
            || this.data.pets.find(p => !p.dead && (!kind || BREEDS[p.id].kind === kind));
        if (!pet) return;
        this.selected = pet.id; this.open('pet');
        if (id !== 'rest') { this.bagFilter = id === 'clean' ? 'soap' : id === 'play' ? 'toy' : id === 'heal' ? 'medicine' : 'food'; this.bagPage = 0; this.open('bag'); }
    }

    private drawRedDot(parent: Node, name: string, x: number, y: number, r = 13): Node {
        const dot = this.uiNode(parent, name, x, y, r * 2 + 8, r * 2 + 8);
        const g = dot.addComponent(Graphics);
        g.fillColor = this.color('#F03A3A');
        g.strokeColor = this.color('#FFFDF8');
        g.lineWidth = 3;
        g.circle(0, 0, r);
        g.fill(); g.stroke();
        dot.active = false;
        return dot;
    }

    public hasClaimableDaily(): boolean {
        if (!this.data?.daily) return false;
        const d = this.dailyCandidate().daily;
        return !d.packClaimed || DAILY_TASKS.some(t => !d.claimed[t.id] && (d.progress[t.id] || 0) >= t.target);
    }

    public hasClaimableAchievement(): boolean {
        if (!this.data) return false;
        const a = restoreAchievements(this.data.achievements);
        return ACHIEVEMENTS.some(def => achievementTierInfo(a, def).claimable);
    }

    public hasClaimableSignIn(): boolean {
        if (!this.data) return false;
        const c = this.dailyCandidate();
        return signInViewInfo(c.signIn!, c.shop.day).canClaimBase;
    }

    public refreshTaskRedDots() {
        if (!this.ui || !isValid(this.ui, true) || !this.data) return;
        const dailyReady = this.hasClaimableDaily();
        const achReady = this.hasClaimableAchievement();
        const signInReady = this.hasClaimableSignIn();
        const entryDot = this.ui.getChildByName('每日任务入口')?.getChildByName('任务入口红点');
        if (entryDot && isValid(entryDot, true)) entryDot.active = dailyReady || achReady;
        const signInDot = this.ui.getChildByName('每日签到入口')?.getChildByName('签到入口红点');
        if (signInDot && isValid(signInDot, true)) signInDot.active = signInReady;
        if (this.page === 'daily' && this.sheet && isValid(this.sheet, true)) {
            const dDot = this.sheet.getChildByName('任务页签-daily')?.getChildByName('页签红点');
            if (dDot && isValid(dDot, true)) dDot.active = dailyReady;
            const aDot = this.sheet.getChildByName('任务页签-achievement')?.getChildByName('页签红点');
            if (aDot && isValid(aDot, true)) aDot.active = achReady;
        }
    }

    public claimSignIn(): boolean {
        const c = this.dailyCandidate();
        const info = signInViewInfo(c.signIn!, c.shop.day);
        if (!info.canClaimBase) { this.toast('今日已经签到过啦，明天再来吧！'); return false; }
        const amount = info.todayGems;
        if (c.gems > 100000000 - amount) { this.toast('货币接近存储上限，暂时无法领取'); return false; }
        c.gems += amount;
        c.signIn = {
            totalDays: c.signIn!.totalDays + 1,
            lastSignDay: c.shop.day,
            todayAdClaimed: false,
            todayBaseGems: amount,
        };
        if (!this.commitShop(c)) return false;
        this.renderHeader();
        this.refreshTaskRedDots();
        if (this.page === 'signin' && this.sheet && isValid(this.sheet, true)) {
            this.sheet.removeAllChildren();
            this.renderSignIn();
        }
        this.showRewardGrantDialog('每日签到奖励', [{ kind: 'gems', amount }], `累计签到第 ${c.signIn.totalDays} 天达成！`);
        return true;
    }

    public watchSignInRewardedVideo() {
        if (this.rewardedVideoPending) { this.toast('广告播放中，请勿重复请求'); return; }
        const initCand = this.dailyCandidate();
        const initDay = initCand.shop.day;
        const initInfo = signInViewInfo(initCand.signIn!, initDay);
        if (!initInfo.canClaimAd) { this.toast('今日签到双倍奖励已领取！'); return; }
        this.requestRewardedAd(() => {
            const c = this.dailyCandidate();
            if (c.shop.day !== initDay) {
                if (this.page === 'signin' && this.sheet && isValid(this.sheet, true)) {
                    this.sheet.removeAllChildren(); this.renderSignIn();
                }
                return;
            }
            const info = signInViewInfo(c.signIn!, c.shop.day);
            if (!info.canClaimAd) return;
            const amount = info.signedToday ? info.todayGems : info.todayGems * 2;
            if (c.gems > 100000000 - amount) { this.toast('货币接近存储上限，暂时无法领取'); return; }
            c.gems += amount;
            c.signIn = {
                totalDays: info.signedToday ? c.signIn!.totalDays : c.signIn!.totalDays + 1,
                lastSignDay: c.shop.day,
                todayAdClaimed: true,
                todayBaseGems: info.todayGems,
            };
            if (!this.commitShop(c)) return;
            this.renderHeader();
            this.refreshTaskRedDots();
            if (this.page === 'signin' && this.sheet && isValid(this.sheet, true)) {
                this.sheet.removeAllChildren();
                this.renderSignIn();
            }
            this.showRewardGrantDialog(
                '签到双倍奖励',
                [{ kind: 'gems', amount }],
                info.signedToday
                    ? `累计签到第 ${c.signIn.totalDays} 天双倍补领成功！`
                    : `累计签到第 ${c.signIn.totalDays} 天双倍领取！`
            );
        }, '仍可普通签到');
    }

    private renderSignIn() {
        const panel = this.sheet!;
        const cand = this.dailyCandidate();
        const info = signInViewInfo(cand.signIn!, cand.shop.day);

        // 贴合木框卡片的柔和暖色底阴影蒙版（按卡片尺寸自适应，不溢出 9:16 画面）
        const backdrop = this.uiNode(panel, '签到弹窗遮罩', 0, -96, 948, 1140);
        const bdg = backdrop.addComponent(Graphics);
        bdg.fillColor = new Color(34, 22, 12, 112);
        bdg.roundRect(-474, -570, 948, 1140, 46);
        bdg.fill();
        this.intercept(backdrop);

        // 专属生图绘本风签到弹窗底板
        const bgNode = this.uiNode(panel, '签到面板底图', 0, 0, 1024, 1400);
        const bgSp = bgNode.addComponent(Sprite); bgSp.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/signin/panel/spriteFrame', SpriteFrame, (e, f) => {
            if (!e && f && isValid(bgSp, true)) bgSp.spriteFrame = f;
        });

        this.dailyText(panel, '每日签到', 0, 385, 440, 58, 42, false, true);
        const close = this.uiNode(panel, '收起', 422, 395, 128, 128);
        this.dailySprite(close, 'close', 0, 0, 112, 112, false, '关闭图标');
        this.shopButton(close, () => this.open('home'));

        // 顶部累计签到横幅条
        const subBar = this.uiNode(panel, '签到副标题条', 0, 248, 690, 44);
        const sbg = subBar.addComponent(Graphics);
        sbg.fillColor = this.color('#F5E2BD');
        sbg.strokeColor = this.color('#D8B580');
        sbg.lineWidth = 2;
        sbg.roundRect(-345, -22, 690, 44, 22); sbg.fill(); sbg.stroke();
        const subLbl = this.dailyText(subBar, `累计签到 ${info.totalDays} 天 · 第 ${info.cycle} 轮 · 签到越多钻石越丰厚`, 0, 0, 660, 36, 22);
        subLbl.color = this.color('#6E3C16');

        // 7日奖励区暖色内衬底板（让 7 张签到卡更有立体层次感）
        const tray = this.uiNode(panel, '签到奖励区底板', 0, -90, 722, 616);
        const tg = tray.addComponent(Graphics);
        tg.fillColor = this.color('#F4E5C8');
        tg.strokeColor = this.color('#D8B886');
        tg.lineWidth = 3;
        tg.roundRect(-361, -308, 722, 616, 28); tg.fill(); tg.stroke();

        // 1~6 天网格（两行三列）
        for (let i = 0; i < 6; i++) {
            const d = info.days[i];
            const col = i % 3;
            const row = Math.floor(i / 3);
            const cx = (col - 1) * 234;
            const cy = row === 0 ? 110 : -106;
            const card = this.uiNode(panel, '签到卡片-' + d.day, cx, cy, 214, 198);
            const g = card.addComponent(Graphics);
            // 柔和底阴影
            g.fillColor = new Color(138, 96, 48, 42);
            g.roundRect(-107, -104, 214, 198, 24); g.fill();
            g.fillColor = this.color(d.claimed ? '#EFE3CC' : d.isToday ? '#FFF4C2' : '#FFFDF6');
            g.strokeColor = this.color(d.isToday ? '#E68A1E' : d.claimed ? '#B8A286' : '#CFA874');
            g.lineWidth = d.isToday ? 5 : 2.5;
            g.roundRect(-107, -99, 214, 198, 24); g.fill(); g.stroke();

            this.pillBadge(card, `第 ${d.day} 天`, 0, 72, 116, 30, d.isToday ? '#E68A1E' : d.claimed ? '#8F9E78' : '#7E644C', C.white, 18);

            const gemNode = this.uiNode(card, '钻石图标', 0, 13, 64, 64);
            const gsp = gemNode.addComponent(Sprite); gsp.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load('art/header/diamond-icon/spriteFrame', SpriteFrame, (e, f) => {
                if (!e && f && isValid(gsp, true)) gsp.spriteFrame = f;
            });

            const amtLbl = this.text(card, `+${d.gems}`, 0, -40, 180, 38, 28, d.claimed ? '#8B7968' : '#5B3418');
            amtLbl.isBold = true; amtLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

            const statusText = d.claimed ? '✓ 已签到' : d.isToday ? '今日可领' : '待解锁';
            const statusColor = d.claimed ? '#4A8C4A' : d.isToday ? '#D65A16' : '#9B826A';
            const stLbl = this.text(card, statusText, 0, -74, 180, 30, 19, statusColor);
            stLbl.isBold = d.isToday || d.claimed; stLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

            if (d.isToday) {
                const dot = this.drawRedDot(card, '今日红点', 92, 84, 10);
                dot.active = true;
                this.intercept(card); this.pressVisualFeedback(card);
                card.on(Node.EventType.TOUCH_END, () => this.claimSignIn(), this);
            }
        }

        // 第 7 天超级大奖宽卡
        const d7 = info.days[6];
        const card7 = this.uiNode(panel, '签到卡片-7', 0, -300, 684, 148);
        const g7 = card7.addComponent(Graphics);
        g7.fillColor = new Color(138, 96, 48, 46);
        g7.roundRect(-342, -79, 684, 148, 26); g7.fill();
        g7.fillColor = this.color(d7.claimed ? '#EFE3CC' : d7.isToday ? '#FFE9A8' : '#FFF7DC');
        g7.strokeColor = this.color(d7.isToday ? '#E07A12' : '#D99E30');
        g7.lineWidth = d7.isToday ? 5.5 : 3.5;
        g7.roundRect(-342, -74, 684, 148, 26); g7.fill(); g7.stroke();

        this.pillBadge(card7, '第 7 天 · 七日大奖', -208, 32, 224, 34, d7.isToday ? '#E06818' : '#D98E24', C.white, 19);
        const sub7 = this.text(card7, `本轮终极大礼 · 第 ${info.cycle} 轮`, -208, -22, 240, 34, 21, '#7A451C');
        sub7.isBold = true; sub7.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        const gem7 = this.uiNode(card7, '七日钻石图标', 18, 0, 82, 82);
        const gsp7 = gem7.addComponent(Sprite); gsp7.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/header/diamond-icon/spriteFrame', SpriteFrame, (e, f) => {
            if (!e && f && isValid(gsp7, true)) gsp7.spriteFrame = f;
        });
        const amt7 = this.text(card7, `+${d7.gems}`, 132, 0, 146, 52, 38, d7.claimed ? '#8B7968' : '#B84A0C');
        amt7.isBold = true; amt7.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        const st7Text = d7.claimed ? '✓ 已签到' : d7.isToday ? '今日可领' : '满7天解锁';
        const st7Color = d7.claimed ? '#4A8C4A' : d7.isToday ? '#D65A16' : '#9B7548';
        const st7 = this.text(card7, st7Text, 272, 0, 130, 36, 21, st7Color);
        st7.isBold = true; st7.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        if (d7.isToday) {
            const dot7 = this.drawRedDot(card7, '七日红点', 330, 62, 11);
            dot7.active = true;
            this.intercept(card7); this.pressVisualFeedback(card7);
            card7.on(Node.EventType.TOUCH_END, () => this.claimSignIn(), this);
        }

        // 底部双操作按钮：立即签到 + 广告双倍（与每日任务规则一致）
        const claimLabel = info.canClaimBase ? `立即签到 (+${info.todayGems})` : '今日已签到';
        const claimBtn = this.dailyButton(panel, claimLabel, -170, -452, 316, 82, () => {
            if (info.canClaimBase) this.claimSignIn();
            else this.toast('今日已经签到过啦，明天再来吧！');
        }, 25);
        claimBtn.name = '签到领取按钮';
        const cbl = claimBtn.getChildByName('文字')?.getComponent(Label);
        if (cbl) cbl.color = this.statusColor(info.canClaimBase);
        const cbg = claimBtn.getChildByName('每日任务底图');
        if (cbg) cbg.active = info.canClaimBase;

        const adLabel = info.adClaimedToday
            ? '今日已双倍'
            : info.signedToday
                ? `广告双倍补领 (+${info.todayGems})`
                : `广告双倍 (+${info.todayGems * 2})`;
        const adBtn = this.dailyButton(panel, adLabel, 170, -452, 316, 82, () => this.watchSignInRewardedVideo(), 23);
        adBtn.name = '签到双倍按钮';
        const adl = adBtn.getChildByName('文字')?.getComponent(Label);
        if (adl) adl.color = this.statusColor(info.adClaimedToday);
        const adbg = adBtn.getChildByName('每日任务底图');
        if (adbg) adbg.active = info.canClaimAd;

        this.dailyText(panel, '每日 00:00 (UTC+8) 刷新 · 每满 7 天全额 +20 钻石（第 4 轮起封顶）', 0, -534, 700, 34, 19);
    }

    public getSoundState() {
        return SoundManager.getState();
    }

    private paintSettingSwitch(sw: Node, on: boolean) {
        const swg = sw.getComponent(Graphics);
        if (swg) {
            swg.clear();
            swg.fillColor = this.color(on ? '#66B85C' : '#C8B59B');
            swg.strokeColor = this.color(on ? '#3D7D36' : '#968166');
            swg.lineWidth = 3;
            swg.roundRect(-76, -31, 152, 62, 31); swg.fill(); swg.stroke();
            swg.fillColor = this.color('#FFFDF8');
            swg.circle(on ? 44 : -44, 0, 23); swg.fill();
        }
        const txtNode = sw.getChildByName('文字');
        if (txtNode) {
            txtNode.setPosition(on ? -18 : 18, 0, 0);
            const sl = txtNode.getComponent(Label);
            if (sl) sl.string = on ? '开启' : '关闭';
        }
    }

    private paintFpsSegment(row: Node, level: 'low' | 'mid' | 'high') {
        const tiers: readonly ['low' | 'mid' | 'high', string][] = [['low', '低'], ['mid', '中'], ['high', '高']];
        tiers.forEach(([k]) => {
            const btn = row.getChildByName('帧率档-' + k);
            if (!btn || !isValid(btn, true)) return;
            const active = k === level;
            const g = btn.getComponent(Graphics);
            if (g) {
                g.clear();
                g.fillColor = this.color(active ? '#66B85C' : '#EFE0C4');
                g.strokeColor = this.color(active ? '#3D7D36' : '#C5A577');
                g.lineWidth = active ? 3 : 2;
                g.roundRect(-34, -27, 68, 54, 18); g.fill(); g.stroke();
            }
            const lbl = btn.getChildByName('文字')?.getComponent(Label);
            if (lbl) lbl.color = this.color(active ? '#FFFFFF' : '#6D4B2E');
        });
        const desc = row.getChildByName('帧率描述')?.getComponent(Label);
        if (desc) {
            const curFps = level === 'high' ? 120 : level === 'mid' ? 60 : 30;
            desc.string = `当前 ${curFps} 帧 · 低 30 / 中 60 / 高 120`;
        }
    }

    public setFpsLevel(level: 'low' | 'mid' | 'high') {
        const c = this.dailyCandidate();
        const cur = c.settings || { bgm: true, sfx: true, floatToast: true, highFps: true, fpsLevel: 'mid' as const };
        if ((cur.fpsLevel || (cur.highFps ? 'mid' : 'low')) === level) return;
        c.settings = { ...cur, highFps: level !== 'low', fpsLevel: level };
        if (!this.commitShop(c)) return;
        const fps = level === 'high' ? 120 : level === 'mid' ? 60 : 30;
        game.frameRate = fps;
        SoundManager.playSfx('click');
        const names = { low: '低（30帧省电）', mid: '中（60帧流畅）', high: '高（120帧极速）' };
        this.toast(`画面帧率已切换为：${names[level]}`);
        if (this.page === 'settings' && this.sheet && isValid(this.sheet, true)) {
            const row = this.sheet.getChildByName('设置行-fps');
            if (row && isValid(row, true)) this.paintFpsSegment(row, level);
        }
    }

    private toggleSetting(key: 'bgm' | 'sfx' | 'floatToast' | 'highFps') {
        const c = this.dailyCandidate();
        const cur = c.settings || { bgm: true, sfx: true, floatToast: true, highFps: true };
        const next = { ...cur, [key]: !cur[key] };
        c.settings = next;
        if (!this.commitShop(c)) return;
        if (key === 'bgm') SoundManager.setBgmEnabled(next.bgm);
        if (key === 'sfx') SoundManager.setSfxEnabled(next.sfx);
        if (key === 'highFps') game.frameRate = next.highFps ? 60 : 30;
        SoundManager.playSfx('click');
        const names: Record<typeof key, string> = {
            bgm: '背景音乐',
            sfx: '交互音效',
            floatToast: '庭院消耗飘字提示',
            highFps: '60帧高帧率模式',
        };
        this.toast(`已${next[key] ? '开启' : '关闭'}${names[key]}`);
        // 原地重绘对应开关胶囊，不重建整个设置面板，彻底消除点击闪烁与跳动
        if (this.page === 'settings' && this.sheet && isValid(this.sheet, true)) {
            const sw = this.sheet.getChildByName('设置行-' + key)?.getChildByName('开关-' + key);
            if (sw && isValid(sw, true)) this.paintSettingSwitch(sw, next[key]);
        }
    }

    private renderSettings() {
        const panel = this.sheet!;
        const s = this.data.settings || { bgm: true, sfx: true, floatToast: true, highFps: true };

        // 从登录页打开设置时，底层保留 9:16 登录背景图（绝不露出主城庭院画面）
        if (this.settingsReturnPage === 'login') {
            const loginBg = this.uiNode(panel, '设置登录底图', 0, 0, 1400, 2400);
            const lbsp = loginBg.addComponent(Sprite); lbsp.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load('art/login/bg/spriteFrame', SpriteFrame, (e, f) => {
                if (!e && f && isValid(lbsp, true)) lbsp.spriteFrame = f;
            });
        }

        // 贴合木框卡片的柔和暖色底阴影蒙版（按卡片尺寸自适应，不溢出 9:16 画面）
        const backdrop = this.uiNode(panel, '设置弹窗遮罩', 0, -90, 956, 1120);
        const bdg = backdrop.addComponent(Graphics);
        bdg.fillColor = new Color(34, 22, 12, 112);
        bdg.roundRect(-478, -560, 956, 1120, 46);
        bdg.fill();
        this.intercept(backdrop);

        // 专属生图绘本风设置弹窗底板
        const bgNode = this.uiNode(panel, '设置面板底图', 0, 0, 1024, 1400);
        const bgSp = bgNode.addComponent(Sprite); bgSp.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/settings/panel/spriteFrame', SpriteFrame, (e, f) => {
            if (!e && f && isValid(bgSp, true)) bgSp.spriteFrame = f;
        });

        this.dailyText(panel, '游戏设置', 0, 438, 440, 58, 42, false, true);
        const close = this.uiNode(panel, '收起', 422, 398, 128, 128);
        this.dailySprite(close, 'close', 0, 0, 112, 112, false, '关闭图标');
        this.shopButton(close, () => this.open(this.settingsReturnPage));

        // 内衬设置区底板
        const tray = this.uiNode(panel, '设置功能底板', 0, -44, 718, 590);
        const tg = tray.addComponent(Graphics);
        tg.fillColor = this.color('#F4E5C8');
        tg.strokeColor = this.color('#D8B886');
        tg.lineWidth = 3;
        tg.roundRect(-359, -295, 718, 590, 28); tg.fill(); tg.stroke();

        const rows: { key: 'bgm' | 'sfx' | 'floatToast'; title: string; desc: string; on: boolean }[] = [
            { key: 'bgm', title: '背景音乐', desc: '庭院与冒险场景的轻快绘本背景音乐', on: s.bgm },
            { key: 'sfx', title: '交互音效', desc: '点击按钮、喂食抚摸与领取奖励提示音', on: s.sfx },
            { key: 'floatToast', title: '消耗飘字提示', desc: '宠物自动使用食物/清洁/玩具时的飘字提醒', on: s.floatToast },
        ];

        rows.forEach((item, idx) => {
            const ry = 178 - idx * 140;
            const row = this.uiNode(panel, '设置行-' + item.key, 0, ry, 676, 120);
            const rg = row.addComponent(Graphics);
            rg.fillColor = new Color(138, 96, 48, 36);
            rg.roundRect(-338, -64, 676, 120, 22); rg.fill();
            rg.fillColor = this.color('#FFFDF6');
            rg.strokeColor = this.color('#D4B282');
            rg.lineWidth = 2.5;
            rg.roundRect(-338, -60, 676, 120, 22); rg.fill(); rg.stroke();

            const tl = this.text(row, item.title, -124, 20, 380, 38, 28, '#4E2912');
            tl.isBold = true; tl.horizontalAlign = Label.HorizontalAlign.LEFT; tl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            const dl = this.text(row, item.desc, -124, -22, 390, 32, 20, '#8C6B4E');
            dl.horizontalAlign = Label.HorizontalAlign.LEFT; dl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

            // 开关胶囊按钮
            const sw = this.uiNode(row, '开关-' + item.key, 228, 0, 152, 62);
            sw.addComponent(Graphics);
            const sl = this.text(sw, item.on ? '开启' : '关闭', item.on ? -18 : 18, 0, 76, 36, 23, '#FFFFFF');
            sl.isBold = true; sl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            this.paintSettingSwitch(sw, item.on);
            this.intercept(sw); this.pressVisualFeedback(sw);
            sw.on(Node.EventType.TOUCH_END, () => this.toggleSetting(item.key), this);
        });

        // 第 4 行：画面帧率三档切换（低 30 / 中 60 / 高 120）
        const fpsLevel: 'low' | 'mid' | 'high' = s.fpsLevel || (s.highFps ? 'mid' : 'low');
        const fpsRow = this.uiNode(panel, '设置行-fps', 0, 178 - 3 * 140, 676, 120);
        const frg = fpsRow.addComponent(Graphics);
        frg.fillColor = new Color(138, 96, 48, 36);
        frg.roundRect(-338, -64, 676, 120, 22); frg.fill();
        frg.fillColor = this.color('#FFFDF6');
        frg.strokeColor = this.color('#D4B282');
        frg.lineWidth = 2.5;
        frg.roundRect(-338, -60, 676, 120, 22); frg.fill(); frg.stroke();

        const ftl = this.text(fpsRow, '画面帧率', -142, 20, 340, 38, 28, '#4E2912');
        ftl.isBold = true; ftl.horizontalAlign = Label.HorizontalAlign.LEFT; ftl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        const fdl = this.text(fpsRow, '', -142, -22, 350, 32, 20, '#8C6B4E');
        fdl.node.name = '帧率描述';
        fdl.horizontalAlign = Label.HorizontalAlign.LEFT; fdl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        const fpsTiers: readonly ['low' | 'mid' | 'high', string, number][] = [
            ['low', '低', 124],
            ['mid', '中', 202],
            ['high', '高', 280],
        ];
        fpsTiers.forEach(([lv, txt, bx]) => {
            const btn = this.uiNode(fpsRow, '帧率档-' + lv, bx, 0, 68, 54);
            btn.addComponent(Graphics);
            const bl = this.text(btn, txt, 0, 0, 60, 34, 24, '#FFFFFF');
            bl.isBold = true; bl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            this.intercept(btn); this.pressVisualFeedback(btn);
            btn.on(Node.EventType.TOUCH_END, () => this.setFpsLevel(lv), this);
        });
        this.paintFpsSegment(fpsRow, fpsLevel);

        // 底部操作按钮：左侧「立即保存存档」+ 右侧「返回登录界面」
        const saveBtn = this.dailyButton(panel, '立即保存存档', -168, -422, 312, 80, () => {
            const c = this.dailyCandidate();
            if (this.commitShop(c)) this.toast('存档已成功保存至本地！');
        }, 25);
        saveBtn.name = '设置保存按钮';

        const backLoginBtn = this.dailyButton(panel, '返回登录界面', 168, -422, 312, 80, () => {
            this.persist();
            this.open('login');
        }, 25);
        backLoginBtn.name = '设置返回登录按钮';

        const resetBtn = this.dailyButton(panel, '重置游戏存档', 168, -422, 312, 80, () => {
            this.showDialog('确认重置存档', '重置后将清空全部伙伴、家具、钻石与签到进度，确定要重新开始吗？', [
                {
                    title: '确认重置',
                    run: () => {
                        sys.localStorage.removeItem(this.key);
                        if (typeof window !== 'undefined' && window.location) window.location.reload();
                    },
                },
                { title: '再想想', run: () => this.closeDialog() },
            ]);
        }, 25);
        resetBtn.name = '设置重置按钮';
        const rbl = resetBtn.getChildByName('文字')?.getComponent(Label);
        if (rbl) rbl.color = this.color('#9E2D1E');
        resetBtn.active = false;

        this.dailyText(panel, '猫狗庭院 v1.0.0 · 绘本治愈版 · 本地自动存档保护中', 0, -504, 680, 34, 21);
    }

    /** 9:16 (1080×1920) 绘本风登录界面：全屏手绘场景 + 上下浮动「猫狗乐园」标题 + 动态呼吸摇摆猫狗立绘 + 开始/设置/退出 */
    private renderLogin() {
        const panel = this.sheet!;

        // 1) 全屏 9:16 绘本登录背景图（暖色兜底防首次拉图黑底闪烁）
        const loginFallback = this.uiNode(panel, '登录暖底色', 0, 0, 2400, 3200).addComponent(Graphics);
        loginFallback.fillColor = this.color('#F5E6C8');
        loginFallback.rect(-1200, -1600, 2400, 3200); loginFallback.fill();
        const dismissBootSplash = () => {
            if (typeof document === 'undefined') return;
            const el = document.getElementById('cp-boot-splash');
            if (!el || el.dataset.dismissed === '1') return;
            el.dataset.dismissed = '1';
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
            setTimeout(() => { try { el.remove(); } catch {} }, 300);
        };
        const bg = this.uiNode(panel, '登录背景图', 0, 0, 1080, 1920);
        const bgSp = bg.addComponent(Sprite); bgSp.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/login/bg/spriteFrame', SpriteFrame, (e, f) => {
            if (!e && f && isValid(bgSp, true)) bgSp.spriteFrame = f;
            dismissBootSplash();
        });
        this.scheduleOnce(dismissBootSplash, 0.65);
        // 登录页停留期间：先优先预热加载页图，随后 0.25s 在后台静默预加载全部核心界面目录，点「开始游戏」时极速衔接
        resources.preload('art/login/loading-bg/spriteFrame', SpriteFrame);
        this.scheduleOnce(() => {
            if (isValid(this, true)) this.startCorePreload();
        }, 0.25);

        // 2) 漂浮星光与花瓣点缀（柔和呼吸闪烁）
        const fxLayer = this.uiNode(panel, '登录氛围特效层', 0, 0, 1080, 1920);
        const starSpots: [number, number, number, string][] = [
            [-360, 720, 14, '#FFF6B8'], [340, 740, 16, '#FFF6B8'],
            [-410, 440, 11, '#FFD4E5'], [390, 470, 12, '#FFD4E5'],
            [-280, 260, 10, '#FFFFFF'], [300, 230, 11, '#FFF6B8'],
        ];
        starSpots.forEach(([sx, sy, sr, col], idx) => {
            const st = this.uiNode(fxLayer, '氛围光点-' + idx, sx, sy, sr * 2 + 6, sr * 2 + 6);
            const sg = st.addComponent(Graphics);
            sg.fillColor = this.color(col);
            sg.circle(0, 0, sr * 0.55); sg.fill();
            const op = st.addComponent(UIOpacity); op.opacity = 180;
            tween(st).repeatForever(
                tween()
                    .by(1.6 + idx * 0.25, { position: new Vec3(10 * (idx % 2 === 0 ? 1 : -1), 20, 0) }, { easing: 'sineInOut' })
                    .by(1.6 + idx * 0.25, { position: new Vec3(-10 * (idx % 2 === 0 ? 1 : -1), -20, 0) }, { easing: 'sineInOut' })
            ).start();
            tween(op).repeatForever(
                tween().to(1.2 + idx * 0.15, { opacity: 255 }).to(1.2 + idx * 0.15, { opacity: 110 })
            ).start();
        });

        // 3) 顶部上下浮动标题「猫狗乐园」
        const titleRoot = this.uiNode(panel, '登录浮动标题组', 0, 565, 860, 260);
        // 柔和暖金底光晕
        const glow = this.uiNode(titleRoot, '标题暖光晕', 0, 12, 720, 160);
        const gg = glow.addComponent(Graphics);
        gg.fillColor = new Color(255, 245, 204, 120);
        gg.roundRect(-360, -80, 720, 160, 80); gg.fill();

        // 标题阴影层 + 温暖绘本主标题「猫狗乐园」
        const shadowLbl = this.text(titleRoot, '猫狗乐园', 6, 12, 780, 148, 116, '#5A2D10');
        shadowLbl.isBold = true; shadowLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        shadowLbl.enableOutline = true; shadowLbl.outlineColor = this.color('#5A2D10'); shadowLbl.outlineWidth = 10;

        const mainLbl = this.text(titleRoot, '猫狗乐园', 0, 20, 780, 148, 116, '#FFF7D4');
        mainLbl.node.name = '登录主标题';
        mainLbl.isBold = true; mainLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        mainLbl.enableOutline = true; mainLbl.outlineColor = this.color('#7A3B12'); mainLbl.outlineWidth = 8;

        // 副标题丝带胶囊
        const subPill = this.uiNode(titleRoot, '登录副标题条', 0, -76, 468, 52);
        const spg = subPill.addComponent(Graphics);
        spg.fillColor = new Color(116, 66, 30, 215);
        spg.strokeColor = this.color('#FFE49C');
        spg.lineWidth = 3;
        spg.roundRect(-234, -26, 468, 52, 26); spg.fill(); spg.stroke();
        const subLbl = this.text(subPill, '温馨治愈 · 猫狗庭院物语', 0, 0, 440, 38, 26, '#FFF8E2');
        subLbl.isBold = true; subLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        // 丝滑上下浮动循环动画
        tween(titleRoot).repeatForever(
            tween()
                .by(1.75, { position: new Vec3(0, 22, 0) }, { easing: 'sineInOut' })
                .by(1.75, { position: new Vec3(0, -22, 0) }, { easing: 'sineInOut' })
        ).start();

        // 4) 中下部动态猫狗主角立绘（独立呼吸缩放 + 轻快摇摆 + 点击互动叫声与跳跃）
        const spawnHero = (name: string, artKey: string, x: number, y: number, sfx: 'cat_meow' | 'dog_bark', phaseDir: number) => {
            // 脚下柔和草坪投影
            const sh = this.uiNode(panel, name + '投影', x, y - 156, 260, 46);
            const shg = sh.addComponent(Graphics);
            shg.fillColor = new Color(64, 92, 42, 85);
            shg.ellipse(0, 0, 125, 22); shg.fill();

            const baseY = y - 150;
            const hero = this.uiNode(panel, name, x, y, 410, 410);
            hero.getComponent(UITransform)!.setAnchorPoint(0.5, 0.12);
            hero.setPosition(x, baseY, 0);
            const hsp = hero.addComponent(Sprite); hsp.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load(`art/login/${artKey}/spriteFrame`, SpriteFrame, (e, f) => {
                if (!e && f && isValid(hsp, true)) hsp.spriteFrame = f;
            });

            // 持续呼吸 + 摇摆动图效果
            tween(hero).repeatForever(
                tween()
                    .to(1.35, { scale: new Vec3(1.03, 0.965, 1), angle: 3.2 * phaseDir }, { easing: 'sineInOut' })
                    .to(1.35, { scale: new Vec3(0.985, 1.045, 1), angle: -3.2 * phaseDir }, { easing: 'sineInOut' })
            ).start();

            let hopTw: Tween<Node> | null = null;
            this.intercept(hero);
            hero.on(Node.EventType.TOUCH_END, () => {
                SoundManager.playSfx(sfx);
                if (hopTw) hopTw.stop();
                hopTw = tween(hero)
                    .to(0.14, { position: new Vec3(x, baseY + 38, 0) }, { easing: 'quadOut' })
                    .to(0.18, { position: new Vec3(x, baseY, 0) }, { easing: 'quadIn' })
                    .start();
            }, this);
        };
        spawnHero('登录小猫立绘', 'cat_hero', -230, -108, 'cat_meow', 1);
        spawnHero('登录小狗立绘', 'dog_hero', 230, -108, 'dog_bark', -1);

        // 5) 底部三大功能按钮：开始游戏 / 设置 / 退出游戏
        const makeLoginBtn = (
            btnName: string,
            label: string,
            y: number,
            w: number,
            h: number,
            fillHex: string,
            borderHex: string,
            textHex: string,
            fontSize: number,
            action: () => void,
            pulse = false
        ) => {
            const btn = this.uiNode(panel, btnName, 0, y, w, h);
            const g = btn.addComponent(Graphics);
            // 立体底边阴影
            g.fillColor = new Color(76, 42, 16, 130);
            g.roundRect(-w / 2, -h / 2 - 7, w, h, h / 2); g.fill();
            g.fillColor = this.color(fillHex);
            g.strokeColor = this.color(borderHex);
            g.lineWidth = 5;
            g.roundRect(-w / 2, -h / 2, w, h, h / 2); g.fill(); g.stroke();
            // 顶部高光条
            g.fillColor = new Color(255, 255, 255, 72);
            g.roundRect(-w / 2 + 24, 6, w - 48, h / 2 - 14, (h / 2 - 14) / 2); g.fill();

            const lbl = this.text(btn, label, 0, 2, w - 40, h - 16, fontSize, textHex);
            lbl.isBold = true; lbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            lbl.enableOutline = true; lbl.outlineColor = this.color('#5B2D0E'); lbl.outlineWidth = 3;

            this.intercept(btn); this.pressVisualFeedback(btn);
            btn.on(Node.EventType.TOUCH_END, () => {
                SoundManager.playSfx('click');
                action();
            }, this);

            if (pulse) {
                tween(btn).repeatForever(
                    tween()
                        .to(1.1, { scale: new Vec3(1.035, 1.035, 1) }, { easing: 'sineInOut' })
                        .to(1.1, { scale: new Vec3(1, 1, 1) }, { easing: 'sineInOut' })
                ).start();
            }
            return btn;
        };

        // 提前预热加载页背景图，点击「开始游戏」时 0 闪烁切换至主题加载界面
        resources.preload('art/login/loading-bg/spriteFrame', SpriteFrame);

        makeLoginBtn('登录开始游戏按钮', '开始游戏', -556, 440, 100, '#F5B53A', '#7A3E12', '#FFFDF5', 38, () => {
            SoundManager.playSfx('reward');
            this.settingsReturnPage = 'home';
            if (this.preloadedAll) {
                this.open('home');
            } else {
                this.open('loading');
            }
        }, true);

        const verLbl = this.text(panel, 'v1.0.0', 0, -834, 420, 36, 24, '#FFFDF5');
        verLbl.isBold = true; verLbl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        verLbl.enableOutline = true; verLbl.outlineColor = this.color('#4E2B10'); verLbl.outlineWidth = 2.5;
    }

    /** 后台/前台共用核心资源预加载器：登录页自动静默启动，点「开始游戏」时直接接续当前进度 */
    private startCorePreload() {
        if (this.preloadedAll || this.preloadRunning) return;
        this.preloadRunning = true;
        const dirs: { dir: string; label: string }[] = [
            { dir: 'art/nav', label: '正在加载庭院导航…' },
            { dir: 'art/header', label: '正在加载顶栏界面…' },
            { dir: 'art/care', label: '正在加载照顾道具…' },
            { dir: 'art/dialog', label: '正在加载弹窗界面…' },
            { dir: 'art/yard', label: '正在加载庭院场景…' },
            { dir: 'art/shop', label: '正在加载商店界面…' },
            { dir: 'art/daily', label: '正在加载每日任务…' },
            { dir: 'art/bag', label: '正在加载背包界面…' },
            { dir: 'art/signin', label: '正在加载签到界面…' },
            { dir: 'art/settings', label: '正在加载设置界面…' },
            { dir: 'art/recruit', label: '正在加载招募界面…' },
            { dir: 'art/album', label: '正在加载宠物图鉴…' },
            { dir: 'art/adventure', label: '正在加载林间冒险…' },
            { dir: 'art/memorial', label: '正在加载后院纪念角…' },
            { dir: 'art/items', label: '正在加载道具图标…' },
            { dir: 'art/furniture', label: '正在加载庭院家具…' },
            { dir: 'art/outfits', label: '正在加载装扮服装…' },
            { dir: 'pets/avatars', label: '正在加载宠物头像…' },
            { dir: 'pets/portraits', label: '正在加载宠物立绘…' },
        ];
        const total = dirs.length + 1;
        let done = 0;
        const notify = (stage: string, finished = false) => {
            this.preloadProgress = finished ? 1 : Math.min(0.99, done / total);
            this.preloadStage = stage;
            this.preloadListeners.forEach(fn => fn(this.preloadProgress, this.preloadStage, finished));
            if (finished) this.preloadListeners = [];
        };
        const loadOneDir = (entry: { dir: string; label: string }) => new Promise<void>(resolve => {
            resources.loadDir(entry.dir, SpriteFrame, () => {
                done++;
                notify(entry.label, false);
                resolve();
            });
        });
        const loadGarden = new Promise<void>(resolve => {
            resources.load('art/garden/spriteFrame', SpriteFrame, () => {
                done++;
                notify('正在铺设阳光庭院…', false);
                resolve();
            });
        });
        void (async () => {
            await loadGarden;
            for (let i = 0; i < dirs.length; i += 4) {
                if (!isValid(this, true)) return;
                await Promise.all(dirs.slice(i, i + 4).map(loadOneDir));
            }
            this.preloadedAll = true;
            this.preloadRunning = false;
            notify('资源准备就绪，欢迎回到猫狗乐园！', true);
        })();
    }

    /** 进游戏前主题加载界面：绘本风猫狗野餐背景 + 进度条 + 温馨提示，无缝接续登录页后台预加载进度 */
    private renderLoading() {
        const panel = this.sheet!;
        const startAt = Date.now();

        // 1) 全屏主题加载背景图（暖底色防首帧黑屏 + cover 全屏铺满）
        const bgFallback = this.uiNode(panel, '加载暖底色', 0, 0, 2400, 3200).addComponent(Graphics);
        bgFallback.fillColor = this.color('#F5E6C8');
        bgFallback.rect(-1200, -1600, 2400, 3200); bgFallback.fill();
        const bg = this.uiNode(panel, '加载背景图', 0, 0, 1080, 1920);
        const bgSp = bg.addComponent(Sprite); bgSp.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/login/loading-bg/spriteFrame', SpriteFrame, (e, f) => {
            if (!e && f && isValid(bgSp, true)) bgSp.spriteFrame = f;
        });

        // 2) 底部柔和绘本进度卡片（落在草坪留白区，高对比易读）
        const box = this.uiNode(panel, '加载进度卡片', 0, -640, 880, 236);
        const bgG = box.addComponent(Graphics);
        bgG.fillColor = new Color(62, 36, 16, 196);
        bgG.strokeColor = this.color('#FFE29A');
        bgG.lineWidth = 4;
        bgG.roundRect(-440, -118, 880, 236, 36); bgG.fill(); bgG.stroke();

        const statusLbl = this.text(box, '正在准备庭院资源… 0%', 0, 62, 780, 44, 30, '#FFF8E0');
        statusLbl.isBold = true;
        statusLbl.enableOutline = true; statusLbl.outlineColor = this.color('#4A270C'); statusLbl.outlineWidth = 3;

        // 进度条轨道 + 动态蜂蜜金填充条
        const trackW = 760, trackH = 38;
        const track = this.uiNode(box, '加载进度轨', 0, 6, trackW, trackH);
        const trG = track.addComponent(Graphics);
        trG.fillColor = this.color('#FFF2D2');
        trG.strokeColor = this.color('#7A441A');
        trG.lineWidth = 4;
        trG.roundRect(-trackW / 2, -trackH / 2, trackW, trackH, trackH / 2); trG.fill(); trG.stroke();

        const fillNode = this.uiNode(track, '加载进度填充', 0, 0, trackW, trackH);
        const fillG = fillNode.addComponent(Graphics);
        const drawProgress = (ratio: number, stageText?: string) => {
            if (!isValid(fillNode, true) || !isValid(statusLbl, true)) return;
            const r = Math.max(0.04, Math.min(1, ratio));
            const fw = Math.max(trackH - 8, (trackW - 10) * r);
            const fh = trackH - 10;
            fillG.clear();
            fillG.fillColor = this.color('#F5B135');
            fillG.roundRect(-trackW / 2 + 5, -fh / 2, fw, fh, fh / 2); fillG.fill();
            fillG.fillColor = new Color(255, 248, 210, 120);
            fillG.roundRect(-trackW / 2 + 12, 2, Math.max(12, fw - 14), fh / 2 - 4, 8); fillG.fill();
            const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
            statusLbl.string = `${stageText || '正在准备庭院资源…'} ${pct}%`;
        };
        drawProgress(Math.max(0.06, this.preloadProgress), this.preloadStage);

        const tips = [
            '小贴士：每天登录签到可领丰厚钻石，别忘了给毛孩子布置舒适小窝哦~',
            '小贴士：宠物外出冒险会带回食物、玩具与金币，记得常去冒险日记看看~',
            '小贴士：在宠物主页衣帽间可换上限定特效服装，带来额外经验与寻宝加成~',
            '小贴士：庭院家具会随使用与拆家磨损，定期补充家具让庭院一直温馨整洁~',
        ];
        const tipLbl = this.text(box, tips[Math.floor(Math.random() * tips.length)], 0, -64, 810, 56, 22, '#FFECC2');
        tipLbl.isBold = true; tipLbl.enableWrapText = true; tipLbl.lineHeight = 30;

        // 3) 接续登录页已启动的后台预加载任务，完成即自动切入主城
        const finishEnter = () => {
            if (this.page !== 'loading' || !isValid(this, true)) return;
            drawProgress(1, '资源准备就绪，欢迎回到猫狗乐园！');
            const elapsed = Date.now() - startAt;
            const waitSec = Math.max(0.15, (450 - elapsed) / 1000);
            this.scheduleOnce(() => {
                if (isValid(this, true) && this.page === 'loading') this.open('home');
            }, waitSec);
        };
        if (this.preloadedAll) {
            finishEnter();
            return;
        }
        this.preloadListeners.push((ratio, stage, finished) => {
            if (this.page !== 'loading' || !isValid(this, true)) return;
            if (finished) finishEnter();
            else drawProgress(ratio, stage);
        });
        this.startCorePreload();
    }

    public claimAchievement(id: AchievementId): boolean {
        const def = ACHIEVEMENTS.find(a => a.id === id);
        if (!def) return false;
        const c = this.dailyCandidate();
        const info = achievementTierInfo(c.achievements!, def);
        if (!info.claimable) return false;
        if (c.gems > 100000000 - info.rewardGems) { this.toast('货币接近存储上限，暂时无法领取'); return false; }
        c.gems += info.rewardGems;
        c.achievements!.claimedTier[id] = info.tier + 1;
        if (!this.commitShop(c)) return false;
        this.renderHeader();
        if (this.page === 'daily' && this.sheet && isValid(this.sheet, true)) {
            this.sheet.removeAllChildren();
            this.renderDaily();
        } else {
            this.refreshTaskRedDots();
        }
        this.showRewardGrantDialog('成就任务奖励', [{ kind: 'gems', amount: info.rewardGems }], `达成「${def.title}」Lv.${info.level}！`);
        return true;
    }

    public watchAchievementRewardedVideo(id: AchievementId) {
        if (this.rewardedVideoPending) { this.toast('广告播放中，请勿重复请求'); return; }
        const def = ACHIEVEMENTS.find(a => a.id === id);
        if (!def) return;
        const initInfo = achievementTierInfo(this.dailyCandidate().achievements!, def);
        if (!initInfo.claimable) return;
        this.requestRewardedAd(() => {
            const c = this.dailyCandidate();
            const info = achievementTierInfo(c.achievements!, def);
            if (!info.claimable || info.tier !== initInfo.tier) {
                if (this.page === 'daily' && this.sheet && isValid(this.sheet, true)) {
                    this.sheet.removeAllChildren();
                    this.renderDaily();
                }
                return;
            }
            const amount = info.rewardGems * 2;
            if (c.gems > 100000000 - amount) { this.toast('货币接近存储上限，暂时无法领取'); return; }
            c.gems += amount;
            c.achievements!.claimedTier[id] = info.tier + 1;
            if (!this.commitShop(c)) return;
            this.renderHeader();
            if (this.page === 'daily' && this.sheet && isValid(this.sheet, true)) {
                this.sheet.removeAllChildren();
                this.renderDaily();
            } else {
                this.refreshTaskRedDots();
            }
            this.showRewardGrantDialog('成就双倍奖励', [{ kind: 'gems', amount }], `达成「${def.title}」Lv.${info.level} 双倍领取！`);
        }, '仍可普通领取');
    }

    private renderDaily() {
        const panel = this.sheet!;
        const cand = this.dailyCandidate();
        const daily = cand.daily;
        const ach = cand.achievements!;
        this.dailySprite(panel, 'panel-clean', 0, 0, 1024, 1400, true);
        // 1024×1400 九宫格缩放后木牌中心位于 y=382，文字完全居中不超框。
        this.dailyText(panel, '任务', 0, 382, 440, 58, 42, false, true);
        const close = this.uiNode(panel, '收起', 420, 390, 128, 128);
        this.dailySprite(close, 'close', 0, 0, 112, 112, false, '关闭图标');
        this.shopButton(close, () => this.open('home'));

        // 双页签切换：每日任务 | 成就任务
        for (const [tabKey, label, tx] of [['daily', '每日任务', -168], ['achievement', '成就任务', 144]] as const) {
            const active = this.taskTab === tabKey;
            const tabNode = this.uiNode(panel, '任务页签-' + tabKey, tx, 286, 260, 58);
            const tg = tabNode.addComponent(Graphics);
            tg.fillColor = this.color(active ? '#F5B841' : '#EFE0C2');
            tg.strokeColor = this.color(active ? '#7A451C' : '#B8976B');
            tg.lineWidth = active ? 4 : 2.5;
            tg.roundRect(-130, -29, 260, 58, 26); tg.fill(); tg.stroke();
            const tl = this.text(tabNode, label, 0, 0, 230, 38, 26, active ? '#4E2912' : '#7D5E40');
            tl.isBold = true; tl.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            this.drawRedDot(tabNode, '页签红点', 112, 20, 11);
            this.intercept(tabNode); this.pressVisualFeedback(tabNode);
            tabNode.on(Node.EventType.TOUCH_END, () => {
                if (this.taskTab === tabKey) return;
                this.taskTab = tabKey;
                this.dailyScrollOffset = 0;
                panel.removeAllChildren();
                this.renderDaily();
            }, this);
        }

        const subLbl = this.dailyText(panel, '', -12, 224, 680, 34, 22);
        if (this.taskTab === 'daily') {
            const updateCountdown = () => {
                if (!isValid(subLbl, true) || this.taskTab !== 'daily') { this.unschedule(updateCountdown); return; }
                const seconds = Math.max(0, Math.ceil(((this.shopDay(Date.now()) + 1) * 86400000 - 8 * 3600000 - Date.now()) / 1000));
                const pad = (n: number) => ('0' + n).slice(-2);
                subLbl.string = pad(Math.floor(seconds / 3600)) + ':' + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60) + ' 后刷新（UTC+8）';
            };
            updateCountdown(); this.schedule(updateCountdown, 1);

            const vpH = 620;
            const totalH = Math.max(vpH, (DAILY_TASKS.length + 1) * 110 + 18);
            const viewport = this.uiNode(panel, '每日任务可视窗口', -12, -138, 740, vpH);
            viewport.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
            const content = this.uiNode(viewport, '每日任务滚动内容', 0, vpH / 2, 740, totalH);
            content.getComponent(UITransform)!.setAnchorPoint(0.5, 1);
            const scroll = viewport.addComponent(ScrollView);
            scroll.content = content; scroll.horizontal = false; scroll.vertical = true;
            scroll.cancelInnerEvents = true; scroll.elastic = true; scroll.inertia = true;
            this.dailyScroll = scroll;
            this.scheduleOnce(() => {
                if (isValid(scroll, true)) scroll.scrollToOffset(new Vec2(0, this.dailyScrollOffset), 0);
            }, 0);

            DAILY_TASKS.forEach((task, index) => {
                const row = this.uiNode(content, '每日任务-' + task.id, 0, -56 - index * 110, 740, 102);
                this.dailySprite(row, 'row-clean', 0, 0, 740, 102, true);
                this.dailySprite(row, task.icon, -315, 6, 64, 64, false, '每日任务图标');
                this.dailyText(row, task.title, -158, 22, 220, 38, 24, true);
                const progress = this.dailyText(row, daily.progress[task.id] + '/' + task.target, -158, -14, 220, 32, 23, true);
                this.dailyText(row, String(task.amount), 4, 6, 64, 40, 26);
                const currency = this.uiNode(row, '奖励货币', 54, 6, 36, 36);
                const sprite = currency.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM;
                resources.load('art/header/' + (task.currency === 'coins' ? 'coin-icon' : 'diamond-icon') + '/spriteFrame', SpriteFrame, (error, frame) => {
                    if (error || !frame || !isValid(currency, true)) return;
                    sprite.spriteFrame = frame;
                    const scale = Math.min(36 / frame.originalSize.width, 36 / frame.originalSize.height);
                    currency.getComponent(UITransform)!.setContentSize(frame.originalSize.width * scale, frame.originalSize.height * scale);
                });
                const button = this.dailyButton(row, '前往', 182, 6, 100, 68, () => {
                    const state = this.dailyCandidate().daily;
                    if (state.claimed[task.id]) return;
                    if (state.progress[task.id] >= task.target) this.claimDaily(task.id);
                    else this.goDaily(task.id);
                }, 22);
                const adButton = this.dailyButton(row, '广告双倍', 300, 6, 108, 68, () => this.watchDailyRewardedVideo(task.id), 20);
                const title = button.getChildByName('文字')!.getComponent(Label)!;
                const background = button.getChildByName('每日任务底图')!;
                const adTitle = adButton.getChildByName('文字')!.getComponent(Label)!;
                const adBackground = adButton.getChildByName('每日任务底图')!;
                this.dailyRows.set(task.id, state => {
                    const claimed = state.claimed[task.id];
                    const complete = state.progress[task.id] >= task.target;
                    const text = claimed ? '已领取' : complete ? '领取' : '前往';
                    progress.string = state.progress[task.id] + '/' + task.target;
                    const ready = claimed || complete;
                    progress.color = this.statusColor(ready);
                    title.color = this.statusColor(ready);
                    button.name = text; title.string = text; background.active = !claimed;
                    adButton.active = complete;
                    adButton.name = state.adClaimed[task.id] ? '已双倍' : '广告双倍';
                    adTitle.string = adButton.name;
                    adTitle.color = this.statusColor(state.adClaimed[task.id]);
                    adBackground.active = !state.adClaimed[task.id];
                });
            });
            const pack = this.uiNode(content, '每日免费照顾包', 0, -56 - DAILY_TASKS.length * 110, 740, 102);
            this.dailySprite(pack, 'row-clean', 0, 0, 740, 102, true);
            this.dailySprite(pack, 'shop', -315, 6, 64, 64, false, '每日礼包图标');
            this.dailyText(pack, '每日免费照顾包', -50, 22, 430, 38, 28, true);
            this.dailyText(pack, '食物×2  清洁×1  球×1', -50, -14, 430, 32, 24, true);
            const button = this.dailyButton(pack, '免费领取', 282, 6, 150, 68, () => this.claimDaily('pack'));
            const title = button.getChildByName('文字')!.getComponent(Label)!;
            const background = button.getChildByName('每日任务底图')!;
            this.dailyRows.set('pack', state => {
                button.name = state.packClaimed ? '已领取' : '免费领取';
                title.string = button.name; title.color = this.statusColor(true);
                background.active = !state.packClaimed;
            });
            this.updateDailyRows(daily);
            this.dailyText(panel, `上下滑动查看全部 ${DAILY_TASKS.length} 项每日任务与免费补给`, -12, -530, 680, 36, 22);
        } else {
            // 成就任务页签：永久累计次数，按任务阶位领取递增钻石奖励
            const totalClaimed = ACHIEVEMENTS.reduce((s, a) => s + (ach.claimedTier[a.id] || 0), 0);
            const maxTotal = ACHIEVEMENTS.reduce((s, a) => s + a.targets.length, 0);
            subLbl.string = `已达成成就阶位 ${totalClaimed}/${maxTotal} · 等级越高钻石越丰厚`;

            const vpH = 620;
            const totalH = Math.max(vpH, ACHIEVEMENTS.length * 114 + 18);
            const viewport = this.uiNode(panel, '成就任务可视窗口', -12, -138, 740, vpH);
            viewport.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
            const content = this.uiNode(viewport, '成就任务滚动内容', 0, vpH / 2, 740, totalH);
            content.getComponent(UITransform)!.setAnchorPoint(0.5, 1);
            const scroll = viewport.addComponent(ScrollView);
            scroll.content = content; scroll.horizontal = false; scroll.vertical = true;
            scroll.cancelInnerEvents = true; scroll.elastic = true; scroll.inertia = true;

            ACHIEVEMENTS.forEach((def, index) => {
                const info = achievementTierInfo(ach, def);
                const row = this.uiNode(content, '成就任务-' + def.id, 0, -58 - index * 114, 740, 106);
                this.dailySprite(row, 'row-clean', 0, 0, 740, 106, true);
                this.dailySprite(row, def.icon, -315, 6, 62, 62, false, '成就图标');
                this.pillBadge(row, 'Lv.' + info.level, -242, 22, 64, 28, info.maxed ? '#D99124' : '#5882B8', C.white, 17);
                this.dailyText(row, def.title, -126, 22, 156, 36, 23, true);
                const progLbl = this.dailyText(row, `${def.verb} ${info.count}/${info.target}`, -158, -16, 228, 30, 20, true);
                progLbl.color = this.statusColor(info.claimable || info.maxed);

                if (!info.maxed) {
                    this.dailyText(row, String(info.rewardGems), 4, 6, 68, 38, 26);
                    const gemNode = this.uiNode(row, '成就钻石图标', 54, 6, 34, 34);
                    const gsp = gemNode.addComponent(Sprite); gsp.sizeMode = Sprite.SizeMode.CUSTOM;
                    resources.load('art/header/diamond-icon/spriteFrame', SpriteFrame, (e, f) => {
                        if (!e && f && isValid(gsp, true)) gsp.spriteFrame = f;
                    });
                }

                if (info.claimable) {
                    const btn = this.dailyButton(row, '领取', 182, 6, 100, 68, () => this.claimAchievement(def.id), 22);
                    btn.name = '成就按钮-' + def.id;
                    const bl = btn.getChildByName('文字')?.getComponent(Label);
                    if (bl) bl.color = this.statusColor(true);
                    const adBtn = this.dailyButton(row, '广告双倍', 300, 6, 108, 68, () => this.watchAchievementRewardedVideo(def.id), 20);
                    adBtn.name = '成就双倍按钮-' + def.id;
                    const adl = adBtn.getChildByName('文字')?.getComponent(Label);
                    if (adl) adl.color = this.statusColor(false);
                } else {
                    const btnText = info.maxed ? '已满阶' : '进行中';
                    const btn = this.dailyButton(row, btnText, 240, 6, 152, 68, () => {
                        if (!info.maxed) this.toast(`还需 ${Math.max(0, info.target - info.count)} 次即可领取 Lv.${info.level} 钻石奖励！`);
                    }, 22);
                    btn.name = '成就按钮-' + def.id;
                    const bl = btn.getChildByName('文字')?.getComponent(Label);
                    if (bl) bl.color = this.statusColor(info.maxed);
                    const bbg = btn.getChildByName('每日任务底图');
                    if (bbg) bbg.active = false;
                }
            });
            this.dailyText(panel, '所有操作次数永久保存 · 每阶完成自动解锁更高钻石奖励', -12, -530, 680, 36, 22);
        }
        this.refreshTaskRedDots();
    }

    private adventureAction() {
        const candidate = this.dailyCandidate();
        if (!candidate.adventureEnd) {
            const alivePets = candidate.pets.filter(p => !p.dead);
            if (!alivePets.length) { this.toast('庭院里目前没有可出行的伙伴'); return; }
            if (alivePets.every(p => p.hunger < 20)) { this.toast('伙伴饱腹度低于 20，请先喂饱后再外出冒险！'); return; }
            candidate.adventureEnd = Date.now() + 60000;
            if (!this.commitShop(candidate)) return;
            this.open('adventure'); this.toast('寻宝出发，60 秒后带回礼物'); return;
        }
        if (Date.now() < candidate.adventureEnd) { this.toast('伙伴正在路上，稍后再来看看'); return; }
        const lead = candidate.pets.find(p => p.id === this.selected) || candidate.pets[0];
        const trait = lead ? PET_TRAITS[lead.trait] : null;
        const starMult = lead ? 1 + starAdventureBonus(lead.star) : 1;
        let coinGain = Math.round(80 * starMult * (trait?.adventureCoinMult ?? 1));
        let gemGain = Math.round(8 * starMult);
        let note = '';
        let bonusItemName = '';
        if (trait?.adventureBonusChance && Math.random() < trait.adventureBonusChance) {
            coinGain += 40; gemGain += 6;
            note = '（' + trait.name + '大丰收！）';
        } else if (trait?.adventureRiskChance && Math.random() < trait.adventureRiskChance && lead) {
            coinGain = Math.max(40, coinGain - 15);
            candidate.pets = candidate.pets.map(p => p.id === lead.id ? { ...p, energy: Math.max(0, p.energy - 10) } : p);
            note = '（' + trait.name + '小遇险，体力-10）';
        }
        if (trait?.adventureItemChance && Math.random() < trait.adventureItemChance && ITEM_CATALOG.length) {
            const gift = ITEM_CATALOG[Math.floor(Math.random() * ITEM_CATALOG.length)];
            const inv = { ...candidate.itemInventory };
            inv[gift.id] = Math.min(100000000, (inv[gift.id] || 0) + 1);
            candidate.itemInventory = inv;
            bonusItemName = gift.name;
        }
        const xp = Math.min(100000000, candidate.xp + 25);
        const levels = Math.floor(xp / 100) - Math.floor(candidate.xp / 100);
        candidate.adventureEnd = 0; candidate.xp = xp;
        candidate.coins = Math.min(100000000, candidate.coins + coinGain + levels * 60);
        candidate.gems = Math.min(100000000, candidate.gems + gemGain + levels * 12);
        recordDaily(candidate.daily, 'adventure');
        if (!this.commitShop(candidate)) return;
        this.renderHeader(); this.open('adventure');
        this.toast('寻宝成功' + note + '！金币 +' + coinGain + '，钻石 +' + gemGain + '，经验 +25' + (bonusItemName ? '，带回【' + bonusItemName + '】×1' : ''));
    }

    /** 商店「装扮」页签：纯售卖展柜（不绑定特定宠物），买进背包后在任意宠物主页直接点选解锁免重复购买；含 3 款限定广告效果装扮 */
    private renderShopOutfits(_body: Node, content: Node) {
        const tip = this.text(content, '购买或看广告解锁装扮后存入背包，前往任意伙伴主页即可免费点选穿戴', 0, 326, 740, 28, 19, '#6E4B2F');
        tip.isBold = true; tip.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';

        const vp = this.uiNode(content, '装扮商品滚动视口', 0, -34, 760, 684);
        vp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const outfitList = PET_OUTFITS.filter(o => o.id !== 'none');
        const coatList = PET_COATS.filter(c => c.id !== 'original');
        type ShopOutfitEntry =
            | { kind: 'outfit'; id: OutfitId; name: string; icon: string; price: number; currency: Currency; unlockMode?: 'buy' | 'ad'; limited?: boolean; effectTag?: string; theme: SlotBgTheme }
            | { kind: 'coat'; id: CoatId; name: string; icon: string; price: number; currency: Currency; unlockMode?: 'buy' | 'ad'; limited?: boolean; effectTag?: string; theme: SlotBgTheme };
        const entries: ShopOutfitEntry[] = [
            ...outfitList.map(o => ({
                kind: 'outfit' as const, id: o.id, name: o.name, icon: o.id, price: o.price, currency: o.currency,
                unlockMode: o.unlockMode, limited: o.limited, effectTag: o.effectTag,
                theme: (o.limited ? 'rainbow' : o.id === 'wizard_hat' || o.freeAtStar ? 'coin' : o.currency === 'gems' ? 'epic' : o.price >= 240 ? 'gem' : 'heal') as SlotBgTheme,
            })),
            ...coatList.map(c => ({
                kind: 'coat' as const, id: c.id, name: c.name, icon: c.icon, price: c.price, currency: c.currency,
                unlockMode: c.unlockMode, limited: c.limited, effectTag: c.effectTag,
                theme: (c.limited ? 'rainbow' : c.currency === 'gems' ? 'epic' : c.price >= 200 ? 'gem' : c.price >= 150 ? 'heal' : 'general') as SlotBgTheme,
            })),
        ];

        const rows = Math.ceil(entries.length / 3);
        const cardW = 240, cardH = 316, gapX = 12, gapY = 12;
        const totalH = Math.max(684, rows * (cardH + gapY) + 24);
        const grid = this.uiNode(vp, '装扮商品网格', 0, 342, 760, totalH);
        grid.getComponent(UITransform)!.setAnchorPoint(0.5, 1);
        const scroll = vp.addComponent(ScrollView);
        scroll.content = grid; scroll.horizontal = false; scroll.vertical = true;
        scroll.cancelInnerEvents = true; scroll.elastic = true;

        const updaters: Array<() => void> = [];
        const refreshAll = () => updaters.forEach(fn => fn());

        entries.forEach((entry, idx) => {
            const col = idx % 3, row = Math.floor(idx / 3);
            const x = (col - 1) * (cardW + gapX);
            const y = -12 - cardH / 2 - row * (cardH + gapY);

            const card = this.shopArt(grid, 'card', x, y, cardW, cardH);
            card.name = '装扮商品卡-' + entry.id;
            const title = this.headerText(card, entry.name, 0, 128, 224, 30, 22);
            title.overflow = Label.Overflow.SHRINK; title.enableWrapText = false;

            const slotBox = this.uiNode(card, '装扮图标槽', 0, 52, 114, 114);
            this.itemSlotBg(slotBox, entry.theme, 114, 114, '装扮槽底图');
            const sp = this.uiNode(slotBox, '装扮商品图标', 0, 2, 90, 90).addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            this.loadOutfitIcon(sp, entry.icon);

            if (entry.limited) {
                this.pillBadge(card, '限定', 76, 98, 62, 24, '#D94343', C.white, 15);
            }

            // 效果词条（如有）或品类说明
            const effLbl = this.text(card, entry.effectTag || (entry.kind === 'coat' ? '3D 服装换肤' : '3D 时尚配饰'), 0, -24, 220, 24, 17, entry.effectTag ? '#B85A18' : '#8A6D52');
            effLbl.isBold = !!entry.effectTag; effLbl.overflow = Label.Overflow.SHRINK; effLbl.enableWrapText = false;

            const ownedLbl = this.text(card, '', 0, -52, 210, 24, 18, '#6E533C');
            ownedLbl.isBold = true;

            const buyBtn = this.shopArt(card, 'buy', 0, -108, 190, 66);
            buyBtn.name = entry.unlockMode === 'ad' ? '装扮广告按钮-' + entry.id : '装扮购买按钮-' + entry.id;
            if (entry.unlockMode === 'ad') {
                this.headerText(buyBtn, '看广告解锁', 0, 0, 176, 36, 22);
                this.shopButton(buyBtn, () => {
                    if (entry.kind === 'coat') this.unlockCoatByAd(entry.id as CoatId, undefined, refreshAll);
                    else this.unlockOutfitByAd(entry.id as OutfitId, undefined, refreshAll);
                });
            } else {
                this.addPriceTag(buyBtn, entry.currency, entry.price, 8, 0, 30, '#FFFFFF');
                this.shopButton(buyBtn, () => {
                    const ok = entry.kind === 'outfit'
                        ? this.buyOutfitToBag(entry.id)
                        : this.buyCoatToBag(entry.id);
                    if (ok) refreshAll();
                });
            }

            updaters.push(() => {
                const cnt = entry.kind === 'outfit'
                    ? ((this.data.outfitInventory || {})[entry.id] || 0)
                    : ((this.data.coatInventory || {})[entry.id] || 0);
                ownedLbl.string = '背包已存 ×' + cnt;
                ownedLbl.color = this.color(cnt > 0 ? '#228B3C' : '#6E533C');
            });
        });
        refreshAll();
    }

    public buyOutfitToBag(id: OutfitId): boolean {
        const def = PET_OUTFITS.find(o => o.id === id);
        if (!def || def.id === 'none' || def.unlockMode === 'ad') return false;
        if (def.currency === 'coins' && this.data.coins < def.price) { this.showCoinDialog(); return false; }
        if (def.currency === 'gems' && this.data.gems < def.price) { this.showGemDialog(); return false; }
        const c = this.dailyCandidate();
        if (def.currency === 'coins') c.coins -= def.price; else c.gems -= def.price;
        c.outfitInventory = { ...(c.outfitInventory || {}), [id]: ((c.outfitInventory || {})[id] || 0) + 1 };
        if (!this.commitShop(c)) return false;
        this.renderHeader();
        if (def.price > 0) this.showRewardToast([{ kind: def.currency, amount: -def.price }], '消耗');
        this.toast('已购入「' + def.name + '」存入背包，可在任意伙伴主页免费解锁穿戴');
        return true;
    }

    public buyCoatToBag(id: CoatId): boolean {
        const def = PET_COATS.find(co => co.id === id);
        if (!def || def.id === 'original' || def.unlockMode === 'ad') return false;
        if (def.currency === 'coins' && this.data.coins < def.price) { this.showCoinDialog(); return false; }
        if (def.currency === 'gems' && this.data.gems < def.price) { this.showGemDialog(); return false; }
        const c = this.dailyCandidate();
        if (def.currency === 'coins') c.coins -= def.price; else c.gems -= def.price;
        c.coatInventory = { ...(c.coatInventory || {}), [id]: ((c.coatInventory || {})[id] || 0) + 1 };
        if (!this.commitShop(c)) return false;
        this.renderHeader();
        if (def.price > 0) this.showRewardToast([{ kind: def.currency, amount: -def.price }], '消耗');
        this.toast('已购入「' + def.name + '」存入背包，可在任意伙伴主页免费解锁穿戴');
        return true;
    }

    public unlockOutfitByAd(id: OutfitId, equipPetId?: number, onDone?: () => void) {
        const def = PET_OUTFITS.find(o => o.id === id);
        if (!def || def.unlockMode !== 'ad') return;
        this.requestRewardedAd(() => {
            const c = this.dailyCandidate();
            if (equipPetId !== undefined) {
                const pet = c.pets.find(p => p.id === equipPetId);
                if (pet) {
                    const ownedOutfits = pet.ownedOutfits.includes(id) ? pet.ownedOutfits : [...pet.ownedOutfits, id];
                    c.pets = c.pets.map(p => p.id === equipPetId ? { ...p, outfit: id, ownedOutfits } : p);
                }
            } else {
                c.outfitInventory = { ...(c.outfitInventory || {}), [id]: ((c.outfitInventory || {})[id] || 0) + 1 };
            }
            if (!this.commitShop(c)) return;
            if (equipPetId !== undefined) void this.refreshPetAppearance(equipPetId);
            this.renderHeader();
            if (this.page === 'profile') this.refreshProfileInPlace();
            onDone?.();
            this.toast('限定装扮解锁成功！已获得「' + def.name + '」');
        }, '暂未解锁限定装扮');
    }

    public unlockCoatByAd(id: CoatId, equipPetId?: number, onDone?: () => void) {
        const def = PET_COATS.find(co => co.id === id);
        if (!def || def.unlockMode !== 'ad') return;
        this.requestRewardedAd(() => {
            const c = this.dailyCandidate();
            if (equipPetId !== undefined) {
                const pet = c.pets.find(p => p.id === equipPetId);
                if (pet) {
                    const ownedCoats = pet.ownedCoats.includes(id) ? pet.ownedCoats : [...pet.ownedCoats, id];
                    c.pets = c.pets.map(p => p.id === equipPetId ? { ...p, coat: id, ownedCoats } : p);
                }
            } else {
                c.coatInventory = { ...(c.coatInventory || {}), [id]: ((c.coatInventory || {})[id] || 0) + 1 };
            }
            if (!this.commitShop(c)) return;
            if (equipPetId !== undefined) void this.refreshPetAppearance(equipPetId);
            this.renderHeader();
            if (this.page === 'profile') this.refreshProfileInPlace();
            onDone?.();
            this.toast('限定服装解锁成功！已获得「' + def.name + '」');
        }, '暂未解锁限定服装');
    }

    private renderShopTombstones(panel: Node, content: Node) {
        this.tombOwnedLabels.clear();
        const tip = this.text(content, '购买或看广告解锁限定纪念碑，在「后院纪念角」立碑刻字', 0, 324, 740, 30, 20, '#6E4B2F');
        tip.isBold = true; tip.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        const inv = this.data.tombstoneInventory || {};

        // 3列可滚动展柜：宽敞展示全部 9 款高质感手绘纪念碑，与底部按钮完全分离零遮挡
        const vp = this.uiNode(content, '墓碑商品滚动视口', 0, -2, 760, 616);
        vp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const rows = Math.ceil(TOMBSTONE_CATALOG.length / 3);
        const cardW = 240, cardH = 304, gapX = 12, gapY = 12;
        const totalH = Math.max(616, rows * (cardH + gapY) + 24);
        const grid = this.uiNode(vp, '墓碑商品网格', 0, 308, 760, totalH);
        grid.getComponent(UITransform)!.setAnchorPoint(0.5, 1);
        const scroll = vp.addComponent(ScrollView);
        scroll.content = grid; scroll.horizontal = false; scroll.vertical = true;
        scroll.cancelInnerEvents = true; scroll.elastic = true;

        TOMBSTONE_CATALOG.forEach((tomb, idx) => {
            const col = idx % 3, row = Math.floor(idx / 3);
            const x = (col - 1) * (cardW + gapX);
            const y = -12 - cardH / 2 - row * (cardH + gapY);

            const card = this.shopArt(grid, 'card', x, y, cardW, cardH);
            card.name = '墓碑商品卡-' + tomb.id;
            const title = this.headerText(card, tomb.name, 0, 124, 224, 30, 21);
            title.overflow = Label.Overflow.SHRINK; title.enableWrapText = false;

            // 通用品质底框 + 清晰墓碑图标
            const slotBox = this.uiNode(card, '墓碑图标槽', 0, 42, 126, 126);
            this.itemSlotBg(slotBox, tomb.slotTheme, 126, 126, '墓碑槽底图');
            const icon = this.uiNode(slotBox, '墓碑图标', 0, 2, 100, 100).addComponent(Sprite);
            icon.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load('art/memorial/' + tomb.artKey + '/spriteFrame', SpriteFrame, (e, f) => {
                if (!e && f && isValid(icon, true)) icon.spriteFrame = f;
            });

            if (tomb.limited) {
                this.pillBadge(card, '限定', 76, 94, 62, 26, '#D94343', C.white, 16);
            }

            const owned = inv[tomb.id] || 0;
            const ownLbl = this.text(card, '已拥有 ×' + owned, 0, -40, 200, 26, 19, owned > 0 ? '#228B3C' : '#6E533C');
            ownLbl.isBold = true;
            this.tombOwnedLabels.set(tomb.id, ownLbl);

            const buy = this.shopArt(card, 'buy', 0, -102, 190, 68);
            buy.name = tomb.unlockMode === 'ad' ? '墓碑广告按钮-' + tomb.id : '墓碑购买按钮-' + tomb.id;
            if (tomb.unlockMode === 'ad') {
                this.headerText(buy, '看广告解锁', 0, 0, 176, 36, 22);
                this.shopButton(buy, () => this.unlockTombstoneByAd(tomb.id));
            } else {
                this.addPriceTag(buy, 'gems', tomb.priceGems, 8, 0, 30, '#FFFFFF');
                this.shopButton(buy, () => this.buyTombstone(tomb.id));
            }
        });

        const goMem = this.shopArt(panel, 'buy', 0, -534, 340, 340 * 120 / 321);
        goMem.name = '商店进纪念角按钮';
        this.headerText(goMem, '前往后院纪念角 ›', 0, 0, 310, 44, 26);
        this.shopButton(goMem, () => this.open('memorial'));
    }

    private refreshTombstoneOwnedLabel(id: TombstoneId) {
        const lbl = this.tombOwnedLabels.get(id);
        if (!lbl || !isValid(lbl, true)) return;
        const owned = (this.data.tombstoneInventory || {})[id] || 0;
        lbl.string = '已拥有 ×' + owned;
        lbl.color = this.color(owned > 0 ? '#228B3C' : '#6E533C');
    }

    public unlockTombstoneByAd(id: TombstoneId) {
        const tomb = findTombstone(id);
        if (!tomb || tomb.unlockMode !== 'ad') return;
        this.requestRewardedAd(() => {
            const c = this.dailyCandidate();
            c.tombstoneInventory = { ...(c.tombstoneInventory || {}), [id]: ((c.tombstoneInventory || {})[id] || 0) + 1 };
            if (!this.commitShop(c)) return;
            this.renderHeader();
            this.refreshMemorialEntry();
        this.refreshYardDebuffBanner();
        this.applyYardCamera();
        this.refreshTaskRedDots();
            this.refreshTombstoneOwnedLabel(id);
            this.toast('限定解锁成功！已获得「' + tomb.name + '」');
        }, '暂未解锁限定纪念碑');
    }

    private buyTombstone(id: TombstoneId): boolean {
        const tomb = findTombstone(id);
        if (!tomb) return false;
        if (tomb.unlockMode === 'ad') { this.unlockTombstoneByAd(id); return false; }
        if (this.data.gems < tomb.priceGems) { this.showGemDialog(); return false; }
        const c = this.dailyCandidate();
        c.gems -= tomb.priceGems;
        c.tombstoneInventory = { ...(c.tombstoneInventory || {}), [id]: ((c.tombstoneInventory || {})[id] || 0) + 1 };
        if (!this.commitShop(c)) return false;
        this.renderHeader();
        this.refreshMemorialEntry();
        this.refreshYardDebuffBanner();
        this.applyYardCamera();
        this.refreshTaskRedDots();
        this.refreshTombstoneOwnedLabel(id);
        this.showRewardToast([{ kind: 'gems', amount: -tomb.priceGems }], '消耗');
        this.toast('已购入「' + tomb.name + '」，可在后院纪念角为伙伴立碑纪念');
        return true;
    }

    private clearAdventureBackground() {
        if (this.advBgContainer && isValid(this.advBgContainer, true)) {
            this.advBgContainer.active = false;
        }
        if (this.backgroundSprite && isValid(this.backgroundSprite.node, true)) {
            this.backgroundSprite.node.active = true;
        }
    }

    private ensureAdventureBackground() {
        if (!this.background || !isValid(this.background, true)) return;
        this.background.active = true;
        if (this.backgroundSprite && isValid(this.backgroundSprite.node, true)) {
            this.backgroundSprite.node.active = false;
        }
        if (!this.advBgContainer || !isValid(this.advBgContainer, true) || this.advRoadTiles.length < 2 || this.advRoadTiles.some(t => !isValid(t, true))) {
            if (this.advBgContainer && isValid(this.advBgContainer, true)) {
                this.advBgContainer.removeFromParent();
                this.advBgContainer.destroy();
            }
            this.advBgContainer = new Node('冒险竖向循环路背景');
            this.advBgContainer.layer = this.backgroundLayer;
            this.background.addChild(this.advBgContainer);
            this.advBgContainer.addComponent(UITransform).setContentSize(this.width, this.height);
            this.advRoadTiles = [];
            for (let i = 0; i < 2; i++) {
                const tile = new Node('冒险竖路-' + i);
                tile.layer = this.backgroundLayer;
                this.advBgContainer.addChild(tile);
                tile.addComponent(UITransform).setContentSize(this.width, this.height);
                const sp = tile.addComponent(Sprite); sp.sizeMode = Sprite.SizeMode.CUSTOM;
                if (this.advRoadFrame && isValid(this.advRoadFrame, true)) sp.spriteFrame = this.advRoadFrame;
                this.advRoadTiles.push(tile);
            }
        }
        // 确保每块道路贴图都已就绪（缓存命中 0 延迟，未就绪则立即补加载，彻底杜绝切换回冒险页空白）
        const needLoad = this.advRoadTiles.some(t => !t.getComponent(Sprite)?.spriteFrame);
        if (needLoad) {
            resources.load('art/adventure/road-bg/spriteFrame', SpriteFrame, (e, f) => {
                if (e || !f) return;
                this.advRoadFrame = f;
                this.advRoadTiles.forEach(t => {
                    const sp = isValid(t, true) ? t.getComponent(Sprite) : null;
                    if (sp && isValid(sp, true)) sp.spriteFrame = f;
                });
            });
        }
        this.advBgContainer.active = true;
        this.advBgContainer.setSiblingIndex(this.background.children.length - 1);
        this.layoutAdventureBackground();
    }

    private layoutAdventureBackground() {
        if (!this.advBgContainer || !isValid(this.advBgContainer, true)) return;
        const size = view.getVisibleSize();
        const cover = Math.max(size.width / 1080, size.height / 1920);
        const tw = 1080 * cover, th = Math.max(1, 1920 * cover);
        this.advScrollY = Number.isFinite(this.advScrollY) ? ((this.advScrollY % th) + th) % th : 0;
        this.advRoadTiles.forEach((tile, i) => {
            if (!isValid(tile, true)) return;
            tile.active = true;
            tile.getComponent(UITransform)!.setContentSize(tw, th + 2);
            tile.setPosition(0, i * th - this.advScrollY, 0);
        });
    }

    private renderAdventure() {
        const layer = this.sheet!;
        // 1) 开启全屏竖向无缝循环冒险小路（位于背景相机层，我们的真实 3D 猫狗模型在中间小路上循环前行！）
        this.ensureAdventureBackground();

        // 2) 左上方（GM 调试下方）挂钩手账风「实时冒险日志」卡片，点击可查看完整冒险日记
        this.renderAdventureLiveLogCard(layer);

        // 3) 右侧悬浮挂机宝箱 + 旋转金光 + 宝箱下方挂机时间
        const chestBox = this.uiNode(layer, '冒险右侧宝箱区', Math.min(this.width / 2 - 122, 386), -this.height / 2 + 520, 230, 320);

        // 旋转金光光环（可领取时亮起旋转）
        const aura = this.uiNode(chestBox, '宝箱金光', 0, 26, 340, 340);
        const ag = aura.addComponent(Graphics);
        for (let r = 0; r < 12; r++) {
            const a0 = (r * Math.PI * 2) / 12;
            const a1 = a0 + 0.2;
            ag.fillColor = new Color(255, 214, 70, r % 2 === 0 ? 205 : 120);
            ag.moveTo(0, 0); ag.lineTo(Math.cos(a0) * 168, Math.sin(a0) * 168); ag.lineTo(Math.cos(a1) * 168, Math.sin(a1) * 168); ag.close(); ag.fill();
        }
        ag.fillColor = new Color(255, 246, 170, 215); ag.circle(0, 0, 96); ag.fill();
        ag.fillColor = new Color(255, 255, 236, 170); ag.circle(0, 0, 58); ag.fill();
        this.advChestAura = aura;

        const chestNode = this.uiNode(chestBox, '冒险挂机宝箱', 0, 26, 184, 184);
        const chestSp = chestNode.addComponent(Sprite); chestSp.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/adventure/chest-closed/spriteFrame', SpriteFrame, (e, f) => {
            if (!e && f && isValid(chestSp, true)) chestSp.spriteFrame = f;
        });
        this.advChestSprite = chestSp;
        this.intercept(chestNode); this.pressFeedback(chestNode);
        chestNode.on(Node.EventType.TOUCH_END, () => this.claimAdventureChest(), this);

        // 可开启红标（悬浮在宝箱顶部）
        const badge = this.uiNode(chestBox, '宝箱可领标', 0, 128, 122, 34);
        const bgG = badge.addComponent(Graphics);
        bgG.fillColor = this.color('#E05744'); bgG.strokeColor = this.color('#FFF6DC'); bgG.lineWidth = 3;
        bgG.roundRect(-61, -17, 122, 34, 17); bgG.fill(); bgG.stroke();
        const bLbl = this.text(badge, '可领取!', 0, 0, 114, 28, 20, C.white); bLbl.isBold = true;
        this.advChestBadge = badge;

        // 挂机时间与宝箱名紧贴宝箱正下方
        const timerPill = this.uiNode(chestBox, '宝箱挂机时间牌', 0, -92, 204, 72);
        const tpg = timerPill.addComponent(Graphics);
        tpg.fillColor = new Color(74, 44, 22, 222); tpg.strokeColor = this.color('#F5CC6C'); tpg.lineWidth = 3.5;
        tpg.roundRect(-102, -36, 204, 72, 20); tpg.fill(); tpg.stroke();
        const tTitle = this.text(timerPill, '挂机宝箱', 0, 15, 190, 26, 20, '#FFE896'); tTitle.isBold = true;
        this.advTimerLabel = this.text(timerPill, '00:00 / 24h', 0, -15, 194, 28, 21, '#FFFDF2');
        this.advTimerLabel.isBold = true;
        this.intercept(timerPill); this.pressFeedback(timerPill);
        timerPill.on(Node.EventType.TOUCH_END, () => this.claimAdventureChest(), this);

        this.updateAdventureLabel();
    }

    /** 绘制冒险场景左上方（GM 调试下方）的挂钩手账风「实时冒险日志」卡片 */
    private renderAdventureLiveLogCard(layer: Node) {
        const existing = layer.getChildByName('冒险左上实时日志卡');
        if (existing && isValid(existing, true)) { existing.removeFromParent(); existing.destroy(); }

        const cardW = 370, cardH = 392;
        const bounds = this.chromeBounds();
        const card = this.uiNode(layer, '冒险左上实时日志卡', bounds.left + 24 + cardW / 2, this.top.position.y - 114 * this.top.scale.y - 24 - cardH / 2, cardW, cardH);
        const g = card.addComponent(Graphics);

        // 柔和投影
        g.fillColor = new Color(62, 38, 16, 56);
        g.roundRect(-cardW / 2 + 4, -cardH / 2 - 6, cardW, cardH, 26); g.fill();

        // 暖米白纸底
        g.fillColor = this.color('#FBF4DF');
        g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 26); g.fill();

        // 顶部暖蜜黄标题带
        const hdrH = 64;
        g.fillColor = this.color('#F0CF86');
        g.roundRect(-cardW / 2, cardH / 2 - hdrH, cardW, hdrH, 24); g.fill();
        g.fillRect(-cardW / 2, cardH / 2 - hdrH, cardW, 18);
        // 标题底部分割线
        g.strokeColor = this.color('#C79A59'); g.lineWidth = 2.5;
        g.moveTo(-cardW / 2 + 4, cardH / 2 - hdrH); g.lineTo(cardW / 2 - 4, cardH / 2 - hdrH); g.stroke();

        // 外圈暖棕描边
        g.strokeColor = this.color('#7D542E'); g.lineWidth = 3.5;
        g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 26); g.stroke();

        // 内圈手工虚线缝边
        g.strokeColor = this.color('#D4B88C'); g.lineWidth = 2;
        const ix0 = -cardW / 2 + 12, ix1 = cardW / 2 - 12, iy0 = -cardH / 2 + 12, iy1 = cardH / 2 - hdrH - 8;
        for (let x = ix0; x < ix1 - 8; x += 14) {
            g.moveTo(x, iy0); g.lineTo(Math.min(x + 8, ix1), iy0);
        }
        for (let y = iy0; y < iy1 - 8; y += 14) {
            g.moveTo(ix0, y); g.lineTo(ix0, Math.min(y + 8, iy1));
            g.moveTo(ix1, y); g.lineTo(ix1, Math.min(y + 8, iy1));
        }
        g.stroke();

        // 顶部左右两枚木质挂钩圆环
        for (const px of [-114, 114]) {
            g.fillColor = this.color('#6F4724');
            g.circle(px, cardH / 2 - 14, 10); g.fill();
            g.fillColor = this.color('#B8844F');
            g.roundRect(px - 6, cardH / 2 - 16, 12, 30, 6); g.fill();
            g.strokeColor = this.color('#5A381B'); g.lineWidth = 2.5;
            g.roundRect(px - 6, cardH / 2 - 16, 12, 30, 6); g.stroke();
        }

        // 标题两侧小爪印装饰
        for (const side of [-1, 1]) {
            const cx = side * 116, cy = cardH / 2 - 33;
            g.fillColor = new Color(184, 134, 66, 150);
            g.circle(cx, cy - 3, 6.5); g.fill();
            g.circle(cx - 7, cy + 5, 3.2); g.fill();
            g.circle(cx, cy + 8, 3.2); g.fill();
            g.circle(cx + 7, cy + 5, 3.2); g.fill();
        }

        const titleLbl = this.text(card, '实时冒险日志', 0, cardH / 2 - 33, 220, 34, 25, '#4B2D16');
        titleLbl.isBold = true;

        // 中部展示最近 2 条实时冒险记录（宠物头像 + 名字 + 简短收获）
        const logs = this.data.adventureLogs || [];
        const recent = logs.slice(0, 2);
        recent.forEach((log, idx) => {
            const ry = 88 - idx * 72;
            const row = this.uiNode(card, `实时日志行-${idx}`, 0, ry, cardW - 36, 62);
            const breed = BREEDS[log.petId] || BREEDS[0];
            const avNode = this.uiNode(row, '日志宠物头像', -132, 0, 52, 52);
            const avSp = avNode.addComponent(Sprite); avSp.sizeMode = Sprite.SizeMode.CUSTOM;
            void this.loadPetPortrait(breed.skin).then(f => {
                if (f && isValid(avSp, true)) avSp.spriteFrame = f;
            });

            const nameLbl = this.text(row, log.petName || breed.name, 26, 16, 236, 28, 22, '#4B2D16');
            nameLbl.isBold = true; nameLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            nameLbl.overflow = Label.Overflow.SHRINK; nameLbl.enableWrapText = false;

            let summary = log.title;
            if (log.itemId) {
                const it = findItem(log.itemId);
                summary = `捡到了 ${it?.name || log.itemId} ×${log.itemCount || 1}`;
            } else if (log.coins && log.gems) {
                summary = `收获 金币+${log.coins} 钻石+${log.gems}`;
            } else if (log.coins) {
                summary = `捡到了 金币 +${log.coins}`;
            } else if (log.gems) {
                summary = `捡到了 钻石 +${log.gems}`;
            }
            const descLbl = this.text(row, summary, 26, -15, 236, 28, 22, '#5E3818');
            descLbl.isBold = true;
            descLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            descLbl.overflow = Label.Overflow.SHRINK; descLbl.enableWrapText = false;
        });

        if (!recent.length) {
            this.text(card, '伙伴们正在林间快乐探险中…', 0, 54, 300, 32, 19, '#8B6846');
        }

        // 底部 3 格实物收获展示框（与参考图一致：图标 + 物品名）
        const trayW = 332, trayH = 116;
        const tray = this.uiNode(card, '实时日志实物格区', 0, -116, trayW, trayH);
        const tg = tray.addComponent(Graphics);
        tg.fillColor = this.color('#F2E5C3');
        tg.roundRect(-trayW / 2, -trayH / 2, trayW, trayH, 18); tg.fill();
        tg.strokeColor = this.color('#C4A16E'); tg.lineWidth = 2.5;
        tg.roundRect(-trayW / 2, -trayH / 2, trayW, trayH, 18); tg.stroke();

        // 收集最近 3 件实际收获物品/货币（不足 3 件时用默认展示补齐视觉，按 6 阶品质配底框）
        const showcase: { spritePath: string; name: string; theme: SlotBgTheme }[] = [];
        for (const l of logs) {
            if (showcase.length >= 3) break;
            if (l.itemId) {
                const it = findItem(l.itemId);
                showcase.push({ spritePath: `art/items/${l.itemId}/spriteFrame`, name: it?.name || l.itemId, theme: this.itemQualityTheme(it) });
            } else if (l.coins) {
                showcase.push({ spritePath: 'art/header/coin-icon/spriteFrame', name: `金币+${l.coins}`, theme: 'coin' });
            } else if (l.gems) {
                showcase.push({ spritePath: 'art/header/diamond-icon/spriteFrame', name: `钻石+${l.gems}`, theme: 'coin' });
            }
        }
        const fallbackIds = ['fish', 'ball', 'bone_chew'];
        for (const fid of fallbackIds) {
            if (showcase.length >= 3) break;
            if (showcase.some(s => s.spritePath === `art/items/${fid}/spriteFrame`)) continue;
            const it = findItem(fid);
            if (it) showcase.push({ spritePath: `art/items/${it.id}/spriteFrame`, name: it.name, theme: this.itemQualityTheme(it) });
        }

        showcase.slice(0, 3).forEach((entry, idx) => {
            const sx = (idx - 1) * 106;
            const slot = this.uiNode(tray, `实时日志实物格-${idx}`, sx, 0, 96, 98);
            this.itemSlotBg(slot, entry.theme, 96, 98, '实物格底图');

            const iconNode = this.uiNode(slot, '实物图标', 0, 15, 50, 50);
            const sp = iconNode.addComponent(Sprite); sp.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load(entry.spritePath, SpriteFrame, (e, f) => {
                if (!e && f && isValid(sp, true) && isValid(iconNode, true)) {
                    sp.spriteFrame = f;
                    const aspect = f.rect.width / Math.max(1, f.rect.height);
                    const w = aspect >= 1 ? 50 : 50 * aspect;
                    const h = aspect >= 1 ? 50 / aspect : 50;
                    iconNode.getComponent(UITransform)!.setContentSize(w, h);
                }
            });
            const nLbl = this.text(slot, entry.name, 0, -31, 92, 26, 20, '#4A2B12');
            nLbl.isBold = true;
            nLbl.overflow = Label.Overflow.SHRINK; nLbl.enableWrapText = false;
        });

        this.intercept(card); this.pressFeedback(card);
        card.on(Node.EventType.TOUCH_END, () => this.open('diary'), this);
    }

    /** 计算并摆放冒险道路上的 3D 宠物队列（与右侧宝箱齐平，snap=true 时立即落位消除切页错位） */
    private placeAdventureFormation(snap: boolean, step = 0.016) {
        const visibleAdv = [...this.actors, ...this.advGuestActors].filter(x => isValid(x.node, true) && x.node.active && !x.dying);
        const rows = Math.max(1, Math.ceil(visibleAdv.length / 2));
        // 与右侧宝箱（屏幕中下方）齐平：单只/双只落在 z=+3.85，多只以 z=+3.85 为中心前后错开
        const baseZ = Math.max(1.8, 3.85 - (rows - 1) * 0.48);
        const blendPos = snap ? 1 : 1 - Math.exp(-step * 8.0);
        const blendYaw = snap ? 1 : 1 - Math.exp(-step * 10.0);

        visibleAdv.forEach((a, idx) => {
            const row = Math.floor(idx / 2);
            const isLastOdd = idx === visibleAdv.length - 1 && visibleAdv.length % 2 === 1;
            const swayX = snap ? 0 : Math.sin(this.socialTime * 1.1 + idx * 1.7) * 0.07;
            const laneX = (isLastOdd ? 0 : (idx % 2 === 0 ? -0.46 : 0.46)) + swayX;
            const laneZ = baseZ + row * 1.05;
            const pos = a.node.position;
            a.node.setPosition(
                snap ? laneX : pos.x + (laneX - pos.x) * blendPos,
                0,
                snap ? laneZ : pos.z + (laneZ - pos.z) * blendPos,
            );
            const targetYaw = 180 + (snap ? 0 : Math.sin(this.socialTime * 2.2 + idx) * 6);
            a.facing = 180;
            a.target.set(laneX, 0, laneZ);
            a.socialUntil = 0;
            a.timer = 0;
            a.lookYaw = 0;
            a.lookTilt = 0;
            if (snap) {
                a.node.setRotationFromEuler(0, 180, 0);
                a.visual.setPosition(0, 0, 0);
                a.visual.setRotationFromEuler(0, 0, 0);
                a.visual.setScale(1, 1, 1);
                if (a.rig && isValid(a.rig.head, true)) a.rig.head.setRotationFromEuler(0, 0, 0);
            } else {
                const yaw = a.node.eulerAngles.y;
                const diff = ((targetYaw - yaw + 540) % 360) - 180;
                a.node.setRotationFromEuler(0, yaw + diff * blendYaw, 0);
            }
        });
    }

    private updateAdventureLabel() {
        const start = this.data.adventureIdleStart || Date.now();
        const aliveCount = this.data.pets.filter(p => !p.dead && !p.lost).length;
        const preview = calcIdleRewardPreview(Date.now() - start, aliveCount);
        const totalSec = Math.floor(preview.cappedMs / 1000);
        const hh = ('0' + Math.floor(totalSec / 3600)).slice(-2);
        const mm = ('0' + Math.floor((totalSec % 3600) / 60)).slice(-2);
        const ss = ('0' + (totalSec % 60)).slice(-2);
        if (this.advTimerLabel && isValid(this.advTimerLabel, true)) {
            this.advTimerLabel.string = preview.minutes >= 60 ? `${hh}:${mm} / 24h` : `${mm}:${ss} / 24h`;
        }
        if (this.advChestAura && isValid(this.advChestAura, true)) {
            this.advChestAura.active = preview.ready || Date.now() < this.advChestOpenUntil;
        }
        if (this.advChestBadge && isValid(this.advChestBadge, true)) {
            this.advChestBadge.active = preview.ready;
        }
    }

    private updateAdventureScene(dt: number) {
        if (this.page !== 'adventure') return;
        const size = view.getVisibleSize();
        const cover = Math.max(size.width / 1080, size.height / 1920);
        const th = 1920 * cover;
        if (this.advRoadTiles.length === 2) {
            // 背景小路向下无缝循环滚动，营造猫狗向前奔跑探险的真实挂机体验
            this.advScrollY = (this.advScrollY + dt * 240) % th;
            this.advRoadTiles[0].setPosition(0, -this.advScrollY, 0);
            this.advRoadTiles[1].setPosition(0, th - this.advScrollY, 0);
        }
        if (this.advChestAura && isValid(this.advChestAura, true) && this.advChestAura.active) {
            const z = this.advChestAura.eulerAngles.z - dt * 42;
            this.advChestAura.setRotationFromEuler(0, 0, z);
            const pulse = 0.94 + Math.sin(Date.now() * 0.006) * 0.08;
            this.advChestAura.setScale(pulse, pulse, 1);
        }
        if (this.advChestSprite && isValid(this.advChestSprite, true) && this.advChestOpenUntil > 0 && Date.now() >= this.advChestOpenUntil) {
            this.advChestOpenUntil = 0;
            resources.load('art/adventure/chest-closed/spriteFrame', SpriteFrame, (e, f) => {
                if (!e && f && isValid(this.advChestSprite, true)) this.advChestSprite!.spriteFrame = f;
            });
        }
    }

    public claimAdventureChest(): boolean {
        const start = this.data.adventureIdleStart || Date.now();
        const aliveCount = this.data.pets.filter(p => !p.dead && !p.lost).length;
        const preview = calcIdleRewardPreview(Date.now() - start, aliveCount);
        if (!preview.ready) {
            this.toast('挂机满 1 分钟才能开启宝箱哦（离线也会累计）');
            return false;
        }
        const outfitAdvBonus = this.data.pets.filter(p => !p.dead && !p.lost).reduce((acc, p) => acc + (PET_OUTFITS.find(o => o.id === p.outfit)?.adventureBonus || 0) + (PET_COATS.find(co => co.id === p.coat)?.adventureBonus || 0), 0);
        const baseCoins = Math.round(preview.coins * (1 + Math.min(0.8, outfitAdvBonus)));
        const baseGems = Math.round(preview.gems * (1 + Math.min(0.5, outfitAdvBonus * 0.5)));
        // 弹出「普通领取」vs「看广告 2 倍暴击」高转化选择弹窗
        this.showDialog(
            '开启挂机宝箱',
            `已累计挂机 ${preview.minutes} 分钟！\n普通领取：金币 +${baseCoins}、钻石 +${baseGems}\n看广告 2 倍领取：金币 +${baseCoins * 2}、钻石 +${baseGems * 2}！`,
            [
                { title: '看广告2倍领', run: () => this.watchAdventureChest2xAd() },
                { title: '普通领取', run: () => { this.closeDialog(); this.executeAdventureChestClaim(1); } },
            ],
        );
        return true;
    }

    public watchAdventureChest2xAd() {
        if (this.rewardedVideoPending) { this.toast('广告播放中，请勿重复请求'); return; }
        this.requestRewardedAd(() => {
            this.closeDialog();
            this.executeAdventureChestClaim(2);
        }, '广告未完整观看，仍可普通领取宝箱');
    }

    private executeAdventureChestClaim(mult: 1 | 2): boolean {
        const start = this.data.adventureIdleStart || Date.now();
        const aliveCount = this.data.pets.filter(p => !p.dead && !p.lost).length;
        const preview = calcIdleRewardPreview(Date.now() - start, aliveCount);
        if (!preview.ready) return false;
        const bonusItems = rollIdleBonusItems(preview.itemCount);
        const outfitAdvBonus = this.data.pets.filter(p => !p.dead && !p.lost).reduce((acc, p) => acc + (PET_OUTFITS.find(o => o.id === p.outfit)?.adventureBonus || 0) + (PET_COATS.find(co => co.id === p.coat)?.adventureBonus || 0), 0);
        const outfitXpBonus = this.data.pets.filter(p => !p.dead && !p.lost).reduce((acc, p) => acc + (PET_OUTFITS.find(o => o.id === p.outfit)?.xpBonus || 0) + (PET_COATS.find(co => co.id === p.coat)?.xpBonus || 0), 0);
        const finalCoins = Math.round(preview.coins * (1 + Math.min(0.8, outfitAdvBonus))) * mult;
        const finalGems = Math.round(preview.gems * (1 + Math.min(0.5, outfitAdvBonus * 0.5))) * mult;
        const c = this.dailyCandidate();
        c.coins = Math.min(100000000, c.coins + finalCoins);
        c.gems = Math.min(100000000, c.gems + finalGems);
        c.xp = Math.min(100000000, c.xp + Math.round(Math.max(15, Math.min(200, preview.minutes * 2)) * (1 + Math.min(0.8, outfitXpBonus))));
        c.adventureIdleStart = Date.now();
        c.itemInventory = { ...c.itemInventory };
        bonusItems.forEach(bi => { c.itemInventory[bi.id] = (c.itemInventory[bi.id] || 0) + bi.count; });
        recordDaily(c.daily, 'adventure');
        recordAchievement(c.achievements!, 'adventure');
        if (!this.commitShop(c)) return false;

        this.advChestOpenUntil = Date.now() + 2800;
        const firstItem = bonusItems[0];
        const itemSummary = bonusItems.map(bi => `${findItem(bi.id)?.name || bi.id}×${bi.count}`).join('、');
        this.recordAdventureLog({
            petId: this.data.pets[0]?.id ?? 0,
            petName: '冒险小队',
            type: 'chest',
            title: mult === 2 ? '2倍暴击挂机宝箱' : '开启挂机宝箱',
            text: `开启了累计 ${preview.minutes} 分钟的冒险宝箱${mult === 2 ? '（2倍奖励）' : ''}：金币 +${finalCoins}、钻石 +${finalGems}${itemSummary ? '，带回 ' + itemSummary : ''}！`,
            itemId: firstItem?.id,
            itemCount: firstItem?.count,
            coins: finalCoins,
            gems: finalGems,
        });
        this.renderHeader();
        this.updateAdventureLabel();
        const grantRewards: RewardGrantItem[] = [];
        if (finalCoins > 0) grantRewards.push({ kind: 'coins', amount: finalCoins });
        if (finalGems > 0) grantRewards.push({ kind: 'gems', amount: finalGems });
        bonusItems.forEach(bi => grantRewards.push({ kind: 'item', itemId: bi.id, amount: bi.count }));
        this.playChestOpenEffect();
        const dialogTitle = `累计挂机 ${preview.minutes} 分钟 · ${mult === 2 ? '2倍暴击大丰收！' : '满载而归！'}`;
        this.scheduleOnce(() => {
            if (isValid(this, true)) this.showRewardGrantDialog(mult === 2 ? '2倍宝箱已开启！' : '冒险宝箱已开启！', grantRewards, dialogTitle, '太棒了');
        }, 1.35);
        return true;
    }

    /** 宝箱开启特效：蓄力摇晃 → 翻盖弹跳 → 背后柔光扩散 + 真实金币/钻石/星光从箱口喷涌而出（绝不遮挡宝箱主体） */
    private playChestOpenEffect() {
        const layer = this.sheet;
        if (!layer || !isValid(layer, true) || this.page !== 'adventure') return;
        const box = layer.getChildByName('冒险右侧宝箱区');
        if (!box) return;
        const chest = box.getChildByName('冒险挂机宝箱');

        // 清理上一次残留特效
        box.getChildByName('宝箱背光特效')?.destroy();
        box.getChildByName('宝箱开启特效')?.destroy();

        // 1) 背后柔和金光环（插在宝箱最底层，绝不遮盖宝箱与时间牌）
        const fxBack = this.uiNode(box, '宝箱背光特效', 0, 26, 10, 10);
        fxBack.setSiblingIndex(0);
        const ring = this.uiNode(fxBack, '扩散光环', 0, 0, 10, 10);
        const rg = ring.addComponent(Graphics);
        rg.strokeColor = new Color(255, 224, 96, 210); rg.lineWidth = 10; rg.circle(0, 0, 74); rg.stroke();
        rg.fillColor = new Color(255, 236, 138, 92); rg.circle(0, 0, 88); rg.fill();
        const rop = ring.addComponent(UIOpacity); rop.opacity = 0;
        ring.setScale(0.55, 0.55, 1);

        // 2) 前景粒子层（从箱口上方喷涌，不盖住宝箱正面）
        const fx = this.uiNode(box, '宝箱开启特效', 0, 44, 10, 10);

        // 阶段一（0~0.30s）：闭合宝箱蓄力晃动挤压
        if (chest && isValid(chest, true)) {
            Tween.stopAllByTarget(chest);
            chest.setScale(1, 1, 1); chest.angle = 0;
            tween(chest)
                .to(0.07, { angle: 8, scale: new Vec3(1.06, 0.94, 1) })
                .to(0.07, { angle: -8, scale: new Vec3(1.10, 0.90, 1) })
                .to(0.07, { angle: 6, scale: new Vec3(1.14, 0.86, 1) })
                .to(0.08, { angle: 0, scale: new Vec3(1.22, 0.78, 1) })
                // 阶段二（0.30s）：翻盖弹起爆发！
                .call(() => {
                    if (this.advChestSprite && isValid(this.advChestSprite, true)) {
                        resources.load('art/adventure/chest-open/spriteFrame', SpriteFrame, (e, f) => {
                            if (!e && f && isValid(this.advChestSprite, true)) this.advChestSprite!.spriteFrame = f;
                        });
                    }
                    // 背后光环绽放
                    if (isValid(ring, true)) {
                        tween(rop).to(0.14, { opacity: 255 }).delay(0.45).to(0.55, { opacity: 0 }).start();
                        tween(ring).to(0.85, { scale: new Vec3(2.15, 2.15, 1) }, { easing: 'quadOut' }).start();
                    }
                })
                .to(0.15, { scale: new Vec3(0.92, 1.24, 1) }, { easing: 'backOut' })
                .to(0.14, { scale: new Vec3(1.06, 0.97, 1) })
                .to(0.12, { scale: new Vec3(1, 1, 1) })
                .start();
        }

        // 3) 0.30s 瞬间：金币图标、钻石图标与四角星光从箱口向上弧线喷涌！
        this.scheduleOnce(() => {
            if (!isValid(fx, true)) return;
            // 喷出 6 枚真实金币 + 4 颗真实钻石图标
            const burstIcons = [
                'art/header/coin-icon/spriteFrame', 'art/header/diamond-icon/spriteFrame',
                'art/header/coin-icon/spriteFrame', 'art/header/coin-icon/spriteFrame',
                'art/header/diamond-icon/spriteFrame', 'art/header/coin-icon/spriteFrame',
                'art/header/diamond-icon/spriteFrame', 'art/header/coin-icon/spriteFrame',
            ];
            burstIcons.forEach((path, i) => {
                const ic = this.uiNode(fx, '喷涌宝物', (Math.random() - 0.5) * 32, 10, 42, 42);
                const sp = ic.addComponent(Sprite); sp.sizeMode = Sprite.SizeMode.CUSTOM;
                resources.load(path, SpriteFrame, (e, f) => {
                    if (!e && f && isValid(sp, true)) sp.spriteFrame = f;
                });
                const op = ic.addComponent(UIOpacity); op.opacity = 255;
                ic.setScale(0.35, 0.35, 1);
                const spreadX = -155 + (i / (burstIcons.length - 1)) * 240 + (Math.random() - 0.5) * 24;
                const peakY = 140 + Math.random() * 115;
                const endY = peakY - 48 - Math.random() * 40;
                tween(ic)
                    .delay(i * 0.03)
                    .to(0.36, { position: new Vec3(spreadX * 0.65, peakY, 0), scale: new Vec3(1.08, 1.08, 1), angle: (Math.random() - 0.5) * 40 }, { easing: 'quadOut' })
                    .to(0.45, { position: new Vec3(spreadX, endY, 0), scale: new Vec3(0.85, 0.85, 1) }, { easing: 'quadIn' })
                    .start();
                tween(op).delay(0.55 + i * 0.02).to(0.35, { opacity: 0 }).start();
            });

            // 16 颗清晰柔和的四芒星光向上散开
            for (let i = 0; i < 16; i++) {
                const star = this.uiNode(fx, '星光', (Math.random() - 0.5) * 40, 12, 10, 10);
                const sg = star.addComponent(Graphics);
                const s = 10 + Math.random() * 10;
                sg.fillColor = i % 2 === 0 ? new Color(255, 255, 240, 255) : new Color(255, 218, 72, 255);
                sg.moveTo(0, s); sg.lineTo(s * 0.28, s * 0.28); sg.lineTo(s, 0); sg.lineTo(s * 0.28, -s * 0.28);
                sg.lineTo(0, -s); sg.lineTo(-s * 0.28, -s * 0.28); sg.lineTo(-s, 0); sg.lineTo(-s * 0.28, s * 0.28); sg.close(); sg.fill();
                const op = star.addComponent(UIOpacity); op.opacity = 255;
                const dx = -170 + Math.random() * 270;
                const dy = 70 + Math.random() * 210;
                tween(star).delay(Math.random() * 0.14).to(0.75 + Math.random() * 0.25, { position: new Vec3(dx, dy, 0), angle: 160 }, { easing: 'quadOut' }).start();
                tween(op).delay(0.48 + Math.random() * 0.2).to(0.42, { opacity: 0 }).start();
            }
        }, 0.29);

        this.scheduleOnce(() => {
            if (isValid(fxBack, true)) fxBack.destroy();
            if (isValid(fx, true)) fx.destroy();
        }, 1.85);
    }

    /** 同步主城与冒险场景中 3D 宠物的可见性：与存档状态严格对齐、同品种仅显示一只，外出冒险的伙伴只在冒险道路上奔跑 */
    public syncActorVisibility() {
        // 先将每个 3D 角色的 pet 引用与最新存档同步，并剔除重复/已销毁节点，确保同品种严格只显示一只
        const seen = new Set<number>();
        const cleaned: Actor[] = [];
        for (const a of this.actors) {
            if (!isValid(a.node, true)) continue;
            const latest = this.data.pets.find(p => p.id === a.pet.id);
            if (!latest || seen.has(latest.id)) {
                a.node.active = false;
                a.node.destroy();
                continue;
            }
            seen.add(latest.id);
            a.pet = latest;
            cleaned.push(a);
        }
        this.actors = cleaned;
        // 若存档中有存活且未走失的伙伴尚无 3D 角色，自动补生（同品种仅一只）
        for (const p of this.data.pets) {
            if (!p.dead && !p.lost && !seen.has(p.id)) {
                seen.add(p.id);
                this.spawnPet(p);
            }
        }
        let advShown = 0;
        this.actors.forEach(a => {
            if (!isValid(a.node, true)) return;
            if (this.page === 'sports') { a.node.active = false; return; }
            if (a.dying) { a.node.active = this.page !== 'adventure'; return; }
            if (a.pet.dead || a.pet.lost) { a.node.active = false; return; }
            if (this.page === 'adventure') {
                // 冒险页最多同屏展示 6 只存活伙伴结队巡游（避免满图鉴十几只排满整条路挡住视野），不足 4 只由假动画补齐
                const show = advShown < 6;
                a.node.active = show;
                if (show) advShown++;
            } else {
                // 主城及其他页面：外出冒险中的小猫小狗不显示在主城
                a.node.active = !a.pet.adventuring;
            }
        });
        this.syncAdventureGuestActors();
        if (this.bubbleLayer && isValid(this.bubbleLayer, true)) {
            this.bubbleLayer.active = this.page !== 'adventure' && this.page !== 'sports';
        }
        // 非庭院页（运动会/冒险/图鉴/宠物主页/登录加载等）立即隐藏庭院 3D 便便与彩蛋，绝不穿帮！
        const showYardProps = this.isYardCameraPage();
        this.poopVisuals.forEach(vis => {
            if (isValid(vis.node, true)) vis.node.active = showYardProps;
        });
        this.yardBonuses.forEach(b => {
            if (isValid(b.node, true)) b.node.active = this.page === 'home';
        });
        if (this.page === 'adventure') {
            this.placeAdventureFormation(true);
        }
    }

    /** 冒险页常驻寻宝小分队补位动画：若当前活跃伙伴不足 4 只（如开局前期或伙伴暂离），自动补齐至 4 只 3D 猫狗假动画结队奔跑，切离冒险页立即隐藏 */
    private syncAdventureGuestActors() {
        if (this.page !== 'adventure' || !this.world || !isValid(this.world, true)) {
            this.advGuestActors.forEach(g => { if (isValid(g.node, true)) g.node.active = false; });
            return;
        }
        const realActive = this.actors.filter(a => isValid(a.node, true) && a.node.active && !a.dying);
        const usedBreedIds = new Set(realActive.map(a => a.pet.id));
        const needed = Math.max(0, 4 - realActive.length);
        const guestPool = [0, 1, 2, 3, 4, 5, 6, 7].filter(id => id < BREEDS.length && !usedBreedIds.has(id));

        for (let i = 0; i < needed; i++) {
            const breedId = guestPool[i] ?? (i % BREEDS.length);
            let guest = this.advGuestActors[i];
            if (!guest || !isValid(guest.node, true)) {
                const fakePet = this.makePet(breedId);
                const b = BREEDS[breedId];
                const root = new Node('冒险假动画-' + b.name);
                this.world.addChild(root);
                root.setScale(this.petNodeScale, this.petNodeScale, this.petNodeScale);
                const visual = new Node('重心摆动'); root.addChild(visual);
                const fb = new Node('Fallback'); visual.addChild(fb);
                this.shape(fb, 'sphere', b.color, [0, 0.64, -0.1], [1.42, 1.24, 1.5]);
                this.shape(fb, 'sphere', b.color, [0, 1.06, 0.54], [1.62, 1.46, 1.38]);
                guest = {
                    node: root, visual, pet: fakePet, target: root.position.clone(),
                    timer: 0, walkAge: 0, phase: i * 1.4, speed: 0, idleTime: 0,
                    lookYaw: 0, lookTilt: 0, lookTimer: 2, facing: 180,
                };
                this.advGuestActors[i] = guest;
                void this.attachPetModel(guest, fb);
            }
            guest.node.active = true;
        }
        for (let i = needed; i < this.advGuestActors.length; i++) {
            const g = this.advGuestActors[i];
            if (g && isValid(g.node, true)) g.node.active = false;
        }
    }

    /** 派出或召回宠物冒险：派出后从主城隐藏、记录冒险出发日记，并在冒险页小路上现身 */
    public setPetAdventuring(petId: number, out: boolean, durationMs = 180000): boolean {
        const pet = this.data.pets.find(p => p.id === petId);
        if (!pet || pet.dead || pet.lost) return false;
        if (Boolean(pet.adventuring) === out) { this.syncActorVisibility(); return true; }
        pet.adventuring = out;
        pet.adventureReturnAt = out ? Date.now() + durationMs : undefined;
        const actor = this.actors.find(a => a.pet.id === petId);
        if (actor) actor.pet = pet;
        if (out) {
            // 宠物自主或手动外出冒险即算完成 1 次冒险任务与成就累计！
            this.data.daily = advanceDaily(this.data.daily, this.advanceShop(this.data.shop, Date.now()).day);
            recordDaily(this.data.daily, 'adventure');
            if (!this.data.achievements) this.data.achievements = newAchievements();
            recordAchievement(this.data.achievements, 'adventure');
            const dep = makeDepartOutcome(this.petDisplayName(pet.id));
            this.recordAdventureLog({ petId: pet.id, petName: this.petDisplayName(pet.id), type: dep.type, title: dep.title, text: dep.text });
            if (this.selected === petId && (this.page === 'pet' || this.page === 'bag')) this.open('home');
        }
        this.dirty = true;
        this.persist();
        this.syncActorVisibility();
        this.updateSelectionRing();
        return true;
    }

    private recordAdventureLog(partial: Omit<AdventureLogEntry, 'id' | 'time'>): AdventureLogEntry {
        const entry: AdventureLogEntry = { id: ++this.advLogNextId, time: Date.now(), ...partial };
        if (!this.data.adventureLogs) this.data.adventureLogs = [];
        this.data.adventureLogs.unshift(entry);
        if (this.data.adventureLogs.length > 40) this.data.adventureLogs.length = 40;
        this.dirty = true;
        this.persist();
        if (this.page === 'adventure' && this.sheet && isValid(this.sheet, true)) {
            this.renderAdventureLiveLogCard(this.sheet);
        }
        return entry;
    }

    public triggerAdventureOutcome(pet: Pet, outcome: RolledAdventureOutcome) {
        const name = this.petDisplayName(pet.id);
        const c = this.dailyCandidate();
        const target = c.pets.find(p => p.id === pet.id);
        if (!target) return;
        if (outcome.coins) c.coins = Math.min(100000000, c.coins + outcome.coins);
        if (outcome.gems) c.gems = Math.min(100000000, c.gems + outcome.gems);
        if (outcome.item) {
            c.itemInventory = { ...c.itemInventory, [outcome.item.id]: (c.itemInventory[outcome.item.id] || 0) + (outcome.itemCount || 1) };
        }
        if (outcome.cleanSetMax !== undefined) target.clean = Math.min(target.clean, outcome.cleanSetMax);
        if (outcome.cleanDelta) target.clean = Math.max(0, Math.min(100, target.clean + outcome.cleanDelta));
        if (outcome.healthDelta) target.health = Math.max(0, Math.min(100, target.health + outcome.healthDelta));
        if (outcome.type === 'injured' || (outcome.healthDelta || 0) < 0) {
            target.injured = true;
            SoundManager.playSfx('sick');
        }
        if (outcome.joyDelta) target.joy = Math.max(0, Math.min(100, target.joy + outcome.joyDelta));
        if (outcome.setLost) { target.lost = true; target.adventuring = false; target.adventureReturnAt = undefined; }
        if (outcome.setDead) {
            target.dead = true; target.health = 0; target.adventuring = false; target.adventureReturnAt = undefined;
            target.deathReason = outcome.deathReason || '冒险遭遇意外';
            target.diedAt = Date.now();
        }
        if (!this.commitShop(c)) return;
        const actor = this.actors.find(a => a.pet.id === pet.id);
        if (outcome.setLost && actor) {
            if (isValid(actor.node, true)) { actor.node.active = false; actor.node.destroy(); }
            this.actors = this.actors.filter(a => a !== actor);
        } else if (outcome.setDead && actor) {
            if (this.page === 'home' || this.page === 'pet') { actor.dying = 0.001; actor.ghostSpawned = false; }
            else { if (isValid(actor.node, true)) { actor.node.active = false; actor.node.destroy(); } this.actors = this.actors.filter(a => a !== actor); }
        } else if (actor) {
            actor.pet = target;
            if (target.injured) void this.refreshPetAppearance(pet.id);
        }
        this.recordAdventureLog({
            petId: pet.id, petName: name, type: outcome.type, title: outcome.title, text: outcome.text,
            itemId: outcome.item?.id, itemCount: outcome.itemCount, coins: outcome.coins, gems: outcome.gems,
            resolved: !(outcome.setLost || outcome.setDead),
        });
        // 记录近期冒险事件：若玩家正在冒险页立即在小猫小狗位置播放对应动作与3D特效；若在主城等其他页则不播，切入冒险页时刚好发生再补播
        this.recentAdvEvent = { petId: pet.id, type: outcome.type, at: Date.now(), played: false };
        if (this.page === 'adventure') {
            this.recentAdvEvent.played = true;
            this.playAdventureEventFx(pet.id, outcome.type);
        }
        this.renderHeader();
        this.refreshMemorialEntry();
        this.refreshYardDebuffBanner();
        this.applyYardCamera();
        this.refreshTaskRedDots();
        {
            const gained: RewardGrantItem[] = [];
            if (outcome.coins) gained.push({ kind: 'coins', amount: outcome.coins });
            if (outcome.gems) gained.push({ kind: 'gems', amount: outcome.gems });
            if (outcome.item) gained.push({ kind: 'item', itemId: outcome.item.id, amount: outcome.itemCount || 1 });
            if (gained.length && (this.page === 'home' || this.page === 'adventure')) this.showRewardToast(gained, name + ' 带回');
        }
        if (outcome.setLost) {
            this.pendingAlerts.push({ kind: 'lost', petId: pet.id, reason: outcome.text });
            this.checkMainCityAlerts();
        } else if (outcome.setDead) {
            this.allDeadPrompted = false;
            this.pendingAlerts.push({ kind: 'dead', petId: pet.id, reason: outcome.deathReason || '冒险途中遭遇猫狗贩子' });
            this.checkMainCityAlerts();
        } else if (outcome.bringStray) {
            const strayBreedId = this.pickStrayBreedId();
            this.pendingVisitors.push({ breedId: strayBreedId, source: 'adventure', bringerName: name });
            if (this.page === 'adventure') {
                const kindLabel = BREEDS[strayBreedId]?.kind === 'dog' ? '流浪狗' : '流浪猫';
                this.toast(`「${name}」带回一只${kindLabel}，回庭院决定是否领养吧！`);
            }
            this.checkMainCityAlerts();
        }
    }

    /** 若庭院中某品种已离世但玩家仍有招募多余本体（copies >= 2），或拥有本体却尚未在庭院列表，自动消耗 1 枚本体生成回庭院（同品种仅显示一只） */
    public autoRespawnFromSpareCopies(): number[] {
        const respawned: number[] = [];
        const copies = this.data.recruit.copies;
        // 1) 已有品种离世且有富余本体（>=2）：消耗 1 个本体满状态重回庭院
        for (const p of this.data.pets) {
            if (p.dead && (copies[p.id] || 0) >= 2) {
                copies[p.id] = (copies[p.id] || 2) - 1;
                p.dead = false; p.lost = false; p.adventuring = false; p.adventureReturnAt = undefined;
                p.health = 100; p.hunger = 85; p.clean = 85; p.energy = 90; p.joy = 85;
                (this.data.adventureLogs || []).forEach(l => {
                    if (l.petId === p.id && (l.type === 'death_trafficker' || l.type === 'death_sick')) l.resolved = true;
                });
                respawned.push(p.id);
            }
        }
        // 2) 背包/招募记录已有本体（>=1）但 pets 列表中缺失该品种：直接补回庭院
        for (const [idStr, cnt] of Object.entries(copies)) {
            const id = Number(idStr);
            if (cnt >= 1 && BREEDS[id] && !this.data.pets.some(p => p.id === id)) {
                this.data.pets.push(this.makePet(id));
                respawned.push(id);
            }
        }
        if (respawned.length > 0) {
            this.allDeadPrompted = false;
            this.dirty = true;
            this.persist();
            this.syncActorVisibility();
            this.refreshMemorialEntry();
        this.refreshYardDebuffBanner();
        this.applyYardCamera();
        this.refreshTaskRedDots();
            this.renderHeader();
            const names = respawned.slice(0, 2).map(id => this.petDisplayName(id)).join('、');
            const suffix = respawned.length > 2 ? `等 ${respawned.length} 位伙伴` : '';
            this.toast(`已用招募本体让「${names}」${suffix}重新回到庭院！`);
        }
        return respawned;
    }

    public checkMainCityAlerts() {
        if (this.page !== 'home' || this.dialog) return;
        // 先检查是否可用已有招募本体自动补回庭院，避免玩家手上有本体却庭院空荡荡
        this.autoRespawnFromSpareCopies();
        if (this.pendingAlerts.length) {
            const alert = this.pendingAlerts.shift()!;
            const pet = this.data.pets.find(p => p.id === alert.petId);
            if (!pet) return;
            if (alert.kind === 'lost' && !pet.lost) return;
            if (alert.kind === 'dead' && !pet.dead) return;
            this.showPetCrisisDialog(alert.kind, pet.id, alert.reason);
            return;
        }
        if (this.pendingVisitors.length) {
            const visitor = this.pendingVisitors.shift()!;
            this.showStrayVisitorDialog(visitor);
            return;
        }
        // 当庭院所有宠物均已离世或走失且尚无在场存活宠物时，弹出温馨提醒引导玩家前往纪念角立碑/找回复活，或招募新伙伴
        if (!this.allDeadPrompted && this.data.pets.length > 0 && this.data.pets.every(p => p.dead || p.lost)) {
            this.allDeadPrompted = true;
            this.showAllPetsDeadDialog();
        }
    }

    private pickStrayBreedId(): number {
        // P0 经济保护：流浪访客仅限 R / SR 品质（SSR / SSSR 传说伙伴保留为招募抽卡专属稀缺目标）
        const owned = new Set(this.data.pets.map(p => p.id));
        const dead = new Set(this.data.pets.filter(p => p.dead).map(p => p.id));
        const eligible = BREEDS.map((b, i) => ({ b, i })).filter(({ b }) => b.rarity === 'R' || b.rarity === 'SR').map(x => x.i);
        const unowned = eligible.filter(i => !owned.has(i));
        if (unowned.length && Math.random() < 0.65) {
            return unowned[Math.floor(Math.random() * unowned.length)];
        }
        const alivePool = eligible.filter(i => !dead.has(i));
        const pool = alivePool.length ? alivePool : eligible;
        return pool[Math.floor(Math.random() * pool.length)];
    }

    private rollStrayOutcome(): StrayAdoptOutcome {
        const r = Math.random();
        return r < 0.42 ? 'healthy_hungry' : r < 0.68 ? 'sick_contagion' : r < 0.88 ? 'dirty_contagion' : 'multi_drain';
    }

    public triggerStrayVisitor(source: 'yard' | 'adventure' = 'yard', breedId?: number, bringerName?: string) {
        const id = (typeof breedId === 'number' && BREEDS[breedId]) ? breedId : this.pickStrayBreedId();
        const visitor: PendingStrayVisitor = { breedId: id, source, bringerName };
        this.pendingVisitors.push(visitor);
        if (this.page === 'home' && !this.dialog) {
            this.checkMainCityAlerts();
        }
        return visitor;
    }

    public getActiveYardDebuffs(now = Date.now()): YardDebuff[] {
        if (!this.data) return [];
        const list = (this.data.yardDebuffs || []).filter(d => d.expiresAt > now);
        if ((this.data.yardDebuffs || []).length !== list.length) {
            this.data.yardDebuffs = list;
            this.dirty = true;
        }
        return list;
    }

    private applyYardDebuff(kind: YardDebuffKind, label: string, durationMs: number, sourceName: string) {
        const now = Date.now();
        const list = this.getActiveYardDebuffs(now).filter(d => d.kind !== kind);
        list.push({ kind, label, expiresAt: now + durationMs, sourceName });
        this.data.yardDebuffs = list;
        this.dirty = true;
    }

    public watchYardCureAllAd() {
        if (this.rewardedVideoPending) { this.toast('广告播放中，请勿重复请求'); return; }
        this.requestRewardedAd(() => {
            const c = this.dailyCandidate();
            c.yardDebuffs = [];
            c.pets = c.pets.map(p => p.dead || p.lost ? p : { ...p, health: 100, clean: Math.max(p.clean, 90), injured: false });
            if (!this.commitShop(c)) return;
            this.actors.forEach(a => {
                const updated = this.data.pets.find(p => p.id === a.pet.id);
                if (updated) { a.pet = updated; a.timer = -1.4; void this.refreshPetAppearance(updated.id); }
            });
            this.closeDialog();
            this.refreshYardDebuffBanner();
            this.renderHeader();
            SoundManager.playSfx('happy');
            this.toast('全庭院已彻底消毒治愈，毛孩子们全部恢复满健康啦！');
        }, '广告未完整观看，传染状态尚未解除');
    }

    public refreshYardDebuffBanner() {
        const active = this.getActiveYardDebuffs();
        if (this.page !== 'home' || !active.length || !isValid(this.ui, true)) {
            if (this.debuffBanner && isValid(this.debuffBanner, true)) {
                this.debuffBanner.active = false;
            }
            this.refreshGoalBanner();
            return;
        }
        if (this.goalBanner && isValid(this.goalBanner, true)) this.goalBanner.active = false;
        if (!this.debuffBanner || !isValid(this.debuffBanner, true)) {
            this.debuffBanner = this.uiNode(this.ui, '庭院异常状态横幅', 0, 0, 720, 58);
            const g = this.debuffBanner.addComponent(Graphics);
            g.fillColor = new Color(186, 46, 38, 232);
            g.roundRect(-360, -29, 720, 58, 29);
            g.fill();
            g.lineWidth = 3;
            g.strokeColor = new Color(255, 232, 184, 240);
            g.roundRect(-360, -29, 720, 58, 29);
            g.stroke();
            const lbl = this.text(this.debuffBanner, '', 0, 0, 690, 38, 21, '#FFF9EC');
            lbl.isBold = true;
            lbl.node.name = '异常横幅文字';
            this.intercept(this.debuffBanner);
            this.pressVisualFeedback(this.debuffBanner);
            this.debuffBanner.on(Node.EventType.TOUCH_END, () => {
                if (this.dialog) return;
                this.showDialog(
                    '庭院紧急消毒治愈',
                    '当前庭院正处于传染异常状态，所有猫狗状态加速下降！\n看广告可立刻全院消毒并让全部存活猫狗恢复满健康与洁净！',
                    [
                        { title: '看广告一键治愈', run: () => this.watchYardCureAllAd() },
                        { title: '稍后处理', run: () => this.closeDialog() },
                    ],
                );
            }, this);
        }
        this.debuffBanner.active = true;
        const primary = active[0];
        const remSec = Math.max(1, Math.ceil((primary.expiresAt - Date.now()) / 1000));
        const mm = String(Math.floor(remSec / 60)).padStart(2, '0');
        const ss = String(remSec % 60).padStart(2, '0');
        const lbl = this.debuffBanner.getChildByName('异常横幅文字')?.getComponent(Label);
        if (lbl) lbl.string = `⚠ ${primary.label}（${mm}:${ss}）· 点此看广告一键治愈`;
        const bounds = this.chromeBounds();
        const topScale = this.top ? this.top.scale.y : 1;
        const bannerScale = Math.min(1, (bounds.right - bounds.left - 36) / 720);
        this.debuffBanner.setScale(bannerScale, bannerScale, 1);
        const topY = this.top ? this.top.position.y - 114 * topScale - 36 * bannerScale : bounds.top - 160;
        this.debuffBanner.setPosition((bounds.left + bounds.right) / 2, topY, 0);
    }

    /** P1 主城当前阶段小目标条（仅在无异常红条时显示，指引前 5 分钟爽点目标） */
    public refreshGoalBanner() {
        if (!this.data || !this.ui || (typeof isValid === 'function' && !isValid(this.ui, true))) return;
        const hasDebuff = this.getActiveYardDebuffs().length > 0;
        if (this.page !== 'home' || hasDebuff) {
            if (this.goalBanner && isValid(this.goalBanner, true)) this.goalBanner.active = false;
            return;
        }
        const ownedCount = this.data.pets.length;
        const targetCount = ownedCount < 3 ? 3 : ownedCount < 5 ? 5 : ownedCount < 8 ? 8 : ownedCount < 12 ? 12 : 18;
        const goalText = ownedCount < 18
            ? `🎯 小目标：收集 ${targetCount} 只萌宠（${ownedCount}/${targetCount}）· 点此去招募/抓彩蛋`
            : `✨ 满图鉴庭院！抓草坪闪光蝴蝶/土堆领暴击金币钻石`;
        if (!this.goalBanner || !isValid(this.goalBanner, true)) {
            this.goalBanner = this.uiNode(this.ui, '庭院小目标横幅', 0, 0, 620, 48);
            const g = this.goalBanner.addComponent(Graphics);
            g.fillColor = new Color(76, 48, 26, 192);
            g.roundRect(-310, -24, 620, 48, 24); g.fill();
            g.lineWidth = 2.5; g.strokeColor = new Color(255, 224, 152, 225);
            g.roundRect(-310, -24, 620, 48, 24); g.stroke();
            const lbl = this.text(this.goalBanner, '', 0, 0, 590, 34, 20, '#FFF8E4');
            lbl.isBold = true;
            lbl.node.name = '小目标横幅文字';
            this.intercept(this.goalBanner);
            this.pressVisualFeedback(this.goalBanner);
            this.goalBanner.on(Node.EventType.TOUCH_END, () => {
                if (this.dialog) return;
                if (this.data.pets.length < 18) this.open('recruit');
                else this.open('adventure');
            }, this);
        }
        this.goalBanner.active = true;
        const lbl = this.goalBanner.getChildByName('小目标横幅文字')?.getComponent(Label);
        if (lbl) lbl.string = goalText;
        const bounds = this.chromeBounds();
        const topScale = this.top ? this.top.scale.y : 1;
        const bannerScale = Math.min(1, (bounds.right - bounds.left - 44) / 620);
        this.goalBanner.setScale(bannerScale, bannerScale, 1);
        const topY = this.top ? this.top.position.y - 114 * topScale - 34 * bannerScale : bounds.top - 160;
        this.goalBanner.setPosition((bounds.left + bounds.right) / 2, topY, 0);
    }

    public showStrayVisitorDialog(visitor: PendingStrayVisitor) {
        if (this.dialog) this.closeDialog();
        const breed = BREEDS[visitor.breedId] || BREEDS[0];
        const kindLabel = breed.kind === 'dog' ? '流浪狗' : '流浪猫';
        const rarityInfo = RARITY_INFO[breed.rarity];
        const overlay = this.uiNode(this.ui, '通用弹窗遮罩', 0, 0, this.width, this.height);
        this.dialog = overlay;
        overlay.addComponent(Graphics); this.intercept(overlay);
        const ratio = 900 / 1116;
        const panel = this.uiNode(overlay, '通用弹窗面板', 0, 0, 900, 904 * ratio);
        this.intercept(panel);
        const art = this.uiNode(panel, '弹窗底板', 0, 0, 900, 904 * ratio);
        const sprite = art.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/dialog/panel/spriteFrame', SpriteFrame, (error, frame) => {
            if (!error && frame && isValid(sprite, true)) sprite.spriteFrame = frame;
        });
        const content = this.uiNode(panel, '弹窗安全内容', 0, (452 - 572.5) * ratio + 35, 896 * ratio, 395 * ratio);
        const title = visitor.source === 'adventure' ? '冒险带回流浪伙伴' : '庭院流浪访客';
        const heading = this.headerText(panel, title, 0, (452 - 226) * ratio, 480 * ratio, 62 * ratio, 36);
        heading.node.name = '弹窗独立标题';

        // 左侧流浪猫狗头像 + 稀有度标签
        const avatarBg = this.uiNode(content, '访客头像底', -248, 34, 152, 152);
        const ag = avatarBg.addComponent(Graphics);
        ag.fillColor = new Color(255, 245, 224, 255);
        ag.circle(0, 0, 74); ag.fill();
        ag.lineWidth = 4; ag.strokeColor = new Color(188, 134, 82, 255);
        ag.circle(0, 0, 74); ag.stroke();
        this.petAvatar(avatarBg, visitor.breedId, 0, 0, 132, false);
        const badge = this.uiNode(content, '访客稀有度', -248, -54, 152, 34);
        const bg = badge.addComponent(Graphics);
        bg.fillColor = new Color().fromHEX(rarityInfo.badgeBg);
        bg.roundRect(-76, -17, 152, 34, 17); bg.fill();
        const bl = this.text(badge, `${rarityInfo.label} · ${breed.kind === 'dog' ? '小狗' : '小猫'}`, 0, 0, 144, 28, 18, rarityInfo.badgeText);
        bl.isBold = true;

        // 右侧访客故事与风险说明
        const intro = visitor.source === 'adventure'
            ? `「${visitor.bringerName || '伙伴'}」冒险回来时，把这只${kindLabel}「${breed.name}」领回了院门口！`
            : `一只毛发凌乱的${kindLabel}「${breed.name}」悄悄来到庭院门外，可怜巴巴地望着你……`;
        const introLbl = this.text(content, intro, 88, 88, 480, 88, 28, '#4E2F1A');
        introLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        introLbl.isBold = true;
        introLbl.lineHeight = 30;
        introLbl.enableOutline = true; introLbl.outlineColor = this.color('#FFF8E2'); introLbl.outlineWidth = 2;

        const checked = visitor.checkedOutcome;
        const checkSummary = (checked?: StrayAdoptOutcome) => checked === 'healthy_hungry'
            ? '✅ 体检结果：健康无病，只是饿了脏了（领养送 +30 金币）！'
            : checked === 'sick_contagion'
                ? '⚠ 体检警告：携带病菌！领养将触发全院健康加速下降！'
                : checked === 'dirty_contagion'
                    ? '⚠ 体检警告：满身跳蚤脏污！领养将导致全院清洁狂掉！'
                    : checked === 'multi_drain'
                        ? '🚨 体检高危：重度衰弱传染！领养将引发全状态狂掉！'
                        : '领养后揭晓健康状况\n病菌或跳蚤可能影响全院！';
        const hintLbl = this.text(
            content,
            checkSummary(checked),
            88, checked ? -4 : 12, 480, checked ? 88 : 60, 26, checked === 'healthy_hungry' ? '#195C29' : '#80311D',
        );
        hintLbl.node.name = '访客风险说明';
        hintLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        hintLbl.isBold = true; hintLbl.lineHeight = 28;
        hintLbl.enableOutline = true; hintLbl.outlineColor = this.color('#FFF8E2'); hintLbl.outlineWidth = 2;

        // P0 高转化广告位：领养前「看广告免费体检」（提前透视好坏结果）
        if (!checked) {
            const checkBtn = this.uiNode(content, '弹窗按钮-看广告体检', 88, -42, 286, 40);
            const cg = checkBtn.addComponent(Graphics);
            cg.fillColor = new Color(72, 152, 224, 240);
            cg.roundRect(-143, -21, 286, 42, 21); cg.fill();
            const cl = this.text(checkBtn, '🔍 看广告免费体检', 0, 0, 268, 32, 20, '#FFFFFF');
            cl.isBold = true;
            this.intercept(checkBtn); this.pressVisualFeedback(checkBtn);
            checkBtn.on(Node.EventType.TOUCH_END, () => {
                if (this.rewardedVideoPending) return;
                const rolled = this.rollStrayOutcome();
                this.requestRewardedAd(() => {
                    visitor.checkedOutcome = rolled;
                    if (!isValid(hintLbl.node, true) || this.dialog !== overlay) return;
                    hintLbl.string = checkSummary(rolled);
                    hintLbl.color = this.color(rolled === 'healthy_hungry' ? '#195C29' : '#80311D');
                    hintLbl.node.setPosition(88, -4, 0);
                    hintLbl.node.getComponent(UITransform)!.setContentSize(480, 88);
                    checkBtn.active = false;
                }, '广告未完整观看，未完成体检');
            }, this);
        }

        // 底部双按钮：领养它 / 忍痛放弃
        const adoptBtn = this.shopArt(content, 'buy', -230 * ratio, -160 * ratio, 380 * ratio, 380 * ratio * 120 / 321);
        adoptBtn.name = '弹窗按钮-领养它';
        this.headerText(adoptBtn, '领养它', 0, 0, 300 * ratio, 50 * ratio, 28);
        this.shopButton(adoptBtn, () => this.adoptStrayVisitor(visitor));

        const declineBtn = this.shopArt(content, 'buy', 230 * ratio, -160 * ratio, 380 * ratio, 380 * ratio * 120 / 321);
        declineBtn.name = '弹窗按钮-忍痛放弃';
        this.headerText(declineBtn, '忍痛放弃', 0, 0, 300 * ratio, 50 * ratio, 28);
        this.shopButton(declineBtn, () => this.declineStrayVisitor(visitor));

        const close = this.shopArt(panel, 'close', 480 * ratio, (452 - 270) * ratio, 71 * ratio, 72 * ratio);
        this.shopButton(close, () => this.declineStrayVisitor(visitor));
        this.layoutDialog();
    }

    public adoptStrayVisitor(visitor: PendingStrayVisitor, forcedOutcome?: StrayAdoptOutcome): StrayAdoptOutcome {
        const breed = BREEDS[visitor.breedId] || BREEDS[0];
        const kindLabel = breed.kind === 'dog' ? '流浪狗' : '流浪猫';
        const outcome: StrayAdoptOutcome = forcedOutcome || visitor.checkedOutcome || this.rollStrayOutcome();

        const existing = this.data.pets.find(p => p.id === visitor.breedId);
        let grantNote = '';
        if (!existing) {
            const np = this.makePet(visitor.breedId, 25, 25, 70, 65, 90);
            if (outcome === 'healthy_hungry') {
                np.hunger = 25; np.clean = 25; np.health = 90; np.joy = 75;
            } else if (outcome === 'sick_contagion') {
                np.hunger = 40; np.clean = 45; np.health = 35; np.joy = 40; np.injured = true;
            } else if (outcome === 'dirty_contagion') {
                np.hunger = 35; np.clean = 10; np.health = 75; np.joy = 45;
            } else {
                np.hunger = 15; np.clean = 15; np.health = 22; np.joy = 20; np.injured = true;
            }
            this.data.pets.push(np);
            this.data.recruit.copies[visitor.breedId] = Math.max(1, (this.data.recruit.copies[visitor.breedId] || 0) + 1);
            this.spawnPet(np);
            grantNote = `「${breed.name}」正式加入了你的庭院！`;
        } else {
            this.data.recruit.copies[visitor.breedId] = (this.data.recruit.copies[visitor.breedId] || 1) + 1;
            if (!existing.dead && !existing.lost) {
                if (outcome === 'healthy_hungry') {
                    existing.hunger = Math.min(existing.hunger, 40);
                    existing.clean = Math.min(existing.clean, 40);
                } else if (outcome === 'sick_contagion') {
                    existing.health = Math.max(25, existing.health - 22);
                    existing.injured = true;
                } else if (outcome === 'dirty_contagion') {
                    existing.clean = Math.min(existing.clean, 15);
                } else {
                    existing.health = Math.max(18, existing.health - 28);
                    existing.clean = Math.min(existing.clean, 15);
                    existing.hunger = Math.min(existing.hunger, 20);
                    existing.injured = true;
                }
                void this.refreshPetAppearance(existing.id);
            }
            grantNote = `已收养同品种「${breed.name}」，获得 1 枚升星本体！`;
        }

        let resultTitle = '';
        let resultBody = '';
        if (outcome === 'healthy_hungry') {
            this.data.coins = Math.min(100000000, this.data.coins + 30);
            SoundManager.playSfx('happy');
            resultTitle = '领养成功 · 暖心好结果';
            resultBody = `${grantNote}\n检查后它很健康，只是饿坏了也没洗干净！\n快给它喂食洗澡吧（获赠爱心补贴 +30 金币）。`;
        } else if (outcome === 'sick_contagion') {
            this.applyYardDebuff('health_drain', '病菌传染·健康加速下降', 180000, breed.name);
            SoundManager.playSfx('sick');
            resultTitle = '领养警报 · 携带病菌';
            resultBody = `${grantNote}\n糟糕！这只${kindLabel}生病了，引发【病菌传染】3分钟：\n全庭院猫狗健康度加速下降，若不及时照料将触发离世！`;
        } else if (outcome === 'dirty_contagion') {
            this.applyYardDebuff('clean_drain', '跳蚤脏污·清洁加速下降', 180000, breed.name);
            SoundManager.playSfx('sick');
            resultTitle = '领养警报 · 脏污传染';
            resultBody = `${grantNote}\n哎呀！这只${kindLabel}身上沾满泥垢跳蚤，引发【跳蚤脏污】3分钟：\n全庭院猫狗清洁度加速下降、更易拉便便，过脏会危及健康！`;
        } else {
            this.applyYardDebuff('multi_drain', '重度衰弱·全状态加速下降', 150000, breed.name);
            SoundManager.playSfx('sick');
            resultTitle = '领养警报 · 严重衰弱';
            resultBody = `${grantNote}\n大事不好！这只${kindLabel}又病又脏，引发【重度衰弱】2分30秒：\n全庭院饱腹、清洁、心情与健康全线加速下降，请立刻急救照料！`;
        }

        recordDaily(this.data.daily, 'strayAdopt');
        if (!this.data.achievements) this.data.achievements = newAchievements();
        recordAchievement(this.data.achievements, 'strayAdopt');
        this.allDeadPrompted = false;
        this.dirty = true;
        this.persist();
        this.syncActorVisibility();
        this.renderHeader();
        this.refreshMemorialEntry();
        this.refreshYardDebuffBanner();
        this.applyYardCamera();
        this.refreshTaskRedDots();
        this.closeDialog();
        this.showDialog(resultTitle, resultBody, [
            { title: '知道了', run: () => { this.closeDialog(); this.checkMainCityAlerts(); } },
        ]);
        return outcome;
    }

    public declineStrayVisitor(visitor: PendingStrayVisitor) {
        const breed = BREEDS[visitor.breedId] || BREEDS[0];
        this.closeDialog();
        this.toast(`你忍痛放弃了流浪「${breed.name}」，它一步三回头地离开了小院…`);
        this.checkMainCityAlerts();
    }

    public showAllPetsDeadDialog() {
        if (this.dialog) this.closeDialog();
        this.showDialog(
            '庭院空荡荡的',
            '庭院里的毛孩子都已离开或走失……\n可以前往纪念角立碑纪念/找回复活，或去招募领养新宠物！',
            [
                { title: '去立碑/找回', run: () => { this.closeDialog(); this.open('memorial'); } },
                { title: '去招募领养', run: () => { this.closeDialog(); this.open('recruit'); } },
            ],
        );
    }

    public showPetCrisisDialog(kind: 'lost' | 'dead', petId: number, reason: string) {
        if (this.dialog) this.closeDialog();
        const name = this.petDisplayName(petId);
        if (kind === 'lost') {
            this.showDialog('走失警报！', `「${name}」在冒险中贪玩走丢了！\n可看广告或花钻石立刻找回，关闭后也可在纪念角处理。`, [
                { title: '看广告找回', run: () => this.recoverLostPet(petId, 'ad') },
                { title: '钻石找回', cost: { currency: 'gems', amount: LOST_PET_RECOVER_GEMS }, run: () => this.recoverLostPet(petId, 'gems') },
            ]);
        } else {
            this.showDialog('离别提醒', `「${name}」因【${reason}】离开了庭院……\n可看广告复活或立碑纪念，关闭后也可在纪念角处理。`, [
                { title: '看广告复活', run: () => this.revivePetByAd(petId) },
                { title: '购买墓碑纪念', run: () => { this.closeDialog(); this.open('memorial'); this.showErectTombstoneDialog(petId); } },
            ]);
        }
    }

    private recoverLostPet(petId: number, mode: 'ad' | 'gems') {
        const pet = this.data.pets.find(p => p.id === petId);
        if (!pet || !pet.lost) { this.closeDialog(); return; }
        const finish = () => {
            const c = this.dailyCandidate();
            c.pets = c.pets.map(p => ({ ...p }));
            c.adventureLogs = (c.adventureLogs || []).map(log => ({ ...log }));
            const target = c.pets.find(p => p.id === petId);
            if (!target || !target.lost || target.dead) return;
            if (mode === 'gems') {
                if (c.gems < LOST_PET_RECOVER_GEMS) { this.closeDialog(); this.showGemDialog(); return; }
                c.gems -= LOST_PET_RECOVER_GEMS;
            }
            target.lost = false; target.adventuring = false; target.adventureReturnAt = undefined; target.joy = Math.min(100, target.joy + 20);
            (c.adventureLogs || []).forEach(l => { if (l.petId === petId && l.type === 'lost') l.resolved = true; });
            if (!this.commitShop(c)) return;
            if (!this.actors.some(a => a.pet.id === petId)) this.spawnPet(target);
            this.allDeadPrompted = false;
            this.syncActorVisibility();
            this.closeDialog();
            this.renderHeader();
            if (this.page === 'diary' || this.page === 'memorial') {
                const pg = this.page;
                if (this.sheet) { this.sheet.destroy(); this.sheet = null; }
                this.open(pg);
            }
            this.toast('太好了！「' + this.petDisplayName(petId) + '」已经平安回到庭院啦！');
            if (mode === 'gems') this.showRewardToast([{ kind: 'gems', amount: -LOST_PET_RECOVER_GEMS }], '消耗');
        };
        if (mode === 'gems') {
            if (this.data.gems < LOST_PET_RECOVER_GEMS) { this.closeDialog(); this.showGemDialog(); return; }
            finish(); return;
        }
        this.requestRewardedAd(finish, '暂未找回');
    }

    public revivePetByAd(petId: number) {
        const pet = this.data.pets.find(p => p.id === petId);
        if (!pet || !pet.dead) { this.closeDialog(); return; }
        const finish = () => {
            const c = this.dailyCandidate();
            c.pets = c.pets.map(p => ({ ...p }));
            c.adventureLogs = (c.adventureLogs || []).map(log => ({ ...log }));
            const target = c.pets.find(p => p.id === petId);
            if (!target || !target.dead) return;
            target.dead = false; target.lost = false; target.adventuring = false; target.adventureReturnAt = undefined;
            target.health = 100; target.hunger = 80; target.clean = 80; target.energy = 90; target.joy = 85;
            (c.adventureLogs || []).forEach(l => { if (l.petId === petId && (l.type === 'death_trafficker' || l.type === 'death_sick')) l.resolved = true; });
            if (!this.commitShop(c)) return;
            if (!this.actors.some(a => a.pet.id === petId)) this.spawnPet(target);
            this.allDeadPrompted = false;
            this.syncActorVisibility();
            this.closeDialog();
            this.renderHeader();
            this.refreshMemorialEntry();
        this.refreshYardDebuffBanner();
        this.applyYardCamera();
        this.refreshTaskRedDots();
            if (this.page === 'diary' || this.page === 'memorial') {
                const pg = this.page;
                if (this.sheet) { this.sheet.destroy(); this.sheet = null; }
                this.open(pg);
            }
            this.toast('奇迹发生！「' + this.petDisplayName(petId) + '」满血复活回到庭院啦！');
        };
        this.requestRewardedAd(finish, '未能复活');
    }

    private refreshMemorialEntry() {
        const node = this.ui?.getChildByName('后院纪念角入口');
        if (!node) return;
        // 纪念角常驻主城右侧入口，无离世或立碑记录时在界面中央展示温馨提示语
        node.active = this.page === 'home';
    }

    private renderAdventureDiary() {
        const panel = this.sheet!;
        this.dailySprite(panel, 'panel-clean', 0, 0, 921, 1390, true, '冒险日记底板');
        this.dailyText(panel, '冒险日记', 0, 422, 360, 48, 38);
        const close = this.uiNode(panel, '关闭日记', 380, 416, 84, 84);
        this.dailySprite(close, 'close', 0, 0, 78, 78);
        this.shopButton(close, () => this.open('home'));

        const logs = this.data.adventureLogs || [];
        const sub = this.dailyText(panel, `共记录 ${logs.length} 条冒险见闻（点击实物卡片可查看背包）`, 0, 316, 740, 34, 21);
        sub.node.name = '日记副标题';

        const vp = this.uiNode(panel, '日记滚动视口', 0, -142, 770, 840);
        vp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const content = this.uiNode(vp, '日记滚动内容', 0, 420, 770, Math.max(840, logs.length * 204 + 40));
        content.getComponent(UITransform)!.setAnchorPoint(0.5, 1);
        const scroll = vp.addComponent(ScrollView);
        scroll.content = content; scroll.horizontal = false; scroll.vertical = true;
        scroll.cancelInnerEvents = true; scroll.elastic = true;

        if (!logs.length) {
            this.text(content, '还没有冒险记录，去林间挂机冒险看看吧！', 0, -240, 680, 44, 26, C.muted);
            return;
        }

        let curY = -12;
        logs.forEach((log) => {
            const pet = this.data.pets.find(p => p.id === log.petId);
            const hasItem = !!log.itemId && !!findItem(log.itemId);
            const needsAction = (log.type === 'lost' && pet?.lost) || ((log.type === 'death_trafficker' || log.type === 'death_sick') && pet?.dead);
            const cardH = hasItem ? 226 : needsAction ? 204 : 148;
            const card = this.uiNode(content, '日记条目-' + log.id, 0, curY - cardH / 2, 744, cardH);
            curY -= (cardH + 14);

            const bg = card.addComponent(Graphics);
            bg.fillColor = this.color(needsAction ? '#FFF3EE' : '#FFFBF0');
            bg.strokeColor = this.color(needsAction ? '#D96B52' : '#D9BE98');
            bg.lineWidth = needsAction ? 3.5 : 2.5;
            bg.roundRect(-372, -cardH / 2, 744, cardH, 20); bg.fill(); bg.stroke();

            const topY = cardH / 2 - 30;
            const d = new Date(log.time);
            const pad = (n: number) => ('0' + n).slice(-2);
            const timeStr = `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
            const meta = eventBadgeMeta(log.type);
            this.pillBadge(card, meta.label, -304, topY, 112, 30, meta.color, C.white, 18);
            const titleLbl = this.text(card, `${log.petName} · ${log.title}`, -36, topY, 390, 34, 24, '#58351D');
            titleLbl.isBold = true; titleLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            const timeLbl = this.text(card, timeStr, 290, topY, 136, 28, 19, '#8C7055');
            timeLbl.horizontalAlign = Label.HorizontalAlign.RIGHT;

            const bodyLbl = this.text(card, log.text, 0, topY - 52, 700, 58, 23, '#5C3A20');
            bodyLbl.horizontalAlign = Label.HorizontalAlign.LEFT; bodyLbl.enableWrapText = true; bodyLbl.lineHeight = 29;

            if (hasItem) {
                const item = findItem(log.itemId!)!;
                const itemCard = this.uiNode(card, '日志实物卡-' + item.id, 0, -cardH / 2 + 48, 696, 78);
                const ig = itemCard.addComponent(Graphics);
                ig.fillColor = this.color('#FFF4D6'); ig.strokeColor = this.color('#D8A85A'); ig.lineWidth = 2.5;
                ig.roundRect(-348, -39, 696, 78, 16); ig.fill(); ig.stroke();
                const slotBox = this.uiNode(itemCard, '日记道具槽', -304, 0, 62, 62);
                this.itemSlotBg(slotBox, this.itemQualityTheme(item), 62, 62, '日记道具底图');
                this.itemIcon(slotBox, item.id, 0, 0, 48);
                const il = this.text(itemCard, `${item.name} ×${log.itemCount || 1}`, -106, 14, 316, 32, 25, '#4F2D15');
                il.isBold = true; il.horizontalAlign = Label.HorizontalAlign.LEFT;
                const ef = this.text(itemCard, effectText(item), -106, -18, 316, 28, 21, '#6B4A2D');
                ef.horizontalAlign = Label.HorizontalAlign.LEFT;
                this.pillBadge(itemCard, itemCategoryTag(item), 152, 0, 92, 32, '#5C9B68', C.white, 19);
                const goBag = this.text(itemCard, '查看背包 ›', 280, 0, 120, 32, 22, '#B86420'); goBag.isBold = true;
                this.intercept(itemCard); this.pressVisualFeedback(itemCard);
                itemCard.on(Node.EventType.TOUCH_END, () => { this.bagFilter = item.category; this.open('bag'); }, this);
            } else if (needsAction) {
                const btnY = -cardH / 2 + 38;
                if (log.type === 'lost') {
                    this.bagButton(card, '看广告找回', -150, btnY, 240, 50, () => this.recoverLostPet(log.petId, 'ad'));
                    const gemBtn = this.bagButton(card, '钻石找回', 150, btnY, 240, 50, () => this.recoverLostPet(log.petId, 'gems'));
                    const gemLbl = gemBtn.children.find(ch => ch.getComponent(Label));
                    if (gemLbl) gemLbl.setPosition(-38, 0, 0);
                    this.addPriceTag(gemBtn, 'gems', LOST_PET_RECOVER_GEMS, 56, 0, 28, '#FFFFFF');
                } else {
                    this.bagButton(card, '看广告复活', -150, btnY, 240, 50, () => this.revivePetByAd(log.petId));
                    this.bagButton(card, '立碑纪念', 150, btnY, 240, 50, () => { this.open('memorial'); this.showErectTombstoneDialog(log.petId); });
                }
            }
        });
        content.getComponent(UITransform)!.setContentSize(770, Math.max(840, -curY + 24));
    }

    private renderMemorialCorner() {
        const panel = this.sheet!;
        this.dailySprite(panel, 'panel-clean', 0, 0, 921, 1390, true, '后院纪念角底板');
        this.dailyText(panel, '后院纪念角', 0, 422, 360, 48, 38);
        const close = this.uiNode(panel, '关闭纪念角', 380, 416, 84, 84);
        this.dailySprite(close, 'close', 0, 0, 78, 78);
        this.shopButton(close, () => this.open('home'));

        this.dailyText(panel, '点击已立墓碑可重温生平，离世伙伴仍可看广告复活', -70, 316, 560, 34, 20);
        const buyTombBtn = this.bagButton(panel, '去买墓碑 ›', 282, 316, 174, 46, () => { this.shopTab = 'tombstones'; this.open('shop'); });
        buyTombBtn.name = '纪念角买墓碑按钮';

        const memorials = this.data.memorials || [];
        const lostPets = this.data.pets.filter(p => p.lost && !p.dead);
        const deadUnmemorialized = this.data.pets.filter(p => p.dead && !memorials.some(m => m.petId === p.id));

        const vp = this.uiNode(panel, '纪念角视口', 0, -142, 770, 840);
        vp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const content = this.uiNode(vp, '纪念角内容', 0, 420, 770, 840);
        content.getComponent(UITransform)!.setAnchorPoint(0.5, 1);
        const scroll = vp.addComponent(ScrollView);
        scroll.content = content; scroll.horizontal = false; scroll.vertical = true;
        scroll.cancelInnerEvents = true; scroll.elastic = true;

        let curY = -16;
        if (lostPets.length) {
            lostPets.forEach(pet => {
                const row = this.uiNode(content, '走失待找回-' + pet.id, 0, curY - 62, 740, 118);
                curY -= 132;
                const rg = row.addComponent(Graphics);
                rg.fillColor = this.color('#FFF4E8'); rg.strokeColor = this.color('#E08A54'); rg.lineWidth = 3;
                rg.roundRect(-370, -59, 740, 118, 22); rg.fill(); rg.stroke();
                this.petAvatar(row, pet.id, -296, 0, 88);
                const nl = this.text(row, `${this.petDisplayName(pet.id)}（冒险走失）`, -40, 18, 360, 32, 22, '#58351D');
                nl.isBold = true; nl.horizontalAlign = Label.HorizontalAlign.LEFT;
                const sl = this.text(row, `可观看广告免费找回，或消耗 ${LOST_PET_RECOVER_GEMS} 钻石找回`, -40, -18, 360, 26, 18, '#7A5B3E');
                sl.horizontalAlign = Label.HorizontalAlign.LEFT;
                this.bagButton(row, '广告找回', 248, 24, 168, 42, () => this.recoverLostPet(pet.id, 'ad'));
                this.bagButton(row, `${LOST_PET_RECOVER_GEMS}钻找回`, 248, -24, 168, 42, () => this.recoverLostPet(pet.id, 'gems'));
            });
        }
        if (deadUnmemorialized.length) {
            deadUnmemorialized.forEach(pet => {
                const row = this.uiNode(content, '待立碑伙伴-' + pet.id, 0, curY - 66, 740, 128);
                curY -= 142;
                const rg = row.addComponent(Graphics);
                rg.fillColor = this.color('#FFF5EA'); rg.strokeColor = this.color('#D89A6C'); rg.lineWidth = 3;
                rg.roundRect(-370, -64, 740, 128, 22); rg.fill(); rg.stroke();
                this.petAvatar(row, pet.id, -296, 0, 88);
                const nl = this.text(row, `${this.petDisplayName(pet.id)}（${pet.deathReason || '已离世'}）`, -40, 20, 360, 32, 22, '#58351D');
                nl.isBold = true; nl.horizontalAlign = Label.HorizontalAlign.LEFT;
                const sl = this.text(row, '可为其立碑纪念，或观看广告复活', -40, -18, 360, 26, 18, '#7A5B3E');
                sl.horizontalAlign = Label.HorizontalAlign.LEFT;
                const erectBtn = this.bagButton(row, '立碑纪念', 248, 26, 168, 42, () => this.showErectTombstoneDialog(pet.id));
                erectBtn.name = '立碑按钮-' + pet.id;
                this.bagButton(row, '广告复活', 248, -26, 168, 42, () => this.revivePetByAd(pet.id));
            });
        }

        if (!memorials.length && !deadUnmemorialized.length && !lostPets.length) {
            const emptyBox = this.uiNode(content, '纪念角空状态提示', 0, -340, 680, 220);
            const eg = emptyBox.addComponent(Graphics);
            eg.fillColor = this.color('#F8ECD6');
            eg.strokeColor = this.color('#D8B886');
            eg.lineWidth = 3;
            eg.roundRect(-340, -110, 680, 220, 26); eg.fill(); eg.stroke();
            const et = this.text(emptyBox, '暂时还没有离世伙伴与立碑记录', 0, 42, 620, 42, 28, '#5B3418');
            et.isBold = true; et.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
            const ed = this.text(emptyBox, '庭院里的小猫小狗们都很健康平安地陪伴着你~\n若将来有伙伴离世，可在此立碑刻字永远纪念。', 0, -28, 620, 90, 23, '#7D5C3E');
            ed.enableWrapText = true; ed.lineHeight = 34; ed.fontFamily = 'Microsoft YaHei, SimHei, sans-serif';
        } else if (memorials.length) {
            memorials.forEach((rec, idx) => {
                const col = idx % 2, rowIdx = Math.floor(idx / 2);
                const cx = col === 0 ? -186 : 186;
                const cy = curY - 196 - rowIdx * 404;
                const card = this.uiNode(content, '已立墓碑-' + rec.petId, cx, cy, 356, 384);
                const cardBgSp = this.uiNode(card, '墓碑纪念卡底图', 0, 0, 356, 384).addComponent(Sprite);
                cardBgSp.sizeMode = Sprite.SizeMode.CUSTOM;
                resources.load('art/memorial/memorial-card-bg/spriteFrame', SpriteFrame, (e, f) => {
                    if (!e && f && isValid(cardBgSp, true)) cardBgSp.spriteFrame = f;
                });
                const tomb = findTombstone(rec.tombstoneId) || TOMBSTONE_CATALOG[0];
                const tsp = this.uiNode(card, '墓碑图', 0, 62, 166, 166).addComponent(Sprite);
                tsp.sizeMode = Sprite.SizeMode.CUSTOM;
                resources.load('art/memorial/' + tomb.artKey + '/spriteFrame', SpriteFrame, (e, f) => {
                    if (!e && f && isValid(tsp, true)) tsp.spriteFrame = f;
                });
                const recPet = this.data.pets.find(p => p.id === rec.petId);
                if (recPet?.dead) {
                    this.pillBadge(card, '可广告复活', 84, 134, 118, 28, '#D96B27', C.white, 16);
                }
                const nLbl = this.text(card, rec.customName, 0, -44, 300, 34, 25, '#4E3422'); nLbl.isBold = true;
                const eLbl = this.text(card, `「${rec.epitaph}」`, 0, -90, 290, 50, 18, '#6D5239');
                eLbl.enableWrapText = true; eLbl.lineHeight = 23;
                const hint = this.text(card, recPet?.dead ? '点击怀念 / 看广告复活 ›' : '点击重温生平与冒险高光 ›', 0, -138, 280, 26, 17, recPet?.dead ? '#C95A1E' : '#3D7A38'); hint.isBold = true;
                this.intercept(card); this.pressVisualFeedback(card);
                card.on(Node.EventType.TOUCH_END, () => this.showMemorialDetailDialog(rec), this);
            });
            curY -= Math.ceil(memorials.length / 2) * 404 + 24;
        }
        content.getComponent(UITransform)!.setContentSize(770, Math.max(840, -curY + 24));
    }

    public showErectTombstoneDialog(petId: number) {
        if (this.dialog) this.closeDialog();
        const pet = this.data.pets.find(p => p.id === petId);
        if (!pet) return;
        const overlay = this.uiNode(this.ui, '通用弹窗遮罩', 0, 0, this.width, this.height);
        this.dialog = overlay;
        overlay.addComponent(Graphics); this.intercept(overlay);

        const panel = this.uiNode(overlay, '通用弹窗面板', 0, 0, 880, 1120);
        this.intercept(panel);
        const panelBg = this.uiNode(panel, '立碑弹窗底图', 0, 0, 880, 1120).addComponent(Sprite);
        panelBg.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/memorial/memorial-dialog-bg/spriteFrame', SpriteFrame, (e, f) => {
            if (!e && f && isValid(panelBg, true)) panelBg.spriteFrame = f;
        });
        this.headerText(panel, '立碑刻字纪念', 0, 478, 420, 48, 36).node.name = '弹窗独立标题';
        const close = this.shopArt(panel, 'close', 386, 356, 68, 69);
        this.shopButton(close, () => this.closeDialog());

        let selectedTomb: TombstoneId = TOMBSTONE_CATALOG.find(t => ((this.data.tombstoneInventory || {})[t.id] || 0) > 0)?.id || 'tomb_stone';
        const redraws: Array<() => void> = [];
        const svVp = this.uiNode(panel, '立碑选碑视口', 0, 198, 720, 256);
        svVp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const slotW = 216, slotGap = 16;
        const totalW = Math.max(720, TOMBSTONE_CATALOG.length * (slotW + slotGap) + 24);
        const svContent = this.uiNode(svVp, '立碑选碑列表', -360, 0, totalW, 252);
        svContent.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        const sv = svVp.addComponent(ScrollView);
        sv.content = svContent; sv.horizontal = true; sv.vertical = false; sv.cancelInnerEvents = true; sv.elastic = true;

        TOMBSTONE_CATALOG.forEach((tomb, idx) => {
            const x = 16 + slotW / 2 + idx * (slotW + slotGap);
            const slot = this.uiNode(svContent, '选墓碑-' + tomb.id, x, 0, slotW, 242);
            const sg = slot.addComponent(Graphics);
            const iconSlot = this.uiNode(slot, '选碑图标槽', 0, 38, 114, 114);
            this.itemSlotBg(iconSlot, tomb.slotTheme, 114, 114, '选碑槽底图');
            const sp = this.uiNode(iconSlot, '墓碑预览', 0, 2, 92, 92).addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load('art/memorial/' + tomb.artKey + '/spriteFrame', SpriteFrame, (e, f) => { if (!e && f && isValid(sp, true)) sp.spriteFrame = f; });
            if (tomb.limited) this.pillBadge(slot, '限定', 66, 94, 58, 24, '#D94343', C.white, 15);
            const nl = this.text(slot, tomb.name, 0, -44, 200, 28, 19, '#58351D');
            nl.isBold = true; nl.overflow = Label.Overflow.SHRINK; nl.enableWrapText = false;
            const owned = (this.data.tombstoneInventory || {})[tomb.id] || 0;
            if (owned > 0) {
                const pl = this.text(slot, `已拥有 ×${owned}`, 0, -82, 196, 26, 18, '#228B3C'); pl.isBold = true;
            } else if (tomb.unlockMode === 'ad') {
                const pl = this.text(slot, '商店看广告解锁', 0, -82, 196, 26, 17, '#C94A29'); pl.isBold = true;
            } else {
                this.addPriceTag(slot, 'gems', tomb.priceGems, 4, -82, 24, '#C96A22');
            }
            const redraw = () => {
                const active = selectedTomb === tomb.id;
                sg.clear();
                sg.fillColor = this.color(active ? '#FFF1C2' : '#FFFDF7');
                sg.strokeColor = this.color(active ? '#E69924' : '#D9BE98');
                sg.lineWidth = active ? 4.5 : 2.5;
                sg.roundRect(-slotW / 2, -121, slotW, 242, 20); sg.fill(); sg.stroke();
            };
            redraws.push(redraw); redraw();
            this.intercept(slot); this.pressVisualFeedback(slot);
            slot.on(Node.EventType.TOUCH_END, () => { selectedTomb = tomb.id; redraws.forEach(fn => fn()); }, this);
        });

        const makeSingleInput = (labelText: string, y: number, initVal: string, maxLen: number, ph: string): EditBox => {
            const lbl = this.text(panel, labelText, 0, y + 52, 660, 34, 24, '#6E4627');
            lbl.isBold = true; lbl.horizontalAlign = Label.HorizontalAlign.CENTER;
            const box = this.uiNode(panel, '立碑输入-' + labelText, 0, y, 680, 64);
            box.active = false;
            const g = box.addComponent(Graphics);
            g.fillColor = this.color('#FFFDF7'); g.strokeColor = this.color('#B88652'); g.lineWidth = 3;
            g.roundRect(-340, -32, 680, 64, 16); g.fill(); g.stroke();
            const tn = this.uiNode(box, 'TEXT_LABEL', -324, 32, 648, 64);
            tn.getComponent(UITransform)!.setAnchorPoint(0, 1);
            const tl = tn.addComponent(Label);
            tl.fontSize = 24; tl.lineHeight = 32; tl.color = this.color('#4E2F1A');
            tl.horizontalAlign = Label.HorizontalAlign.CENTER; tl.verticalAlign = Label.VerticalAlign.CENTER;
            tl.overflow = Label.Overflow.CLAMP; tl.enableWrapText = false;
            const pn = this.uiNode(box, 'PLACEHOLDER_LABEL', -324, 32, 648, 64);
            pn.getComponent(UITransform)!.setAnchorPoint(0, 1);
            const pl = pn.addComponent(Label);
            pl.fontSize = 22; pl.lineHeight = 32; pl.color = this.color('#A99278');
            pl.horizontalAlign = Label.HorizontalAlign.CENTER; pl.verticalAlign = Label.VerticalAlign.CENTER;
            pl.overflow = Label.Overflow.CLAMP; pl.enableWrapText = false;
            const eb = box.addComponent(EditBox);
            eb.inputMode = EditBox.InputMode.SINGLE_LINE; eb.returnType = EditBox.KeyboardReturnType.DONE;
            eb.textLabel = tl; eb.placeholderLabel = pl; eb.maxLength = maxLen; eb.placeholder = ph; eb.string = initVal;
            box.active = true;
            this.bindEditBoxKeyboardAdaptation(eb);
            return eb;
        };

        const nameEb = makeSingleInput('刻字名字', -16, this.petDisplayName(petId), 10, '输入宠物名字');
        const epitaphEb = makeSingleInput('纪念墓志铭', -154, '永远记得陪我度过的每一个晴天', 28, '写下想对它说的话');

        const confirmBtn = this.shopArt(panel, 'buy', -160, -390, 270, 270 * 120 / 321);
        confirmBtn.name = '弹窗按钮-确认立碑';
        this.headerText(confirmBtn, '确认立碑', 0, 0, 220, 44, 28);
        this.shopButton(confirmBtn, () => {
            const tomb = findTombstone(selectedTomb)!;
            const owned = (this.data.tombstoneInventory || {})[selectedTomb] || 0;
            if (owned <= 0 && tomb.unlockMode === 'ad') {
                this.unlockTombstoneByAd(selectedTomb); return;
            }
            if (owned <= 0 && this.data.gems < tomb.priceGems) {
                this.closeDialog(); this.showGemDialog(); return;
            }
            const customName = (nameEb.string || '').trim() || this.petDisplayName(petId);
            const epitaph = (epitaphEb.string || '').trim() || '永远怀念你，我的好伙伴';
            const c = this.dailyCandidate();
            c.tombstoneInventory = { ...(c.tombstoneInventory || {}) };
            if (owned > 0) c.tombstoneInventory[selectedTomb] = owned - 1;
            else c.gems -= tomb.priceGems;
            const nextRec: MemorialRecord = {
                petId, tombstoneId: selectedTomb, customName, epitaph,
                diedAt: pet.diedAt || Date.now(), deathReason: pet.deathReason || '已离开庭院', erectedAt: Date.now(),
            };
            c.memorials = [...(c.memorials || []).filter(m => m.petId !== petId), nextRec];
            if (!this.commitShop(c)) return;
            this.closeDialog();
            this.renderHeader();
            this.refreshMemorialEntry();
        this.refreshYardDebuffBanner();
        this.applyYardCamera();
        this.refreshTaskRedDots();
            if (this.sheet && isValid(this.sheet, true)) { this.sheet.removeFromParent(); this.sheet.destroy(); this.sheet = null; }
            this.open('memorial');
            this.toast('已为「' + customName + '」立碑纪念');
        });

        const cancelBtn = this.shopArt(panel, 'buy', 160, -390, 270, 270 * 120 / 321);
        cancelBtn.name = '弹窗按钮-取消';
        this.headerText(cancelBtn, '取消', 0, 0, 220, 44, 28);
        this.shopButton(cancelBtn, () => this.closeDialog());
        this.layoutDialog();
    }

    private showMemorialDetailDialog(rec: MemorialRecord) {
        if (this.dialog) this.closeDialog();
        const pet = this.data.pets.find(p => p.id === rec.petId);
        const breed = BREEDS[rec.petId];
        const tomb = findTombstone(rec.tombstoneId) || TOMBSTONE_CATALOG[0];
        const highlights = (this.data.adventureLogs || []).filter(l => l.petId === rec.petId).slice(0, 3);

        const overlay = this.uiNode(this.ui, '通用弹窗遮罩', 0, 0, this.width, this.height);
        this.dialog = overlay;
        overlay.addComponent(Graphics); this.intercept(overlay);
        const panel = this.uiNode(overlay, '通用弹窗面板', 0, 0, 880, 1120);
        this.intercept(panel);
        const panelBg = this.uiNode(panel, '怀念弹窗底图', 0, 0, 880, 1120).addComponent(Sprite);
        panelBg.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/memorial/memorial-dialog-bg/spriteFrame', SpriteFrame, (e, f) => {
            if (!e && f && isValid(panelBg, true)) panelBg.spriteFrame = f;
        });
        this.headerText(panel, `怀念 · ${rec.customName}`, 0, 478, 480, 48, 34).node.name = '弹窗独立标题';
        const close = this.shopArt(panel, 'close', 386, 356, 68, 69);
        this.shopButton(close, () => this.closeDialog());

        // 左侧墓碑（带品质槽底框）+ 右侧生平全身照
        const tombSlot = this.uiNode(panel, '追思墓碑槽', -168, 210, 206, 206);
        this.itemSlotBg(tombSlot, tomb.slotTheme, 206, 206, '追思墓碑底图');
        const tsp = this.uiNode(tombSlot, '追思墓碑图', 0, 4, 168, 168).addComponent(Sprite);
        tsp.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/memorial/' + tomb.artKey + '/spriteFrame', SpriteFrame, (e, f) => { if (!e && f && isValid(tsp, true)) tsp.spriteFrame = f; });
        const photoFrame = this.uiNode(panel, '生平照片框', 164, 210, 206, 206);
        this.itemSlotBg(photoFrame, 'general', 206, 206, '生平照片底框');
        const psp = this.uiNode(photoFrame, '生平全身照', 0, 0, 174, 174).addComponent(Sprite);
        psp.sizeMode = Sprite.SizeMode.CUSTOM;
        void this.loadPetPortrait(breed.skin).then(f => { if (f && isValid(psp, true)) psp.spriteFrame = f; });

        // 墓志铭铭牌
        const epBox = this.uiNode(panel, '墓志铭卡片', 0, 32, 680, 114);
        const ebg = epBox.addComponent(Graphics);
        ebg.fillColor = this.color('#F5EFDE'); ebg.strokeColor = this.color('#C8B48E'); ebg.lineWidth = 2.5;
        ebg.roundRect(-340, -57, 680, 114, 18); ebg.fill(); ebg.stroke();
        const epLbl = this.text(epBox, `“ ${rec.epitaph} ”`, 0, 14, 640, 50, 23, '#4E3422'); epLbl.isBold = true; epLbl.enableWrapText = true;
        this.text(epBox, `${tomb.name} · 离别原因：${rec.deathReason}`, 0, -34, 640, 26, 18, '#8A745E');

        // 冒险高光记录
        this.headerText(panel, '生平冒险高光记录', 0, -64, 360, 36, 24);
        if (!highlights.length) {
            this.text(panel, '它曾静静陪伴你度过庭院里的温暖时光。', 0, -162, 660, 40, 21, C.muted);
        } else {
            highlights.forEach((h, i) => {
                const hl = this.text(panel, `• [${eventBadgeMeta(h.type).label}] ${h.text}`, 0, -118 - i * 68, 660, 58, 19, '#5E4028');
                hl.horizontalAlign = Label.HorizontalAlign.LEFT; hl.enableWrapText = true; hl.lineHeight = 24;
            });
        }

        if (pet?.dead) {
            const rev = this.shopArt(panel, 'buy', -154, -408, 252, 252 * 120 / 321);
            this.headerText(rev, '看广告复活', 0, 0, 210, 40, 26);
            this.shopButton(rev, () => this.revivePetByAd(rec.petId));
        }
        const ok = this.shopArt(panel, 'buy', pet?.dead ? 154 : 0, -408, 252, 252 * 120 / 321);
        this.headerText(ok, '收起怀念', 0, 0, 210, 40, 26);
        this.shopButton(ok, () => this.closeDialog());
        this.layoutDialog();
    }
    private layoutNotice() {
        const panel = this.notice?.node.parent;
        if (!panel) return;
        panel.setPosition(0, -this.height / 2 + 555, 0);
        panel.setSiblingIndex(this.ui.children.length - 1);
    }

    private toast(message: string) {
        if (!this.notice) return;
        const panel = this.notice.node.parent!;
        if (this.page !== 'home' && Date.now() > this.noticeUntil && this.notice) {
            this.notice.string = '';
            this.notice.node.parent?.getComponent(Graphics)?.clear();
        }
        this.layoutNotice();
        const g = panel.getComponent(Graphics) || panel.addComponent(Graphics);
        g.clear(); g.fillColor = new Color(76, 47, 26, 240);
        g.roundRect(-480, -37, 960, 74, 22); g.fill();
        this.notice.color = this.color('#FFF5D9'); this.notice.isBold = true;
        this.notice.fontSize = 30; this.notice.lineHeight = 39;
        this.notice.enableOutline = true; this.notice.outlineColor = this.color('#442A19'); this.notice.outlineWidth = 2;
        this.notice.string = message; this.noticeUntil = Date.now() + 4500;
    }

    private screenToYardGround(location: Vec2): { x: number; z: number } | null {
        const ray = this.worldCamera.screenPointToRay(location.x, location.y);
        if (Math.abs(ray.d.y) <= 0.001) return null;
        const t = -ray.o.y / ray.d.y;
        if (t <= 0) return null;
        return {
            x: Math.max(this.yardMinX + 0.35, Math.min(this.yardMaxX - 0.35, ray.o.x + ray.d.x * t)),
            z: Math.max(this.yardMinZ + 0.35, Math.min(this.yardMaxZ - 0.35, ray.o.z + ray.d.z * t)),
        };
    }

    private yardPoopPositions = new Map<number, { x: number; z: number }>();
    private yardPoopLayoutKey = '';

    private yardUIRects() {
        const nodes = [this.top, this.bottom, this.sheet, this.yardZoomHud, this.debuffBanner, this.goalBanner, this.dayNightBadge,
            ...['庭院布置入口', '每日签到入口', '游戏设置入口', '萌宠训练营入口', '每日任务入口', '冒险日记入口', '后院纪念角入口', 'GM调试入口'].map(name => this.ui.getChildByName(name))];
        return nodes.filter((n): n is Node => !!n && isValid(n, true) && n.activeInHierarchy).map(n => {
            const r = n.getComponent(UITransform)!.getBoundingBoxToWorld();
            const a = this.ui.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(r.x, r.y, 0));
            const b = this.ui.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(r.x + r.width, r.y + r.height, 0));
            return { left: Math.min(a.x, b.x), right: Math.max(a.x, b.x), bottom: Math.min(a.y, b.y), top: Math.max(a.y, b.y) };
        });
    }

    private isTouchOnUI(location: Vec2): boolean {
        const uiWorld = this.uiCamera.screenToWorld(new Vec3(location.x, location.y, 0), new Vec3());
        const point = this.ui.getComponent(UITransform)!.convertToNodeSpaceAR(uiWorld);
        return this.yardUIRects().some(r => point.x >= r.left && point.x <= r.right && point.y >= r.bottom && point.y <= r.top);
    }

    private yardPoopProjection(x: number, z: number) {
        const screen = this.worldCamera.worldToScreen(new Vec3(x, 0.16, z), new Vec3());
        const local = this.ui.getComponent(UITransform)!.convertToNodeSpaceAR(this.uiCamera.screenToWorld(screen, new Vec3()));
        return { x: local.x, y: local.y, depth: screen.z };
    }

    private refreshYardPoopPositions() {
        if (this.page !== 'home' && this.page !== 'pet') return;
        const bounds = this.chromeBounds(), rects = this.yardUIRects();
        const list = this.data.poops || [];
        const furniture = this.data.placedFurniture || [];
        const key = JSON.stringify([this.page, bounds, rects, this.worldCamera.orthoHeight, Math.round(this.yardPanX * 10), Math.round(this.yardPanZ * 10), list, furniture]);
        if (key === this.yardPoopLayoutKey) return;
        this.yardPoopLayoutKey = key;
        // 56 为屏幕拾取半径；另留 12 UI 单位，覆盖图像边缘和按下缩放。
        const origin = this.ui.getComponent(UITransform)!.convertToNodeSpaceAR(this.uiCamera.screenToWorld(new Vec3(0, 0, 0), new Vec3()));
        const edge = this.ui.getComponent(UITransform)!.convertToNodeSpaceAR(this.uiCamera.screenToWorld(new Vec3(56, 56, 0), new Vec3()));
        const margin = Math.max(Math.abs(edge.x - origin.x), Math.abs(edge.y - origin.y)) + 12;
        const occupied: { x: number; y: number }[] = [];
        const safe = (x: number, z: number) => {
            const p = this.yardPoopProjection(x, z);
            if (p.depth < 0 || p.depth > 1 || p.x < bounds.left + margin || p.x > bounds.right - margin || p.y < bounds.bottom + margin || p.y > bounds.top - margin) return false;
            if (rects.some(r => p.x >= r.left - margin && p.x <= r.right + margin && p.y >= r.bottom - margin && p.y <= r.top + margin)) return false;
            if (occupied.some(q => Math.hypot(p.x - q.x, p.y - q.y) < margin * 2)) return false;
            // 家具的地面投影附近保留空位；移动伙伴不触发每帧重排。
            if (furniture.some(f => Math.hypot(x - f.x, z - f.z) < 1.5)) return false;
            return true;
        };
        const next = new Map<number, { x: number; z: number }>();
        // 真实可拖动大庭院下：便便保留在小猫小狗实际拉屎的全庭院任意角落（仅避开家具与重叠便便），玩家可拖动/缩放庭院去清理！
        if (this.worldCamera?.node) {
            const worldOccupied: { x: number; z: number }[] = [];
            const worldSafe = (x: number, z: number) => {
                if (x < this.yardMinX + 0.35 || x > this.yardMaxX - 0.35 || z < this.yardMinZ + 0.35 || z > this.yardMaxZ - 0.35) return false;
                if (furniture.some(f => Math.hypot(x - f.x, z - f.z) < 1.5)) return false;
                if (worldOccupied.some(q => Math.hypot(x - q.x, z - q.z) < 1.15)) return false;
                return true;
            };
            for (const poop of list) {
                let pos = {
                    x: Math.max(this.yardMinX + 0.35, Math.min(this.yardMaxX - 0.35, poop.x)),
                    z: Math.max(this.yardMinZ + 0.35, Math.min(this.yardMaxZ - 0.35, poop.z)),
                };
                if (!worldSafe(pos.x, pos.z)) {
                    let best: { x: number; z: number } | null = null, bestD = Infinity;
                    for (let r = 0.6; r <= 3.6 && !best; r += 0.6) {
                        for (let k = 0; k < 12; k++) {
                            const ang = (k / 12) * Math.PI * 2;
                            const cx = pos.x + Math.cos(ang) * r;
                            const cz = pos.z + Math.sin(ang) * r;
                            if (worldSafe(cx, cz)) {
                                const d = Math.hypot(cx - pos.x, cz - pos.z);
                                if (d < bestD) { bestD = d; best = { x: cx, z: cz }; }
                            }
                        }
                    }
                    if (best) pos = best;
                }
                next.set(poop.id, pos);
                worldOccupied.push(pos);
            }
            this.yardPoopPositions = next;
            return;
        }
        for (const poop of list) {
            let position = this.yardPoopPositions.get(poop.id) || { x: poop.x, z: poop.z };
            if (!safe(position.x, position.z)) {
                let best: { x: number; z: number } | null = null, distance = Infinity;
                for (let x = this.yardMinX + 0.5; x <= this.yardMaxX - 0.5; x += 0.35) {
                    for (let z = this.yardMinZ + 0.5; z <= this.yardMaxZ - 0.5; z += 0.35) {
                        const d = Math.hypot(x - poop.x, z - poop.z);
                        if (d < distance && safe(x, z)) { best = { x, z }; distance = d; }
                    }
                }
                if (best) position = best;
            }
            next.set(poop.id, position);
            occupied.push(this.yardPoopProjection(position.x, position.z));
        }
        this.yardPoopPositions = next;
    }

    private onWorldMouseWheel(event: EventMouse) {
        if (!this.isYardCameraPage() || this.dialog || this.gmPanel) return;
        const scrollY = event.getScrollY();
        if (!scrollY) return;
        this.setYardCamera(this.yardZoom + (scrollY > 0 ? 0.18 : -0.18));
    }

    private onWorldTouchCancel(event: EventTouch) {
        const id = typeof event.getID === 'function' ? event.getID() : 0;
        this.yardTouches.delete(id);
        if (this.yardTouches.size === 0) {
            this.yardDragMoved = false;
            this.yardDragStartPos = null;
            this.yardDragLastPos = null;
            this.yardPinchStartDist = 0;
            this.draggingFurnitureUid = null;
        }
    }

    private resetYardGestureState() {
        this.yardTouches.clear();
        this.yardDragMoved = false;
        this.yardDragStartPos = null;
        this.yardDragLastPos = null;
        this.yardPinchStartDist = 0;
        this.draggingFurnitureUid = null;
    }

    private onWorldTouchStart(event: EventTouch) {
        if (this.dialog || this.gmPanel) return;
        const location = event.getLocation();
        if (this.isTouchOnUI(location)) return;
        const id = typeof event.getID === 'function' ? event.getID() : 0;
        if (this.isYardCameraPage()) {
            const allTouches = typeof event.getAllTouches === 'function' ? event.getAllTouches() : [];
            if (allTouches.length <= 1) {
                this.yardTouches.clear();
                this.yardPinchStartDist = 0;
            }
            this.yardTouches.set(id, location.clone());
            if (this.yardTouches.size === 2) {
                const pts = Array.from(this.yardTouches.values());
                this.yardPinchStartDist = Math.max(10, Vec2.distance(pts[0], pts[1]));
                this.yardPinchStartZoom = this.yardZoom;
                this.yardDragMoved = true;
                this.draggingFurnitureUid = null;
                return;
            }
            this.yardDragStartPos = location.clone();
            this.yardDragLastPos = location.clone();
            this.yardDragMoved = false;
        }
        if (this.page !== 'layout') return;
        // 优先检测是否按中某件已摆放家具（宽松热区 115px），按住即可顺滑直接拖动！
        let hitFurn: PlacedFurniture | null = null, bestD = 115;
        (this.data.placedFurniture || []).forEach(pf => {
            const proj = new Vec3();
            this.worldCamera.worldToScreen(new Vec3(pf.x, 0.40, pf.z), proj);
            const d = Vec2.distance(location, new Vec2(proj.x, proj.y));
            if (proj.z >= 0 && proj.z <= 1 && d < bestD) { bestD = d; hitFurn = pf; }
        });
        if (hitFurn) {
            this.selectedFurnitureUid = (hitFurn as PlacedFurniture).uid;
            this.draggingFurnitureUid = this.selectedFurnitureUid;
            this.syncYardFurniture();
            this.renderLayoutPanel();
            return;
        }
        // 点中草坪空地：若已有选中家具则立刻移至该点并支持继续顺滑拖动
        if (this.selectedFurnitureUid !== null) {
            const pt = this.screenToYardGround(location);
            if (pt) {
                this.draggingFurnitureUid = this.selectedFurnitureUid;
                this.movePlacedFurniture(this.selectedFurnitureUid, pt.x, pt.z, false);
            }
        }
    }

    private onWorldTouchMove(event: EventTouch) {
        if (this.dialog || this.gmPanel) return;
        const location = event.getLocation();
        const id = typeof event.getID === 'function' ? event.getID() : 0;
        if (this.yardTouches.has(id)) {
            this.yardTouches.set(id, location.clone());
        }
        if (this.isYardCameraPage() && this.yardTouches.size >= 2 && this.yardPinchStartDist > 0) {
            const pts = Array.from(this.yardTouches.values());
            const dist = Vec2.distance(pts[0], pts[1]);
            this.yardDragMoved = true;
            this.setYardCamera(this.yardPinchStartZoom * (dist / this.yardPinchStartDist));
            return;
        }
        if (this.page === 'layout' && this.draggingFurnitureUid !== null) {
            if (this.isTouchOnUI(location)) return;
            const pt = this.screenToYardGround(location);
            if (pt) this.movePlacedFurniture(this.draggingFurnitureUid, pt.x, pt.z, false);
            return;
        }
        if (this.isYardCameraPage() && this.yardDragLastPos && this.yardDragStartPos) {
            if (!this.yardDragMoved && Vec2.distance(location, this.yardDragStartPos) > 12) {
                this.yardDragMoved = true;
            }
            if (this.yardDragMoved) {
                const dx = location.x - this.yardDragLastPos.x;
                const dy = location.y - this.yardDragLastPos.y;
                const size = view.getVisibleSize();
                const orthoH = this.worldCamera?.orthoHeight || 13.0;
                const ppu = (size.height || this.height || 1920) / (2 * orthoH);
                const pitchCos = 32 / Math.hypot(32, 13);
                this.setYardCamera(this.yardZoom, this.yardPanX - dx / ppu, this.yardPanZ + dy / (ppu * pitchCos));
            }
            this.yardDragLastPos = location.clone();
        }
    }

    private onWorldTouch(event: EventTouch) {
        const id = typeof event.getID === 'function' ? event.getID() : 0;
        this.yardTouches.delete(id);
        const wasDrag = this.yardDragMoved;
        if (this.yardTouches.size === 0) {
            this.yardDragMoved = false;
            this.yardDragStartPos = null;
            this.yardDragLastPos = null;
            this.yardPinchStartDist = 0;
        }
        const location = event.getLocation();
        if (this.dialog || this.gmPanel || Date.now() < this.blockedUntil) return;
        if (wasDrag && this.draggingFurnitureUid === null) return;
        if (this.page === 'layout') {
            if (this.draggingFurnitureUid !== null) {
                const pt = this.screenToYardGround(location);
                if (pt && !this.isTouchOnUI(location)) {
                    this.movePlacedFurniture(this.draggingFurnitureUid, pt.x, pt.z, true);
                } else {
                    this.persist();
                }
                this.draggingFurnitureUid = null;
            }
            return;
        }
        if (this.isTouchOnUI(location)) return;
        // P1 优先检测是否点中庭院闪光金蝴蝶 / 神秘藏宝土堆彩蛋！
        if (this.page === 'home' && this.yardBonuses.length) {
            let hitBonus: typeof this.yardBonuses[number] | null = null, bestBD = 78;
            this.yardBonuses.forEach(b => {
                if (!isValid(b.node, true) || !b.node.active) return;
                const yOff = b.kind === 'butterfly' ? 0.65 : 0.25;
                const proj = this.worldCamera.worldToScreen(new Vec3(b.node.position.x, yOff, b.node.position.z), new Vec3());
                const d = Vec2.distance(location, new Vec2(proj.x, proj.y));
                if (proj.z >= 0 && proj.z <= 1 && d < bestBD) { bestBD = d; hitBonus = b; }
            });
            if (hitBonus) { this.collectYardBonus((hitBonus as typeof this.yardBonuses[number]).id); return; }
        }
        // 优先检测是否点中庭院 3D 便便，点击即可清理。
        if (this.page === 'home' || this.page === 'pet') {
            this.refreshYardPoopPositions();
            let closestPoop: YardPoop | null = null, poopDist = 56;
            (this.data.poops || []).forEach(pp => {
                const pos = this.yardPoopPositions.get(pp.id) || pp;
                const proj = this.worldCamera.worldToScreen(new Vec3(pos.x, 0.16, pos.z), new Vec3());
                const d = Vec2.distance(location, new Vec2(proj.x, proj.y));
                if (proj.z >= 0 && proj.z <= 1 && d < poopDist) { poopDist = d; closestPoop = pp; }
            });
            if (closestPoop) { this.cleanYardPoop((closestPoop as YardPoop).id); return; }
        }
        let closest: Actor | null = null, distance = 90;
        this.actors.forEach(actor => {
            if (!isValid(actor.node, true) || !actor.node.active || actor.pet.adventuring || actor.pet.dead || actor.pet.lost) return;
            const projected = new Vec3(); this.worldCamera.worldToScreen(new Vec3(actor.node.worldPosition.x, actor.node.worldPosition.y + 0.48, actor.node.worldPosition.z), projected);
            const d = Vec2.distance(location, new Vec2(projected.x, projected.y));
            if (projected.z >= 0 && projected.z <= 1 && d < distance) { distance = d; closest = actor; }
        });
        if (closest) {
            const id = (closest as Actor).pet.id;
            SoundManager.playSfx(BREEDS[id].kind === 'cat' ? 'cat_meow' : 'dog_bark');
            if (this.selected !== id) this.careSelected = '';
            if (this.page !== 'pet' || !this.petSelected || this.selected !== id) { this.selected = id; this.open('pet'); }
        } else if (this.petSelected && (this.page === 'pet' || this.page === 'bag')) this.open('home');
    }
    private spawnYardPoop(petId: number, x: number, z: number) {
        if (!this.data.poops) this.data.poops = [];
        if (this.data.poops.length >= 6) return;
        const id = Math.max(this.poopNextId, ...this.data.poops.map(p => p.id)) + 1;
        const clampedX = Math.max(this.yardMinX + 0.25, Math.min(this.yardMaxX - 0.25, x));
        const clampedZ = Math.max(this.yardMinZ + 0.25, Math.min(this.yardMaxZ - 0.25, z));
        const candidate = { ...this.data, poops: [...this.data.poops, { id, petId, x: clampedX, z: clampedZ, createdAt: Date.now() }] };
        if (!this.commitShop(candidate)) return;
        this.poopNextId = id;
        this.refreshYardPoopPositions();
        if (this.data.poops.length >= 3 && (this.page === 'home' || this.page === 'pet')) {
            this.toast('庭院便便过多，伙伴清洁度正在加速下降，快点击清理吧！');
        }
    }

    private cleanYardPoop(poopId: number) {
        if (!this.data.poops) return;
        const poop = this.data.poops.find(p => p.id === poopId);
        if (!poop) return;
        const c = this.dailyCandidate();
        c.poops = (c.poops || []).filter(p => p.id !== poopId);
        c.coins = Math.min(100000000, c.coins + 20);
        c.xp = Math.min(100000000, c.xp + 4);
        const targetPet = c.pets.find(p => p.id === poop.petId && !p.dead) || c.pets.find(p => !p.dead);
        if (targetPet) {
            targetPet.clean = Math.min(100, targetPet.clean + 8);
        }
        recordDaily(c.daily, 'clean');
        recordAchievement(c.achievements!, 'clean');
        if (!this.commitShop(c)) return;
        if (targetPet) {
            const actor = this.actors.find(a => a.pet.id === targetPet.id);
            if (actor) actor.pet = targetPet;
        }
        const display = this.yardPoopPositions.get(poopId) || poop;
        this.playBroomSweep(new Vec3(display.x, 0.16, display.z));
        const vis = this.poopVisuals.get(poopId);
        if (vis) {
            vis.smokes.forEach(s => s.mat.destroy());
            if (isValid(vis.node, true)) { vis.node.active = false; vis.node.destroy(); }
            this.poopVisuals.delete(poopId);
        }
        this.renderHeader();
        if (this.page === 'pet') this.open('pet');
        SoundManager.playSfx('bath');
        this.toast('清理便便成功，庭院更干净啦'); this.showRewardToast([{ kind: 'coins', amount: 20 }]);
    }

    private getPoopMaterial(): Material {
        let mat = this.materials.get('yard:poop');
        if (!mat) {
            mat = new Material();
            mat.initialize({
                effectName: 'builtin-unlit',
                technique: 1,
                defines: { USE_TEXTURE: true },
                states: {
                    rasterizerState: { cullMode: 0 },
                    // 可清理目标保持可见，避免移动伙伴经过时把它完全遮住。
                    depthStencilState: { depthTest: false, depthWrite: false },
                },
            });
            mat.setProperty('mainColor', this.color(C.white));
            this.materials.set('yard:poop', mat);
            resources.load('art/yard/poop/texture', Texture2D, (err, tex) => {
                if (!err && tex && isValid(this, true)) mat!.setProperty('mainTexture', tex);
            });
        }
        return mat;
    }

    private syncYardPoops(dt: number) {
        if (!isValid(this.world, true) || !this.worldCamera) return;
        this.refreshYardPoopPositions();
        const list = this.data.poops || [];
        const activeIds = new Set(list.map(p => p.id));

        // 清理已消失的 3D 便便节点
        this.poopVisuals.forEach((vis, id) => {
            if (!activeIds.has(id) || !isValid(vis.node, true)) {
                vis.smokes.forEach(s => s.mat.destroy());
                if (isValid(vis.node, true)) { vis.node.active = false; vis.node.destroy(); }
                this.poopVisuals.delete(id);
            }
        });
        if (!list.length) return;

        let quadMesh = this.meshes.get('yard:poop-quad');
        if (!quadMesh) {
            quadMesh = utils.createMesh(primitives.quad());
            this.meshes.set('yard:poop-quad', quadMesh);
        }
        let smokeMesh = this.meshes.get('yard:poop-smoke');
        if (!smokeMesh) {
            smokeMesh = utils.createMesh(primitives.sphere(0.072, { segments: 10 }));
            this.meshes.set('yard:poop-smoke', smokeMesh);
        }
        const poopMat = this.getPoopMaterial();
        const camRot = this.worldCamera.node.worldRotation;

        for (const poop of list) {
            let vis = this.poopVisuals.get(poop.id);
            if (!vis) {
                // 直接挂载在 3D world 场景中，尺寸小巧（约小猫小狗的 1/3）且自带真实 3D 深度前后遮挡。
                const root = new Node('庭院便便-' + poop.id);
                root.layer = Layers.Enum.DEFAULT;
                this.world.addChild(root);
                root.setPosition(poop.x, 0, poop.z);

                const quad = new Node('便便3D片');
                quad.layer = Layers.Enum.DEFAULT;
                root.addChild(quad);
                quad.setPosition(0, 0.16, 0);
                // Cocos 3.8 primitives.quad() 纹理 V 轴与 Texture2D 相反，Y 取负值使便便尖端朝上正立。
                quad.setScale(0.38, -0.38, 0.38);
                const mr = quad.addComponent(MeshRenderer);
                mr.mesh = quadMesh;
                mr.setSharedMaterial(poopMat, 0);
                mr.shadowCastingMode = 0; mr.receiveShadow = 0;

                // 3 缕 3D 飘升臭烟（随小猫小狗一起参与真实深度排序）
                const smokes: PoopVisual['smokes'] = [];
                for (let s = 0; s < 3; s++) {
                    const sn = new Node('便便3D烟-' + s);
                    sn.layer = Layers.Enum.DEFAULT;
                    root.addChild(sn);
                    const smr = sn.addComponent(MeshRenderer);
                    smr.mesh = smokeMesh;
                    const smat = new Material();
                    smat.initialize({
                        effectName: 'builtin-unlit',
                        technique: 1,
                        states: { depthStencilState: { depthTest: true, depthWrite: false } },
                    });
                    smat.setProperty('mainColor', new Color(172, 192, 126, 145));
                    smr.setSharedMaterial(smat, 0);
                    smr.shadowCastingMode = 0; smr.receiveShadow = 0;
                    smokes.push({ node: sn, mat: smat, phase: s / 3 });
                }
                vis = { node: root, quad, poop, smokes };
                this.poopVisuals.set(poop.id, vis);
            }
            const display = this.yardPoopPositions.get(poop.id) || poop;
            vis.node.setPosition(display.x, 0, display.z);
            // 仅在庭院主城/照顾/布置页显示庭院 3D 便便，切到运动会/冒险/图鉴等界面立刻隐藏
            vis.node.active = this.isYardCameraPage();
            if (!vis.node.active) continue;
            // Billboard 始终面向主摄像机
            vis.quad.setWorldRotation(camRot);
            // 更新 3D 飘烟上升、摇曳与淡出
            vis.smokes.forEach((sm, idx) => {
                sm.phase = (sm.phase + dt * 0.85) % 1;
                const t = sm.phase;
                const swayX = Math.sin(t * Math.PI * 2 + idx * 2.1) * (0.06 + t * 0.05);
                const swayZ = Math.cos(t * Math.PI * 2 + idx * 1.7) * 0.03;
                sm.node.setPosition(swayX, 0.24 + t * 0.56, swayZ);
                const sc = 0.55 + t * 1.05;
                sm.node.setScale(sc, sc * 0.85, sc);
                const alpha = Math.round(Math.sin(t * Math.PI) * 195);
                sm.mat.setProperty('mainColor', new Color(196, 214, 146, alpha));
            });
        }
    }

    private playPetGhostRise(worldPos: Vec3) {
        if (!isValid(this.ui, true) || !this.worldCamera || !this.uiCamera) return;
        if (!this.bubbleLayer || !isValid(this.bubbleLayer, true)) {
            this.bubbleLayer = this.uiNode(this.ui, '伙伴相遇气泡层', 0, 0, this.width, this.height);
            this.bubbleLayer.setSiblingIndex(0);
        }
        const screen = this.worldCamera.worldToScreen(new Vec3(worldPos.x, worldPos.y + 0.55, worldPos.z), new Vec3());
        const uiWorld = this.uiCamera.screenToWorld(screen, new Vec3());
        const local = this.bubbleLayer.getComponent(UITransform)!.convertToNodeSpaceAR(uiWorld);
        const ghostNode = this.uiNode(this.bubbleLayer, '宠物鬼魂', local.x, local.y, 128, 128);
        const sp = ghostNode.addComponent(Sprite); sp.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/yard/pet-ghost/spriteFrame', SpriteFrame, (err, frame) => {
            if (!err && frame && isValid(sp, true)) sp.spriteFrame = frame;
        });
        const op = ghostNode.addComponent(UIOpacity);
        op.opacity = 235;
        this.ghosts.push({ node: ghostNode, op, baseX: local.x, baseY: local.y, age: 0, duration: 2.6 });
    }

    private updateGhosts(dt: number) {
        if (!this.ghosts.length) return;
        this.ghosts = this.ghosts.filter(g => {
            if (!isValid(g.node, true)) return false;
            g.age += dt;
            if (g.age >= g.duration) {
                g.node.active = false; g.node.destroy();
                return false;
            }
            const t = g.age / g.duration;
            const sway = Math.sin(t * Math.PI * 3.5) * 24;
            g.node.setPosition(g.baseX + sway, g.baseY + t * 280, 0);
            const sc = 0.65 + Math.sin(Math.min(1, t * 2) * Math.PI * 0.5) * 0.42;
            g.node.setScale(sc, sc, 1);
            g.op.opacity = Math.round((t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8) * 235);
            return true;
        });
    }

    private playBroomSweep(worldPos: Vec3) {
        if (!isValid(this.ui, true) || !this.worldCamera || !this.uiCamera) return;
        if (!this.bubbleLayer || !isValid(this.bubbleLayer, true)) {
            this.bubbleLayer = this.uiNode(this.ui, '伙伴相遇气泡层', 0, 0, this.width, this.height);
            this.bubbleLayer.setSiblingIndex(0);
        }
        const screen = this.worldCamera.worldToScreen(worldPos, new Vec3());
        const uiWorld = this.uiCamera.screenToWorld(screen, new Vec3());
        const local = this.bubbleLayer.getComponent(UITransform)!.convertToNodeSpaceAR(uiWorld);
        const root = this.uiNode(this.bubbleLayer, '扫把清扫特效', local.x, local.y, 160, 160);
        const op = root.addComponent(UIOpacity);
        op.opacity = 255;

        const broom = this.uiNode(root, '扫把图', 22, 34, 118, 118);
        const sp = broom.addComponent(Sprite); sp.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/yard/broom/spriteFrame', SpriteFrame, (err, frame) => {
            if (!err && frame && isValid(sp, true)) sp.spriteFrame = frame;
        });

        // 7 颗闪亮星星与洁净泡泡随清扫飞溅散开
        const sparkles: BroomSweep['sparkles'] = [];
        for (let i = 0; i < 7; i++) {
            const sn = this.uiNode(root, '清扫星光-' + i, (i - 3) * 10, -4, 24, 24);
            const g = sn.addComponent(Graphics);
            const isStar = i % 2 === 0;
            g.fillColor = this.color(isStar ? '#FFE678' : '#E8F9FF');
            if (isStar) {
                g.moveTo(0, 10); g.lineTo(3, 3); g.lineTo(10, 0); g.lineTo(3, -3);
                g.lineTo(0, -10); g.lineTo(-3, -3); g.lineTo(-10, 0); g.lineTo(-3, 3); g.close(); g.fill();
            } else {
                g.circle(0, 0, 6.5); g.fill();
                g.fillColor = this.color('#FFFFFF'); g.circle(-2, 2, 2); g.fill();
            }
            const sop = sn.addComponent(UIOpacity);
            const ang = (Math.PI * 0.15) + (i / 6) * (Math.PI * 0.7);
            const spd = 75 + (i % 3) * 28;
            sparkles.push({ node: sn, vx: Math.cos(ang) * spd * (i % 2 ? 1 : -1), vy: Math.sin(ang) * spd + 25, op: sop });
        }
        this.brooms.push({ node: root, broom, op, sparkles, age: 0, duration: 0.82, mode: 'broom' });
    }

    private playToolFx(mode: 'shovel' | 'net', worldPos: Vec3) {
        if (mode === 'net' && this.brooms.some(b => b.mode === 'net' && isValid(b.node, true))) return;
        if (!isValid(this.ui, true) || !this.worldCamera || !this.uiCamera) return;
        if (!this.bubbleLayer || !isValid(this.bubbleLayer, true)) {
            this.bubbleLayer = this.uiNode(this.ui, '伙伴相遇气泡层', 0, 0, this.width, this.height);
            this.bubbleLayer.setSiblingIndex(0);
        }
        const screen = this.worldCamera.worldToScreen(worldPos, new Vec3());
        const uiWorld = this.uiCamera.screenToWorld(screen, new Vec3());
        const local = this.bubbleLayer.getComponent(UITransform)!.convertToNodeSpaceAR(uiWorld);
        const root = this.uiNode(this.bubbleLayer, mode === 'shovel' ? '铲子挖宝特效' : '捕蝶网特效', local.x, local.y, 180, 180);
        const op = root.addComponent(UIOpacity);
        op.opacity = 255;

        const tool = this.uiNode(root, mode === 'shovel' ? '铲子图' : '捕蝶网图', mode === 'net' ? -26 : 28, mode === 'net' ? 108 : 48, mode === 'net' ? 142 : 126, mode === 'net' ? 142 : 126);
        if (mode === 'net') {
            // 原图握点(17%,88%)、网口中心(60%,26%)；以握点为旋转枢轴。
            tool.getComponent(UITransform)!.setAnchorPoint(0.17, 0.12);
            tool.setScale(1, -1, 1);
            tool.setRotationFromEuler(0, 0, 80);
        } else {
            tool.setRotationFromEuler(0, 0, 18);
        }
        const sp = tool.addComponent(Sprite); sp.sizeMode = Sprite.SizeMode.CUSTOM;
        const artKey = mode === 'shovel' ? 'art/yard/shovel/spriteFrame' : 'art/yard/butterfly-net/spriteFrame';
        resources.load(artKey, SpriteFrame, (err, frame) => {
            if (!err && frame && isValid(sp, true)) sp.spriteFrame = frame;
        });

        // 捕蝶网落地倒扣时的金色捕获光环
        let ring: BroomSweep['ring'];
        if (mode === 'net') {
            const rn = this.uiNode(root, '捕蝶捕获光环', 0, -4, 128, 72);
            rn.setSiblingIndex(0);
            const rg = rn.addComponent(Graphics);
            rg.strokeColor = this.color('#FFE46B');
            rg.lineWidth = 6;
            rg.ellipse(0, 0, 50, 24);
            rg.stroke();
            rg.fillColor = this.color('#FFF6B8', 72);
            rg.ellipse(0, 0, 44, 20);
            rg.fill();
            const rop = rn.addComponent(UIOpacity);
            rop.opacity = 0;
            rn.setScale(0.45, 0.45, 1);
            ring = { node: rn, op: rop };
        }

        // 8 颗飞溅粒子：铲子溅出泥土块+金星，捕蝶网倒扣落地瞬间从网沿四周迸发金星
        const sparkles: BroomSweep['sparkles'] = [];
        for (let i = 0; i < 8; i++) {
            const sn = this.uiNode(root, '工具粒子-' + i, mode === 'net' ? Math.cos((i / 8) * Math.PI * 2) * 26 : (i - 3.5) * 9, mode === 'net' ? Math.sin((i / 8) * Math.PI * 2) * 12 : 0, 26, 26);
            const g = sn.addComponent(Graphics);
            const isStar = mode === 'net' ? (i % 3 !== 0) : (i % 2 === 0);
            if (isStar) {
                g.fillColor = this.color(i % 2 === 0 ? '#FFE25C' : '#FFF7C2');
                g.moveTo(0, 11); g.lineTo(3.2, 3.2); g.lineTo(11, 0); g.lineTo(3.2, -3.2);
                g.lineTo(0, -11); g.lineTo(-3.2, -3.2); g.lineTo(-11, 0); g.lineTo(-3.2, 3.2); g.close(); g.fill();
            } else {
                g.fillColor = this.color(mode === 'shovel' ? '#9B663B' : '#FFF4C8');
                g.circle(0, 0, mode === 'shovel' ? 7 : 6); g.fill();
            }
            const sop = sn.addComponent(UIOpacity);
            if (mode === 'net') {
                sop.opacity = 0;
                const ang = (i / 8) * Math.PI * 2 + 0.2;
                const spd = 95 + (i % 2) * 30;
                sparkles.push({ node: sn, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd * 0.55 + 48, op: sop });
            } else {
                const ang = (Math.PI * 0.12) + (i / 7) * (Math.PI * 0.76);
                const spd = 85 + (i % 3) * 32;
                sparkles.push({ node: sn, vx: Math.cos(ang) * spd * (i % 2 ? 1 : -1), vy: Math.sin(ang) * spd + 35, op: sop });
            }
        }
        this.brooms.push({ node: root, broom: tool, op, sparkles, ring, age: 0, duration: mode === 'net' ? 1.30 : 0.78, mode });
    }

    private updateBrooms(dt: number) {
        if (!this.brooms.length) return;
        this.brooms = this.brooms.filter(b => {
            if (!isValid(b.node, true)) return false;
            b.age += dt;
            if (b.age >= b.duration) {
                b.node.active = false; b.node.destroy();
                return false;
            }
            const t = b.age / b.duration;
            if (b.mode === 'shovel') {
                // 铲子下插掘土 → 向上扬起抛土
                const dig = t < 0.45 ? Math.sin((t / 0.45) * Math.PI * 0.5) : 1 - ((t - 0.45) / 0.55) * 0.65;
                b.broom.setPosition(28 - dig * 26, 48 - dig * 36 + (t > 0.45 ? (t - 0.45) * 58 : 0), 0);
                b.broom.setRotationFromEuler(0, 0, 18 - dig * 52 + (t > 0.45 ? (t - 0.45) * 65 : 0));
            } else if (b.mode === 'net') {
                // 网口先举高、瞄准停顿、下扣、短促缓冲、回收；每段端点连续。
                const smooth = (v: number) => v * v * (3 - 2 * v);
                let mouthX = 0, mouthY = 0, angle = 48;
                if (t < 0.22) {
                    const p = smooth(t / 0.22);
                    mouthX = -82 * (1 - p); mouthY = 72 + 50 * p + 16 * Math.sin(p * Math.PI); angle = 64 + 18 * p;
                } else if (t < 0.34) {
                    mouthY = 122; angle = 82;
                } else if (t < 0.58) {
                    const p = smooth((t - 0.34) / 0.24);
                    mouthX = 32 * Math.sin(p * Math.PI); mouthY = 122 * (1 - p); angle = 82 - 34 * p;
                } else if (t < 0.70) {
                    const p = (t - 0.58) / 0.12;
                    mouthY = -4 * Math.sin(p * Math.PI); angle = 48;
                } else {
                    const p = smooth((t - 0.70) / 0.30);
                    mouthX = 30 * p; mouthY = 100 * p; angle = 48 + 20 * p;
                }
                // 网口相对握点(61,88)，翻转后(61,-88)，补偿旋转把网口而非图片中心扣到目标。
                const rad = angle * Math.PI / 180;
                b.broom.setPosition(mouthX - (61 * Math.cos(rad) + 88 * Math.sin(rad)), mouthY - (61 * Math.sin(rad) - 88 * Math.cos(rad)), 0);
                b.broom.setRotationFromEuler(0, 0, angle);
                b.broom.setScale(1, -1, 1);
                if (b.ring && isValid(b.ring.node, true)) {
                    if (t < 0.58) {
                        b.ring.op.opacity = 0;
                    } else {
                        const rt = (t - 0.58) / 0.42;
                        const rsc = 0.48 + rt * 1.08;
                        b.ring.node.setScale(rsc, rsc, 1);
                        b.ring.op.opacity = Math.round((1 - rt) * 235);
                    }
                }
            } else {
                // 扫把来回两下轻快清扫摆动
                const sweep = Math.sin(t * Math.PI * 4);
                b.broom.setPosition(18 + sweep * 34, 34 + Math.abs(sweep) * 10, 0);
                b.broom.setRotationFromEuler(0, 0, -14 + sweep * 26);
            }
            b.op.opacity = Math.round((t < 0.12 ? t / 0.12 : t > 0.74 ? (1 - t) / 0.26 : 1) * 255);
            b.sparkles.forEach(s => {
                if (b.mode === 'net') {
                    if (t < 0.58) { s.op.opacity = 0; return; }
                    const st = (t - 0.58) / 0.42;
                    const pos = s.node.position;
                    s.node.setPosition(pos.x + s.vx * dt, pos.y + s.vy * dt, 0);
                    s.vy -= 140 * dt;
                    const sc = 0.75 + Math.sin(st * Math.PI) * 0.5;
                    s.node.setScale(sc, sc, 1);
                    s.op.opacity = Math.round((1 - st) * 245);
                } else {
                    const pos = s.node.position;
                    s.node.setPosition(pos.x + s.vx * dt, pos.y + s.vy * dt, 0);
                    s.vy -= 155 * dt;
                    const sc = 0.75 + Math.sin(t * Math.PI) * 0.45;
                    s.node.setScale(sc, sc, 1);
                    s.op.opacity = Math.round((1 - t) * 245);
                }
            });
            return true;
        });
    }

    public triggerPetDeath(pet: Pet, reason = '长期未喂养/清洁导致重病') {
        if (pet.dead) return;
        pet.dead = true;
        pet.health = 0;
        pet.deathReason = reason;
        pet.diedAt = Date.now();
        this.dirty = true;
        this.persist();
        this.recordAdventureLog({
            petId: pet.id, petName: this.petDisplayName(pet.id), type: 'death_sick',
            title: '重病离世', text: `「${this.petDisplayName(pet.id)}」因${reason}离开了庭院……`, resolved: false,
        });
        this.refreshMemorialEntry();
        this.refreshYardDebuffBanner();
        this.applyYardCamera();
        this.refreshTaskRedDots();
        const actor = this.actors.find(a => a.pet.id === pet.id);
        const inYard = this.page === 'home' || this.page === 'pet';
        if (this.selected === pet.id && (this.page === 'pet' || this.page === 'bag')) {
            this.open('home');
        }
        if (actor && isValid(actor.node, true)) {
            if (inYard) {
                actor.dying = 0.001;
                actor.ghostSpawned = false;
                this.toast('「' + this.petDisplayName(pet.id) + '」因' + reason + '离开了庭院…');
            } else {
                actor.node.active = false;
                actor.node.destroy();
                this.actors = this.actors.filter(a => a !== actor);
            }
        }
        if (!this.pendingAlerts.some(a => a.kind === 'dead' && a.petId === pet.id)) {
            this.pendingAlerts.push({ kind: 'dead', petId: pet.id, reason });
        }
        if ((this.data.recruit.copies[pet.id] || 0) >= 2 || (this.data.pets.length > 0 && this.data.pets.every(p => p.dead || p.lost))) {
            this.allDeadPrompted = false;
        }
        this.scheduleOnce(() => {
            if (isValid(this, true)) this.checkMainCityAlerts();
        }, inYard && actor ? 2.8 : 0.2);
    }

    private tick = () => {
        this.elapsed++;
        if (this.activeEditCount === 0) {
            const size = view.getVisibleSize(); if (size.width !== this.width || size.height !== this.height) this.layout();
        }
        const nowTick = Date.now();
        const activeDebuffs = this.getActiveYardDebuffs(nowTick);
        if (this.page === 'home' && (activeDebuffs.length > 0 || (this.debuffBanner && isValid(this.debuffBanner, true) && this.debuffBanner.active))) {
            this.refreshYardDebuffBanner();
        }
        if (this.elapsed % 20 === 0) {
            const poopCount = (this.data.poops || []).length;
            const hasHealthDrain = activeDebuffs.some(d => d.kind === 'health_drain');
            const hasCleanDrain = activeDebuffs.some(d => d.kind === 'clean_drain');
            const hasMultiDrain = activeDebuffs.some(d => d.kind === 'multi_drain');
            const toDie: { pet: Pet; reason: string }[] = [];
            this.data.pets.forEach(p => {
                if (p.dead) return;
                const trs = this.getPetTraits(p);
                const cleanMult = trs.reduce((acc, t) => acc * (t.cleanDecayMult ?? 1), 1)
                    * (hasCleanDrain ? 2.6 : 1)
                    * (hasMultiDrain ? 2.2 : 1);
                const joyMult = trs.reduce((acc, t) => acc * (t.joyDecayMult ?? 1), 1);
                const energyMult = trs.reduce((acc, t) => acc * (t.energyDecayMult ?? 1), 1);
                p.hunger = Math.max(0, p.hunger - (2.2 + (hasMultiDrain ? 2.4 : 0)));
                // 小院便便越多，清洁度下降越快（3坨及以上触发加速惩罚）；跳蚤/衰弱 debuff 进一步传染加速下降。
                const poopPenalty = poopCount >= 3 ? poopCount * 1.35 : poopCount * 0.75;
                p.clean = Math.max(0, p.clean - (1.4 + poopPenalty) * cleanMult);
                const outfitDef = PET_OUTFITS.find(o => o.id === p.outfit);
                const coatDef = PET_COATS.find(co => co.id === p.coat);
                const outfitDecay = (outfitDef?.decayMult ?? 1) * (coatDef?.decayMult ?? 1);
                p.joy = Math.max(0, p.joy - (0.9 + (p.hunger < 25 ? 0.8 : 0) + (p.clean < 35 ? 0.7 : 0) + (hasMultiDrain ? 2.0 : 0)) * joyMult * outfitDecay);
                p.energy = Math.max(0, p.energy - 0.55 * energyMult);
                let hDrop = 0;
                if (p.hunger < 25 || p.clean < 35) {
                    hDrop += ((p.hunger < 25 ? 3.8 : 0) + (p.clean < 35 ? 3.6 : 0) + (poopCount >= 3 ? 1.2 : 0)) * outfitDecay;
                }
                if (hasHealthDrain) hDrop += 5.5;
                if (hasMultiDrain) hDrop += 4.8;
                if (hasCleanDrain && p.clean < 35) hDrop += 2.2;
                if (hDrop > 0) {
                    p.health = Math.max(0, p.health - hDrop);
                    if (p.health <= 0) {
                        const deathReason = hasMultiDrain ? '被流浪伙伴传染衰竭' : hasHealthDrain ? '被流浪伙伴传染重病' : hasCleanDrain ? '庭院脏污传染重病' : '饥饿或环境过脏';
                        toDie.push({ pet: p, reason: deathReason });
                    }
                }
            });
            toDie.forEach(({ pet, reason }) => this.triggerPetDeath(pet, reason));
            // 跳蚤/脏污传染期间额外提高便便生成概率
            if ((hasCleanDrain || hasMultiDrain) && (this.data.poops || []).length < 5 && Math.random() < 0.35) {
                const aliveActors = this.actors.filter(a => !a.pet.dead && !a.pet.lost && !a.pet.adventuring && !a.dying && isValid(a.node, true));
                if (aliveActors.length) {
                    const chosen = aliveActors[Math.floor(Math.random() * aliveActors.length)];
                    this.spawnYardPoop(chosen.pet.id, chosen.node.position.x, chosen.node.position.z);
                }
            }
            this.dirty = true; if (this.page === 'pet') this.open('pet');
        }
        // P1 庭院主动交互彩蛋：进场 5 秒即刷首个金蝴蝶/神秘宝藏，后续每 18~26 秒刷新（最多 2 个），点击爆金币钻石雨！
        if (this.page === 'home' && !this.dialog && this.yardBonuses.length < 2) {
            if (!this.nextYardBonusAt) {
                this.nextYardBonusAt = nowTick + 5000;
            } else if (nowTick >= this.nextYardBonusAt) {
                this.nextYardBonusAt = nowTick + 18000 + Math.floor(Math.random() * 8000);
                this.spawnYardBonus();
            }
        }
        // 庭院随机流浪访客（首次约 75 秒内到访拉起前 3 分钟钩子，后续每 150~210 秒触发一次）
        if (this.page === 'home' && !this.dialog && !this.pendingVisitors.length) {
            if (!this.nextYardVisitorAt) {
                this.nextYardVisitorAt = nowTick + 75000;
            } else if (nowTick >= this.nextYardVisitorAt) {
                this.nextYardVisitorAt = nowTick + 150000 + Math.floor(Math.random() * 60000);
                this.triggerStrayVisitor('yard');
            }
        }
        // 检查外出冒险的伙伴是否到点归来
        let returnedAny = false;
        this.data.pets.forEach(p => {
            if (p.adventuring && p.adventureReturnAt && nowTick >= p.adventureReturnAt) {
                p.adventuring = false;
                p.adventureReturnAt = undefined;
                returnedAny = true;
                if (this.page === 'home') this.toast(`「${this.petDisplayName(p.id)}」冒险归来回到庭院啦！`);
            }
        });
        if (returnedAny) { this.dirty = true; this.syncActorVisibility(); }
        // 庭院中存活且在场的猫狗每隔 35 秒随机拉一次便便（最多同时存在 5 坨）
        if (this.elapsed > 0 && this.elapsed % 35 === 0 && (this.data.poops || []).length < 5) {
            const aliveActors = this.actors.filter(a => !a.pet.dead && !a.pet.lost && !a.pet.adventuring && !a.dying && isValid(a.node, true));
            if (aliveActors.length) {
                const chosen = aliveActors[Math.floor(Math.random() * aliveActors.length)];
                this.spawnYardPoop(chosen.pet.id, chosen.node.position.x, chosen.node.position.z);
            }
        }
        // 庭院「猫狗拆家时间」：每隔 40 秒有 75% 概率触发一只在场宠物调皮拆家磨损家具（耐久耗尽直接坏掉消失）
        if (this.elapsed > 0 && this.elapsed % 40 === 0 && (this.page === 'home' || this.page === 'pet') && Math.random() < 0.75) {
            this.triggerYardWreck();
        }
        // 每隔 45 秒自动触发一次伙伴林间冒险见闻事件，丰富冒险日记并带回食物/玩具/宝藏
        if (this.elapsed > 0 && this.elapsed % 45 === 0) {
            const outPets = this.data.pets.filter(p => !p.dead && !p.lost && p.adventuring);
            const candidates = outPets.length ? outPets : this.data.pets.filter(p => !p.dead && !p.lost && p.hunger >= 20);
            if (candidates.length) {
                const chosen = candidates[Math.floor(Math.random() * candidates.length)];
                if (!chosen.adventuring && this.data.pets.filter(p => !p.dead && !p.lost).length >= 2) {
                    this.setPetAdventuring(chosen.id, true, 180000);
                } else {
                    const out = rollAdventureEvent(this.petDisplayName(chosen.id), BREEDS[chosen.id].kind, chosen.health, chosen.joy);
                    this.triggerAdventureOutcome(chosen, out);
                }
            }
        }
        if (this.elapsed % 10 === 0 && this.dirty) this.persist();
        if (this.page === 'adventure' && this.data.adventureEnd && Date.now() >= this.data.adventureEnd && this.adventureLabel && this.adventureLabel.string.indexOf('伙伴回来') !== 0) this.open('adventure');
        this.updateAdventureLabel();
        const shopNow = Date.now();
        if (this.shopDay(shopNow) > this.data.shop.day || (this.elapsed % 10 === 0 && shopNow > this.data.shop.maxTime)) {
            const shop = this.advanceShop(this.data.shop, shopNow);
            const previousDay = this.data.daily.day;
            if (this.commitShop({ ...this.data, shop, lastSeen: shopNow }) && this.page === 'daily' && previousDay !== this.data.daily.day) this.updateDailyRows();
        }
        this.updateShopLabels();
        if (Date.now() > this.noticeUntil) {
            this.notice.string = '';
            this.notice.node.parent?.getComponent(Graphics)?.clear();
        }
    };
    public resolvePetCollisions(dt: number) {
        this.socialTime += Math.max(0, Math.min(dt, 0.1));
        const actors = this.actors.filter(a => isValid(a.node, true) && a.node.active && !a.pet.adventuring && !(a.activity?.type === 'sleep' && a.activity.arrived));
        const clampX = (x: number) => Math.max(this.yardMinX, Math.min(this.yardMaxX, x));
        const clampZ = (z: number) => Math.max(this.yardMinZ, Math.min(this.yardMaxZ, z));
        const diameter = this.petCollisionRadius * 2;
        actors.forEach(a => { const p = a.node.position; a.node.setPosition(clampX(p.x), p.y, clampZ(p.z)); });
        // 子步内收敛，避免把多宠物挤压与建筑阻挡的修正留到下一帧而造成抖动。
        const placedFurn = (this.data?.placedFurniture || []).map(pf => ({ pf, def: findFurniture(pf.id) })).filter(x => !!x.def);
        for (let pass = 0; pass < 48; pass++) {
            let overlapping = false;
            // 1) 庭院建筑/家具实体阻挡：漫步中的猫狗自动绕开猫窝、狗窝、食盆、乐园与装饰，绝不穿模！
            for (let i = 0; i < actors.length; i++) {
                const a = actors[i];
                const p = a.node.position;
                let px = p.x, pz = p.z, pushed = false;
                for (let f = 0; f < placedFurn.length; f++) {
                    const { pf, def } = placedFurn[f];
                    if (a.activity?.furnitureUid === pf.uid) continue;
                    const blockR = def!.radius * 0.72 + this.petCollisionRadius;
                    let dx = px - pf.x, dz = pz - pf.z;
                    const dist = Math.hypot(dx, dz);
                    if (dist >= blockR - 0.0001) continue;
                    overlapping = true;
                    pushed = true;
                    if (dist < 0.0001) {
                        const ang = ((a.pet.id + 1) * 1.9 + pf.uid) % (Math.PI * 2);
                        dx = Math.cos(ang); dz = Math.sin(ang);
                    } else { dx /= dist; dz /= dist; }
                    px = clampX(pf.x + dx * (blockR + 0.01));
                    pz = clampZ(pf.z + dz * (blockR + 0.01));
                    if (pass === 0 && !a.activity) {
                        // 碰到建筑时顺滑切向绕行，不会一直顶在建筑上
                        const side = (a.pet.id % 2 === 0 ? 1 : -1);
                        a.target.set(clampX(px + dx * 0.7 - dz * 1.1 * side), 0, clampZ(pz + dz * 0.7 + dx * 1.1 * side));
                    }
                }
                if (pushed) a.node.setPosition(px, p.y, pz);
            }
            for (let i = 0; i < actors.length; i++) for (let j = i + 1; j < actors.length; j++) {
                const a = actors[i], b = actors[j], p = a.node.position.clone(), q = b.node.position.clone();
                let dx = q.x - p.x, dz = q.z - p.z;
                const distance = Math.hypot(dx, dz);
                if (distance >= diameter - 0.00001) continue;
                overlapping = true;
                if (distance < 0.00001) {
                    const angle = ((a.pet.id + 1) * 2.399 + b.pet.id) % (Math.PI * 2);
                    dx = Math.cos(angle); dz = Math.sin(angle);
                } else { dx /= distance; dz /= distance; }
                const correction = (diameter - distance + 0.00002) / 2;
                let ax = clampX(p.x - dx * correction), az = clampZ(p.z - dz * correction);
                let bx = clampX(q.x + dx * correction), bz = clampZ(q.z + dz * correction);
                // 边界吃掉的一半位移交由另一方承担。
                const aLost = correction - ((p.x - ax) * dx + (p.z - az) * dz);
                const bLost = correction - ((bx - q.x) * dx + (bz - q.z) * dz);
                bx = clampX(bx + dx * aLost); bz = clampZ(bz + dz * aLost);
                ax = clampX(ax - dx * bLost); az = clampZ(az - dz * bLost);
                a.node.setPosition(ax, p.y, az); b.node.setPosition(bx, q.y, bz);
                if (pass !== 0) continue;
                // 擦肩错开方向，避免两只一直互相顶住停滞
                const key = Math.min(a.pet.id, b.pet.id) + ':' + Math.max(a.pet.id, b.pet.id);
                const canSocialize =
                    (this.pairCooldowns.get(key) || 0) <= this.socialTime &&
                    (a.socialUntil || 0) <= this.socialTime && (b.socialUntil || 0) <= this.socialTime &&
                    (a.socialCooldownUntil || 0) <= this.socialTime && (b.socialCooldownUntil || 0) <= this.socialTime &&
                    this.socialBubbles.length < 4;
                if (canSocialize) {
                    this.pairCooldowns.set(key, this.socialTime + 16);
                    a.socialUntil = b.socialUntil = this.socialTime + 1.3;
                    // 单宠个人社交冷却 10 秒，避免多宠物场景下连锁停步卡死。
                    a.socialCooldownUntil = b.socialCooldownUntil = this.socialTime + 10;
                    a.facing = Math.atan2(dx, dz) * 180 / Math.PI;
                    b.facing = Math.atan2(-dx, -dz) * 180 / Math.PI;
                    a.target.set(clampX(ax - dx * 1.6), 0, clampZ(az - dz * 1.6));
                    b.target.set(clampX(bx + dx * 1.6), 0, clampZ(bz + dz * 1.6));
                    if (a.timer >= 0) a.timer = Math.min(a.timer, 1.0);
                    if (b.timer >= 0) b.timer = Math.min(b.timer, 1.0);
                    a.walkAge = 0; b.walkAge = 0;
                    this.handleYardTraitEncounter(a, b);
                } else if ((a.socialUntil || 0) <= this.socialTime && (b.socialUntil || 0) <= this.socialTime) {
                    // 冷却期直接顺滑错身绕开继续散步
                    const pushDist = 1.4;
                    a.target.set(clampX(ax - dx * pushDist - dz * 0.6), 0, clampZ(az - dz * pushDist + dx * 0.6));
                    b.target.set(clampX(bx + dx * pushDist + dz * 0.6), 0, clampZ(bz + dz * pushDist - dx * 0.6));
                    a.walkAge = 0; b.walkAge = 0;
                }
            }
            if (!overlapping) break;
        }
    }

    /** 根据双方性格词条触发庭院趣味事件：打架滚烟云、和事佬劝架贴贴、草丛捡金币、开心追逐等 */
    private handleYardTraitEncounter(a: Actor, b: Actor) {
        const ta = this.getPetTraits(a.pet);
        const tb = this.getPetTraits(b.pet);
        const has = (list: TraitDefinition[], id: TraitId) => list.some(t => t.id === id);

        // 1) 和事佬 / 温顺乖巧优先化解矛盾并触发暖心贴贴
        if ((has(ta, 'peacemaker') || has(tb, 'peacemaker')) && Math.random() < 0.45) {
            a.pet.joy = Math.min(100, a.pet.joy + 6);
            b.pet.joy = Math.min(100, b.pet.joy + 6);
            this.dirty = true;
            this.showSocialBubble(a, -1, '和和气气贴贴~');
            this.showSocialBubble(b, 1, '好舒服呀♪');
            return;
        }
        // 2) 小暴脾气 / 胆大 / 双贪吃抢零食 -> 趣味触发庭院打架与 3D 滚烟云特效（全局至少间隔 40 秒）
        const fightProb =
            (has(ta, 'hothead') || has(tb, 'hothead') ? 0.22 : 0) +
            (has(ta, 'bold') || has(tb, 'bold') ? 0.12 : 0) +
            (has(ta, 'glutton') && has(tb, 'glutton') ? 0.14 : 0) +
            0.08;
        if ((this.page === 'home' || this.page === 'pet') && this.fightClouds.length < 1 && this.socialTime >= this.yardFightCooldownUntil && Math.random() < fightProb) {
            this.yardFightCooldownUntil = this.socialTime + 40;
            this.triggerYardFight(a, b);
            return;
        }
        // 3) 招财锦鲤 / 探险家 -> 草丛里刨出小金币
        if ((has(ta, 'lucky') || has(tb, 'lucky') || has(ta, 'explorer') || has(tb, 'explorer')) && Math.random() < 0.22) {
            this.data.coins = Math.min(100000000, this.data.coins + 12);
            this.dirty = true;
            this.renderHeader();
            this.showSocialBubble(a, -1, '草丛刨出金币啦！');
            this.showSocialBubble(b, 1, '哇分我一半~');
            if (this.page === 'home') this.showRewardToast([{ kind: 'coins', amount: 12 }], '庭院奇遇');
            return;
        }
        // 4) 粘人爱玩 / 元气满满 -> 开心追逐加心情
        if ((has(ta, 'playful') || has(tb, 'playful') || has(ta, 'energetic') || has(tb, 'energetic')) && Math.random() < 0.25) {
            a.pet.joy = Math.min(100, a.pet.joy + 5);
            b.pet.joy = Math.min(100, b.pet.joy + 5);
            this.dirty = true;
            this.showSocialBubble(a, -1, '来追我呀~');
            this.showSocialBubble(b, 1, '哈哈别跑！');
            return;
        }
        this.showSocialBubble(a, -1);
        this.showSocialBubble(b, 1);
        if (this.page === 'home' || this.page === 'pet') {
            SoundManager.playSfx(BREEDS[a.pet.id].kind === 'cat' ? 'cat_meow' : 'dog_bark');
        }
    }

    /** 触发庭院打架事件并生成 3D 卡通滚烟云特效（团团翻滚云球 + 闪烁冲击星芒），打完有一方轻微挂彩显示受伤创可贴 */
    public triggerYardFight(a: Actor, b: Actor) {
        if (!this.world || !isValid(a.node, true) || !isValid(b.node, true)) return;
        SoundManager.playSfx('fight');
        const mx = (a.node.position.x + b.node.position.x) * 0.5;
        const mz = (a.node.position.z + b.node.position.z) * 0.5;
        const duration = 3.0;
        a.socialUntil = b.socialUntil = this.socialTime + duration;
        a.socialCooldownUntil = b.socialCooldownUntil = this.socialTime + 18;

        const cloud = new Node('打架滚烟云');
        cloud.layer = Layers.Enum.DEFAULT;
        this.world.addChild(cloud);
        cloud.setPosition(mx, 0.52, mz);

        const puffs: Node[] = [];
        const puffCols = ['#FFFFFF', '#F7F3EA', '#EDE7DC', '#FFFDF8', '#E5DED0', '#FFFFFF', '#F5EFE2', '#FFF9EE'];
        for (let i = 0; i < 8; i++) {
            const rad = (i / 8) * Math.PI * 2;
            const r = i % 2 === 0 ? 0.58 : 0.36;
            const py = (i % 3 - 1) * 0.22;
            const pf = new Node('烟云球-' + i);
            pf.layer = Layers.Enum.DEFAULT;
            cloud.addChild(pf);
            pf.setPosition(Math.cos(rad) * r, py, Math.sin(rad) * r);
            const sz = 0.62 + (i % 3) * 0.14;
            this.shape(pf, 'sphere', puffCols[i], [0, 0, 0], [sz, sz * 0.92, sz]);
            puffs.push(pf);
        }
        // 中心大云核
        this.shape(cloud, 'sphere', '#FFFDF6', [0, 0.05, 0], [0.95, 0.82, 0.95]);

        // 卡通打斗冲击星芒（黄/橙/红爆闪）
        const sparks: Node[] = [];
        const spCols = ['#FFE04D', '#FF7B38', '#FF4D4D', '#FFF078', '#FF944D', '#FFE04D'];
        for (let i = 0; i < 6; i++) {
            const rad = (i / 6) * Math.PI * 2 + 0.3;
            const sp = new Node('打架火花-' + i);
            sp.layer = Layers.Enum.DEFAULT;
            cloud.addChild(sp);
            sp.setPosition(Math.cos(rad) * 0.92, 0.18 + (i % 2) * 0.36, Math.sin(rad) * 0.92);
            this.shape(sp, 'box', spCols[i], [0, 0, 0], [0.28, 0.065, 0.065]);
            this.shape(sp, 'box', spCols[i], [0, 0, 0], [0.065, 0.28, 0.065]);
            this.shape(sp, 'box', spCols[i], [0, 0, 0], [0.065, 0.065, 0.28]);
            sparks.push(sp);
        }

        this.fightClouds.push({ node: cloud, a, b, x: mx, z: mz, age: 0, duration, puffs, sparks });
        this.showSocialBubble(a, -1, '别抢我的零食！');
        this.showSocialBubble(b, 1, '哼，来比划一下！');

        // 结算轻伤（不致死，仅轻微擦伤 -8 健康，且不会频繁触发）
        const loserActor = Math.random() < 0.5 ? a : b;
        const winnerActor = loserActor === a ? b : a;
        const lp = this.data.pets.find(p => p.id === loserActor.pet.id);
        if (lp && !lp.dead) {
            const bruised = Math.random() < 0.5;
            lp.health = Math.max(30, lp.health - (bruised ? 8 : 3));
            lp.joy = Math.max(10, lp.joy - 5);
            if (bruised) { lp.injured = true; SoundManager.playSfx('sick'); }
            loserActor.pet = lp;
            this.dirty = true;
            if (bruised) void this.refreshPetAppearance(lp.id);
            const nameA = this.petDisplayName(winnerActor.pet.id);
            const nameB = this.petDisplayName(lp.id);
            this.recordAdventureLog({
                petId: lp.id, petName: nameB, type: 'injured', title: '庭院小打闹',
                text: bruised
                    ? `「${nameA}」和「${nameB}」在庭院里拌嘴滚成一团烟云，「${nameB}」额头蹭了个小包，快去哄哄并贴创可贴吧！`
                    : `「${nameA}」和「${nameB}」在庭院里滚烟云打闹了一会儿，幸好没受伤，拍拍毛又各自散步去了。`,
                resolved: true,
            });
            if (this.page === 'home') this.toast(`「${nameA}」和「${nameB}」在庭院滚烟云打闹起来啦！`);
        }
    }

    private clearAdventureEventFx() {
        this.advEventFxList.forEach(fx => {
            if (isValid(fx.node, true)) { fx.node.active = false; fx.node.destroy(); }
        });
        this.advEventFxList = [];
    }

    /** 在冒险场景中对应小猫小狗脚下/头顶播放事件专属 3D 特效与动作（仅冒险页可见，离开自动清理） */
    public playAdventureEventFx(petId: number, type: string) {
        if (this.page !== 'adventure' || !this.world || !isValid(this.world, true)) return;
        const pool = [...this.actors, ...this.advGuestActors].filter(a => isValid(a.node, true) && a.node.active && !a.dying);
        const actor = pool.find(a => a.pet.id === petId) || pool[0];
        if (!actor) return;
        const ax = actor.node.position.x, az = actor.node.position.z;

        // 1) 冒险打架事件：在小猫小狗位置生成 3D 卡通打架滚烟云 + 冲击星芒 + 音效
        if (type === 'injured') {
            SoundManager.playSfx('fight');
            const root = new Node('冒险打架滚烟云');
            root.layer = Layers.Enum.DEFAULT;
            this.world.addChild(root);
            root.setPosition(ax, 0.54, az);
            const parts: Node[] = [];
            const puffsCols = ['#FFFFFF', '#F7F3EA', '#EDE7DC', '#FFFDF8', '#E5DED0', '#FFFFFF', '#F5EFE2', '#FFF9EE'];
            for (let i = 0; i < 8; i++) {
                const rad = (i / 8) * Math.PI * 2;
                const r = i % 2 === 0 ? 0.52 : 0.34;
                const pf = new Node('冒险烟云-' + i);
                pf.layer = Layers.Enum.DEFAULT;
                root.addChild(pf);
                pf.setPosition(Math.cos(rad) * r, (i % 3 - 1) * 0.20, Math.sin(rad) * r);
                const sz = 0.42 + (i % 3) * 0.14;
                this.shape(pf, 'sphere', puffsCols[i], [0, 0, 0], [sz, sz * 0.88, sz]);
                parts.push(pf);
            }
            const sparks: Node[] = [];
            for (let i = 0; i < 6; i++) {
                const rad = (i / 6) * Math.PI * 2 + 0.3;
                const sp = new Node('冒险打架星芒-' + i);
                sp.layer = Layers.Enum.DEFAULT;
                root.addChild(sp);
                sp.setPosition(Math.cos(rad) * 0.72, 0.22 + (i % 2) * 0.22, Math.sin(rad) * 0.72);
                const col = i % 2 === 0 ? '#FFE14D' : '#FF725C';
                this.shape(sp, 'box', col, [0, 0, 0], [0.24, 0.06, 0.06]);
                this.shape(sp, 'box', col, [0, 0, 0], [0.06, 0.24, 0.06]);
                sparks.push(sp);
            }
            this.advEventFxList.push({ node: root, kind: 'fight', age: 0, duration: 2.5, parts, sparks });
            if (isValid(actor.visual, true)) {
                tween(actor.visual)
                    .to(0.10, { scale: new Vec3(1.18, 0.82, 1.18) })
                    .to(0.12, { scale: new Vec3(0.88, 1.14, 0.88) })
                    .to(0.12, { scale: new Vec3(1, 1, 1) }).start();
            }
            return;
        }

        // 2) 捡到食物 / 玩具 / 药品 / 路边宝藏：金色/彩光星芒喷泉 + 开心跳跃
        if (type === 'treasure' || type === 'food' || type === 'toy' || type === 'medicine') {
            SoundManager.playSfx('reward');
            const root = new Node('冒险收获星光');
            root.layer = Layers.Enum.DEFAULT;
            this.world.addChild(root);
            root.setPosition(ax, 0.55, az);
            const cols = type === 'treasure' ? ['#FFE04D', '#FFF6B8', '#FFA838']
                : type === 'food' ? ['#FFB84D', '#FFE48C', '#FF8C66']
                : type === 'medicine' ? ['#7CE89B', '#B8FFD0', '#FFFFFF']
                : ['#8CE0FF', '#D4A8FF', '#FFE680'];
            const parts: Node[] = [];
            for (let i = 0; i < 10; i++) {
                const rad = (i / 10) * Math.PI * 2;
                const sp = new Node('收获星-' + i);
                sp.layer = Layers.Enum.DEFAULT;
                root.addChild(sp);
                sp.setPosition(Math.cos(rad) * 0.36, 0.1 + (i % 3) * 0.14, Math.sin(rad) * 0.36);
                const c = cols[i % cols.length];
                this.shape(sp, 'box', c, [0, 0, 0], [0.20, 0.045, 0.045]);
                this.shape(sp, 'box', c, [0, 0, 0], [0.045, 0.20, 0.045]);
                parts.push(sp);
            }
            this.advEventFxList.push({ node: root, kind: 'sparkle', age: 0, duration: 1.7, parts });
            if (isValid(actor.visual, true)) {
                tween(actor.visual)
                    .to(0.16, { position: new Vec3(0, 0.42, 0), scale: new Vec3(0.92, 1.12, 0.92) }, { easing: 'quadOut' })
                    .to(0.18, { position: new Vec3(0, 0, 0), scale: new Vec3(1, 1, 1) }, { easing: 'quadIn' }).start();
            }
            return;
        }

        // 3) 奇遇趣事：粉色爱心泡泡 + 开心叫声 + 小跳
        if (type === 'social') {
            SoundManager.playSfx(BREEDS[actor.pet.id]?.kind === 'cat' ? 'cat_meow' : 'dog_bark');
            const root = new Node('冒险奇遇爱心');
            root.layer = Layers.Enum.DEFAULT;
            this.world.addChild(root);
            root.setPosition(ax, 0.72, az);
            const parts: Node[] = [];
            const cols = ['#FF8DB3', '#FFB8D2', '#FFE680', '#FFFFFF'];
            for (let i = 0; i < 8; i++) {
                const rad = (i / 8) * Math.PI * 2;
                const sp = new Node('奇遇心-' + i);
                sp.layer = Layers.Enum.DEFAULT;
                root.addChild(sp);
                sp.setPosition(Math.cos(rad) * 0.34, (i % 3) * 0.14, Math.sin(rad) * 0.34);
                this.shape(sp, 'sphere', cols[i % cols.length], [0, 0, 0], [0.15, 0.15, 0.15]);
                parts.push(sp);
            }
            this.advEventFxList.push({ node: root, kind: 'heart', age: 0, duration: 1.7, parts });
            if (isValid(actor.visual, true)) {
                tween(actor.visual)
                    .to(0.15, { position: new Vec3(0, 0.32, 0) }, { easing: 'quadOut' })
                    .to(0.16, { position: new Vec3(0, 0, 0) }, { easing: 'quadIn' }).start();
            }
            return;
        }

        // 4) 脏污事件 / 走失 / 意外：泥点水花或白蓝烟雾
        const isMud = type === 'dirty';
        if (!isMud) SoundManager.playSfx('sick');
        const root = new Node(isMud ? '冒险泥点特效' : '冒险烟雾特效');
        root.layer = Layers.Enum.DEFAULT;
        this.world.addChild(root);
        root.setPosition(ax, 0.42, az);
        const parts: Node[] = [];
        const cols = isMud ? ['#8B6239', '#A87C4F', '#C49A6C'] : ['#D8ECFF', '#FFFFFF', '#B2D4F5'];
        for (let i = 0; i < 8; i++) {
            const rad = (i / 8) * Math.PI * 2;
            const sp = new Node('事件尘-' + i);
            sp.layer = Layers.Enum.DEFAULT;
            root.addChild(sp);
            sp.setPosition(Math.cos(rad) * 0.32, (i % 2) * 0.15, Math.sin(rad) * 0.32);
            const sz = isMud ? 0.16 : 0.24;
            this.shape(sp, 'sphere', cols[i % cols.length], [0, 0, 0], [sz, sz, sz]);
            parts.push(sp);
        }
        this.advEventFxList.push({ node: root, kind: isMud ? 'mud' : 'poof', age: 0, duration: 1.5, parts });
    }

    private updateAdventureEventFx(dt: number) {
        if (!this.advEventFxList.length) return;
        if (this.page !== 'adventure') { this.clearAdventureEventFx(); return; }
        const keep: typeof this.advEventFxList = [];
        for (const fx of this.advEventFxList) {
            fx.age += dt;
            if (fx.age >= fx.duration || !isValid(fx.node, true)) {
                if (isValid(fx.node, true)) { fx.node.active = false; fx.node.destroy(); }
                continue;
            }
            const p = fx.age / fx.duration;
            if (fx.kind === 'fight') {
                const env = p < 0.15 ? p / 0.15 : p > 0.8 ? (1 - p) / 0.2 : 1;
                fx.node.setScale(env, env, env);
                fx.node.setRotationFromEuler(0, (fx.age * 240) % 360, 0);
                fx.parts.forEach((pf, i) => {
                    const s = 0.85 + Math.sin(fx.age * 14 + i * 1.1) * 0.28;
                    pf.setScale(s, s, s);
                });
                (fx.sparks || []).forEach((sp, i) => {
                    const s = 0.5 + Math.abs(Math.sin(fx.age * 16 + i)) * 0.9;
                    sp.setScale(s, s, s);
                });
            } else {
                const env = p < 0.18 ? p / 0.18 : 1 - (p - 0.18) / 0.82;
                fx.node.setRotationFromEuler(0, (fx.age * 95) % 360, 0);
                fx.parts.forEach((pt, i) => {
                    const rad = (i / fx.parts.length) * Math.PI * 2;
                    const r = 0.34 + p * (fx.kind === 'mud' ? 0.55 : 0.45);
                    const y = p * (fx.kind === 'mud' ? 0.55 : 1.05) + (i % 3) * 0.12;
                    pt.setPosition(Math.cos(rad) * r, y, Math.sin(rad) * r);
                    const s = Math.max(0.05, env * (0.9 + Math.sin(fx.age * 10 + i) * 0.25));
                    pt.setScale(s, s, s);
                });
            }
            keep.push(fx);
        }
        this.advEventFxList = keep;
    }

    private updateFightClouds(dt: number) {
        if (!this.fightClouds.length) return;
        const showYardVfx = this.page === 'home' || this.page === 'pet';
        const keep: typeof this.fightClouds = [];
        for (const fc of this.fightClouds) {
            fc.age += dt;
            if (fc.age >= fc.duration || !isValid(fc.node, true)) {
                if (isValid(fc.node, true)) { fc.node.active = false; fc.node.destroy(); }
                continue;
            }
            fc.node.active = showYardVfx;
            if (!showYardVfx) {
                keep.push(fc);
                continue;
            }
            const t = fc.age;
            const prog = t / fc.duration;
            const env = prog < 0.15 ? prog / 0.15 : prog > 0.8 ? Math.max(0, (1 - prog) / 0.2) : 1;
            const sc = (0.85 + Math.sin(t * 16) * 0.16) * env;
            fc.node.setScale(sc, sc, sc);
            fc.node.setPosition(fc.x + Math.sin(t * 22) * 0.14, 0.52 + Math.abs(Math.sin(t * 14)) * 0.18, fc.z + Math.cos(t * 19) * 0.14);
            fc.node.setRotationFromEuler(Math.sin(t * 9) * 18, (t * 260) % 360, Math.cos(t * 11) * 18);
            fc.puffs.forEach((pf, idx) => {
                const ps = 0.82 + Math.sin(t * 14 + idx * 1.1) * 0.28;
                pf.setScale(ps, ps, ps);
            });
            fc.sparks.forEach((sp, idx) => {
                const pop = Math.max(0.01, Math.sin(t * 18 + idx * 1.4));
                sp.setScale(pop * 1.25, pop * 1.25, pop * 1.25);
                sp.setRotationFromEuler(t * 320, t * 240, idx * 45);
            });
            // 仅在庭院界面且伙伴未外出冒险时，在烟云内轻微晃动翻滚，绝不干扰冒险页面编队位置
            if (isValid(fc.a.node, true) && fc.a.node.active && !fc.a.pet.adventuring) {
                fc.a.node.setPosition(fc.x - 0.35 + Math.sin(t * 26) * 0.16, 0, fc.z + Math.cos(t * 24) * 0.14);
            }
            if (isValid(fc.b.node, true) && fc.b.node.active && !fc.b.pet.adventuring) {
                fc.b.node.setPosition(fc.x + 0.35 - Math.sin(t * 26) * 0.16, 0, fc.z - Math.cos(t * 24) * 0.14);
            }
            keep.push(fc);
        }
        this.fightClouds = keep;
    }

    public pickSocialSpeech(pet: Pet): { text: string; level: 'zero' | 'low' | 'normal'; stat?: PetStat } {
        const stats: [PetStat, number][] = [
            ['hunger', pet.hunger],
            ['energy', pet.energy],
            ['clean', pet.clean],
            ['joy', pet.joy],
        ];
        const zeroPhrases: Record<PetStat, string[]> = {
            hunger: ['快饿死啦！', '快饿扁啦！', '肚子空空要晕啦', '救命想吃东西！'],
            energy: ['累瘫走不动了！', '没一点力气了…', '困到睁不开眼！', '电量彻底耗尽！'],
            clean: ['全身脏兮兮啦！', '急需洗香香！', '毛毛黏糊糊的！', '快帮我洗个澡！'],
            joy: ['超级孤单难过…', '好无聊快发霉了', '求抱抱陪我玩！', '委屈巴巴想玩耍'],
        };
        const lowPhrases: Record<PetStat, string[]> = {
            hunger: ['有点饿啦~', '肚子咕咕叫了', '想吃小零食', '该开饭了吧？'],
            energy: ['有点没活力~', '稍微有点困了', '想打个小盹', '走得有点累啦'],
            clean: ['毛毛有点乱了', '该洗香香啦~', '有点灰扑扑的', '想泡泡澡呀'],
            joy: ['有点小无聊~', '想找人一起玩', '好想追小球呀', '陪我玩一会儿嘛'],
        };
        const zeros = stats.filter(([, v]) => v <= 0);
        if (zeros.length) {
            const [stat] = zeros[Math.floor(Math.random() * zeros.length)];
            const list = zeroPhrases[stat];
            return { text: list[Math.floor(Math.random() * list.length)], level: 'zero', stat };
        }
        const lows = stats.filter(([, v]) => v <= 50);
        if (lows.length) {
            lows.sort((a, b) => a[1] - b[1]);
            const minVal = lows[0][1];
            const candidates = lows.filter(([, v]) => v <= minVal + 8);
            const [stat] = candidates[Math.floor(Math.random() * candidates.length)];
            const list = lowPhrases[stat];
            return { text: list[Math.floor(Math.random() * list.length)], level: 'low', stat };
        }
        const common = ['好朋友~', '一起玩呀！', '今天好开心', '见到你真好', '贴贴蹭蹭~', '阳光好暖呀', '一起去散步！', '你好可爱呀', '草地软绵绵~', '今天也要开心'];
        const extra = BREEDS[pet.id].kind === 'cat'
            ? ['喵呜~贴贴', '呼噜呼噜~', '一起晒太阳喵', '蹭蹭你好朋友']
            : ['汪！一起跑呀', '摇尾巴打招呼', '汪呜~好开心', '咱们去探险吧'];
        const pool = common.concat(extra);
        return { text: pool[Math.floor(Math.random() * pool.length)], level: 'normal' };
    }

    private showSocialBubble(actor: Actor, side: number, customText?: string) {
        if (!isValid(this.ui, true) || !isValid(actor.node, true) || !actor.node.active || actor.pet.adventuring || actor.pet.dead || actor.pet.lost || actor.dying) return;
        if (!this.bubbleLayer || !isValid(this.bubbleLayer, true)) {
            this.bubbleLayer = this.uiNode(this.ui, '伙伴相遇气泡层', 0, 0, this.width, this.height);
            this.bubbleLayer.setSiblingIndex(0);
        }
        const speech = customText ? { text: customText, level: 'normal' as const } : this.pickSocialSpeech(actor.pet);
        const node = this.uiNode(this.bubbleLayer, '友好相遇', 0, 0, 186, 52);
        const bgHex = speech.level === 'zero' ? '#FFF0EC' : speech.level === 'low' ? '#FFF6E2' : C.cream;
        const borderHex = speech.level === 'zero' ? '#D96B52' : speech.level === 'low' ? '#D9A15B' : '';
        const textHex = speech.level === 'zero' ? '#C43D35' : speech.level === 'low' ? '#B35B2B' : C.coral;
        this.card(node, bgHex, 22);
        const g = node.getComponent(Graphics)!;
        if (borderHex) {
            g.strokeColor = this.color(borderHex); g.lineWidth = 3;
            g.roundRect(-93, -26, 186, 52, 22); g.stroke();
        }
        g.fillColor = this.color(bgHex);
        g.moveTo(-8, -23); g.lineTo(0, -33); g.lineTo(10, -23); g.close(); g.fill();
        g.fillColor = this.color(textHex); g.strokeColor = this.color(textHex); g.lineWidth = 2.2;
        if (speech.level === 'zero') {
            // 危急状态：醒目感叹号圆徽章
            g.circle(-68, 0, 12); g.fill();
            g.fillColor = this.color(C.white);
            g.roundRect(-70, -1, 4, 9, 2); g.fill();
            g.circle(-68, -6, 2.2); g.fill();
        } else if (speech.level === 'low') {
            // 偏低提醒：水滴/委屈提示小徽章
            g.circle(-68, -2, 10); g.stroke();
            g.circle(-71.5, 1, 1.5); g.fill(); g.circle(-64.5, 1, 1.5); g.fill();
            g.moveTo(-72, -6); g.bezierCurveTo(-70, -3, -66, -3, -64, -6); g.stroke();
        } else if (Math.random() < 0.5) {
            g.moveTo(-68, -9);
            g.bezierCurveTo(-93, 6, -76, 20, -68, 9);
            g.bezierCurveTo(-60, 20, -43, 6, -68, -9); g.close(); g.fill();
        } else {
            g.circle(-68, 1, 12); g.stroke();
            g.circle(-72, 5, 1.6); g.fill(); g.circle(-64, 5, 1.6); g.fill();
            g.moveTo(-74, -1); g.bezierCurveTo(-71, -7, -65, -7, -62, -1); g.stroke();
        }
        const label = this.text(node, speech.text, 16, 0, 138, 40, 20, textHex);
        label.isBold = speech.level === 'zero';
        this.socialBubbles.push({ node, actor, until: this.socialTime + (speech.level === 'zero' ? 2.6 : 2.2), side });
    }

    private updateNeedBubbles() {
        if (!isValid(this.ui, true)) return;
        const alive = new Set<number>();
        for (const actor of this.actors) {
            if (!isValid(actor.node, true) || !actor.node.active || actor.pet.adventuring || actor.pet.dead || actor.pet.lost || actor.dying) continue;
            const pet = actor.pet;
            alive.add(pet.id);
            const needs: [number, string][] = [[pet.hunger, 'feed'], [pet.clean, 'clean'], [pet.energy, 'rest'], [pet.joy, 'play'], [pet.health, 'heal']];
            const previous = this.needHistory.get(pet.id);
            let queue = this.needQueue.get(pet.id) || [];
            if (previous) {
                needs.forEach(([value, icon], index) => {
                    // Crossing detection also handles fractional decay and reaching zero.
                    const crossed = [0, 30, 50, 80].find(threshold => previous[index] > threshold && value <= threshold);
                    if (crossed !== undefined) {
                        queue = queue.filter(item => item.icon !== icon);
                        queue.push({ icon, threshold: crossed });
                        if (crossed === 0) this.needZeroNextAt.set(pet.id, this.socialTime + 30);
                    }
                });
            }
            this.needHistory.set(pet.id, needs.map(item => item[0]));
            // 任意状态跌到 0 时每隔 30 秒温和提醒一次（不刷屏），避免玩家不知道需要照顾。
            const zeroNeeds = needs.filter(([value]) => value <= 0);
            if (!zeroNeeds.length) {
                this.needZeroNextAt.delete(pet.id);
            } else {
                const nextAt = this.needZeroNextAt.get(pet.id);
                if (nextAt === undefined) {
                    // 首次发现已有 0 状态时错开几秒再温和提醒一次。
                    this.needZeroNextAt.set(pet.id, this.socialTime + 5 + (pet.id % 3) * 3);
                } else if (this.socialTime >= nextAt && !this.needBubbles.has(pet.id)) {
                    const cursor = this.needZeroCursor.get(pet.id) || 0;
                    const [, icon] = zeroNeeds[cursor % zeroNeeds.length];
                    this.needZeroCursor.set(pet.id, cursor + 1);
                    if (!queue.some(item => item.icon === icon)) queue.push({ icon, threshold: 0 });
                    this.needZeroNextAt.set(pet.id, this.socialTime + 30);
                }
            }
            // A care action cancels pending reminders for the recovered need.
            queue = queue.filter(item => needs.find(need => need[1] === item.icon)![0] <= item.threshold);
            queue.sort((a, b) => a.threshold - b.threshold);
            this.needQueue.set(pet.id, queue);
            let bubble = this.needBubbles.get(pet.id);
            const recovered = bubble && previous && needs.some(([value, icon], index) => icon === bubble!.icon && value > previous[index]);
            if (bubble && (recovered || this.socialTime >= bubble.until || !isValid(bubble.node, true))) {
                if (isValid(bubble.node, true)) { bubble.node.active = false; bubble.node.destroy(); }
                this.needBubbles.delete(pet.id); bubble = undefined;
            }
            const visiblePage = this.page === 'home' || this.page === 'pet';
            if (!bubble && (!queue.length || !visiblePage)) continue;
            if (!bubble) {
                const nextItem = queue.shift()!;
                const icon = nextItem.icon;
                const urgent = nextItem.threshold <= 0;
                if (!this.bubbleLayer || !isValid(this.bubbleLayer, true)) {
                    this.bubbleLayer = this.uiNode(this.ui, '伙伴相遇气泡层', 0, 0, this.width, this.height);
                    this.bubbleLayer.setSiblingIndex(0);
                }
                const node = this.uiNode(this.bubbleLayer, '照顾需求-' + pet.id, 0, 0, 94, 94);
                const g = node.addComponent(Graphics);
                g.fillColor = this.color(urgent ? '#FFF1EC' : C.cream);
                g.strokeColor = this.color(urgent ? '#D96B52' : '#D9B88B'); g.lineWidth = urgent ? 4 : 3;
                g.roundRect(-47, -47, 94, 94, 26); g.fill(); g.stroke();
                g.moveTo(-10, -46); g.lineTo(0, -59); g.lineTo(12, -46); g.close(); g.fill();
                const image = this.uiNode(node, '照顾图标', 0, 0, 74, 74).addComponent(Sprite);
                image.sizeMode = Sprite.SizeMode.CUSTOM;
                void this.loadCareIcon(image, icon);
                this.intercept(node); this.pressFeedback(node);
                node.on(Node.EventType.TOUCH_END, () => {
                    const alreadySelected = this.page === 'pet' && this.petSelected && this.selected === pet.id;
                    this.selected = pet.id;
                    if (!alreadySelected) this.open('pet');
                }, this);
                bubble = { node, icon, until: this.socialTime + (urgent ? 2.6 : 2.0), urgent }; this.needBubbles.set(pet.id, bubble);
            }
            const world = actor.node.worldPosition.clone(); world.y += 1.1;
            const screen = this.worldCamera.worldToScreen(world, new Vec3());
            const uiWorld = this.uiCamera.screenToWorld(screen, new Vec3());
            const local = this.bubbleLayer!.getComponent(UITransform)!.convertToNodeSpaceAR(uiWorld);
            const minY = -this.height / 2 + 260, maxY = this.height / 2 - 500;
            const social = this.socialBubbles.some(b => b.actor === actor && b.until > this.socialTime);
            bubble.node.active = screen.z >= 0 && screen.z <= 1 && (this.page === 'home' || this.page === 'pet') && maxY > minY;
            bubble.node.setPosition(Math.max(-this.width / 2 + 65, Math.min(this.width / 2 - 65, local.x)),
                Math.max(minY, Math.min(maxY, local.y + (social ? 135 : 70))), 0);
        }
        this.needHistory.forEach((_, id) => {
            if (!alive.has(id)) {
                this.needHistory.delete(id); this.needQueue.delete(id);
                this.needZeroNextAt.delete(id); this.needZeroCursor.delete(id);
            }
        });
        this.needBubbles.forEach((bubble, id) => {
            if (alive.has(id)) return;
            if (isValid(bubble.node, true)) { bubble.node.active = false; bubble.node.destroy(); }
            this.needBubbles.delete(id);
        });
    }

    private updateSocialBubbles() {
        this.socialBubbles = this.socialBubbles.filter(bubble => {
            if (!isValid(bubble.node, true)) return false;
            if (!isValid(bubble.actor.node, true) || !bubble.actor.node.active || bubble.actor.pet.adventuring || bubble.actor.pet.dead || bubble.actor.pet.lost || bubble.actor.dying || this.socialTime >= bubble.until) { bubble.node.destroy(); return false; }
            const world = bubble.actor.node.worldPosition.clone(); world.y += 1.1;
            const screen = this.worldCamera.worldToScreen(world, new Vec3());
            const uiWorld = this.uiCamera.screenToWorld(screen, new Vec3());
            const local = this.bubbleLayer!.getComponent(UITransform)!.convertToNodeSpaceAR(uiWorld);
            const x = local.x + bubble.side * 96, y = local.y + 20;
            const minY = -this.height / 2 + 230, maxY = this.height / 2 - 335;
            bubble.node.active = screen.z >= 0 && screen.z <= 1 && this.page === 'home' && maxY > minY;
            bubble.node.setPosition(Math.max(-this.width / 2 + 98, Math.min(this.width / 2 - 98, x)), Math.max(minY, Math.min(maxY, y)), 0);
            return true;
        });
    }

    /** P1 庭院闪光金蝴蝶 / 神秘藏宝土堆 3D 交互彩蛋 */
    public spawnYardBonus(kind?: 'butterfly' | 'mound') {
        if (!this.world || !isValid(this.world, true)) return null;
        const chosen: 'butterfly' | 'mound' = kind || (Math.random() < 0.55 ? 'butterfly' : 'mound');
        const id = this.yardBonusNextId++;
        const x = this.yardPanX + (Math.random() - 0.5) * 6.5;
        const z = this.yardPanZ + (Math.random() - 0.5) * 6.5;
        const cx = Math.max(this.yardMinX + 1.2, Math.min(this.yardMaxX - 1.2, x));
        const cz = Math.max(this.yardMinZ + 1.2, Math.min(this.yardMaxZ - 1.2, z));
        const root = new Node('庭院彩蛋-' + chosen + '-' + id);
        root.layer = Layers.Enum.DEFAULT;
        this.world.addChild(root);
        root.setPosition(cx, 0, cz);
        let wings: [Node, Node] | undefined;
        if (chosen === 'butterfly') {
            this.shape(root, 'sphere', '#FFF4A3', [0, 0.65, 0], [0.12, 0.12, 0.24]);
            const wl = new Node('金蝶左翅'); wl.layer = Layers.Enum.DEFAULT; root.addChild(wl); wl.setPosition(-0.04, 0.66, 0);
            this.shape(wl, 'sphere', '#FFD44D', [-0.22, 0.04, 0.04], [0.36, 0.04, 0.28], [0, 12, 18]);
            this.shape(wl, 'sphere', '#FFF2A6', [-0.18, 0.04, -0.14], [0.24, 0.04, 0.20], [0, -14, 14]);
            const wr = new Node('金蝶右翅'); wr.layer = Layers.Enum.DEFAULT; root.addChild(wr); wr.setPosition(0.04, 0.66, 0);
            this.shape(wr, 'sphere', '#FFD44D', [0.22, 0.04, 0.04], [0.36, 0.04, 0.28], [0, -12, -18]);
            this.shape(wr, 'sphere', '#FFF2A6', [0.18, 0.04, -0.14], [0.24, 0.04, 0.20], [0, 14, -14]);
            wings = [wl, wr];
        } else {
            // 神秘闪光藏宝土堆
            this.shape(root, 'sphere', '#A66F42', [0, 0.10, 0], [0.68, 0.26, 0.62]);
            this.shape(root, 'sphere', '#8A5832', [0.14, 0.14, 0.10], [0.34, 0.18, 0.30]);
            this.shape(root, 'box', '#FFE04D', [0, 0.42, 0], [0.30, 0.06, 0.06]);
            this.shape(root, 'box', '#FFE04D', [0, 0.42, 0], [0.06, 0.30, 0.06]);
            this.shape(root, 'box', '#FFF9CC', [0, 0.42, 0], [0.06, 0.06, 0.30]);
        }
        const entry = { id, kind: chosen, node: root, wings, x: cx, z: cz, phase: Math.random() * Math.PI * 2, expiresAt: Date.now() + 26000 };
        this.yardBonuses.push(entry);
        return entry;
    }

    public collectYardBonus(id: number): boolean {
        const idx = this.yardBonuses.findIndex(b => b.id === id);
        if (idx === -1) return false;
        const b = this.yardBonuses.splice(idx, 1)[0];
        // 播放专属交互工具特效：捕蝶网挥网 / 铲子挖宝！
        const fxPos = new Vec3(
            isValid(b.node, true) ? b.node.position.x : b.x,
            b.kind === 'butterfly' ? 0.65 : 0.20,
            isValid(b.node, true) ? b.node.position.z : b.z,
        );
        this.playToolFx(b.kind === 'butterfly' ? 'net' : 'shovel', fxPos);
        if (isValid(b.node, true)) { b.node.active = false; b.node.destroy(); }
        const now = Date.now();
        this.yardBonusCombo = now <= this.yardBonusComboUntil ? Math.min(3, this.yardBonusCombo + 1) : 1;
        this.yardBonusComboUntil = now + 45000;
        const mult = this.yardBonusCombo >= 3 ? 2.0 : this.yardBonusCombo === 2 ? 1.5 : 1.0;
        const coins = Math.round((35 + Math.floor(Math.random() * 40)) * mult);
        const critGems = Math.random() < 0.28 ? Math.round((5 + Math.floor(Math.random() * 7)) * mult) : 0;
        const c = this.dailyCandidate();
        c.coins = Math.min(100000000, c.coins + coins);
        if (critGems > 0) c.gems = Math.min(100000000, c.gems + critGems);
        recordAchievement(c.achievements!, 'yardBonus');
        if (!this.commitShop(c)) return false;
        SoundManager.playSfx('happy');
        this.renderHeader();
        // 让庭院所有存活小猫小狗一起开心跳跃欢呼！
        const cheer = b.kind === 'butterfly' ? '抓到金蝴蝶啦！' : '挖出大宝藏啦！';
        this.actors.forEach((a, i) => {
            if (a.pet.dead || a.pet.lost || a.pet.adventuring || a.dying) return;
            a.timer = -1.5;
            if (i < 2) this.showSocialBubble(a, i === 0 ? -1 : 1, cheer);
        });
        const rewards: RewardGrantItem[] = [{ kind: 'coins', amount: coins }];
        if (critGems > 0) rewards.push({ kind: 'gems', amount: critGems });
        const tag = this.yardBonusCombo > 1 ? `连击 ×${this.yardBonusCombo} 暴击` : (b.kind === 'butterfly' ? '捕捉金蝴蝶' : '庭院挖宝');
        this.showRewardToast(rewards, tag);
        return true;
    }

    private updateYardBonuses(dt: number) {
        if (!this.yardBonuses.length) return;
        const now = Date.now();
        const show = this.page === 'home';
        this.yardBonuses = this.yardBonuses.filter(b => {
            if (!isValid(b.node, true) || now >= b.expiresAt) {
                if (isValid(b.node, true)) { b.node.active = false; b.node.destroy(); }
                return false;
            }
            b.node.active = show;
            if (!show) return true;
            b.phase += dt;
            if (b.kind === 'butterfly') {
                // 自然 8 字形花间飞舞：按真实瞬时速度朝向飞行，配合优雅振翅，不再原地转圈！
                const t = b.phase;
                const bx = b.x + Math.sin(t * 0.95) * 0.95;
                const bz = b.z + Math.sin(t * 1.90) * 0.44;
                const by = 0.56 + Math.sin(t * 5.2) * 0.11;
                const vx = Math.cos(t * 0.95) * 0.95 * 0.95;
                const vz = Math.cos(t * 1.90) * 0.44 * 1.90;
                const yaw = Math.atan2(vx, vz) * 180 / Math.PI;
                const bank = Math.max(-18, Math.min(18, -vx * 14));
                b.node.setPosition(bx, by, bz);
                b.node.setRotationFromEuler(8, yaw, bank);
                if (b.wings) {
                    const flap = Math.sin(t * 16.5) * 42;
                    b.wings[0].setRotationFromEuler(0, 0, flap);
                    b.wings[1].setRotationFromEuler(0, 0, -flap);
                }
            } else {
                const s = 1 + Math.sin(b.phase * 5.2) * 0.10;
                b.node.setScale(s, s, s);
                b.node.setRotationFromEuler(0, (b.phase * 45) % 360, 0);
            }
            return true;
        });
    }

    /** 昼夜交替系统（3 分钟白天 ☀️ ↔ 2 分钟夜晚 🌙）+ 深夜偷猫偷狗贼危机事件 */
    public setNightMode(night: boolean) {
        this.isNight = night;
        this.dayNightClock = night ? 185 : 10;
        this.nightBlend = night ? 1 : 0;
        if (!night) this.thiefTriggeredThisNight = false;
        this.applyDayNightVisuals();
    }

    private applyDayNightVisuals() {
        const b = this.nightBlend;
        // 只染真实背景美术与庭院家具，正文、按钮和货币栏保持原色，避免夜间界面发黑发脏。
        const tint = (node: Node | null | undefined, indoor = false) => {
            if (!node || !isValid(node, true)) return;
            const sprite = node.getComponent(Sprite);
            if (sprite) sprite.color = new Color(
                Math.round(255 - b * (indoor ? 48 : 132)),
                Math.round(255 - b * (indoor ? 42 : 116)),
                Math.round(255 - b * (indoor ? 18 : 66)), 255);
        };
        tint(this.recruitBackground, true);
        tint(this.sheet?.getChildByName('图鉴正式大底板'), true);
        tint(this.sheet?.getChildByName('宠物主页底板'), true);
        tint(this.sportBgNode, true);
        this.advBgContainer?.children.forEach(n => tint(n, false));
        if (this.backgroundSprite && isValid(this.backgroundSprite.node, true)) {
            const r = Math.round(255 - b * 132);
            const g = Math.round(255 - b * 116);
            const bl = Math.round(255 - b * 66);
            this.backgroundSprite.color = new Color(r, g, bl, 255);
        }
        // 同步轻染庭院 3D 家具贴图材质，避免夜晚草地变暗时家具发白刺眼
        if (this.materials && this.materials.size > 0 && typeof Color === 'function') {
            const furnColor = new Color(
                Math.round(255 - b * 76),
                Math.round(255 - b * 68),
                Math.round(255 - b * 38),
                255,
            );
            this.materials.forEach((mat, key) => {
                if (key.startsWith('furn:mat:')) mat.setProperty('mainColor', furnColor);
            });
        }
        if (this.sunLight && isValid(this.sunLight, true)) {
            this.sunLight.illuminance = 42000 - b * 20000;
            this.sunLight.color = new Color(
                Math.round(255 - b * 64),
                Math.round(242 - b * 30),
                Math.round(219 + b * 36),
                255,
            );
        }
        this.refreshDayNightBadge();
    }

    private refreshDayNightBadge() {
        if (!this.ui || !isValid(this.ui, true)) return;
        const show = this.isYardCameraPage() && !this.dialog && !this.gmPanel;
        if (!show) {
            if (this.dayNightBadge && isValid(this.dayNightBadge, true)) this.dayNightBadge.active = false;
            return;
        }
        if (!this.dayNightBadge || !isValid(this.dayNightBadge, true)) {
            const pill = this.uiNode(this.ui, '昼夜状态牌', 0, 0, 152, 46);
            this.dayNightBadge = pill;
            const g = pill.addComponent(Graphics);
            g.fillColor = new Color(46, 52, 86, 200);
            g.roundRect(-76, -23, 152, 46, 23); g.fill();
            g.lineWidth = 2.5; g.strokeColor = new Color(255, 230, 168, 220);
            g.roundRect(-76, -23, 152, 46, 23); g.stroke();
            const lbl = this.text(pill, '☀ 白天', 0, 0, 140, 32, 20, '#FFF8DF');
            lbl.isBold = true; lbl.node.name = '昼夜文字';
            this.intercept(pill);
        }
        this.dayNightBadge.active = true;
        const shielded = this.isNight && Date.now() < this.nightShieldUntil;
        const lbl = this.dayNightBadge.getChildByName('昼夜文字')?.getComponent(Label);
        if (lbl) lbl.string = this.isNight ? (shielded ? '🌙 护院中' : '🌙 夜晚') : '☀ 白天';
        const bounds = this.chromeBounds();
        const bottomOffset = this.page === 'pet' ? 680 : this.page === 'layout' ? 405 : 225;
        this.dayNightBadge.setPosition(bounds.left + 98, bounds.bottom + bottomOffset, 0);
    }

    private updateDayNight(dt: number) {
        if (!this.isYardCameraPage()) {
            this.applyDayNightVisuals();
            return;
        }
        this.dayNightClock = (this.dayNightClock + dt) % 300;
        const nextNight = this.dayNightClock >= 180;
        if (nextNight !== this.isNight) {
            this.isNight = nextNight;
            if (this.isNight) {
                this.thiefTriggeredThisNight = false;
                if (this.page === 'home') this.toast('🌙 夜幕降临，小心深夜偷猫偷狗贼出没！');
            } else {
                if (this.page === 'home') this.toast('☀ 天亮啦，庭院又迎来了温暖阳光！');
            }
        }
        const target = this.isNight ? 1 : 0;
        if (Math.abs(this.nightBlend - target) > 0.002) {
            this.nightBlend += Math.sign(target - this.nightBlend) * Math.min(Math.abs(target - this.nightBlend), dt * 0.25);
            this.applyDayNightVisuals();
        } else {
            this.nightBlend = target;
            this.applyDayNightVisuals();
        }
        // 夜晚进行约 35 秒后触发一次「深夜偷猫偷狗贼」危机事件
        if (this.isNight && !this.thiefTriggeredThisNight && this.dayNightClock >= 215 && this.page === 'home' && !this.dialog && Date.now() >= this.nightShieldUntil) {
            this.thiefTriggeredThisNight = true;
            this.triggerNightThiefEvent();
        }
    }

    private nightEffect: {
        node: Node; age: number;
        blooms: Array<{ g: Graphics; start: number; x: number; y: number; kind: 'chrysanthemum' | 'ring' | 'willow'; color: Color; phase: number }>;
        sparks: Array<{ bloom: number; layer: 'main' | 'gold' | 'secondary' | 'trail' | 'burst'; angle: number; speed: number; life: number; delay: number; color: Color; size: number }>;
    } | null = null;
    private nightThiefTarget: number | null = null;
    private appHidden = false;
    private readonly nightFireworksCost = { currency: 'gems' as Currency, amount: 200 };

    private clearNightEffects() {
        if (this.nightEffect && isValid(this.nightEffect.node, true)) this.nightEffect.node.destroy();
        this.nightEffect = null;
        SoundManager.stopTransientSfx();
    }

    private playNightFireworks() {
        this.clearNightEffects();
        if (this.appHidden || !isValid(this.ui, true)) return;
        // 覆盖庭院夜空的大尺寸烟花容器；节点复用，所有阶段由活动时钟驱动，无异步排程。
        const root = this.uiNode(this.ui, '庭院烟花', 0, 20, 1020, 1320);
        const fx: NonNullable<Main['nightEffect']> = { node: root, age: 0, blooms: [], sparks: [] };
        const kinds = ['chrysanthemum', 'ring', 'willow', 'ring', 'chrysanthemum', 'willow'] as const;
        const gold = new Color(255, 214, 118, 255);
        const palettes = [
            { main: '#FF85B3', light: '#FFC2DC', dark: '#FF4785' }, // 樱粉
            { main: '#7EE8FF', light: '#C2F4FF', dark: '#38C4FF' }, // 冰蓝
            { main: '#FFD46B', light: '#FFECB8', dark: '#FFB726' }, // 鎏金
            { main: '#C4A3FF', light: '#E3D1FF', dark: '#8E66FF' }, // 霓紫
            { main: '#FFA97A', light: '#FFD4B8', dark: '#FF7838' }, // 暖橙
            { main: '#FF96C2', light: '#FFE6A8', dark: '#FF5E7E' }, // 压轴金粉
        ];
        const starts = [0, 0.52, 1.12, 1.82, 2.22, 2.75];
        const xs = [-255, 240, -25, -235, 245, 5];
        const ys = [195, 365, 290, 455, 215, 390];
        for (let bloom = 0; bloom < 6; bloom++) {
            const n = this.uiNode(root, '烟花画层-' + bloom, 0, 0, 1020, 1320);
            const palette = palettes[bloom];
            const color = this.color(palette.main);
            const colorLight = this.color(palette.light);
            const colorDark = this.color(palette.dark);
            const isFinale = bloom === 5;
            const scaleBoost = isFinale ? 1.18 : 1.0;
            fx.blooms.push({
                g: n.addComponent(Graphics),
                start: starts[bloom],
                x: xs[bloom],
                y: ys[bloom],
                kind: kinds[bloom],
                color,
                phase: Math.random() * 0.4,
            });
            // 5 层饱满粒子：主瓣 (36)、金丝流苏 (22)、二次子烟花 (16)、升空火星尾迹 (22)、核心爆闪 (18)
            for (const layer of ['main', 'gold', 'secondary', 'trail', 'burst'] as const) {
                let count = 0, baseSpeed = 0, baseLife = 0, baseDelay = 0, particleColor = color;
                if (layer === 'main') {
                    count = isFinale ? 42 : 36;
                    baseSpeed = 325 * scaleBoost;
                    baseLife = kinds[bloom] === 'willow' ? 2.25 : 1.68;
                    baseDelay = 0;
                } else if (layer === 'gold') {
                    count = isFinale ? 26 : 22;
                    baseSpeed = 195 * scaleBoost;
                    baseLife = 2.45;
                    baseDelay = 0.1;
                    particleColor = gold;
                } else if (layer === 'secondary') {
                    count = 16;
                    baseSpeed = 108 * scaleBoost;
                    baseLife = 0.98;
                    baseDelay = 0.78;
                } else if (layer === 'trail') {
                    count = 22;
                    baseSpeed = 42;
                    baseLife = 0.62;
                    baseDelay = 0;
                    particleColor = colorLight;
                } else if (layer === 'burst') {
                    count = 18;
                    baseSpeed = 395 * scaleBoost;
                    baseLife = 1.05;
                    baseDelay = 0;
                    particleColor = colorDark;
                }
                for (let i = 0; i < count; i++) {
                    const baseAngle = layer === 'trail'
                        ? (i / count)
                        : (i / count) * Math.PI * 2 + bloom * 0.37;
                    let speed = baseSpeed + (Math.random() - 0.5) * (layer === 'burst' ? 95 : 36);
                    if (layer === 'main') speed += (i % 3) * 24;
                    else if (layer === 'gold') speed += (i % 4) * 28;
                    else if (layer === 'secondary') speed += (i % 3) * 16;

                    fx.sparks.push({
                        bloom, layer,
                        angle: baseAngle,
                        speed: Math.max(8, speed),
                        life: baseLife + (Math.random() - 0.5) * 0.22,
                        delay: layer === 'trail' ? (i / count) * 0.58 : baseDelay,
                        color: particleColor,
                        size: isFinale ? 1.15 : 1.0,
                    });
                }
            }
        }
        this.nightEffect = fx;
        SoundManager.playSfx('fireworks');
    }

    private updateNightFireworks(dt: number) {
        const fx = this.nightEffect;
        if (!fx) return;
        if (this.appHidden || this.page !== 'home' || !isValid(fx.node, true)) { this.clearNightEffects(); return; }
        fx.age += dt;
        if (fx.age >= 6.6) { this.clearNightEffects(); return; }
        const launchTime = 0.68;
        const launchY = -340;
        const white = new Color(255, 250, 224, 255);
        for (const b of fx.blooms) {
            const g = b.g, age = fx.age - b.start;
            g.clear();
            if (age < 0) continue;
            const dot = (x: number, y: number, r: number, color: Color, alpha: number) => {
                if (Math.abs(x) + r > 495 || y + r > 660 || y - r < -420) return;
                g.fillColor = new Color(color.r, color.g, color.b, Math.round(Math.max(0, Math.min(255, alpha))));
                g.circle(x, y, r); g.fill();
            };
            if (age < launchTime) {
                // 升空彗尾轨迹，带外层柔光与亮白火头
                for (let j = 11; j >= 0; j--) {
                    const p = Math.max(0, (age - j * 0.02) / launchTime);
                    const x = b.x + 54 * Math.sin(p * Math.PI + b.phase) * (1 - p);
                    const y = launchY + (b.y - launchY) * (1 - Math.pow(1 - p, 1.48));
                    const k = 1 - j / 13;
                    dot(x, y, j === 0 ? 9.5 : 5.4 * k, j === 0 ? white : b.color, 255 * k);
                    if (j === 0) {
                        dot(x, y, 22, b.color, 72);
                        dot(x, y, 38, b.color, 28);
                    }
                }
                continue;
            }
            const t = age - launchTime;
            // 绽放瞬间大气光晕 + 冲击光环 + 亮白核
            if (t < 0.32) {
                const p = t / 0.32;
                const inv = 1 - p;
                dot(b.x, b.y, 44 + t * 480, b.color, 68 * inv * inv);
                dot(b.x, b.y, 24 + t * 230, b.color, 115 * inv);
                dot(b.x, b.y, 18 * inv + 3, white, 255 * inv);
                const ringR = 28 + p * 230;
                if (Math.abs(b.x) + ringR <= 495 && b.y + ringR <= 660 && b.y - ringR >= -420) {
                    g.strokeColor = new Color(255, 246, 204, Math.round(155 * inv));
                    g.lineWidth = Math.max(1.2, 4.5 * inv);
                    g.circle(b.x, b.y, ringR);
                    g.stroke();
                }
            }
        }
        // 渲染所有粒子层（主瓣、金丝、二次子烟花、升空火星尾迹、核心爆闪）
        for (const s of fx.sparks) {
            const b = fx.blooms[s.bloom];
            const isTrail = s.layer === 'trail';
            const isBurst = s.layer === 'burst';
            const t = isTrail
                ? fx.age - b.start - s.delay
                : fx.age - b.start - launchTime - s.delay;
            if (t < 0 || t >= s.life) continue;
            const g = b.g;
            const secondary = s.layer === 'secondary', gold = s.layer === 'gold';
            const sz = s.size || 1;

            // ===== Trail 层（升空火星尾迹）：沿真实发射轨迹散落的暖色火星 =====
            if (isTrail) {
                const p0 = Math.min(1, s.delay / launchTime);
                const startX = b.x + 54 * Math.sin(p0 * Math.PI + b.phase) * (1 - p0);
                const startY = launchY + (b.y - launchY) * (1 - Math.pow(1 - p0, 1.48));
                const spreadAngle = (s.angle - 0.5) * 2.4;
                const x = startX + Math.sin(spreadAngle * 6 + b.phase) * s.speed * t;
                const y = startY - 38 * t - 42 * t * t;
                const fade = Math.pow(1 - t / s.life, 1.2);
                const r = (3.8 * (1 - t / s.life) + 0.9) * sz;
                if (Math.abs(x) > 490 || y > 655 || y < -415) continue;
                g.fillColor = new Color(s.color.r, s.color.g, s.color.b, Math.round(215 * fade));
                g.circle(x, y, r); g.fill();
                g.fillColor = new Color(s.color.r, s.color.g, s.color.b, Math.round(75 * fade));
                g.circle(x, y, r * 2.1); g.fill();
                continue;
            }

            // ===== Burst 层（爆炸高光星芒）：快速放射扩散 + 强烈闪烁 =====
            if (isBurst) {
                const spread = s.speed * (1 - Math.exp(-t * 2.1)) / 2.1;
                const x = b.x + Math.cos(s.angle) * spread;
                const y = b.y + Math.sin(s.angle) * spread - 42 * t * t;
                const fade = Math.pow(1 - t / s.life, 0.55) * Math.exp(-t * 0.9);
                const flare = 0.65 + 0.35 * Math.sin(t * 26 + s.angle * 3);
                const r = (5.0 * (1 - t / s.life) + 1.1) * sz;
                if (Math.abs(x) > 490 || y > 655 || y < -415) continue;
                g.fillColor = new Color(s.color.r, s.color.g, s.color.b, Math.round(90 * fade * flare));
                g.circle(x, y, r * 2.1); g.fill();
                g.fillColor = new Color(s.color.r, s.color.g, s.color.b, Math.round(255 * fade * flare));
                g.circle(x, y, r); g.fill();
                if (t < 0.36) {
                    g.fillColor = new Color(255, 250, 224, Math.round(235 * (1 - t / 0.36) * fade));
                    g.circle(x, y, r * 0.65); g.fill();
                }
                continue;
            }

            // ===== 主瓣 / 金丝流苏 / 二次子烟花 =====
            const cx = b.x + (secondary ? Math.cos(s.angle * 3) * 148 : 0);
            const cy = b.y + (secondary ? Math.sin(s.angle * 3) * 102 - 34 : 0);
            const point = (u: number) => {
                const d = s.speed * (1 - Math.exp(-u * 1.55)) / 1.55;
                const ring = b.kind === 'ring' && !secondary && !gold;
                const willow = b.kind === 'willow' && !secondary;
                const dx = Math.cos(s.angle) * d;
                const dy = Math.sin(s.angle) * d * (ring ? 0.45 : 1) - (willow ? 96 : 44) * u * u;
                return { x: cx + dx + (ring ? dy * 0.48 : 0), y: cy + dy };
            };
            const fade = Math.pow(1 - t / s.life, gold ? 0.78 : 0.62);
            const flicker = gold ? 0.55 + 0.45 * Math.pow(Math.sin(t * 18 + s.angle * 5), 2) : 1;
            const p = point(t);
            if (Math.abs(p.x) > 490 || p.y > 655 || p.y < -415) continue;
            const q = point(Math.max(0, t - (b.kind === 'willow' ? 0.28 : 0.13)));
            // 光晕拖尾
            g.strokeColor = new Color(s.color.r, s.color.g, s.color.b, Math.round(175 * fade * flicker));
            g.lineWidth = (gold ? 2.8 : secondary ? 3.4 : 4.8) * sz;
            g.moveTo(q.x, q.y); g.lineTo(p.x, p.y); g.stroke();
            // 外层柔和光晕
            const headR = (gold ? 3.6 : secondary ? 4.2 : 5.8) * sz;
            g.fillColor = new Color(s.color.r, s.color.g, s.color.b, Math.round(78 * fade * flicker));
            g.circle(p.x, p.y, headR * 2.0); g.fill();
            // 饱和亮核
            g.fillColor = new Color(s.color.r, s.color.g, s.color.b, Math.round(255 * fade * flicker));
            g.circle(p.x, p.y, headR); g.fill();
            // 高光白芯
            if (!gold && t < 0.42) {
                g.fillColor = new Color(255, 250, 224, Math.round(240 * (1 - t / 0.42)));
                g.circle(p.x, p.y, headR * 0.5); g.fill();
            }
        }
    }

    public triggerNightThiefEvent(preferredPetId?: number) {
        if (this.dialog || this.appHidden) return false;
        const candidates = this.data.pets.filter(p => !p.dead && !p.lost && !p.adventuring);
        if (!candidates.length) return false;
        const target = (typeof preferredPetId === 'number' ? candidates.find(p => p.id === preferredPetId) : null)
            || candidates[Math.floor(Math.random() * candidates.length)];
        const name = this.petDisplayName(target.id);
        const kind = BREEDS[target.id]?.kind === 'dog' ? '狗' : '猫';
        SoundManager.playSfx('alarm');
        this.nightThiefTarget = target.id;
        this.showDialog(
            '🚨 深夜偷宠警报！',
            `偷${kind}贼盯上了「${name}」！\n不及时驱赶，伙伴可能被抓走离世！\n看广告请保安：驱赶并获80金币\n本晚护院，免受偷宠贼侵扰\n放烟花：${this.nightFireworksCost.amount}钻石，立即驱赶`,
            [
                { title: '看广告请保安', run: () => this.watchNightGuardAd(target.id) },
                { title: '烟花驱赶', cost: this.nightFireworksCost, run: () => this.scareNightThiefWithGems(target.id) },
            ],
        );
        // 若玩家直接点右上角 × 关闭放任不管，触发偷宠后果（55% 被抓走离世 / 45% 逃脱重伤）
        const closeBtn = this.dialog?.getChildByName('通用弹窗面板')?.getChildByName('商店素材-close');
        if (closeBtn) {
            closeBtn.off(Node.EventType.TOUCH_END);
            this.shopButton(closeBtn, () => this.resolveNightThiefIgnore(target.id));
        }
        return true;
    }

    public watchNightGuardAd(petId: number) {
        if (this.rewardedVideoPending) { this.toast('广告播放中，请勿重复请求'); return; }
        this.requestRewardedAd(() => {
            const c = this.dailyCandidate();
            c.coins = Math.min(100000000, c.coins + 80);
            recordAchievement(c.achievements!, 'nightGuard');
            if (!this.commitShop(c)) return;
            this.nightShieldUntil = Date.now() + 180000;
            this.closeDialog();
            this.renderHeader();
            this.refreshDayNightBadge();
            SoundManager.playSfx('happy');
            this.toast(`🛡 保安立刻赶跑了偷宠贼！护住了「${this.petDisplayName(petId)}」（+80金币，整晚护院生效）`);
        }, '广告未完整观看，小偷还在庭院外徘徊！');
    }

    private scareNightThiefWithGems(petId: number) {
        if (this.appHidden || this.nightThiefTarget !== petId) return;
        const pet = this.data.pets.find(p => p.id === petId);
        if (!pet || pet.dead || pet.lost) return;
        const cost = this.nightFireworksCost;
        if (this.data.gems < cost.amount) { this.toast(`钻石不足 ${cost.amount}，可点击「看广告请保安」免费驱赶！`); return; }
        const c = this.dailyCandidate();
        c.gems -= cost.amount;
        const t = c.pets.find(p => p.id === petId);
        if (t && !t.dead) t.joy = Math.min(100, t.joy + 15);
        recordAchievement(c.achievements!, 'nightGuard');
        if (!this.commitShop(c)) return;
        this.closeDialog();
        this.renderHeader();
        this.playNightFireworks();
        this.toast(`🎆 烟花吓跑了偷宠贼！「${this.petDisplayName(petId)}」平安无事！`);
    }

    public resolveNightThiefIgnore(petId: number, forceDeath = false) {
        this.closeDialog();
        const pet = this.data.pets.find(p => p.id === petId);
        if (!pet || pet.dead || pet.lost) return;
        if (forceDeath || Math.random() < 0.55) {
            this.triggerPetDeath(pet, '深夜遭遇偷猫偷狗贼');
        } else {
            pet.health = Math.max(12, pet.health - 35);
            pet.joy = Math.max(5, pet.joy - 25);
            pet.injured = true;
            this.dirty = true;
            this.persist();
            void this.refreshPetAppearance(pet.id);
            SoundManager.playSfx('sick');
            this.toast(`「${this.petDisplayName(pet.id)}」拼命挣脱了偷宠贼，但受了重伤，快给它治疗！`);
        }
    }

    // ===== 萌宠运动训练营（绘本木框大厅 + 5 大专属实景地图 3D 实时赛场 + 3D AI 同场竞技） =====
    private sportPetId = 0;
    private sportBgNode: Node | null = null;
    private sportBgKey = '';
    private sportWorldRoot: Node | null = null;
    private sportMatch: {
        sportId: SportId;
        petId: number;
        rivalIds: number[];
        cupTier: number;
        powerRatio: number;
        timeLeft: number;
        totalTime: number;
        finished: boolean;
        playerDist: number;
        rivalDists: number[];
        score: number;
        targetScore: number;
        combo: number;
        boostCharge: number;
        boostTimer: number;
        jumpPhase: number;
        rivalJumpPhases: number[];
        rivalNextHurdle: number[];
        tripTimer: number;
        holding: boolean;
        swimCharge: number;
        swimCooldown: number;
        swimSplashTimer: number;
        swimSurgeTimer: number;
        swimChokeTimer: number;
        swimRipples: Node[];
        tugPos: number;
        tugRecoil: number;
        rivalSurgeTimer: number;
        rivalSurgeActive: boolean;
        hurdles: Array<{ z: number; node: Node; cleared: boolean; hit: boolean }>;
        hurdleSpawnAt: number;
        frisbees: Array<{ lane: number; y: number; z: number; speed: number; node: Node; caught: boolean }>;
        frisbeeSpawnAt: number;
        aiFrisbees: Array<{ aiIdx: number; targetX: number; targetZ: number; x: number; y: number; z: number; speed: number; node: Node; caught: boolean; willCatch: boolean }>;
        aiFrisbeeSpawnAt: number;
        aiFrisbeeScores: number[];
        aiFrisbeeTargetX: number[];
        splashes: Array<{ node: Node; vx: number; vy: number; vz: number; age: number; life: number }>;
        playerLane: number;
        player3D: Actor | null;
        rivals3D: Actor[];
        rope3D: Node | null;
        ribbon3D: Node | null;
        boostRing3D: Node | null;
        timerLbl: Label | null;
        scoreLbl: Label | null;
        feedbackLbl: Label | null;
        feedbackUntil: number;
        gaugeFill: Graphics | null;
        warnLbl: Label | null;
    } | null = null;

    private sportHubRefs: {
        slots: Array<{ petId: number; ring: Node; tagLbl: Label }>;
        statLine1: Label;
        statLine2: Label;
        cardPowerLbls: Array<{ sportId: SportId; pwrLbl: Label }>;
    } | null = null;

    private ensureSportsSave(): PetSportsSave {
        if (!this.data.sports) this.data.sports = newPetSportsSave();
        return this.data.sports;
    }

    private getSortedAliveSportPets(): Pet[] {
        const sports = this.ensureSportsSave();
        return this.data.pets
            .filter(p => !p.dead && !p.lost)
            .sort((a, b) => {
                const pa = calcPetOverallSportPower(BREEDS[a.id].rarity, a.star, getOrCreatePetSportProfile(sports, a.id), false);
                const pb = calcPetOverallSportPower(BREEDS[b.id].rarity, b.star, getOrCreatePetSportProfile(sports, b.id), false);
                return pb - pa || b.star - a.star;
            });
    }

    private ensureValidSportPet(): Pet | null {
        const sorted = this.getSortedAliveSportPets();
        if (!sorted.length) return null;
        const found = sorted.find(p => p.id === this.sportPetId);
        if (found) return found;
        this.sportPetId = sorted[0].id;
        return sorted[0];
    }

    private ensureSportBackground(bgKey: string) {
        if (!this.background || !isValid(this.background, true)) return;
        this.background.active = true;
        if (this.backgroundSprite && isValid(this.backgroundSprite.node, true)) {
            this.backgroundSprite.node.active = false;
        }
        if (!this.sportBgNode || !isValid(this.sportBgNode, true)) {
            this.sportBgNode = new Node('运动赛场实景背景');
            this.sportBgNode.layer = this.backgroundLayer;
            this.background.addChild(this.sportBgNode);
            this.sportBgNode.addComponent(UITransform).setContentSize(this.width, this.height);
            const sp = this.sportBgNode.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
        }
        const size = view?.getVisibleSize ? view.getVisibleSize() : { width: this.width || 1080, height: this.height || 1920 };
        const cover = Math.max(size.width / 720, size.height / 1280);
        this.sportBgNode.getComponent(UITransform)!.setContentSize(720 * cover, 1280 * cover);
        this.sportBgNode.setPosition(0, 0, 0);
        this.sportBgNode.active = true;
        this.sportBgNode.setSiblingIndex(this.background.children.length - 1);
        if (this.sportBgKey !== bgKey || !this.sportBgNode.getComponent(Sprite)?.spriteFrame) {
            this.sportBgKey = bgKey;
            resources.load(`art/sports/${bgKey}/spriteFrame`, SpriteFrame, (e, f) => {
                if (!e && f && this.sportBgNode && isValid(this.sportBgNode, true) && this.sportBgKey === bgKey) {
                    const sp = this.sportBgNode.getComponent(Sprite);
                    if (sp && isValid(sp, true)) sp.spriteFrame = f;
                }
            });
        }
        this.applyDayNightVisuals();
    }

    private clearSportArena3D() {
        if (this.sportWorldRoot && isValid(this.sportWorldRoot, true)) {
            this.sportWorldRoot.removeFromParent();
            this.sportWorldRoot.destroy();
        }
        this.sportWorldRoot = null;
        if (this.sportBgNode && isValid(this.sportBgNode, true)) {
            this.sportBgNode.active = false;
        }
        if (this.page !== 'adventure' && this.backgroundSprite && isValid(this.backgroundSprite.node, true)) {
            this.backgroundSprite.node.active = true;
        }
    }

    private spawnSport3DPet(breedId: number, x: number, z: number, facingDeg: number, isPlayer: boolean, petOverride?: Pet, isSwim = false): Actor {
        const b = BREEDS[breedId];
        const petData = petOverride ? { ...petOverride } : this.makePet(breedId);
        const root = new Node((isPlayer ? '赛场我方3D-' : '赛场AI3D-') + b.name);
        root.layer = Layers.Enum.DEFAULT;
        this.sportWorldRoot!.addChild(root);
        root.setPosition(x, isSwim ? -0.46 : 0, z);
        const sc = this.petNodeScale * 1.42;
        root.setScale(sc, sc, sc);
        root.setRotationFromEuler(0, facingDeg, 0);
        const visual = new Node('重心摆动'); visual.layer = Layers.Enum.DEFAULT; root.addChild(visual);
        const fb = new Node('Fallback'); fb.layer = Layers.Enum.DEFAULT; visual.addChild(fb);
        this.shape(fb, 'sphere', b.color, [0, 0.64, -0.1], [1.42, 1.24, 1.5]);
        this.shape(fb, 'sphere', b.color, [0, 1.06, 0.54], [1.62, 1.46, 1.38]);
        // 陆地赛场显示脚底阴影 + 玩家金圈；泳池赛场不放陆地黑影，改用独立 3D 水花涟漪圈！
        if (!isSwim) {
            this.shape(root, 'cylinder', '#3E2C1C', [0, 0.02, 0], [1.15, 0.03, 1.15]);
            if (isPlayer) {
                this.shape(root, 'cylinder', '#FFE159', [0, 0.04, 0], [1.48, 0.04, 1.48]);
            }
        }
        const actor: Actor = {
            node: root, visual, pet: petData, target: root.position.clone(),
            timer: 0, walkAge: 0, phase: Math.random() * Math.PI * 2, speed: 0, idleTime: 0,
            lookYaw: 0, lookTilt: 0, lookTimer: 2, facing: facingDeg,
        };
        void this.attachPetModel(actor, fb);
        return actor;
    }

    private getSwimRippleMaterial(isPlayer: boolean): Material | null {
        const key = isPlayer ? 'sport:swim-ripple-player' : 'sport:swim-ripple-ai';
        const cached = this.materials.get(key);
        if (cached) return cached;
        if (typeof document === 'undefined') return null;
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 320;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.clearRect(0, 0, 256, 320);

        // 1) 极轻柔的透明水光晕（与手绘泳池无缝融合，绝无生硬实心块）
        const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 108);
        grad.addColorStop(0, 'rgba(235, 252, 255, 0.26)');
        grad.addColorStop(0.58, isPlayer ? 'rgba(255, 236, 130, 0.16)' : 'rgba(195, 244, 255, 0.14)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(128, 128, 108, 118, 0, 0, Math.PI * 2);
        ctx.fill();

        // 2) 手绘水彩风断续白浪涟漪弧（模仿背景手绘水波线条，柔和轻盈）
        ctx.lineCap = 'round';
        const drawArc = (rx: number, ry: number, a0: number, a1: number, lw: number, style: string) => {
            ctx.strokeStyle = style;
            ctx.lineWidth = lw;
            ctx.beginPath();
            ctx.ellipse(128, 126, rx, ry, 0, a0, a1);
            ctx.stroke();
        };
        const outerColor = isPlayer ? 'rgba(255, 232, 110, 0.78)' : 'rgba(255, 255, 255, 0.62)';
        drawArc(82, 92, -2.55, -0.58, 5.5, outerColor);
        drawArc(82, 92, 0.25, 1.15, 4.5, 'rgba(255, 255, 255, 0.55)');
        drawArc(82, 92, 2.00, 2.88, 4.5, 'rgba(255, 255, 255, 0.55)');
        // 内层细柔白浪
        drawArc(58, 66, -2.35, -0.78, 4.2, 'rgba(255, 255, 255, 0.78)');
        drawArc(62, 70, 0.45, 1.35, 3.2, 'rgba(255, 255, 255, 0.45)');
        drawArc(62, 70, 1.80, 2.68, 3.2, 'rgba(255, 255, 255, 0.45)');

        // 3) 身后渐隐 V 字细柔尾流波纹（自然拖尾，非生硬方块）
        const wakeL = ctx.createLinearGradient(104, 175, 70, 305);
        wakeL.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
        wakeL.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.strokeStyle = wakeL;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(106, 176);
        ctx.quadraticCurveTo(90, 240, 68, 302);
        ctx.stroke();

        const wakeR = ctx.createLinearGradient(152, 175, 186, 305);
        wakeR.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
        wakeR.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.strokeStyle = wakeR;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(150, 176);
        ctx.quadraticCurveTo(166, 240, 188, 302);
        ctx.stroke();

        // 中心几道轻柔横向尾波短弧
        for (let i = 0; i < 3; i++) {
            const wy = 204 + i * 32;
            const alpha = 0.52 - i * 0.15;
            const hw = 26 + i * 8;
            ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
            ctx.lineWidth = 4 - i * 0.8;
            ctx.beginPath();
            ctx.moveTo(128 - hw, wy);
            ctx.quadraticCurveTo(128, wy + 12, 128 + hw, wy);
            ctx.stroke();
        }

        const imgAsset = new ImageAsset(canvas);
        const tex = new Texture2D();
        tex.image = imgAsset;
        this.compositeTextures.set(key, tex);
        const mat = new Material();
        mat.initialize({ effectName: 'builtin-unlit', technique: 1, defines: { USE_TEXTURE: true } });
        mat.setProperty('mainTexture', tex);
        mat.setProperty('mainColor', this.color('#FFFFFF'));
        this.materials.set(key, mat);
        return mat;
    }

    private createSwimRipple3D(x: number, z: number, isPlayer: boolean): Node {
        const ring = new Node(isPlayer ? '我方3D水波涟漪' : 'AI3D水波涟漪');
        ring.layer = Layers.Enum.DEFAULT;
        this.sportWorldRoot!.addChild(ring);
        ring.setPosition(x, 0.04, z + 0.35);
        const mat = this.getSwimRippleMaterial(isPlayer);
        if (mat) {
            let mesh = this.meshes.get('sport:swim-ripple-quad');
            if (!mesh) {
                mesh = utils.createMesh(primitives.plane({ width: 2.35, length: 2.95, widthSegments: 1, lengthSegments: 1 }));
                this.meshes.set('sport:swim-ripple-quad', mesh);
            }
            const mr = ring.addComponent(MeshRenderer);
            mr.mesh = mesh;
            mr.setSharedMaterial(mat, 0);
            mr.shadowCastingMode = 0;
            mr.receiveShadow = 0;
        }
        return ring;
    }

    private animateSport3DActor(
        actor: Actor | null,
        dt: number,
        runSpeed: number,
        jumpY = 0,
        leanBackDeg = 0,
        jumpPhase = 0,
        mode: 'run' | 'swim' | 'frisbee' | 'tug' = 'run',
        extraTiltZ = 0,
    ) {
        if (!actor || !isValid(actor.node, true)) return;
        const speedMul = mode === 'swim'
            ? (2.2 + runSpeed * 0.95)
            : mode === 'tug'
                ? (2.0 + Math.min(2.6, runSpeed * 0.42))
                : (4.5 + runSpeed * 1.85);
        actor.walkAge = (actor.walkAge || 0) + dt * speedMul;
        const age = actor.walkAge;
        const rig = actor.rig;

        if (mode === 'swim') {
            // 游泳专属动作：半潜水中轻柔浮游、自然微微换气摆动、高抬头露鼻 + 舒畅狗刨划水！
            const waveBob = Math.sin(age * 1.3 + actor.phase) * 0.075;
            const roll = Math.sin(age * 1.55 + actor.phase) * 6.5;
            actor.visual.setPosition(0, jumpY + waveBob, 0);
            actor.visual.setScale(1, 1, 1);
            actor.visual.setRotationFromEuler(leanBackDeg + 12 + Math.sin(age * 1.3) * 2.5, 0, roll);
            if (rig) {
                const fl = -30 + Math.sin(age * 2.4) * 38;
                const fr = -30 - Math.sin(age * 2.4) * 38;
                const bl = 38 + Math.sin(age * 2.7) * 24;
                const br = 38 - Math.sin(age * 2.7) * 24;
                if (rig.legFL && isValid(rig.legFL, true)) rig.legFL.setRotationFromEuler(fl, 0, 8);
                if (rig.legFR && isValid(rig.legFR, true)) rig.legFR.setRotationFromEuler(fr, 0, -8);
                if (rig.legBL && isValid(rig.legBL, true)) rig.legBL.setRotationFromEuler(bl, 0, 6);
                if (rig.legBR && isValid(rig.legBR, true)) rig.legBR.setRotationFromEuler(br, 0, -6);
                if (rig.head && isValid(rig.head, true)) {
                    rig.head.setRotationFromEuler(-26 - leanBackDeg * 0.4, Math.sin(age * 1.2) * 7, -roll * 0.5);
                }
                if (rig.earL && isValid(rig.earL, true)) rig.earL.setRotationFromEuler(-6 + Math.sin(age * 2.2) * 5, 0, 6);
                if (rig.earR && isValid(rig.earR, true)) rig.earR.setRotationFromEuler(-6 - Math.sin(age * 2.2) * 5, 0, -6);
                if (rig.tail && isValid(rig.tail, true)) rig.tail.setRotationFromEuler(34, Math.sin(age * 2.2) * 24, 0);
                if (rig.shadow && isValid(rig.shadow, true)) rig.shadow.active = false;
                this.animateOutfitVfx(rig.outfitNode, this.socialTime);
                this.animateCoatVfx(rig.coatVfxNode, this.socialTime);
                this.animateInjuryNode(rig.injuryNode, this.socialTime);
            }
            return;
        }

        const airborne = jumpY > 0.08;
        if (mode === 'tug') {
            // 拔河专属动作：沉稳有力的“一二拉！”慢节拍发力后仰、四爪稳扎地面蹬力，彻底告别高频抽搐！
            const heave = Math.sin(age);
            const recoilPitch = extraTiltZ; // 复用参数传入点击拉绳时的单次顺滑后拽力道
            actor.visual.setPosition(0, 0.02 + Math.max(0, heave) * 0.035, (heave * 0.06) + recoilPitch * 0.008);
            actor.visual.setScale(1.03, 0.96, 1.02);
            actor.visual.setRotationFromEuler(leanBackDeg - heave * 6.5 - recoilPitch, 0, Math.sin(age * 0.5) * 3.2);
            if (rig) {
                const brace = heave * 9;
                if (rig.legFL && isValid(rig.legFL, true)) rig.legFL.setRotationFromEuler(-34 + brace, 0, 8);
                if (rig.legFR && isValid(rig.legFR, true)) rig.legFR.setRotationFromEuler(-34 + brace * 0.85, 0, -8);
                if (rig.legBL && isValid(rig.legBL, true)) rig.legBL.setRotationFromEuler(30 + brace, 0, 5);
                if (rig.legBR && isValid(rig.legBR, true)) rig.legBR.setRotationFromEuler(30 + brace * 0.85, 0, -5);
                if (rig.head && isValid(rig.head, true)) rig.head.setRotationFromEuler(6 - heave * 4, Math.sin(age * 0.5) * 5, 0);
                if (rig.earL && isValid(rig.earL, true)) rig.earL.setRotationFromEuler(-14, 0, 10);
                if (rig.earR && isValid(rig.earR, true)) rig.earR.setRotationFromEuler(-14, 0, -10);
                if (rig.tail && isValid(rig.tail, true)) rig.tail.setRotationFromEuler(32, Math.sin(age * 1.1) * 14, 0);
                if (rig.shadow && isValid(rig.shadow, true)) {
                    rig.shadow.active = true;
                    rig.shadow.setPosition(0, 0.02, -0.02);
                    rig.shadow.setScale(1.03, 1, 1.03);
                }
                this.animateOutfitVfx(rig.outfitNode, this.socialTime);
                this.animateCoatVfx(rig.coatVfxNode, this.socialTime);
                this.animateInjuryNode(rig.injuryNode, this.socialTime);
            }
            return;
        }

        // 奔跑 / 跨栏 / 飞盘：真实四足飞驰步态 + 呼吸弹性拉伸 + 68° 透视高跃弹大 + 耳朵弹性摆动！
        const bob = airborne ? 0 : Math.abs(Math.sin(age * 2.2)) * (runSpeed > 1.2 ? 0.18 : 0.08);
        actor.visual.setPosition(0, jumpY + bob, 0);
        if (airborne) {
            const leapPop = 1 + Math.min(1, jumpY / 3.5) * 0.34;
            actor.visual.setScale(leapPop, leapPop, leapPop);
        } else {
            const stretch = runSpeed > 1.2 ? (1 + Math.sin(age * 4.4) * 0.055) : (1 + Math.sin(age * 2.2) * 0.025);
            actor.visual.setScale(1 / Math.sqrt(stretch), stretch, 1.02);
        }
        const runLean = mode === 'frisbee' ? 4 : Math.min(13, runSpeed * 1.45);
        const jumpPitch = !airborne
            ? (runLean + Math.sin(age * 2.2) * 6)
            : (jumpPhase > 0 && jumpPhase < 0.5 ? -26 : jumpPhase >= 0.5 ? 16 : -20);
        const rollZ = airborne ? extraTiltZ * 0.6 : (extraTiltZ + Math.sin(age * 2.2) * (runSpeed > 1.2 ? 6 : 2));
        actor.visual.setRotationFromEuler(leanBackDeg + jumpPitch, 0, rollZ);

        if (rig) {
            const isMoving = runSpeed > 1.0;
            const strideAmp = isMoving ? 44 : 10;
            // 真实猫狗飞奔步态：前双爪略微错峰齐迈，后双腿同步反蹬！
            const fl = airborne ? -54 : Math.sin(age * 2.4) * strideAmp;
            const fr = airborne ? -48 : Math.sin(age * 2.4 + 0.45) * strideAmp;
            const bl = airborne ? 54 : Math.sin(age * 2.4 + Math.PI) * (strideAmp + 4);
            const br = airborne ? 48 : Math.sin(age * 2.4 + Math.PI + 0.45) * (strideAmp + 4);
            if (rig.legFL && isValid(rig.legFL, true)) rig.legFL.setRotationFromEuler(fl, 0, 0);
            if (rig.legFR && isValid(rig.legFR, true)) rig.legFR.setRotationFromEuler(fr, 0, 0);
            if (rig.legBL && isValid(rig.legBL, true)) rig.legBL.setRotationFromEuler(bl, 0, 0);
            if (rig.legBR && isValid(rig.legBR, true)) rig.legBR.setRotationFromEuler(br, 0, 0);
            if (rig.tail && isValid(rig.tail, true)) {
                const tailYaw = Math.sin(age * (mode === 'frisbee' ? 4.8 : 3.2)) * (mode === 'frisbee' ? 38 : 28);
                rig.tail.setRotationFromEuler(airborne ? 34 : 20, tailYaw, 0);
            }
            if (rig.head && isValid(rig.head, true)) {
                const headPitch = mode === 'frisbee' ? (airborne ? -28 : -22) : (airborne ? -14 : -4 + Math.sin(age * 2.4) * 5);
                rig.head.setRotationFromEuler(headPitch, Math.sin(age * 1.6) * 6, -rollZ * 0.25);
            }
            const earFlop = airborne ? -18 : Math.sin(age * 4.4) * (isMoving ? 14 : 4);
            if (rig.earL && isValid(rig.earL, true)) rig.earL.setRotationFromEuler(earFlop, 0, 5);
            if (rig.earR && isValid(rig.earR, true)) rig.earR.setRotationFromEuler(earFlop, 0, -5);
            if (rig.shadow && isValid(rig.shadow, true)) {
                rig.shadow.active = true;
                const sScale = Math.max(0.42, 1 - jumpY * 0.14);
                rig.shadow.setPosition(0, 0.02, -0.02);
                rig.shadow.setScale(sScale, 1, sScale);
            }
            // 同步驱动限定装扮动态特效（星辰皇冠/光翼/星环/幻彩皮毛粒子等），在赛场上同样炫酷流动！
            this.animateOutfitVfx(rig.outfitNode, this.socialTime);
            this.animateCoatVfx(rig.coatVfxNode, this.socialTime);
            this.animateInjuryNode(rig.injuryNode, this.socialTime);
        }
    }

    public watchSportEnergyDrinkAd() {
        if (this.rewardedVideoPending) { this.toast('广告播放中，请勿重复请求'); return; }
        const sports = this.ensureSportsSave();
        if (sports.energyBoostReady) { this.toast('⚡ 能量饮料已激活，本场比赛全属性 +25%！'); return; }
        this.requestRewardedAd(() => {
            const c = this.dailyCandidate();
            c.sports!.energyBoostReady = true;
            if (!this.commitShop(c)) return;
            SoundManager.playSfx('happy');
            this.toast('⚡ 喝下能量饮料！下一场比赛全属性 +25%！');
            if (this.page === 'sports' && !this.sportMatch) this.renderSportsHub();
        }, '广告未完整观看，未领取能量饮料');
    }

    private loadSlicedSportArt(node: Node, artPath: string, insetL: number, insetR: number, insetT: number, insetB: number) {
        const sp = node.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load(artPath + '/spriteFrame', SpriteFrame, (e, f) => {
            if (e || !f || !isValid(sp, true)) return;
            const cloned = f.clone();
            cloned.insetLeft = insetL; cloned.insetRight = insetR;
            cloned.insetTop = insetT; cloned.insetBottom = insetB;
            sp.spriteFrame = cloned;
            sp.type = Sprite.Type.SLICED;
        });
        return sp;
    }

    private sportArtBtn(parent: Node, name: string, artPath: string, x: number, y: number, w: number, h: number, label: string, fontSize: number, onClick: () => void, labelColor = '#572F13') {
        const btn = this.uiNode(parent, name, x, y, w, h);
        const sp = btn.addComponent(Sprite); sp.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load(artPath + '/spriteFrame', SpriteFrame, (e, f) => {
            if (e || !f || !isValid(sp, true)) return;
            sp.spriteFrame = f;
        });
        if (label) {
            const lbl = this.dailyText(btn, label, 0, 2, w - 20, h - 10, fontSize);
            lbl.color = this.color(labelColor);
        }
        this.intercept(btn); this.pressVisualFeedback(btn);
        btn.on(Node.EventType.TOUCH_END, onClick, this);
        return btn;
    }

    /** 竖屏透视三赛道 X 坐标：按赛道/泳道真实透视宽度精准居中（绝不压白线或浮标绳！） */
    private sportPerspectiveLaneX(lane: -1 | 0 | 1, z: number, isSwim = false): number {
        if (lane === 0) return 0;
        const t = Math.max(0, Math.min(1, (8.2 - z) / 9.2));
        const botX = isSwim ? 4.15 : 3.55;
        const topX = isSwim ? 2.45 : 2.15;
        return lane * (botX - t * (botX - topX));
    }

    private refreshSportsHubSelection() {
        const refs = this.sportHubRefs;
        if (!refs) { this.renderSportsHub(); return; }
        const pet = this.ensureValidSportPet();
        if (!pet) return;
        const sports = this.ensureSportsSave();
        const breed = BREEDS[pet.id];
        const rarity = RARITY_INFO[breed.rarity];
        const prof = getOrCreatePetSportProfile(sports, pet.id);
        const fiveStats = calcPetFiveSportStats(breed.rarity, pet.star, prof, pet.id);
        const overallPower = calcPetOverallSportPower(breed.rarity, pet.star, prof, sports.energyBoostReady);
        const rMult = raritySportMultiplier(breed.rarity).toFixed(2).replace(/\.00$/, '');

        for (const s of refs.slots) {
            const active = s.petId === pet.id;
            if (isValid(s.ring, true)) s.ring.active = active;
            if (isValid(s.tagLbl, true)) s.tagLbl.color = this.color(active ? '#C83F14' : '#573218');
        }
        if (isValid(refs.statLine1, true)) {
            refs.statLine1.string = `${this.petDisplayName(pet.id)} [${rarity.label} ×${rMult}]  ★${pet.star}/60 · 运动Lv.${prof.level} · 总战力 ${overallPower}`;
        }
        if (isValid(refs.statLine2, true)) {
            refs.statLine2.string = `速度 ${fiveStats.speed}    弹跳 ${fiveStats.jump}    敏捷 ${fiveStats.agility}    耐力 ${fiveStats.stamina}    力量 ${fiveStats.power}`;
        }
        for (const cp of refs.cardPowerLbls) {
            if (!isValid(cp.pwrLbl, true)) continue;
            const cleared = sports.cupCleared[cp.sportId] || 0;
            const nextTier = Math.min(MAX_CUP_TIER, cleared + 1);
            const cup = CUP_LEAGUES[nextTier - 1];
            const myPower = calcPetSportPower(breed.rarity, pet.star, prof, cp.sportId, sports.energyBoostReady);
            cp.pwrLbl.string = `战力 ${myPower} vs ${cup.targetPower} · 通关 ${cleared}/${MAX_CUP_TIER}`;
            cp.pwrLbl.color = this.color(myPower >= cup.targetPower ? '#2E8544' : '#C2532B');
        }
    }

    public renderSportsHub() {
        if (!this.sheet || !isValid(this.sheet, true)) return;
        this.sportMatch = null;
        this.sportHubRefs = null;
        this.sportHubRefs = null;
        this.clearSportArena3D();
        this.ensureSportBackground('bg-hub');
        this.sheet.removeAllChildren();
        this.sheet.setPosition(0, 0, 0);
        const hubScale = Math.min(this.width / 1080, this.height / 1920);
        this.sheet.setScale(hubScale, hubScale, 1);

        const sports = this.ensureSportsSave();
        const pet = this.ensureValidSportPet();

        // 1) 全宽清爽顶栏（位于货币顶栏正下方 y=690，标题与左右按钮完全舒展零重叠！）
        const topBar = this.uiNode(this.sheet, '训练营顶栏', 0, 690, 964, 86);
        this.sportArtBtn(topBar, '返回庭院按钮', 'art/shop/buy', -390, 0, 174, 66, '← 庭院', 24, () => this.open('home'), '#5B2D0E');

        const titleCard = this.uiNode(topBar, '训练营标题木牌', -14, 0, 396, 76);
        this.loadSlicedSportArt(titleCard, 'art/daily/row-clean', 58, 58, 40, 40);
        const titleLbl = this.dailyText(titleCard, '🏆 萌宠运动会', 0, 2, 360, 48, 34);
        titleLbl.color = this.color('#5B3316');

        const drinkBtn = this.sportArtBtn(
            topBar, '能量饮料广告按钮', 'art/shop/buy', 376, 0, 206, 68,
            sports.energyBoostReady ? '已+25%' : '饮料+25%', 21,
            () => this.watchSportEnergyDrinkAd(), '#5B2D0E',
        );
        const dIcon = this.uiNode(drinkBtn, '饮料图标', -76, 2, 44, 44).addComponent(Sprite);
        dIcon.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/sports/energy-drink/spriteFrame', SpriteFrame, (e, f) => { if (!e && f && isValid(dIcon, true)) dIcon.spriteFrame = f; });

        if (!pet) {
            const emptyBox = this.uiNode(this.sheet, '无参赛萌宠提示', 0, 120, 820, 220);
            this.loadSlicedSportArt(emptyBox, 'art/daily/row-clean', 58, 58, 42, 42);
            const el = this.dailyText(emptyBox, '庭院里还没有可参赛的存活萌宠，先去招募或复活伙伴吧！', 0, 0, 720, 120, 28);
            el.color = this.color('#6B4226');
            return;
        }

        const breed = BREEDS[pet.id];
        const rarity = RARITY_INFO[breed.rarity];
        const prof = getOrCreatePetSportProfile(sports, pet.id);
        const fiveStats = calcPetFiveSportStats(breed.rarity, pet.star, prof, pet.id);
        const overallPower = calcPetOverallSportPower(breed.rarity, pet.star, prof, sports.energyBoostReady);

        // 2) 大号宽幅「出战萌宠长形选择框」（964×332，宽敞大气，绝不拥挤！）
        const pickBox = this.uiNode(this.sheet, '出战萌宠长形选择框', 0, 456, 964, 332);
        this.loadSlicedSportArt(pickBox, 'art/daily/row-clean', 58, 58, 42, 42);

        const chLbl = this.dailyText(pickBox, '🏅 选择出战萌宠（按战力排序 · 星级与 SSSR 加成更高）', -130, 122, 620, 34, 22);
        chLbl.color = this.color('#5E381A'); chLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.sportArtBtn(pickBox, '一键选最强按钮', 'art/shop/buy', 224, 122, 154, 56, '⭐ 选最强', 20, () => {
            const sorted = this.getSortedAliveSportPets();
            if (sorted.length && this.sportPetId !== sorted[0].id) {
                this.sportPetId = sorted[0].id;
                this.refreshSportsHubSelection();
            } else {
                this.toast('当前已是战力最强的萌宠啦！');
            }
        }, '#572F13');
        this.sportArtBtn(pickBox, '去升星变强按钮', 'art/shop/buy', 392, 122, 154, 56, '去升星 ›', 20, () => {
            const cur = this.ensureValidSportPet();
            this.profilePetId = cur ? cur.id : pet.id;
            this.open('profile');
        }, '#572F13');

        const slotRefs: Array<{ petId: number; ring: Node; tagLbl: Label }> = [];
        const sortedPets = this.getSortedAliveSportPets().slice(0, 5);
        sortedPets.forEach((ap, idx) => {
            const px = -352 + idx * 176;
            const active = ap.id === pet.id;
            const ab = BREEDS[ap.id];
            const aProf = getOrCreatePetSportProfile(sports, ap.id);
            const aPow = calcPetOverallSportPower(ab.rarity, ap.star, aProf, sports.energyBoostReady);
            const slot = this.uiNode(pickBox, '选宠头像-' + ap.id, px, 14, 152, 162);
            this.albumArt(slot, 'card-' + ab.rarity.toLowerCase(), 0, 0, 152, 162, '选宠卡底框', false);
            const ringNode = this.uiNode(slot, '选中金框', 0, 0, 160, 170);
            const ring = ringNode.addComponent(Graphics);
            ring.strokeColor = this.color('#FF6F2C'); ring.lineWidth = 6;
            ring.roundRect(-78, -83, 156, 166, 22); ring.stroke();
            ringNode.active = active;
            this.albumArt(slot, 'rarity-' + ab.rarity.toLowerCase(), -46, 54, 34, ab.rarity === 'SSSR' ? 40 : 36, '稀有度标');
            this.petAvatar(slot, ap.id, 0, 10, 86, false);
            const tag = this.dailyText(slot, `★${ap.star} 战${aPow}`, 0, -56, 142, 28, 17);
            tag.color = this.color(active ? '#C83F14' : '#573218');
            slotRefs.push({ petId: ap.id, ring: ringNode, tagLbl: tag });
            this.intercept(slot); this.pressVisualFeedback(slot);
            slot.on(Node.EventType.TOUCH_END, () => {
                if (this.sportPetId === ap.id) return;
                this.sportPetId = ap.id;
                this.refreshSportsHubSelection();
            }, this);
        });

        const rMult = raritySportMultiplier(breed.rarity).toFixed(2).replace(/\.00$/, '');
        const statLine1 = this.dailyText(pickBox, `${this.petDisplayName(pet.id)} [${rarity.label} ×${rMult}]  ★${pet.star}/60 · 运动Lv.${prof.level} · 总战力 ${overallPower}`, 0, -96, 900, 32, 22);
        statLine1.color = this.color('#572F13');
        const statLine2 = this.dailyText(pickBox, `速度 ${fiveStats.speed}    弹跳 ${fiveStats.jump}    敏捷 ${fiveStats.agility}    耐力 ${fiveStats.stamina}    力量 ${fiveStats.power}`, 0, -130, 900, 30, 21);
        statLine2.color = this.color('#8A4E22');

        // 3) 2×3 卡片式「5 大运动项目 + 荣誉总览」大方阵（不需滚动、一屏舒展尽览！）
        const cardW = 468, cardH = 304, gapX = 28, gapY = 26;
        const startY = 104;
        const cardPowerLbls: Array<{ sportId: SportId; pwrLbl: Label }> = [];
        SPORTS_CATALOG.forEach((spDef, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const cx = col === 0 ? -(cardW / 2 + gapX / 2) : (cardW / 2 + gapX / 2);
            const cy = startY - row * (cardH + gapY);

            const card = this.uiNode(this.sheet!, '运动项目卡-' + spDef.id, cx, cy, cardW, cardH);
            this.loadSlicedSportArt(card, 'art/daily/row-clean', 58, 58, 42, 42);

            const icSp = this.uiNode(card, '项目图标', -148, 58, 114, 114).addComponent(Sprite);
            icSp.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load(`art/sports/${spDef.icon}/spriteFrame`, SpriteFrame, (e, f) => { if (!e && f && isValid(icSp, true)) icSp.spriteFrame = f; });

            const cleared = sports.cupCleared[spDef.id] || 0;
            const nextTier = Math.min(MAX_CUP_TIER, cleared + 1);
            const cup = CUP_LEAGUES[nextTier - 1];
            const myPower = calcPetSportPower(breed.rarity, pet.star, prof, spDef.id, sports.energyBoostReady);
            const best = sports.bestScores[spDef.id] || 0;

            const nLbl = this.dailyText(card, spDef.name, 62, 92, 286, 36, 28);
            nLbl.color = this.color('#532F16'); nLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            const vLbl = this.dailyText(card, `${spDef.venueName} · ${cup.name}`, 62, 54, 286, 28, 19);
            vLbl.color = this.color(spDef.accentColor); vLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            const stLbl = this.dailyText(card, spDef.statLabel, 62, 20, 286, 26, 18);
            stLbl.color = this.color('#7D5C40'); stLbl.horizontalAlign = Label.HorizontalAlign.LEFT;

            const pwrLbl = this.dailyText(card, `战力 ${myPower} vs ${cup.targetPower} · 通关 ${cleared}/${MAX_CUP_TIER}`, -44, -24, 316, 28, 19);
            pwrLbl.color = this.color(myPower >= cup.targetPower ? '#2E8544' : '#C2532B');
            pwrLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            cardPowerLbls.push({ sportId: spDef.id, pwrLbl });
            // 统一使用项目原版手绘钻石/金币图标（art/header/diamond-icon 与 coin-icon），杜绝两套风格！
            const gemIcNode = this.uiNode(card, '首通钻石图标', 136, -24, 28, 25);
            const gemIcSp = gemIcNode.addComponent(Sprite); gemIcSp.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load('art/header/diamond-icon/spriteFrame', SpriteFrame, (e, f) => {
                if (e || !f || !isValid(gemIcSp, true) || !isValid(gemIcNode, true)) return;
                gemIcSp.spriteFrame = f;
                gemIcNode.getComponent(UITransform)!.setContentSize(28, 28 * f.rect.height / f.rect.width);
            });
            const gemValLbl = this.dailyText(card, `+${cup.firstGems}`, 184, -24, 64, 26, 19);
            gemValLbl.color = this.color('#2A76C2'); gemValLbl.horizontalAlign = Label.HorizontalAlign.LEFT;

            const recLbl = this.dailyText(card, `历史最高纪录：${best}`, -44, -56, 316, 24, 17);
            recLbl.color = this.color('#7D5C40'); recLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            const coinIcNode = this.uiNode(card, '夺冠金币图标', 136, -56, 26, 26);
            const coinIcSp = coinIcNode.addComponent(Sprite); coinIcSp.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load('art/header/coin-icon/spriteFrame', SpriteFrame, (e, f) => {
                if (e || !f || !isValid(coinIcSp, true) || !isValid(coinIcNode, true)) return;
                coinIcSp.spriteFrame = f;
                coinIcNode.getComponent(UITransform)!.setContentSize(26, 26 * f.rect.height / f.rect.width);
            });
            const coinValLbl = this.dailyText(card, `+${cup.winCoins}`, 184, -56, 64, 24, 18);
            coinValLbl.color = this.color('#B56318'); coinValLbl.horizontalAlign = Label.HorizontalAlign.LEFT;

            // 原比例 shop/buy 按钮（228×76 = 3.0 / 214×80 = 2.67:1，饱满舒展！）
            this.sportArtBtn(card, '参赛按钮-' + spDef.id, 'art/shop/buy', 0, -104, 214, 78, '3D 参赛 ▶', 24, () => this.startSportMatch(spDef.id), '#5B2D0E');
        });
        this.sportHubRefs = { slots: slotRefs, statLine1, statLine2, cardPowerLbls };

        // 第 6 格（右下对称卡）：赛季荣誉总览与补给卡
        const sumX = cardW / 2 + gapX / 2;
        const sumY = startY - 2 * (cardH + gapY);
        const sumCard = this.uiNode(this.sheet, '运动会荣誉总览卡', sumX, sumY, cardW, cardH);
        this.loadSlicedSportArt(sumCard, 'art/daily/row-clean', 58, 58, 42, 42);
        const trophySp = this.uiNode(sumCard, '奖杯图标', -144, 58, 112, 112).addComponent(Sprite);
        trophySp.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/sports/sport-hub/spriteFrame', SpriteFrame, (e, f) => { if (!e && f && isValid(trophySp, true)) trophySp.spriteFrame = f; });
        const totalCleared = SPORTS_CATALOG.reduce((acc, s) => acc + (sports.cupCleared[s.id] || 0), 0);
        const h1 = this.dailyText(sumCard, '赛季荣誉殿堂', 62, 92, 286, 36, 28);
        h1.color = this.color('#532F16'); h1.horizontalAlign = Label.HorizontalAlign.LEFT;
        const h2 = this.dailyText(sumCard, `累计夺冠：${sports.totalWins} 次`, 62, 52, 286, 28, 20);
        h2.color = this.color('#D46B1E'); h2.horizontalAlign = Label.HorizontalAlign.LEFT;
        const h3 = this.dailyText(sumCard, `总通赛区：${totalCleared} / ${SPORTS_CATALOG.length * MAX_CUP_TIER}`, 62, 18, 286, 26, 19);
        h3.color = this.color('#7D5C40'); h3.horizontalAlign = Label.HorizontalAlign.LEFT;
        const hTip = this.dailyText(sumCard, '升星与高稀有度萌宠可大幅提升战力！', 0, -34, 424, 30, 19);
        hTip.color = this.color('#6B4226');
        this.sportArtBtn(sumCard, '荣誉卡去图鉴按钮', 'art/shop/buy', 0, -104, 214, 78, '去图鉴升星', 23, () => this.open('album'), '#5B2D0E');
    }

    public startSportMatch(sportId: SportId) {
        if (!this.sheet || !isValid(this.sheet, true)) return;
        const pet = this.ensureValidSportPet();
        if (!pet) return;
        const sports = this.ensureSportsSave();
        const def = SPORTS_CATALOG.find(s => s.id === sportId) || SPORTS_CATALOG[0];
        const cleared = sports.cupCleared[sportId] || 0;
        const cupTier = Math.min(MAX_CUP_TIER, cleared + 1);
        const cup = CUP_LEAGUES[cupTier - 1];
        const breed = BREEDS[pet.id];
        const prof = getOrCreatePetSportProfile(sports, pet.id);
        const usedBoost = !!sports.energyBoostReady;
        if (usedBoost) {
            const c = this.dailyCandidate();
            c.sports!.energyBoostReady = false;
            this.commitShop(c);
        }
        const myPower = calcPetSportPower(breed.rarity, pet.star, prof, sportId, usedBoost);
        const powerRatio = Math.max(0.55, Math.min(2.2, myPower / Math.max(60, cup.targetPower)));

        const rivalPool = BREEDS.map((_, i) => i).filter(i => i !== pet.id);
        const r1 = rivalPool[Math.floor(Math.random() * rivalPool.length)] ?? 1;
        const rivalPool2 = rivalPool.filter(i => i !== r1);
        const r2 = rivalPool2[Math.floor(Math.random() * rivalPool2.length)] ?? 2;
        const rivalIds = [r1, r2];

        this.sportHubRefs = null;
        this.clearSportArena3D();
        this.ensureSportBackground(def.bgKey);

        this.sportWorldRoot = new Node('3D运动赛场根节点');
        this.sportWorldRoot.layer = Layers.Enum.DEFAULT;
        this.world.addChild(this.sportWorldRoot);

        let player3D: Actor | null = null;
        const rivals3D: Actor[] = [];
        const swimRipples: Node[] = [];
        let rope3D: Node | null = null;
        let ribbon3D: Node | null = null;
        let boostRing3D: Node | null = null;

        if (sportId === 'sprint' || sportId === 'hurdles' || sportId === 'swim') {
            // 从底部蓄力条正上方起跑底线（z = +7.8）起跑，严格居中在 3 条透视跑道/泳道正中！
            const startZ = 7.8;
            const isSwim = sportId === 'swim';
            const lxL = this.sportPerspectiveLaneX(-1, startZ, isSwim);
            const lxR = this.sportPerspectiveLaneX(1, startZ, isSwim);
            player3D = this.spawnSport3DPet(pet.id, 0, startZ, 180, true, pet, isSwim);
            rivals3D.push(this.spawnSport3DPet(r1, lxL, startZ, 180, false, undefined, isSwim));
            rivals3D.push(this.spawnSport3DPet(r2, lxR, startZ, 180, false, undefined, isSwim));
            if (isSwim) {
                swimRipples.push(this.createSwimRipple3D(0, startZ, true));
                swimRipples.push(this.createSwimRipple3D(lxL, startZ, false));
                swimRipples.push(this.createSwimRipple3D(lxR, startZ, false));
            }
            // 仅在冲刺/跨栏的真实黑白格终点线处（sprint: z=-0.5, hurdles: z=+0.55）立左右小红白终点旗柱！
            if (sportId === 'sprint' || sportId === 'hurdles') {
                const finZ = sportId === 'hurdles' ? 0.55 : -0.5;
                const postX = sportId === 'hurdles' ? 3.25 : 2.95;
                this.shape(this.sportWorldRoot, 'cylinder', '#E84D3D', [-postX, 0.85, finZ], [0.16, 1.7, 0.16]);
                this.shape(this.sportWorldRoot, 'cylinder', '#E84D3D', [postX, 0.85, finZ], [0.16, 1.7, 0.16]);
                this.shape(this.sportWorldRoot, 'box', '#FFE054', [-postX, 1.75, finZ], [0.36, 0.24, 0.12]);
                this.shape(this.sportWorldRoot, 'box', '#FFE054', [postX, 1.75, finZ], [0.36, 0.24, 0.12]);
            }
            if (sportId === 'sprint') {
                boostRing3D = new Node('爆气金环3D'); boostRing3D.layer = Layers.Enum.DEFAULT;
                this.sportWorldRoot.addChild(boostRing3D);
                this.shape(boostRing3D, 'cylinder', '#FFE24D', [0, 0.08, 0], [1.9, 0.06, 1.9]);
                boostRing3D.active = false;
            }
        } else if (sportId === 'frisbee') {
            // 3 个我方发光接盘金圈位于草坪中下方底线（z=+8.0），视野极其开阔！
            [-2.9, 0, 2.9].forEach(lx => {
                this.shape(this.sportWorldRoot!, 'cylinder', '#FFE159', [lx, 0.04, 8.0], [1.85, 0.05, 1.85]);
                this.shape(this.sportWorldRoot!, 'cylinder', '#76C96E', [lx, 0.06, 8.0], [1.45, 0.05, 1.45]);
            });
            // 中场左右 AI 对手接盘区（淡蓝草坪圈 z=+4.4），AI 会主动冲刺起跳接天蓝色飞盘！
            [-2.7, 2.7].forEach(ax => {
                this.shape(this.sportWorldRoot!, 'cylinder', '#7CE0FF', [ax, 0.03, 4.4], [1.55, 0.04, 1.55]);
                this.shape(this.sportWorldRoot!, 'cylinder', '#76C96E', [ax, 0.05, 4.4], [1.22, 0.04, 1.22]);
            });
            player3D = this.spawnSport3DPet(pet.id, 0, 8.2, 180, true, pet);
            rivals3D.push(this.spawnSport3DPet(r1, -2.7, 4.4, 180, false));
            rivals3D.push(this.spawnSport3DPet(r2, 2.7, 4.4, 180, false));
        } else if (sportId === 'tug') {
            // 精准居中在庆典小镇沙土圆环正中（圆心 z=+4.6）：我方在底线 z=+7.0，对手在顶线 z=+2.2！
            player3D = this.spawnSport3DPet(pet.id, 0, 7.0, 180, true, pet);
            rivals3D.push(this.spawnSport3DPet(r1, 0, 2.2, 0, false));
            this.shape(this.sportWorldRoot, 'box', '#43A85A', [0, 0.04, 7.5], [4.0, 0.04, 0.18]);
            this.shape(this.sportWorldRoot, 'box', '#E54B3C', [0, 0.04, 1.7], [4.0, 0.04, 0.18]);
            rope3D = new Node('3D竖向拔河绳'); rope3D.layer = Layers.Enum.DEFAULT;
            this.sportWorldRoot.addChild(rope3D);
            this.shape(rope3D, 'cylinder', '#C7924F', [0, 0.55, 4.6], [0.16, 5.2, 0.16], [90, 0, 0]);
            ribbon3D = new Node('3D红绸标记'); ribbon3D.layer = Layers.Enum.DEFAULT;
            this.sportWorldRoot.addChild(ribbon3D);
            this.shape(ribbon3D, 'box', '#EA3B3B', [0, 0.60, 4.6], [0.76, 0.34, 0.28]);
        }

        // 赛场 HUD（9 宫格切片 row-clean + 原比例按钮素材，零拉伸变形！）
        this.sheet.removeAllChildren();
        this.sheet.setPosition(0, 0, 0);
        const scale = Math.min(this.width / 1080, this.height / 1920);
        this.sheet.setScale(scale, scale, 1);

        const hud = this.uiNode(this.sheet, '赛场顶栏', 0, 682, 920, 118);
        this.loadSlicedSportArt(hud, 'art/daily/row-clean', 58, 58, 40, 40);

        const quitBtn = this.uiNode(hud, '退出比赛按钮', -388, 0, 74, 74);
        const qSp = quitBtn.addComponent(Sprite); qSp.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/daily/close/spriteFrame', SpriteFrame, (e, f) => { if (!e && f && isValid(qSp, true)) qSp.spriteFrame = f; });
        this.intercept(quitBtn); this.pressVisualFeedback(quitBtn);
        quitBtn.on(Node.EventType.TOUCH_END, () => { this.sportMatch = null; this.renderSportsHub(); }, this);

        const titleLbl = this.dailyText(hud, `${def.name} · ${cup.name}` + (usedBoost ? ' ⚡+25%' : ''), -22, 22, 560, 36, 26);
        titleLbl.color = this.color('#5A3418');
        const scoreLbl = this.dailyText(hud, '准备起跑！', -22, -20, 560, 32, 22);
        scoreLbl.color = this.color(def.accentColor);
        const timerLbl = this.dailyText(hud, `${def.durationSec.toFixed(1)}s`, 360, 0, 144, 46, 32);
        timerLbl.color = this.color('#D94B38');

        const feedbackLbl = this.dailyText(this.sheet, '', 0, 564, 820, 64, 44);
        feedbackLbl.color = this.color('#FF6E24'); feedbackLbl.outlineColor = this.color('#FFFDF5'); feedbackLbl.outlineWidth = 5;

        let gaugeFill: Graphics | null = null;
        if (sportId === 'sprint' || sportId === 'swim') {
            const gRoot = this.uiNode(this.sheet, '蓄力条背景', 0, -562, 740, 48);
            const gbg = gRoot.addComponent(Graphics);
            gbg.fillColor = new Color(74, 44, 22, 232); gbg.strokeColor = this.color('#FFF3D1'); gbg.lineWidth = 3.5;
            gbg.roundRect(-370, -24, 740, 48, 20); gbg.fill(); gbg.stroke();
            if (sportId === 'swim') {
                gbg.fillColor = new Color(92, 224, 124, 215);
                gbg.rect(-360 + 720 * 0.60, -18, 720 * 0.28, 36); gbg.fill();
            }
            gaugeFill = this.uiNode(gRoot, '蓄力条前景', 0, 0, 740, 48).addComponent(Graphics);
        }

        // 柔和胶囊提示条（清爽不压赛场、不拉伸贴图）
        const warnPill = this.uiNode(this.sheet, '操作提示条', 0, -622, 820, 48);
        const wpg = warnPill.addComponent(Graphics);
        wpg.fillColor = new Color(255, 250, 236, 235); wpg.strokeColor = this.color('#A97A4E'); wpg.lineWidth = 2.5;
        wpg.roundRect(-410, -24, 820, 48, 22); wpg.fill(); wpg.stroke();
        const warnLbl = this.dailyText(warnPill, def.controlTip, 0, 0, 780, 34, 21);
        warnLbl.color = this.color('#5E381B');

        // 底部原比例手绘按钮操作区（shop/buy 2.67:1 = 440×164，daily/button 2.0:1 = 264×132，0 变形！）
        const pad = this.uiNode(this.sheet, '比赛操作区', 0, -756, 920, 180);
        this.sportMatch = {
            sportId, petId: pet.id, rivalIds, cupTier, powerRatio,
            timeLeft: def.durationSec, totalTime: def.durationSec, finished: false,
            playerDist: 0, rivalDists: [0, 0], score: 0,
            targetScore: Math.round(320 + cupTier * 65),
            combo: 0, boostCharge: 0, boostTimer: 0,
            jumpPhase: 0, rivalJumpPhases: [0, 0], rivalNextHurdle: [0, 0], tripTimer: 0,
            holding: false, swimCharge: 0, swimCooldown: 0,
            swimSplashTimer: 0, swimSurgeTimer: 0, swimChokeTimer: 0, swimRipples,
            tugPos: 0, tugRecoil: 0, rivalSurgeTimer: 2.8, rivalSurgeActive: false,
            hurdles: [], hurdleSpawnAt: 0.65,
            frisbees: [], frisbeeSpawnAt: 0.45,
            aiFrisbees: [], aiFrisbeeSpawnAt: 0.35, aiFrisbeeScores: [0, 0], aiFrisbeeTargetX: [-2.7, 2.7],
            splashes: [],
            playerLane: 1,
            player3D, rivals3D, rope3D, ribbon3D, boostRing3D,
            timerLbl, scoreLbl, feedbackLbl, feedbackUntil: 0,
            gaugeFill, warnLbl,
        };
        // 跨栏赛：在全部三条赛道（左 AI、中玩家、右 AI）起跑线与终点黑白格（z=+0.55）之间各布置 4 座大间距 3D 木质跨栏！
        if (sportId === 'hurdles' && this.sportWorldRoot) {
            const hurdleZs = [6.2, 4.7, 3.2, 1.7];
            for (const hz of hurdleZs) {
                for (const lane of [-1, 0, 1] as const) {
                    const lx = this.sportPerspectiveLaneX(lane, hz, false);
                    const hw = lane === 0 ? 1.88 : 1.56;
                    const hn = new Node('3D固定跨栏-' + lane); hn.layer = Layers.Enum.DEFAULT;
                    this.sportWorldRoot.addChild(hn);
                    hn.setPosition(lx, 0, hz);
                    this.shape(hn, 'box', '#8F562A', [-hw / 2, 0.50, 0], [0.13, 1.0, 0.13]);
                    this.shape(hn, 'box', '#8F562A', [hw / 2, 0.50, 0], [0.13, 1.0, 0.13]);
                    this.shape(hn, 'box', '#EE7B34', [0, 0.88, 0], [hw, 0.28, 0.18]);
                    // 白色条纹略厚且略高，彻底杜绝 WebGL Z-fighting 闪烁
                    this.shape(hn, 'box', '#FFFDF5', [-hw * 0.24, 0.88, 0], [0.24, 0.32, 0.24]);
                    this.shape(hn, 'box', '#FFFDF5', [hw * 0.24, 0.88, 0], [0.24, 0.32, 0.24]);
                    if (lane === 0) {
                        // 贴合 68° 俯视视角与宠物鼻尖前伸偏移，黄金起跳线前置至 +1.05，踩线即完美跃栏！
                        this.shape(hn, 'box', '#FFE259', [0, 0.03, 1.05], [1.65, 0.03, 0.18]);
                        this.sportMatch.hurdles.push({ z: hz, node: hn, cleared: false, hit: false });
                    }
                }
            }
        }

        if (sportId === 'frisbee') {
            ['左路接盘', '中路接盘', '右路接盘'].forEach((label, lane) => {
                const bx = (lane - 1) * 296;
                const b = this.uiNode(pad, '飞盘通道按钮-' + lane, bx, 0, 264, 132);
                const sp = b.addComponent(Sprite); sp.sizeMode = Sprite.SizeMode.CUSTOM;
                resources.load('art/daily/button/spriteFrame', SpriteFrame, (e, f) => { if (!e && f && isValid(sp, true)) sp.spriteFrame = f; });
                const bl = this.dailyText(b, label, 0, 4, 224, 44, 28); bl.color = this.color('#572F13');
                this.intercept(b); this.pressVisualFeedback(b);
                b.on(Node.EventType.TOUCH_START, () => this.onSportFrisbeeTap(lane), this);
            });
        } else {
            const bigBtn = this.uiNode(pad, '运动主操作按钮', 0, 0, 440, 164);
            const sp = bigBtn.addComponent(Sprite); sp.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load('art/shop/buy/spriteFrame', SpriteFrame, (e, f) => { if (!e && f && isValid(sp, true)) sp.spriteFrame = f; });
            const btnText = sportId === 'sprint' ? '🐾 狂点冲刺！'
                : sportId === 'hurdles' ? '⬆️ 起跳跨栏！'
                : sportId === 'swim' ? '💧 按住蓄力·松手冲刺'
                : '🪢 狂点拉绳·红光按住';
            const bLbl = this.dailyText(bigBtn, btnText, 0, 4, 390, 52, 30); bLbl.color = this.color('#5B2D0E');
            this.intercept(bigBtn); this.pressVisualFeedback(bigBtn);
            bigBtn.on(Node.EventType.TOUCH_START, () => this.onSportActionStart(), this);
            bigBtn.on(Node.EventType.TOUCH_END, () => this.onSportActionEnd(), this);
            bigBtn.on(Node.EventType.TOUCH_CANCEL, () => this.onSportActionEnd(), this);
        }
        SoundManager.playSfx('happy');
    }

    private spawnSportSplash3D(x: number, y: number, z: number, colorHex: string, count = 5, size = 0.22) {
        const m = this.sportMatch;
        if (!m || !this.sportWorldRoot || !isValid(this.sportWorldRoot, true)) return;
        for (let i = 0; i < count; i++) {
            const p = new Node('3D水花尘土'); p.layer = Layers.Enum.DEFAULT;
            this.sportWorldRoot.addChild(p);
            p.setPosition(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4);
            this.shape(p, 'sphere', colorHex, [0, 0, 0], [size, size, size]);
            m.splashes.push({
                node: p,
                vx: (Math.random() - 0.5) * 1.6,
                vy: 1.5 + Math.random() * 1.8,
                vz: 1.4 + Math.random() * 1.6,
                age: 0,
                life: 0.45 + Math.random() * 0.2,
            });
        }
    }

    private setSportFeedback(text: string, colorHex = '#FF6E24') {
        const m = this.sportMatch;
        if (!m || !m.feedbackLbl || !isValid(m.feedbackLbl, true)) return;
        m.feedbackLbl.string = text;
        m.feedbackLbl.color = this.color(colorHex);
        m.feedbackUntil = m.totalTime - m.timeLeft + 0.9;
    }

    private onSportActionStart() {
        const m = this.sportMatch;
        if (!m || m.finished) return;
        m.holding = true;
        if (m.sportId === 'sprint') {
            const step = (2.15 + m.powerRatio * 1.45) * (m.boostTimer > 0 ? 1.55 : 1.0);
            m.playerDist = Math.min(100, m.playerDist + step);
            m.boostCharge = Math.min(100, m.boostCharge + 10);
            if (m.player3D) this.spawnSportSplash3D(0, 0.25, m.player3D.node.position.z + 0.5, '#F2D6A2', 2);
            if (m.boostCharge >= 100 && m.boostTimer <= 0) {
                m.boostCharge = 0; m.boostTimer = 2.6;
                this.setSportFeedback('🔥 金光爆气冲刺！', '#FF5A2C');
                SoundManager.playSfx('happy');
            }
        } else if (m.sportId === 'hurdles') {
            if (m.jumpPhase > 0 && m.jumpPhase < 0.85) return;
            m.jumpPhase = 0.001;
            // 结合 68° 俯视视角与猫狗模型头鼻前伸（~0.86u），只要刚靠近黄金起跳线（pz - h.z ∈ [0.25, 2.15]）即可丝滑起跳完美跃栏！
            const pz = 7.8 - (m.playerDist / 100) * 7.25;
            this.spawnSportSplash3D(0, 0.22, pz + 0.2, '#FFE666', 4);
            const target = m.hurdles.find(h => !h.cleared && !h.hit && (pz - h.z) >= 0.25 && (pz - h.z) <= 2.15);
            if (target) {
                target.cleared = true;
                m.combo++;
                m.boostTimer = 1.15;
                this.setSportFeedback(`✨ PERFECT! 连击 ×${m.combo} 加速！`, '#2FA84F');
                SoundManager.playSfx('happy');
            } else {
                this.setSportFeedback('⬆️ 起跳！', '#E69B35');
            }
        } else if (m.sportId === 'tug') {
            if (m.rivalSurgeActive) {
                this.setSportFeedback('🛡 稳住阵脚！顶住对手猛拉！', '#3B8CE2');
            } else {
                const pull = 0.14 + m.powerRatio * 0.16;
                m.tugPos = Math.min(2.6, m.tugPos + pull);
                m.tugRecoil = 1.0;
                m.score += Math.round(pull * 100);
                if (m.player3D) this.spawnSportSplash3D(0, 0.16, m.player3D.node.position.z + 0.15, '#FFE18C', 2, 0.14);
            }
        }
    }

    private onSportActionEnd() {
        const m = this.sportMatch;
        if (!m || m.finished) return;
        const wasHolding = m.holding;
        m.holding = false;
        if (m.sportId === 'swim' && wasHolding && m.swimCooldown <= 0) {
            if (m.swimCharge >= 60 && m.swimCharge <= 88) {
                m.combo++;
                m.swimSurgeTimer = 0.55;
                const burst = (10.5 + m.powerRatio * 5.2) * (1 + Math.min(0.5, m.combo * 0.1));
                m.playerDist = Math.min(100, m.playerDist + burst);
                if (m.player3D) {
                    this.spawnSportSplash3D(0, 0.20, m.player3D.node.position.z + 0.55, '#FFFFFF', 5, 0.13);
                    this.spawnSportSplash3D(0, 0.18, m.player3D.node.position.z + 0.35, '#A6F4FF', 4, 0.12);
                }
                this.setSportFeedback(`🌊 涡轮水花冲刺！×${m.combo}`, '#1FA2C4');
                SoundManager.playSfx('happy');
            } else if (m.swimCharge > 88) {
                m.combo = 0;
                m.swimChokeTimer = 0.45;
                m.playerDist = Math.min(100, m.playerDist + 3.0);
                if (m.player3D) this.spawnSportSplash3D(0, 0.20, m.player3D.node.position.z - 0.3, '#E8FBFF', 5, 0.12);
                this.setSportFeedback('💦 蓄力过头呛水啦！', '#D9534F');
            } else {
                m.swimSurgeTimer = 0.25;
                m.playerDist = Math.min(100, m.playerDist + 4.5 + m.powerRatio * 1.8);
                if (m.player3D) this.spawnSportSplash3D(0, 0.18, m.player3D.node.position.z + 0.45, '#E8FBFF', 3, 0.12);
                this.setSportFeedback('💧 轻快划水！', '#4BA4D6');
            }
            m.swimCharge = 0;
            m.swimCooldown = 0.25;
        }
    }

    private onSportFrisbeeTap(lane: number) {
        const m = this.sportMatch;
        if (!m || m.finished || m.sportId !== 'frisbee') return;
        m.playerLane = lane;
        m.jumpPhase = 0.001;
        const hit = m.frisbees.find(f => !f.caught && f.lane === lane && f.y <= 2.6 && f.y >= 0.2);
        if (hit) {
            hit.caught = true;
            if (isValid(hit.node, true)) hit.node.destroy();
            m.combo = Math.min(5, m.combo + 1);
            const pts = Math.round((42 + m.powerRatio * 24) * (1 + (m.combo - 1) * 0.25));
            m.score += pts;
            this.spawnSportSplash3D((lane - 1) * 2.9, 0.9, 8.0, '#FFE25C', 6);
            this.setSportFeedback(`🥏 空中飞扑接盘！+${pts} (×${m.combo})`, '#2FA44F');
            SoundManager.playSfx('happy');
        } else {
            m.combo = 0;
            this.setSportFeedback('扑空啦！等飞盘落进金圈再点', '#D97A2B');
        }
    }

    private updateSportMatch(dt: number) {
        const m = this.sportMatch;
        if (!m || m.finished) return;
        if (this.page !== 'sports' || !this.sportWorldRoot || !isValid(this.sportWorldRoot, true)) { this.sportMatch = null; return; }
        m.timeLeft = Math.max(0, m.timeLeft - dt);
        const elapsed = m.totalTime - m.timeLeft;
        if (m.timerLbl && isValid(m.timerLbl, true)) m.timerLbl.string = `${m.timeLeft.toFixed(1)}s`;
        if (m.feedbackLbl && isValid(m.feedbackLbl, true) && elapsed > m.feedbackUntil) m.feedbackLbl.string = '';

        m.splashes = m.splashes.filter(sp => {
            if (!isValid(sp.node, true)) return false;
            sp.age += dt;
            if (sp.age >= sp.life) { sp.node.destroy(); return false; }
            const p = sp.node.position;
            sp.vy -= 5.8 * dt;
            sp.node.setPosition(p.x + sp.vx * dt, Math.max(0.05, p.y + sp.vy * dt), p.z + sp.vz * dt);
            const sc = Math.max(0.05, 1 - sp.age / sp.life);
            sp.node.setScale(sc, sc, sc);
            return true;
        });

        const baseRivalPace = 4.95 + (m.cupTier - 1) * 0.28;

        if (m.sportId === 'sprint') {
            if (m.boostTimer > 0) m.boostTimer = Math.max(0, m.boostTimer - dt);
            const pRun = (1.4 + m.powerRatio * 0.9) * (m.boostTimer > 0 ? 1.85 : 1);
            m.playerDist = Math.min(100, m.playerDist + pRun * dt);
            m.rivalDists[0] = Math.min(100, m.rivalDists[0] + baseRivalPace * dt);
            m.rivalDists[1] = Math.min(100, m.rivalDists[1] + baseRivalPace * 0.94 * dt);
            // 从底部起跑底线 z=+7.8 一路狂奔到顶部黑白终点线 z=-0.5（触线瞬间立刻结算！）
            const pz = 7.8 - (m.playerDist / 100) * 8.3;
            if (m.player3D) {
                m.player3D.node.setPosition(0, 0, pz);
                this.animateSport3DActor(m.player3D, dt, pRun * 1.4);
            }
            if (m.boostRing3D) {
                m.boostRing3D.active = m.boostTimer > 0;
                if (m.boostTimer > 0) m.boostRing3D.setPosition(0, 0.08, pz);
            }
            m.rivals3D.forEach((rv, i) => {
                const rz = 7.8 - (m.rivalDists[i] / 100) * 8.3;
                rv.node.setPosition(this.sportPerspectiveLaneX(i === 0 ? -1 : 1, rz, false), 0, rz);
                this.animateSport3DActor(rv, dt, baseRivalPace * 0.8);
            });
            if (m.gaugeFill) {
                m.gaugeFill.clear();
                m.gaugeFill.fillColor = this.color(m.boostTimer > 0 ? '#FF5A2C' : '#FFD44D');
                const pct = m.boostTimer > 0 ? (m.boostTimer / 2.6) : (m.boostCharge / 100);
                m.gaugeFill.roundRect(-360, -18, Math.max(12, 720 * pct), 36, 12);
                m.gaugeFill.fill();
            }
            const bestRival = Math.max(m.rivalDists[0], m.rivalDists[1]);
            if (m.scoreLbl) m.scoreLbl.string = `我方 ${Math.round(m.playerDist)}m  vs  领先对手 ${Math.round(bestRival)}m`;
            if (m.playerDist >= 100 || bestRival >= 100 || m.timeLeft <= 0) {
                this.finishSportMatch(m.playerDist >= bestRival, Math.round(m.playerDist * 10 + m.timeLeft * 25));
            }
        } else if (m.sportId === 'hurdles') {
            if (m.tripTimer > 0) m.tripTimer = Math.max(0, m.tripTimer - dt);
            if (m.boostTimer > 0) m.boostTimer = Math.max(0, m.boostTimer - dt);
            if (m.jumpPhase > 0) {
                m.jumpPhase += dt * 1.35;
                if (m.jumpPhase >= 1) m.jumpPhase = 0;
            }
            const airMomentum = m.jumpPhase > 0 ? 1.42 : 1.0;
            const runSpeed = (3.9 + m.powerRatio * 1.45) * (m.tripTimer > 0 ? 0.35 : m.boostTimer > 0 ? 1.48 : 1.0) * airMomentum;
            m.playerDist = Math.min(100, m.playerDist + runSpeed * dt);
            const jumpY = m.jumpPhase > 0 ? Math.sin(m.jumpPhase * Math.PI) * 3.8 : 0;
            // 玩家与 2 名 AI 3D 萌宠均从底线 z=+7.8 精准冲至森林黑白格终点线 z=+0.55（一撞终点线立刻结算，绝不拖延！）
            const pz = 7.8 - (m.playerDist / 100) * 7.25;
            if (m.player3D) {
                m.player3D.node.setPosition(0, 0, pz);
                this.animateSport3DActor(m.player3D, dt, runSpeed, jumpY, 0, m.jumpPhase);
            }
            const hurdleZs = [6.2, 4.7, 3.2, 1.7];
            m.rivals3D.forEach((rv, i) => {
                const aiAirBoost = m.rivalJumpPhases[i] > 0 ? 1.95 : 1.0;
                const paceMult = i === 0 ? 0.90 : 0.84;
                m.rivalDists[i] = Math.min(100, m.rivalDists[i] + baseRivalPace * paceMult * aiAirBoost * dt);
                const rz = 7.8 - (m.rivalDists[i] / 100) * 7.25;
                const rx = this.sportPerspectiveLaneX(i === 0 ? -1 : 1, rz, false);
                rv.node.setPosition(rx, 0, rz);
                // AI 对手接近各自赛道的下一座 3D 跨栏时，触发真实分段抛物线腾空跃栏 + 起跳金光尘土！
                const nextIdx = m.rivalNextHurdle[i] || 0;
                if (nextIdx < hurdleZs.length && m.rivalJumpPhases[i] === 0 && rz <= hurdleZs[nextIdx] + 0.56) {
                    m.rivalJumpPhases[i] = 0.001;
                    m.rivalNextHurdle[i] = nextIdx + 1;
                    this.spawnSportSplash3D(rx, 0.22, rz + 0.2, '#FFE680', 4);
                }
                if (m.rivalJumpPhases[i] > 0) {
                    m.rivalJumpPhases[i] += dt * 1.35;
                    if (m.rivalJumpPhases[i] >= 1) m.rivalJumpPhases[i] = 0;
                }
                const rJump = m.rivalJumpPhases[i] > 0 ? Math.sin(m.rivalJumpPhases[i] * Math.PI) * 3.8 : 0;
                this.animateSport3DActor(rv, dt, baseRivalPace * 0.78, rJump, 0, m.rivalJumpPhases[i]);
            });
            // 碰撞检测与 68° 俯视视觉鼻尖对齐（pz - h.z ∈ [0.35, 0.95] 对应鼻尖/前胸触栏瞬间）
            for (const h of m.hurdles) {
                if (!h.cleared && !h.hit && (pz - h.z) >= 0.35 && (pz - h.z) <= 0.95) {
                    if (jumpY >= 0.85) {
                        h.cleared = true;
                        m.combo++;
                    } else {
                        h.hit = true; m.combo = 0; m.tripTimer = 0.9;
                        if (isValid(h.node, true)) h.node.setRotationFromEuler(-52, 0, 0);
                        this.spawnSportSplash3D(0, 0.5, h.z, '#E87C38', 5);
                        this.setSportFeedback('💥 撞翻栏杆减速！', '#D94B38');
                        SoundManager.playSfx('sick');
                    }
                }
            }
            const bestRival = Math.max(m.rivalDists[0], m.rivalDists[1]);
            if (m.scoreLbl) m.scoreLbl.string = `我方 ${Math.round(m.playerDist)}m  vs  领先对手 ${Math.round(bestRival)}m`;
            if (m.playerDist >= 100 || bestRival >= 100 || m.timeLeft <= 0) {
                this.finishSportMatch(m.playerDist >= bestRival, Math.round(m.playerDist * 10 + m.combo * 40));
            }
        } else if (m.sportId === 'frisbee') {
            if (m.jumpPhase > 0) {
                m.jumpPhase += dt * 1.85;
                if (m.jumpPhase >= 1) m.jumpPhase = 0;
            }
            const jumpY = m.jumpPhase > 0 ? Math.sin(m.jumpPhase * Math.PI) * 3.1 : 0;
            // 1) 我方橙金飞盘（落入底部 3 个金圈 z=+8.0）
            if (elapsed >= m.frisbeeSpawnAt && m.timeLeft > 1.2) {
                m.frisbeeSpawnAt = elapsed + 0.95 + Math.random() * 0.35;
                const lane = Math.floor(Math.random() * 3);
                const fn = new Node('3D飞盘'); fn.layer = Layers.Enum.DEFAULT;
                this.sportWorldRoot.addChild(fn);
                fn.setPosition((lane - 1) * 2.9, 5.8, -1.2);
                this.shape(fn, 'cylinder', '#FF6E54', [0, 0, 0], [1.25, 0.16, 1.25]);
                this.shape(fn, 'cylinder', '#FFE366', [0, 0.08, 0], [0.72, 0.12, 0.72]);
                m.frisbees.push({ lane, y: 5.8, z: -1.2, speed: 3.4 + m.cupTier * 0.18, node: fn, caught: false });
            }
            m.frisbees = m.frisbees.filter(f => {
                if (f.caught || !isValid(f.node, true)) return false;
                f.y -= f.speed * dt;
                f.z += f.speed * 1.6 * dt;
                f.node.setPosition((f.lane - 1) * 2.9, Math.max(0.1, f.y), Math.min(8.5, f.z));
                f.node.setRotationFromEuler(14, (elapsed * 420) % 360, 0);
                if (f.y < 0.15) { f.node.destroy(); m.combo = 0; return false; }
                return true;
            });

            // 2) AI 专属天蓝飞盘（落入中场左右草坪 z=+4.4），AI 主动奔跑转向 + 腾空跃起凌空叼盘！
            if (elapsed >= m.aiFrisbeeSpawnAt && m.timeLeft > 1.2) {
                m.aiFrisbeeSpawnAt = elapsed + 0.85 + Math.random() * 0.45;
                const aiIdx = Math.random() < 0.5 ? 0 : 1;
                const baseX = aiIdx === 0 ? -2.7 : 2.7;
                const targetX = baseX + (Math.random() - 0.5) * 2.2;
                const targetZ = 4.4;
                const afn = new Node('3D-AI飞盘'); afn.layer = Layers.Enum.DEFAULT;
                this.sportWorldRoot.addChild(afn);
                afn.setPosition(targetX * 0.75, 5.6, -1.4);
                this.shape(afn, 'cylinder', '#4CB5FF', [0, 0, 0], [1.15, 0.15, 1.15]);
                this.shape(afn, 'cylinder', '#FFFFFF', [0, 0.08, 0], [0.64, 0.11, 0.64]);
                m.aiFrisbees.push({
                    aiIdx, targetX, targetZ, x: targetX * 0.75, y: 5.6, z: -1.4,
                    speed: 3.1 + m.cupTier * 0.15, node: afn, caught: false, willCatch: Math.random() < 0.84,
                });
                m.aiFrisbeeTargetX[aiIdx] = targetX;
            }
            m.aiFrisbees = m.aiFrisbees.filter(f => {
                if (f.caught || !isValid(f.node, true)) return false;
                f.y -= f.speed * dt;
                f.z = Math.min(f.targetZ, f.z + f.speed * 1.12 * dt);
                f.x += (f.targetX - f.x) * Math.min(1, dt * 3.8);
                f.node.setPosition(f.x, Math.max(0.12, f.y), f.z);
                f.node.setRotationFromEuler(16, (elapsed * 460) % 360, 0);
                const rv = m.rivals3D[f.aiIdx];
                if (rv && isValid(rv.node, true)) {
                    const distX = Math.abs(rv.node.position.x - f.x);
                    if (f.y <= 2.4 && f.y >= 1.1 && distX < 1.15 && m.rivalJumpPhases[f.aiIdx] === 0) {
                        m.rivalJumpPhases[f.aiIdx] = 0.001;
                        this.spawnSportSplash3D(rv.node.position.x, 0.2, rv.node.position.z, '#A8ECFF', 3);
                    }
                    if (f.willCatch && f.y <= 1.75 && f.y >= 0.45 && distX < 1.05 && m.rivalJumpPhases[f.aiIdx] > 0.12) {
                        f.caught = true;
                        f.node.destroy();
                        m.aiFrisbeeScores[f.aiIdx] += 55;
                        this.spawnSportSplash3D(f.x, 1.4, f.z, '#7CE0FF', 6);
                        return false;
                    }
                }
                if (f.y < 0.15) { f.node.destroy(); return false; }
                return true;
            });

            if (m.player3D) {
                const targetX = (m.playerLane - 1) * 2.9;
                const cur = m.player3D.node.position;
                const dx = targetX - cur.x;
                const nx = cur.x + dx * Math.min(1, dt * 14);
                m.player3D.node.setPosition(nx, 0, 8.2);
                const yaw = 180 + Math.max(-34, Math.min(34, dx * 13));
                m.player3D.node.setRotationFromEuler(0, yaw, 0);
                const bankZ = Math.max(-18, Math.min(18, -dx * 6.5));
                const moveSpd = Math.min(6.5, Math.abs(dx) * 3.8 + 0.6);
                this.animateSport3DActor(m.player3D, dt, moveSpd, jumpY, 0, m.jumpPhase, 'frisbee', bankZ);
            }
            m.rivals3D.forEach((rv, i) => {
                // 优先追逐自己名下最低的未接飞盘
                const incoming = m.aiFrisbees.filter(f => !f.caught && f.aiIdx === i).sort((a, b) => a.y - b.y)[0];
                if (incoming) m.aiFrisbeeTargetX[i] = incoming.targetX;
                if (m.rivalJumpPhases[i] > 0) {
                    m.rivalJumpPhases[i] += dt * 1.75;
                    if (m.rivalJumpPhases[i] >= 1) m.rivalJumpPhases[i] = 0;
                }
                const rJump = m.rivalJumpPhases[i] > 0 ? Math.sin(m.rivalJumpPhases[i] * Math.PI) * 3.0 : 0;
                const cur = rv.node.position;
                const dx = m.aiFrisbeeTargetX[i] - cur.x;
                const stepX = Math.max(-5.2 * dt, Math.min(5.2 * dt, dx));
                rv.node.setPosition(cur.x + stepX, 0, 4.4);
                const aiYaw = 180 + Math.max(-42, Math.min(42, dx * 18));
                rv.node.setRotationFromEuler(0, aiYaw, 0);
                const aiBank = Math.max(-16, Math.min(16, -dx * 7));
                const aiSpd = Math.min(5.8, Math.abs(dx) * 3.5 + 0.5);
                this.animateSport3DActor(rv, dt, aiSpd, rJump, 0, m.rivalJumpPhases[i], 'frisbee', aiBank);
            });
            const bestAiScore = Math.max(m.aiFrisbeeScores[0], m.aiFrisbeeScores[1]);
            if (m.scoreLbl) m.scoreLbl.string = `我方 ${m.score}分 vs AI ${bestAiScore}分 · 目标 ${m.targetScore} (×${Math.max(1, m.combo)})`;
            if (m.timeLeft <= 0) {
                this.finishSportMatch(m.score >= m.targetScore, m.score);
            }
        } else if (m.sportId === 'swim') {
            if (m.swimCooldown > 0) m.swimCooldown = Math.max(0, m.swimCooldown - dt);
            if (m.swimSurgeTimer > 0) m.swimSurgeTimer = Math.max(0, m.swimSurgeTimer - dt);
            if (m.swimChokeTimer > 0) m.swimChokeTimer = Math.max(0, m.swimChokeTimer - dt);
            if (m.holding && m.swimCooldown <= 0) {
                m.swimCharge = Math.min(100, m.swimCharge + dt * 92);
            }
            const swimBase = 1.2 + m.powerRatio * 0.7;
            m.playerDist = Math.min(100, m.playerDist + swimBase * dt);
            m.rivalDists[0] = Math.min(100, m.rivalDists[0] + baseRivalPace * 0.95 * dt);
            m.rivalDists[1] = Math.min(100, m.rivalDists[1] + baseRivalPace * 0.88 * dt);
            // 从泳池底线 z=+7.8 游向泳池北岸 z=+0.35（身体半潜水中 + 水面 3D 涟漪泡圈 + 持续尾流水花！）
            const pz = 7.8 - (m.playerDist / 100) * 7.45;
            const pSubmergeY = m.swimChokeTimer > 0 ? -0.64 : m.holding ? -0.54 : m.swimSurgeTimer > 0 ? -0.36 : -0.46;
            const pSwimPitch = m.swimChokeTimer > 0 ? 18 : m.swimSurgeTimer > 0 ? -12 : m.holding ? 8 : 0;
            const pPaddleSpeed = m.swimSurgeTimer > 0 ? 7.8 : m.holding ? 2.4 : 4.2;
            if (m.player3D) {
                m.player3D.node.setPosition(0, pSubmergeY, pz);
                this.animateSport3DActor(m.player3D, dt, pPaddleSpeed, 0, pSwimPitch, 0, 'swim');
            }
            if (m.swimRipples[0] && isValid(m.swimRipples[0], true)) {
                m.swimRipples[0].setPosition(0, 0.04, pz + 0.35);
                const rPulse = (m.swimSurgeTimer > 0 ? 1.15 : 1.0) + Math.sin(elapsed * 4.5) * 0.06;
                m.swimRipples[0].setScale(rPulse, 1, rPulse);
            }
            m.rivals3D.forEach((rv, i) => {
                const rz = 7.8 - (m.rivalDists[i] / 100) * 7.45;
                const rx = this.sportPerspectiveLaneX(i === 0 ? -1 : 1, rz, true);
                rv.node.setPosition(rx, -0.46, rz);
                this.animateSport3DActor(rv, dt, 3.8 + i * 0.3, 0, 0, 0, 'swim');
                const rp = m.swimRipples[i + 1];
                if (rp && isValid(rp, true)) {
                    rp.setPosition(rx, 0.04, rz + 0.35);
                    const s = 1.0 + Math.sin(elapsed * 4.2 + (i + 1) * 2.1) * 0.06;
                    rp.setScale(s, 1, s);
                }
            });
            // 持续生成细腻小水珠，轻盈自然不突兀！
            m.swimSplashTimer += dt;
            if (m.swimSplashTimer >= 0.22) {
                m.swimSplashTimer = 0;
                if (m.player3D) {
                    this.spawnSportSplash3D((Math.random() - 0.5) * 0.45, 0.10, pz + 0.55, '#FFFFFF', m.swimSurgeTimer > 0 ? 3 : 1, 0.11);
                }
                m.rivals3D.forEach((rv) => {
                    const p = rv.node.position;
                    this.spawnSportSplash3D(p.x + (Math.random() - 0.5) * 0.35, 0.10, p.z + 0.55, '#E8FBFF', 1, 0.10);
                });
            }
            if (m.gaugeFill) {
                m.gaugeFill.clear();
                const inGreen = m.swimCharge >= 60 && m.swimCharge <= 88;
                m.gaugeFill.fillColor = this.color(inGreen ? '#4BE36E' : m.swimCharge > 88 ? '#FF5544' : '#65D4FF');
                m.gaugeFill.roundRect(-360, -18, Math.max(10, 720 * (m.swimCharge / 100)), 36, 12);
                m.gaugeFill.fill();
            }
            const bestRival = Math.max(m.rivalDists[0], m.rivalDists[1]);
            if (m.scoreLbl) m.scoreLbl.string = `我方 ${Math.round(m.playerDist)}m  vs  领先对手 ${Math.round(bestRival)}m`;
            if (m.playerDist >= 100 || bestRival >= 100 || m.timeLeft <= 0) {
                this.finishSportMatch(m.playerDist >= bestRival, Math.round(m.playerDist * 10 + m.timeLeft * 22));
            }
        } else if (m.sportId === 'tug') {
            m.rivalSurgeTimer -= dt;
            if (m.rivalSurgeTimer <= 0) {
                m.rivalSurgeActive = !m.rivalSurgeActive;
                m.rivalSurgeTimer = m.rivalSurgeActive ? 1.8 : (2.4 + Math.random() * 1.1);
                if (m.warnLbl && isValid(m.warnLbl, true)) {
                    m.warnLbl.string = m.rivalSurgeActive ? '⚡ 对手红光猛拉！快按住按钮稳住阵脚！' : '🪢 对手喘气啦！狂点按钮往回拉！';
                    m.warnLbl.color = this.color(m.rivalSurgeActive ? '#D93B3B' : '#2D8A48');
                }
            }
            if (m.tugRecoil > 0) m.tugRecoil = Math.max(0, m.tugRecoil - dt * 5.0);
            const rivalPull = m.rivalSurgeActive ? (m.holding ? 0.15 : 1.45) : (0.50 + m.cupTier * 0.06);
            m.tugPos = Math.min(2.6, Math.max(-2.6, m.tugPos - rivalPull * dt));
            if (m.rope3D) m.rope3D.setPosition(0, 0, m.tugPos * 0.5);
            if (m.ribbon3D) m.ribbon3D.setPosition(0, 0, m.tugPos);
            if (m.player3D) {
                m.player3D.node.setPosition(0, 0, 7.0 + m.tugPos * 0.35);
                this.animateSport3DActor(m.player3D, dt, m.holding ? 1.8 : 3.2, 0, m.holding ? -22 : -15, 0, 'tug', m.tugRecoil * 9);
            }
            if (m.rivals3D[0]) {
                m.rivals3D[0].node.setPosition(0, 0, 2.2 + m.tugPos * 0.35);
                this.animateSport3DActor(m.rivals3D[0], dt, m.rivalSurgeActive ? 4.0 : 2.0, 0, m.rivalSurgeActive ? -24 : -14, 0, 'tug', 0);
            }
            if (m.scoreLbl) m.scoreLbl.string = m.tugPos >= 0 ? `我方占优 ${Math.round(m.tugPos / 0.026)}%` : `对手领先 ${Math.round(-m.tugPos / 0.026)}%`;
            if (m.tugPos >= 2.4 || m.tugPos <= -2.4 || m.timeLeft <= 0) {
                this.finishSportMatch(m.tugPos >= 0, Math.max(100, Math.round((m.tugPos + 2.6) * 200)));
            }
        }
    }

    private finishSportMatch(won: boolean, score: number) {
        const m = this.sportMatch;
        if (!m || m.finished) return;
        m.finished = true;
        const cup = CUP_LEAGUES[m.cupTier - 1];
        const def = SPORTS_CATALOG.find(s => s.id === m.sportId) || SPORTS_CATALOG[0];
        const c = this.dailyCandidate();
        const sp = c.sports!;
        const prof = getOrCreatePetSportProfile(sp, m.petId);
        prof.plays++;
        sp.totalPlays++;
        const isFirstClear = won && (sp.cupCleared[m.sportId] || 0) < m.cupTier;
        if (won) {
            prof.wins++;
            sp.totalWins++;
            if (isFirstClear) sp.cupCleared[m.sportId] = m.cupTier;
        }
        if (score > (sp.bestScores[m.sportId] || 0)) sp.bestScores[m.sportId] = score;
        const baseCoins = won ? cup.winCoins : Math.round(cup.winCoins * 0.4);
        const baseGems = isFirstClear ? cup.firstGems : (won ? 8 : 0);
        const baseSportXp = won ? cup.winXp : Math.round(cup.winXp * 0.45);
        const lvUp = addPetSportXp(prof, baseSportXp);
        c.coins = Math.min(100000000, c.coins + baseCoins);
        c.gems = Math.min(100000000, c.gems + baseGems);
        recordAchievement(c.achievements!, 'sportPlay');
        if (won) recordAchievement(c.achievements!, 'sportWin');
        if (!this.commitShop(c)) return;
        this.gainXP(won ? 35 : 15);
        this.renderHeader();
        this.refreshTaskRedDots();
        SoundManager.playSfx(won ? 'happy' : 'sick');

        const resultTitle = won ? `${def.shortName}夺冠！` : `${def.shortName}惜败`;
        const desc = [
            `${this.petDisplayName(m.petId)} 赛场得分：${score}` + (isFirstClear ? `（首通 ${cup.name}！）` : ''),
            `运动经验 +${baseSportXp}（当前运动 Lv.${prof.level}` + (lvUp > 0 ? `，升级 +${lvUp}！` : '') + '）',
            won ? '看广告可再领双倍奖金与运动经验！' : '去升星或喝瓶能量饮料，下次必胜！',
        ].join('\n');

        const sportIdSaved = m.sportId;
        const petIdSaved = m.petId;
        this.showDialog(
            resultTitle,
            desc,
            [
                {
                    title: '看广告 2 倍领',
                    run: () => {
                        if (this.rewardedVideoPending) { this.toast('广告播放中，请勿重复请求'); return; }
                        this.requestRewardedAd(() => {
                            const c2 = this.dailyCandidate();
                            c2.coins = Math.min(100000000, c2.coins + baseCoins);
                            if (baseGems > 0) c2.gems = Math.min(100000000, c2.gems + baseGems);
                            const p2 = getOrCreatePetSportProfile(c2.sports!, petIdSaved);
                            addPetSportXp(p2, baseSportXp);
                            if (!this.commitShop(c2)) return;
                            this.closeDialog();
                            this.renderHeader();
                            this.showRewardToast(
                                baseGems > 0 ? [{ kind: 'coins', amount: baseCoins }, { kind: 'gems', amount: baseGems }] : [{ kind: 'coins', amount: baseCoins }],
                                '运动双倍礼',
                            );
                            this.renderSportsHub();
                        }, '广告未完整观看，未发放双倍奖金');
                    },
                },
                {
                    title: '再来一局',
                    run: () => { this.closeDialog(); this.startSportMatch(sportIdSaved); },
                },
            ],
        );
        // 在结算弹窗安全内容区嵌入项目统一的手绘金币/钻石奖励行（art/header/coin-icon & diamond-icon）
        const dlgContent = this.dialog?.getChildByName('通用弹窗面板')?.getChildByName('弹窗安全内容');
        if (dlgContent) {
            const bodyNode = dlgContent.getChildByName('弹窗正文');
            if (bodyNode) bodyNode.setPosition(0, 74, 0);
            const rwRow = this.uiNode(dlgContent, '运动结算货币奖励行', 0, -14, 420, 44);
            const hasGems = baseGems > 0;
            const coinX = hasGems ? -94 : -24;
            const cIcon = this.uiNode(rwRow, '结算金币图标', coinX, 0, 34, 34);
            const cSp = cIcon.addComponent(Sprite); cSp.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load('art/header/coin-icon/spriteFrame', SpriteFrame, (e, f) => {
                if (e || !f || !isValid(cSp, true) || !isValid(cIcon, true)) return;
                cSp.spriteFrame = f;
                cIcon.getComponent(UITransform)!.setContentSize(34, 34 * f.rect.height / f.rect.width);
            });
            const cLbl = this.headerText(rwRow, `+${baseCoins}`, coinX + 58, 0, 92, 34, 28);
            cLbl.color = this.color('#8B4712'); cLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            if (hasGems) {
                const gIcon = this.uiNode(rwRow, '结算钻石图标', 58, 0, 36, 32);
                const gSp = gIcon.addComponent(Sprite); gSp.sizeMode = Sprite.SizeMode.CUSTOM;
                resources.load('art/header/diamond-icon/spriteFrame', SpriteFrame, (e, f) => {
                    if (e || !f || !isValid(gSp, true) || !isValid(gIcon, true)) return;
                    gSp.spriteFrame = f;
                    gIcon.getComponent(UITransform)!.setContentSize(36, 36 * f.rect.height / f.rect.width);
                });
                const gLbl = this.headerText(rwRow, `+${baseGems}`, 114, 0, 88, 34, 28);
                gLbl.color = this.color('#246DB8'); gLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            }
        }
        const closeBtn = this.dialog?.getChildByName('通用弹窗面板')?.getChildByName('商店素材-close');
        if (closeBtn) {
            closeBtn.off(Node.EventType.TOUCH_END);
            this.shopButton(closeBtn, () => { this.closeDialog(); this.renderSportsHub(); });
        }
    }

    update(dt: number) {
        if (this.appHidden) return;
        this.updateNightFireworks(Math.max(0, Math.min(dt, 0.1)));
        const clampedDt = Math.max(0, Math.min(dt, 0.1));
        this.updateSportMatch(clampedDt);
        this.updateYardBonuses(clampedDt);
        this.updateDayNight(clampedDt);
        const delta = Math.max(0, Math.min(dt, 0.1));
        const steps = Math.max(1, Math.ceil(delta / (1 / 60))), step = delta / steps;
        const expiredActors: Actor[] = [];
        for (let i = 0; i < steps; i++) {
            const animActors = this.page === 'adventure' ? [...this.actors, ...this.advGuestActors] : this.actors;
            animActors.forEach(a => {
                if (!isValid(a.node, true)) return;
                if (a.dying && a.dying > 0) {
                    a.dying += step;
                    const fallT = Math.min(1, a.dying / 0.55);
                    const roll = fallT * fallT * 86;
                    a.visual.setRotationFromEuler(0, 0, roll);
                    a.node.setPosition(a.node.position.x, fallT * 0.14, a.node.position.z);
                    if (!a.ghostSpawned && a.dying >= 0.35) {
                        a.ghostSpawned = true;
                        this.playPetGhostRise(a.node.worldPosition);
                    }
                    if (a.dying >= 2.2) {
                        const fade = Math.max(0, 1 - (a.dying - 2.2) / 0.6);
                        const sc = this.petNodeScale * fade;
                        a.node.setScale(sc, sc, sc);
                    }
                    if (a.dying >= 2.8 && expiredActors.indexOf(a) === -1) expiredActors.push(a);
                    return;
                }
                const isCat = BREEDS[a.pet.id].kind === 'cat';
                const tiredFactor = a.pet.energy <= 5 ? 0.55 : a.pet.health < 30 ? 0.50 : 1;
                const cruise = (isCat ? 0.86 : 0.96) * tiredFactor;
                a.idleTime = (a.idleTime || 0) + step;
                let desiredSpeed = 0;
                let happyHop = 0;
                let turnDelta = 0;
                const socializing = this.page !== 'adventure' && (a.socialUntil || 0) > this.socialTime;
                const celebrating = this.page !== 'adventure' && a.timer < 0;
                if (this.page === 'adventure') {
                    // 全屏冒险模式：仅在路上的 3D 猫狗模型在中间石板小路上与宝箱齐平持续奔跑！
                    if (!a.node.active) return;
                    a.speed = cruise;
                    a.phase = (a.phase + step * 8.6) % (Math.PI * 2);
                    a.tailExcite = 0.55;
                    a.facing = 180;
                } else {
                if (celebrating) {
                    a.timer = Math.min(0, a.timer + step);
                    happyHop = Math.abs(Math.sin(a.timer * 7.8)) * 0.22;
                    a.node.setPosition(a.node.position.x, happyHop, a.node.position.z);
                } else if (socializing) {
                    a.node.setPosition(a.node.position.x, 0, a.node.position.z);
                } else {
                    const pos = a.node.position;
                    let dx = a.target.x - pos.x, dz = a.target.z - pos.z, distance = Math.hypot(dx, dz);
                    const pickNewTarget = () => {
                        let bestX = pos.x, bestZ = pos.z, bestScore = -1e9;
                        const spanX = (this.yardMaxX - this.yardMinX) - 0.3;
                        const spanZ = (this.yardMaxZ - this.yardMinZ) - 0.3;
                        for (let tries = 0; tries < 6; tries++) {
                            const cx = this.yardMinX + 0.15 + Math.random() * spanX;
                            const cz = this.yardMinZ + 0.15 + Math.random() * spanZ;
                            // 避开已摆放建筑的占地范围，让随机漫步目标落在开阔草坪上
                            const hitsFurn = (this.data.placedFurniture || []).some(pf => {
                                const fd = findFurniture(pf.id);
                                return fd ? Math.hypot(cx - pf.x, cz - pf.z) < fd.radius * 0.85 + 0.35 : false;
                            });
                            if (hitsFurn) continue;
                            const distSelf = Math.hypot(cx - pos.x, cz - pos.z);
                            let minOther = 99;
                            for (const o of this.actors) {
                                if (o === a || !isValid(o.node, true)) continue;
                                const d = Math.hypot(cx - o.node.position.x, cz - o.node.position.z);
                                if (d < minOther) minOther = d;
                            }
                            const score = Math.min(minOther, 2.5) * 1.4 + Math.min(distSelf, 3.2) * 0.5;
                            if (score > bestScore) { bestScore = score; bestX = cx; bestZ = cz; }
                        }
                        a.target.set(bestX, 0, bestZ);
                        a.timer = 0.7 + Math.random() * 1.3;
                        a.walkAge = 0;
                        dx = bestX - pos.x; dz = bestZ - pos.z; distance = Math.hypot(dx, dz);
                    };
                    // 实时追踪目标家具最新坐标（防止移动家具后仍走向旧坐标）
                    if (a.activity) {
                        const livePf = (this.data.placedFurniture || []).find(f => f.uid === a.activity!.furnitureUid);
                        if (!livePf) {
                            a.activity = undefined;
                            if (isValid(a.visual, true)) a.visual.active = true;
                        } else {
                            const loff = findFurniture(livePf.id)?.entryOffset || [0, 0.32];
                            const tx = livePf.x + loff[0], tz = livePf.z + loff[1];
                            a.target.set(tx, 0, tz);
                            if (a.activity.arrived) a.node.setPosition(tx, 0, tz);
                            dx = tx - a.node.position.x; dz = tz - a.node.position.z; distance = Math.hypot(dx, dz);
                        }
                    }
                    if (distance <= 0.16) {
                        a.walkAge = 0;
                        if (a.activity && !a.activity.arrived) {
                            a.activity.arrived = true;
                            const pf = (this.data.placedFurniture || []).find(f => f.uid === a.activity!.furnitureUid);
                            const fdef = pf ? findFurniture(pf.id) : undefined;
                            if (a.activity.type === 'eat') {
                                a.activity.until = this.socialTime + 2.4;
                                if (!a.activity.consumed) {
                                    a.activity.consumed = true;
                                    this.autoConsumeCareItem(a.pet, 'food', fdef?.feedBonus || 0);
                                    if (pf) this.damageFurniture(pf.uid, 4);
                                }
                            } else if (a.activity.type === 'clean') {
                                a.activity.until = this.socialTime + 2.8;
                                if (fdef?.hideInside && isValid(a.visual, true)) a.visual.active = false;
                                if (!a.activity.consumed) {
                                    a.activity.consumed = true;
                                    if (!this.autoConsumeCareItem(a.pet, 'soap', fdef?.cleanBonus || 0)) {
                                        const gain = Math.round(6 * (1 + (fdef?.cleanBonus || 0)));
                                        a.pet.clean = Math.min(100, a.pet.clean + gain);
                                        this.dirty = true;
                                    }
                                    if (pf) this.damageFurniture(pf.uid, 4);
                                }
                            } else if (a.activity.type === 'play') {
                                a.activity.until = this.socialTime + 3.2;
                                if (!a.activity.consumed) {
                                    a.activity.consumed = true;
                                    if (!this.autoConsumeCareItem(a.pet, 'toy', fdef?.playBonus || 0)) {
                                        a.pet.joy = Math.min(100, a.pet.joy + 4);
                                        this.dirty = true;
                                    }
                                    if (pf) this.damageFurniture(pf.uid, 5);
                                }
                            } else if (a.activity.type === 'sleep') {
                                a.activity.zzzTimer = 0.05;
                                if (this.page === 'home' || this.page === 'pet') SoundManager.playSfx('sleep');
                                // 有屋顶门洞的狗屋：走到门洞后钻进屋内隐藏身形，仅冒 Zzz，绝不穿墙穿屋顶
                                if (fdef?.hideInside && isValid(a.visual, true)) {
                                    a.visual.active = false;
                                } else if (pf) {
                                    // 敞口猫窝/云朵床：端正朝前窝在软垫上，零穿模
                                    a.facing = 0;
                                }
                            }
                        } else if (a.activity && a.activity.arrived) {
                            const pf = (this.data.placedFurniture || []).find(f => f.uid === a.activity!.furnitureUid);
                            const fdef = pf ? findFurniture(pf.id) : undefined;
                            if (!pf) {
                                a.activity = undefined;
                                if (isValid(a.visual, true)) a.visual.active = true;
                            } else if (a.activity.type === 'sleep') {
                                if (fdef?.hideInside && isValid(a.visual, true)) a.visual.active = false;
                                a.activity.tickAcc += step;
                                if (a.activity.tickAcc >= 1.0) {
                                    a.activity.tickAcc -= 1.0;
                                    a.pet.energy = Math.min(100, a.pet.energy + (fdef?.sleepRate || 0.17));
                                    this.dirty = true;
                                }
                                a.activity.zzzTimer -= step;
                                if (a.activity.zzzTimer <= 0) {
                                    a.activity.zzzTimer = 1.05;
                                    this.spawnZzzBubble(a);
                                }
                                if (a.pet.energy >= 98) {
                                    const bedUid = a.activity.furnitureUid;
                                    a.activity = undefined;
                                    if (isValid(a.visual, true)) a.visual.active = true;
                                    a.timer = 0.5;
                                    recordDaily(this.data.daily, 'rest');
                                    if (!this.data.achievements) this.data.achievements = newAchievements();
                                    recordAchievement(this.data.achievements, 'rest');
                                    this.damageFurniture(bedUid, 5);
                                    this.dirty = true;
                                }
                            } else if (this.socialTime >= a.activity.until) {
                                a.activity = undefined;
                                if (isValid(a.visual, true)) a.visual.active = true;
                                a.timer = 0.6;
                            }
                        } else {
                            if (isValid(a.visual, true) && !a.visual.active) a.visual.active = true;
                            a.timer -= step;
                            if (a.timer <= 0) {
                                if (!this.tryStartFurnitureActivity(a)) pickNewTarget();
                            }
                        }
                    } else {
                        a.walkAge = (a.walkAge || 0) + step;
                        // 防止被同伴或边界阻挡导致一直走不到目标而原地僵住。
                        if (a.walkAge > 6.5) { a.activity = undefined; pickNewTarget(); }
                    }
                    // 没体力且未在活动中时，立即主动去猫窝/狗窝休息
                    if (!a.activity && a.pet.energy < 30 && distance > 0.16) {
                        this.tryStartFurnitureActivity(a);
                    }
                    if (distance > 0.16) {
                        a.facing = Math.atan2(dx, dz) * 180 / Math.PI;
                        const yaw = a.node.eulerAngles.y;
                        const angleErr = Math.abs(((a.facing - yaw + 540) % 360) - 180);
                        // 大角度转向时先原地小碎步转正再迈步前行，避免横移滑步。
                        const align = Math.max(0.12, Math.min(1, 1 - Math.max(0, angleErr - 28) / 70));
                        const approach = Math.max(0.28, Math.min(1, (distance - 0.10) / 0.45));
                        desiredSpeed = cruise * align * approach;
                    }
                    a.node.setPosition(pos.x, 0, pos.z);
                }
                // 平滑加减速与弧线转向
                const speedBlend = 1 - Math.exp(-step * (desiredSpeed > (a.speed || 0) ? 5.5 : 8.5));
                a.speed = (a.speed || 0) + (desiredSpeed - (a.speed || 0)) * speedBlend;
                if (a.facing !== undefined) {
                    const yaw = a.node.eulerAngles.y;
                    const difference = ((a.facing - yaw + 540) % 360) - 180;
                    const turnRate = socializing || celebrating ? 8.5 : 6.2;
                    turnDelta = difference * (1 - Math.exp(-step * turnRate));
                    a.node.setRotationFromEuler(0, yaw + turnDelta, 0);
                }
                let travel = 0;
                if (!celebrating && !socializing && a.speed > 0.015) {
                    const pos = a.node.position, dx = a.target.x - pos.x, dz = a.target.z - pos.z, distance = Math.hypot(dx, dz);
                    if (distance > 0.10) {
                        travel = Math.min(distance - 0.10, a.speed * step);
                        a.node.setPosition(pos.x + dx / distance * travel, 0, pos.z + dz / distance * travel);
                    }
                }
                if (travel > 0 || Math.abs(turnDelta) * 0.042 > 0.002) {
                    a.phase = (a.phase + travel * 8.2 + Math.abs(turnDelta) * 0.042) % (Math.PI * 2);
                }
                }
                // 步相按真实位移与原地转身碎步共同推进，保证脚掌踩实不滑步。
                const gaitRaw = Math.min(1, (a.speed / cruise) + Math.min(0.45, Math.abs(turnDelta) / (step * 180 + 1e-4) * 0.35));
                // 闲置时偶尔俏皮转头歪头张望
                a.lookTimer = (a.lookTimer ?? 2) - step;
                if (a.lookTimer <= 0) {
                    a.lookTimer = 2.0 + Math.random() * 2.8;
                    if (gaitRaw < 0.15 && !socializing && !celebrating) {
                        a.lookYaw = (Math.random() - 0.5) * 30;
                        a.lookTilt = (Math.random() - 0.5) * 16;
                    } else {
                        a.lookYaw = 0; a.lookTilt = 0;
                    }
                }
                const settle = 1 - Math.exp(-step * 14);
                const sleeping = a.activity?.type === 'sleep' && a.activity.arrived;
                const gait = celebrating || sleeping ? 0 : gaitRaw;
                const t = a.idleTime;
                const breath = Math.sin(t * (isCat ? 2.2 : 2.8)) * 0.018 * (1 - gait * 0.7);
                const bounce = gait * Math.abs(Math.sin(a.phase)) * (isCat ? 0.052 : 0.064);
                const roll = gait * Math.sin(a.phase) * (isCat ? 4.4 : 5.4);
                const sway = gait * Math.cos(a.phase) * (isCat ? 3.2 : 4.0);
                const pitch = gait * (isCat ? 2.4 : 3.2) + (celebrating ? -Math.sin(a.timer * 7.8) * 10 : 0);
                const squashY = celebrating
                    ? 1 + Math.sin(a.timer * 15.6) * 0.075
                    : 1 + breath + gait * (Math.abs(Math.sin(a.phase)) - 0.45) * 0.055;
                const squashXZ = 1 / Math.sqrt(Math.max(0.85, squashY));
                a.visual.setPosition(0, a.visual.position.y + (bounce - a.visual.position.y) * settle, 0);
                a.visual.setRotationFromEuler(
                    a.visual.eulerAngles.x + (pitch - a.visual.eulerAngles.x) * settle,
                    a.visual.eulerAngles.y + (sway - a.visual.eulerAngles.y) * settle,
                    a.visual.eulerAngles.z + (roll - a.visual.eulerAngles.z) * settle,
                );
                a.visual.setScale(
                    a.visual.scale.x + (squashXZ - a.visual.scale.x) * settle,
                    a.visual.scale.y + (squashY - a.visual.scale.y) * settle,
                    a.visual.scale.z + (squashXZ - a.visual.scale.z) * settle,
                );

                // 关节级卡通走路、摇尾、抖耳与互动动画
                const rig = a.rig;
                if (rig && isValid(rig.head, true)) {
                    const sA = Math.sin(a.phase), sB = -sA;
                    const swingAmp = (isCat ? 28 : 32) * gait;
                    const legA = celebrating ? -18 : sA * swingAmp;
                    const legB = celebrating ? -18 : sB * swingAmp;
                    const liftA = celebrating ? 0 : Math.max(0, Math.cos(a.phase)) * 0.048 * gait;
                    const liftB = celebrating ? 0 : Math.max(0, -Math.cos(a.phase)) * 0.048 * gait;
                    const poseLeg = (leg: Node, key: string, rotX: number, liftY: number) => {
                        const p = rig.pivots[key];
                        leg.setRotationFromEuler(leg.eulerAngles.x + (rotX - leg.eulerAngles.x) * settle, 0, 0);
                        leg.setPosition(p[0], p[1] + liftY, p[2]);
                    };
                    poseLeg(rig.legFL, 'legFL', legA, liftA);
                    poseLeg(rig.legBR, 'legBR', legA, liftA);
                    poseLeg(rig.legFR, 'legFR', legB, liftB);
                    poseLeg(rig.legBL, 'legBL', legB, liftB);

                    // 头部：转向先行引导 + 迈步轻点 + 社交点头 + 闲置歪头张望
                    const diffYaw = a.facing !== undefined ? ((a.facing - a.node.eulerAngles.y + 540) % 360) - 180 : 0;
                    const targetHeadYaw = sleeping ? 0 : gait > 0.1 ? Math.max(-22, Math.min(22, diffYaw * 0.4)) : (socializing ? Math.sin(t * 5) * 6 : (a.lookYaw || 0));
                    const targetHeadPitch = sleeping ? 18 + Math.sin(t * 1.4) * 2.5 : celebrating ? -10 : socializing ? Math.sin(t * 7.5) * 8 : gait * Math.cos(a.phase * 2) * 3.8 + breath * 95;
                    const targetHeadRoll = sleeping ? 8 : celebrating ? Math.sin(t * 9) * 10 : gait > 0.1 ? -Math.sin(a.phase) * 3.0 * gait : (a.lookTilt || 0);
                    const headEase = 1 - Math.exp(-step * 8);
                    rig.head.setRotationFromEuler(
                        rig.head.eulerAngles.x + (targetHeadPitch - rig.head.eulerAngles.x) * headEase,
                        rig.head.eulerAngles.y + (targetHeadYaw - rig.head.eulerAngles.y) * headEase,
                        rig.head.eulerAngles.z + (targetHeadRoll - rig.head.eulerAngles.z) * headEase,
                    );

                    // 耳朵：垂耳狗狗随步态上下Q弹摆动，猫咪及立耳狗狗（柯基/柴犬）轻缓呼应（平滑插值防跳变）
                    const earEase = 1 - Math.exp(-step * 12);
                    if (rig.uprightEars) {
                        const earBounce = gait * Math.sin(a.phase - 0.6) * 5.0;
                        const earTargetX = earBounce * 0.6;
                        const earTargetZL = earBounce;
                        const earTargetZR = -earBounce;
                        rig.earL.setRotationFromEuler(
                            rig.earL.eulerAngles.x + (earTargetX - rig.earL.eulerAngles.x) * earEase, 0,
                            rig.earL.eulerAngles.z + (earTargetZL - rig.earL.eulerAngles.z) * earEase,
                        );
                        rig.earR.setRotationFromEuler(
                            rig.earR.eulerAngles.x + (earTargetX - rig.earR.eulerAngles.x) * earEase, 0,
                            rig.earR.eulerAngles.z + (earTargetZR - rig.earR.eulerAngles.z) * earEase,
                        );
                    } else {
                        const flap = (gait * Math.abs(Math.sin(a.phase - 0.5)) * 11) + (celebrating ? 12 : 0) + Math.sin(t * 2.6) * 2.0;
                        const earSwingX = gait * Math.sin(a.phase - 0.4) * 6.0;
                        rig.earL.setRotationFromEuler(
                            rig.earL.eulerAngles.x + (earSwingX - rig.earL.eulerAngles.x) * earEase, 0,
                            rig.earL.eulerAngles.z + (flap - rig.earL.eulerAngles.z) * earEase,
                        );
                        rig.earR.setRotationFromEuler(
                            rig.earR.eulerAngles.x + (earSwingX - rig.earR.eulerAngles.x) * earEase, 0,
                            rig.earR.eulerAngles.z + (-flap - rig.earR.eulerAngles.z) * earEase,
                        );
                    }

                    // 尾巴：用独立相位积分推进，避免频率变化乘以总时间导致抽搐。
                    const targetExcite = celebrating || socializing ? 1 : gait * 0.65;
                    a.tailExcite = (a.tailExcite ?? targetExcite) + (targetExcite - (a.tailExcite ?? targetExcite)) * (1 - Math.exp(-step * 4.5));
                    const wagFreq = isCat ? (2.4 + a.tailExcite * 1.8) : (4.2 + a.tailExcite * 3.4);
                    a.tailPhase = ((a.tailPhase ?? (a.pet.id * 1.7)) + step * wagFreq) % (Math.PI * 2);
                    const wagAmp = isCat ? (13 + a.tailExcite * 9) : (18 + a.tailExcite * 12);
                    const tailY = Math.sin(a.tailPhase) * wagAmp;
                    const tailX = (isCat ? 4 : 5) * Math.cos(a.tailPhase) + (celebrating ? 8 : 0);
                    const tailEase = 1 - Math.exp(-step * 14);
                    rig.tail.setRotationFromEuler(
                        rig.tail.eulerAngles.x + (tailX - rig.tail.eulerAngles.x) * tailEase,
                        rig.tail.eulerAngles.y + (tailY - rig.tail.eulerAngles.y) * tailEase,
                        0,
                    );

                    // 地面阴影贴地且随弹跳柔和缩放
                    if (rig.shadow && isValid(rig.shadow, true)) {
                        const totalY = Math.max(0, a.node.position.y + a.visual.position.y * this.petNodeScale);
                        const shadowScale = Math.max(0.72, 1 - totalY * 0.55);
                        rig.shadow.setPosition(0, 0.02 - a.node.position.y / this.petNodeScale, -0.02);
                        rig.shadow.setScale(shadowScale, 1, shadowScale);
                    }
                    this.animateOutfitVfx(rig.outfitNode, this.socialTime);
                    this.animateCoatVfx(rig.coatVfxNode, this.socialTime);
                    this.animateInjuryNode(rig.injuryNode, this.socialTime);
                }
            });
            if (this.page === 'adventure') {
                this.socialTime += step;
                this.placeAdventureFormation(false, step);
            } else {
                this.resolvePetCollisions(step);
            }
        }
        if (expiredActors.length) {
            expiredActors.forEach(a => {
                if (isValid(a.node, true)) { a.node.active = false; a.node.destroy(); }
            });
            this.actors = this.actors.filter(a => expiredActors.indexOf(a) === -1);
        }
        this.updateSelectionRing();
        this.updateSocialBubbles();
        this.updateNeedBubbles();
        this.syncYardPoops(delta);
        this.updateGhosts(delta);
        this.updateBrooms(delta);
        this.updateFightClouds(delta);
        this.updateAdventureEventFx(delta);
        this.updateZzzBubbles(delta);
        this.updateLimitedFurnitureVfx(this.socialTime);
        this.updateAdventureScene(delta);
        this.updateProfilePreview(delta);
        if (Date.now() < this.noticeUntil) this.layoutNotice();
    }
    onDestroy() {
        this.clearNightEffects();
        this.brooms.forEach(b => { if (isValid(b.node, true)) b.node.destroy(); });
        this.brooms = [];
        this.clearProfilePreview();
        this.clearRecruitBackground();
        this.closeGmPanel();
        this.closeDialog();
        this.setRewardedVideoProvider(null);
        this.rewardedVideoDestroyed = true;
        if (typeof window !== 'undefined') {
            const host = window as unknown as { setCatParadiseRewardedAdProvider?: (p: RewardedVideoProvider | null) => void };
            if (host.setCatParadiseRewardedAdProvider === this.rewardedVideoSetter) delete host.setCatParadiseRewardedAdProvider;
        }
        input.off(Input.EventType.TOUCH_START, this.onWorldTouchStart, this);
        input.off(Input.EventType.TOUCH_START, this.onGmScreenTap, this);
        if (typeof window !== 'undefined' && window.removeEventListener) {
            window.removeEventListener('pointerdown', this.onGmScreenTap);
        }
        input.off(Input.EventType.TOUCH_MOVE, this.onWorldTouchMove, this);
        input.off(Input.EventType.TOUCH_END, this.onWorldTouch, this);
        input.off(Input.EventType.TOUCH_CANCEL, this.onWorldTouchCancel, this);
        input.off(Input.EventType.MOUSE_WHEEL, this.onWorldMouseWheel, this);
        this.unbindAppLifecycleListeners();
        this.unscheduleAllCallbacks(); if (this.data) this.persist();
        this.socialBubbles.forEach(b => { if (isValid(b.node, true)) b.node.destroy(); });
        this.socialBubbles = []; this.pairCooldowns.clear();
        this.needBubbles.forEach(b => { if (isValid(b.node, true)) b.node.destroy(); });
        this.needBubbles.clear(); this.needHistory.clear(); this.needQueue.clear(); this.needZeroNextAt.clear(); this.needZeroCursor.clear();
        this.poopVisuals.forEach(v => { v.smokes.forEach(s => s.mat.destroy()); if (isValid(v.node, true)) v.node.destroy(); });
        this.poopVisuals.clear();
        if (this.poopLayer && isValid(this.poopLayer, true)) this.poopLayer.destroy();
        this.poopLayer = null;
        this.ghosts.forEach(g => { if (isValid(g.node, true)) g.node.destroy(); });
        this.ghosts = [];
        this.brooms.forEach(b => { if (isValid(b.node, true)) b.node.destroy(); });
        this.brooms = [];
        this.fightClouds.forEach(fc => { if (isValid(fc.node, true)) fc.node.destroy(); });
        this.fightClouds = [];
        this.zzzBubbles.forEach(z => { if (isValid(z.node, true)) z.node.destroy(); });
        this.zzzBubbles = [];
        this.furnitureVisuals.forEach(v => { if (isValid(v.node, true)) v.node.destroy(); });
        this.furnitureVisuals.clear();
        if (this.furnitureLayer && isValid(this.furnitureLayer, true)) this.furnitureLayer.destroy();
        this.furnitureLayer = null;
        if (this.bubbleLayer && isValid(this.bubbleLayer, true)) this.bubbleLayer.destroy();
        this.bubbleLayer = null;
        if (this.selectionRing && isValid(this.selectionRing, true)) this.selectionRing.destroy();
        this.selectionRing = null; this.careIcons.clear(); this.skins.clear(); this.outfitIcons.clear();
        this.world?.destroy(); this.ui?.destroy(); this.background?.destroy();
        this.worldCamera?.node.destroy(); this.uiCamera?.node.destroy(); this.backgroundCamera?.node.destroy(); this.previewCamera?.node.destroy();
        this.previewFrame?.destroy(); this.previewTexture?.destroy();
        this.previewFrame = null; this.previewTexture = null;
        this.materials.forEach(m => m.destroy()); this.meshes.forEach(m => m.destroy());
        this.compositeTextures.forEach(t => t.destroy()); this.compositeTextures.clear();
        this.materials.clear(); this.meshes.clear(); this.petRigs.clear(); this.petSkins.clear(); this.petAvatars.clear(); this.shadowTexture = null;
    }
}
