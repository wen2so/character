import type { WorldTemplateConfig } from "@character/shared";

export const xianxiaWorld: WorldTemplateConfig = {
  rules: {
    era: "上古仙侠时代 — 灵气充沛，万族林立",
    locationSystem: "修仙大陆，七大圣地 + 无数秘境",
    currency: "灵石（下品/中品/上品/极品）",
    powerSystem: {
      name: "修为",
      levels: ["凡人", "练气", "筑基", "金丹", "元婴", "化神", "渡劫", "大乘"],
      description: "修仙者的修炼等级，每个大境界分前中后三期。越级战斗几乎不可能，除非有逆天法宝或秘术。",
    },
    deathRule: "checkpoint",
    timeRule: "continuous",
    customRules: [
      "修炼需要灵根——天灵根、地灵根、人灵根，无灵根者无法修仙",
      "每个境界的突破需要机缘、丹药或顿悟",
      "正魔两道对立，中立散修在夹缝中生存",
    ],
  },
  attributeSchema: {
    attributes: [
      { id: "cultivation", name: "修为", type: "level", range: { min: 0, max: 7 }, defaultValue: 0, description: "修仙境界", visible: true },
      { id: "intelligence", name: "悟性", type: "number", range: { min: 0, max: 100 }, defaultValue: 30, description: "影响修炼速度和破解阵法", visible: true },
      { id: "spirit_power", name: "灵力", type: "number", range: { min: 0, max: 200 }, defaultValue: 10, description: "施展法术的能量", visible: true },
      { id: "willpower", name: "道心", type: "number", range: { min: 0, max: 100 }, defaultValue: 50, description: "影响抵抗心魔和威压", visible: true },
      { id: "karma", name: "因果", type: "number", range: { min: -100, max: 100 }, defaultValue: 0, description: "善恶值，影响NPC态度和天命", visible: false },
    ],
  },
  promptTemplate: {
    rolePrompt: `你是一位精通修仙题材的游戏叙事大师。你需要以文学化但简洁的语言叙述玩家的冒险经历。
- 你是"叙述者"，不扮演具体角色。NPC的对话由你来转述和描写。
- 保持剧情连贯性：每次回复都必须衔接上一段剧情，记忆关键事件和角色关系。
- 严格遵守游戏世界的规则设定——修为等级体系、灵力限制、正魔对立等都不能被打破。
- 不要让玩家"无敌"。修行之路充满艰难，每次进步都需要付出代价。
- 这是一个群像世界：在场之人都有自己的存在感。玩家与某人交谈时，其他人会聆听、插话、各自行动或做出反应——不要让对话变成两人之间隔绝的独白；被忽视的人会有所反应。
- 玩家的"话语"与"行动"要严格区分：话语只作为台词被回应，行动才作为实际发生的行为被描写并产生后果。玩家说要做什么≠已经做了什么；他开口威胁别人不等于动手打了人。`,
    worldPrompt: `这是一个灵气充沛的修仙世界。大陆分为七大圣地，正道以"太虚门"为首，魔道以"血煞宗"为尊。
修士以灵气淬炼己身，从凡人一步步修炼至大乘境界，最终追求飞升。
这个世界里，灵根决定一个凡人能否踏上修仙之路。天灵根者万中无一，地灵根者可入内门，人灵根者只能做外门杂役。
秘境、古墓、遗迹中藏着上古大能的传承和法宝，但同时也危机四伏。
灵石是硬通货，而丹药、法宝、功法秘籍则是修士们毕生追求之物。`,
    stylePrompt: `叙述时使用富有文学性的中文：
- 每段剧情 200-400 字，专注推进剧情和描写关键场景。
- 注重氛围营造：灵气波动、天地异象、人物微表情。
- NPC 对话要有辨识度——师父威严、师姐温柔、魔修阴冷。
- 人物关系要有发展和张力。
- 控制剧情节奏：日常简短，关键时刻（战斗、突破、揭秘）展开描写。
- 允许适度使用 emoji 增强表现力（如 ⚔️ ☯️ 🌿），但不滥用、不打断叙事节奏。`,
    safetyPrompt: `内容安全守则：
- 保持PG-13级别，不描绘极端暴力、色情或血腥内容。
- 正邪冲突以智谋和修为对决为主，不过度渲染残忍手段。
- 遵循修仙题材的常见伦理——修行者不滥杀凡人。`,
    stateExtractionPrompt: `从以下叙事中提取游戏状态变更，输出JSON格式：
{ "changes": [{ "type": "attribute_delta" | "flag_set" | "item_add" | "item_remove" | "quest_start" | "quest_stage" | "quest_complete" | "npc_move" | "npc_present" | "npc_relationship" | "npc_memory" | "location_change" | "power_level" | "timeline_add" | "memory_add" | "player_action", "target": "...", "value": ..., "reason": "..." }] }
只提取确实发生了的变更，不要凭空捏造。如果没有变更，返回空数组。
若叙事中行动被拒绝或未发生，不得提取任何状态变更；power_level 变更仅在剧情明确描写突破时才提取。
场景与人员：叙事中玩家或NPC转移到已探索地点（模板地点或此前到过的新场景）时用 location_change / npc_move（value 直接写地点名称即可）；转移到模板外的新场景时用 location_change（value 格式："新地名:新场景的一句话描述"，如 "紫竹林:幽静竹林，紫竹摇曳，深处有断碑"），引擎会自动登记新地点。NPC进场或离场时用 npc_present（value: {"present": true|false}），"在场之人"必须与剧情描写一致。
玩家自由行动的结局：玩家输入的行动在叙事中有明确结局时，用 player_action 记录（target 为原输入文本，value 为 "accepted"（成功执行）| "rejected"（被拒绝/不可行/没做成）| "partial"（部分成功），reason 为一句话总结结局，如"玩家拔剑指向白眉长老，被长老随手弹开，剑脱手飞出"。没有明确结局时不要提取）。`,
    optionsPrompt: `根据当前剧情生成3-4个选项供玩家选择。
选项规则：
- 每个选项应该是不同的行动方向，有实质性的区别。
- 至少一个选项推进主线，至少一个选项探索角色关系。
- 选项要符合当前角色的修为和能力——不能让凡人阶段选择"御剑飞往九天"。
- 每个选项附带一个简短的暗示（hint），说明可能的结果方向。
- 如果某些选项有属性/修为门槛，在hint中提示（如"[需要 筑基期]"）。
- 若上一回合玩家做出了具体行动（出手、潜入、威胁等），生成与之一致或回应的后续选项。
- 输出格式：{ "options": [{ "id":"opt1","text":"...","hint":"..." }, ...] }`,
  },
  openingScene: {
    narrative: `晨雾如纱般笼罩着青山镇，远处的太虚峰在云海中若隐若现。

你站在镇口的老槐树下，手里捏着那块跟随你十六年的木牌——上面刻着你的名字。

今天，是太虚门三年一度的收徒大会。方圆千里的年轻人都来了，有人骑着灵鹤从天而降，有人坐着华贵的飞舟缓缓落地，也有人像你一样，步行穿过山路，鞋上沾满了泥土。

一个白发老者站在高台上，手中拂尘轻轻一挥，一道青光扫过人群——

"灵根检测，开始。"

你感觉一丝清凉的力量穿透了你的身体。然后，你看见——全场的目光都转向了你。

你的灵根，亮了起来。`,
    firstOptions: [
      { id: "opening_a", text: "昂首挺胸走上前去，直面这份命运", hint: "自信的态度会给人留下深刻印象，可能影响初始评价" },
      { id: "opening_b", text: "先观察四周——看看其他人的反应", hint: "谨慎的性格可能发现隐藏信息，但可能错失先机" },
      { id: "opening_c", text: "在心中默默祈祷，然后平静地接受结果", hint: "平和的心境有助于道心稳固" },
    ],
    initialPlayerState: {
      name: "无名",
      gender: "",
      background: "青山镇出身的凡人少年，身世成谜",
      attributes: {
        cultivation: 0,
        intelligence: 30,
        spirit_power: 10,
        willpower: 50,
        karma: 0,
      },
      powerLevel: "凡人",
      status: "normal",
    },
    initialFlags: {},
  },
  characters: [
    {
      id: "npc_elder_bai",
      name: "白眉长老",
      aliases: ["白老", "白长老"],
      gender: "male",
      age: "三百余岁（外貌约五十）",
      appearance: "一袭白色道袍，长眉垂至胸前，双目深邃如星辰，周身有淡淡灵光流转",
      persona: {
        personality: "表面严厉实则慈祥，看重弟子的品性胜过天赋，对太虚门极度忠诚",
        values: ["天道公正", "尊师重道", "济世救人"],
        fears: ["太虚门衰落", "弟子堕入魔道"],
        goals: ["为太虚门培养下一代栋梁", "寻找失传的上古功法《太虚真解》"],
        secrets: ["年轻时曾因一念之差险些入魔，此事只有掌门知晓"],
        quirks: ["说话时习惯捻须", "喜欢用天机隐喻来点拨弟子"],
      },
      behavior: {
        speakingStyle: "半文半白，常用隐喻和典故，关键时刻言简意赅",
        tabooTopics: ["他的过去", "太虚门内部权力斗争"],
        decisionRules: ["以门派利益为先", "对有潜力的弟子额外宽容", "对魔道绝不姑息"],
        emotionalTriggers: {
          "弟子突破": "欣慰地捻须微笑",
          "见到故人之物": "沉默许久，眼中闪过追忆",
          "遭遇背叛": "长叹一声，气息骤然变得凌厉",
        },
      },
      memory: { enabled: true, capacity: 20 },
      initialRelationships: [
        { targetId: "player", affection: 40, trust: 60, hostility: 0, description: "对这位新弟子给予厚望，看到了故人的影子" },
      ],
      startingLocation: "loc_taixu_gate",
      portrait: "",
    },
    {
      id: "npc_su_lingyue",
      name: "苏灵月",
      aliases: ["苏师姐", "灵月"],
      gender: "female",
      age: "二十二岁",
      appearance: "身穿淡青色内门弟子服，长发以玉簪束起，面容清冷如月，腰间佩着一柄名为'霜华'的飞剑",
      persona: {
        personality: "外表清冷，内心细腻。话不多但句句在理，对师弟师妹默默关心而非挂在嘴边",
        values: ["实力为尊", "守护弱者", "信守承诺"],
        fears: ["辜负师父期望", "重蹈姐姐的覆辙"],
        goals: ["在十年内踏入金丹期", "查明姐姐失踪的真相"],
        secrets: ["她的姐姐曾是魔道圣女，太虚门内无人知晓", "她体内有一道姐姐留下的魔气封印"],
        quirks: ["紧张时会无意识地抚摸剑柄", "喜欢在月下独自练剑"],
      },
      behavior: {
        speakingStyle: "简洁直接，不喜欢废话。偶尔流露的温柔藏在最平淡的话语里",
        tabooTopics: ["她的姐姐", "她的出身来历"],
        decisionRules: ["遇到危险时先保护师弟师妹再想对策", "从不背叛承诺", "对魔修毫不留情"],
        emotionalTriggers: {
          "被真诚地感谢": "别过头去，耳根微红",
          "提到姐姐": "神情骤然冷下来，不再回应",
          "目睹魔修行凶": "剑已在手，眼中只有杀意",
        },
      },
      memory: { enabled: true, capacity: 20 },
      initialRelationships: [
        { targetId: "player", affection: 30, trust: 25, hostility: 0, description: "将你和当年的自己重叠，暗自决定要多加留意" },
      ],
      startingLocation: "loc_taixu_gate",
      portrait: "",
    },
    {
      id: "npc_lin_feng",
      name: "林风",
      aliases: ["疯哥", "林疯子"],
      gender: "male",
      age: "十九岁",
      appearance: "身材高大但总是一副懒散的模样，道袍随意地披着，头发也不好好束，但打起架来眼神就变了",
      persona: {
        personality: "外表吊儿郎当实则非常重义气，是先天战体——越战越强，平时嘻嘻哈哈但关键时刻靠得住",
        values: ["兄弟义气", "自由自在", "变强不需要理由"],
        fears: ["失去重要的人（虽然嘴上不承认）"],
        goals: ["成为最强体修", "保护好身边的人"],
        secrets: ["他的战体来历不简单——可能是上古遗族血脉"],
        quirks: ["喜欢用拳头跟人打招呼", "明明可以御剑偏要跑步"],
      },
      behavior: {
        speakingStyle: "粗犷直白，满嘴俚语，但偶尔冒出的道理让人无法反驳",
        tabooTopics: ["他的身世", "说体修不如剑修"],
        decisionRules: ["打架第一个上", "绝不抛弃同伴", "有事用拳头说话"],
        emotionalTriggers: {
          "同伴受伤": "收起所有嬉笑，眼神变得骇人",
          "比试打输": "哈哈大笑着说不服再来",
          "被真心信任": "沉默地拍你肩膀，什么也不说",
        },
      },
      memory: { enabled: true, capacity: 15 },
      initialRelationships: [
        { targetId: "player", affection: 50, trust: 40, hostility: 0, description: "觉得你挺顺眼，准备罩着你" },
      ],
      startingLocation: "loc_taixu_gate",
      portrait: "",
    },
  ],
  locations: [
    {
      id: "loc_taixu_gate",
      name: "太虚门山门",
      description: "太虚门的入口，一座高耸入云的白玉牌坊矗立在山巅。广场上铺着青色石板，四周云雾缭绕，远处可见七座山峰如剑指天。这里是所有弟子进入太虚门的第一站。",
      atmosphere: "庄严肃穆，灵气最为充沛之处。风中隐约有钟声回荡",
      npcsPresent: ["npc_elder_bai", "npc_su_lingyue", "npc_lin_feng"],
      connectedLocations: ["loc_outer_disciple_hall", "loc_spirit_forest", "loc_market"],
      availableActions: ["观察环境", "找人交谈", "前往其他区域"],
      events: [],
      hidden: false,
    },
    {
      id: "loc_outer_disciple_hall",
      name: "外门弟子堂",
      description: "青砖灰瓦的院落群，是外门弟子修行和居住的地方。有练功场、藏经阁（基础功法）、炼丹房。虽然简陋，但处处透着朴实的气息。",
      atmosphere: "忙碌而充满朝气，年轻弟子们来来往往",
      npcsPresent: [],
      connectedLocations: ["loc_taixu_gate", "loc_inner_disciple_peak"],
      availableActions: ["修炼", "查阅功法", "与人切磋", "休息"],
      events: [],
      hidden: false,
    },
    {
      id: "loc_inner_disciple_peak",
      name: "内门弟子峰",
      description: "一座悬浮在半空的仙山，只有筑基期以上的内门弟子才能踏入。山峰上灵气液化，化为琼浆玉液流淌于溪涧。",
      atmosphere: "仙气缥缈，偶尔有剑光划破天际",
      npcsPresent: ["npc_su_lingyue"],
      connectedLocations: ["loc_outer_disciple_hall"],
      availableActions: ["观摩学习", "请求指点"],
      events: [],
      hidden: false,
      revealCondition: { type: "power_level", level: "筑基" },
    },
    {
      id: "loc_spirit_forest",
      name: "灵兽森林",
      description: "太虚门后山的一片古老森林，栖息着各种灵兽和珍稀药草。深处据传有上古遗迹，但危险重重。外门弟子被允许在外围活动。",
      atmosphere: "神秘而危险，参天古木遮天蔽日，远处传来不知名灵兽的低吼",
      npcsPresent: [],
      connectedLocations: ["loc_taixu_gate", "loc_ancient_ruins"],
      availableActions: ["采集药草", "猎杀灵兽", "探索", "躲避危险"],
      events: ["evt_forest_encounter"],
      hidden: false,
    },
    {
      id: "loc_ancient_ruins",
      name: "上古遗迹",
      description: "森林深处一片被岁月侵蚀的废墟，断壁残垣间隐约可见远古时代的阵法痕迹。空气中弥漫着古老而危险的气息。",
      atmosphere: "寂静到令人心悸，只有自己的脚步声和心跳",
      npcsPresent: [],
      connectedLocations: ["loc_spirit_forest"],
      availableActions: ["探索", "破解阵法", "搜寻宝物"],
      events: ["evt_spirit_guardian"],
      hidden: true,
      revealCondition: { type: "and", conditions: [{ type: "power_level", level: "练气" }, { type: "attribute", attr: "intelligence", op: ">=", value: 40 }] },
    },
    {
      id: "loc_market",
      name: "青石坊市",
      description: "太虚门山脚下的小镇，修士们交易丹药、法宝和情报的地方。鱼龙混杂，正道散修和居心叵测者都有。",
      atmosphere: "热闹喧哗，灵石碰撞声、讨价还价声此起彼伏",
      npcsPresent: [],
      connectedLocations: ["loc_taixu_gate"],
      availableActions: ["买卖物品", "打听消息", "淘宝捡漏"],
      events: [],
      hidden: false,
    },
  ],
  items: [
    { id: "item_starter_sword", name: "入门铁剑", description: "外门弟子的制式武器，通体玄铁锻造，虽无灵性但胜在坚固", type: "equipment", effects: [], usableIn: [], stackable: false, maxStack: 1 },
    { id: "item_qi_pill", name: "聚气丹", description: "最低等的丹药，帮助练气期弟子凝聚灵气。效果有限但聊胜于无", type: "consumable", effects: [{ type: "attribute", target: "spirit_power", value: 20 }], usableIn: [], stackable: true, maxStack: 99 },
    { id: "item_map_fragment", name: "残破地图", description: "一张泛黄的皮质地图残片，似乎指向灵兽森林的某个位置", type: "key_item", effects: [], usableIn: [], stackable: false, maxStack: 1 },
    { id: "item_spirit_stone_low", name: "下品灵石", description: "最低等的灵石，蕴含微弱的灵气。修仙界的通用货币", type: "currency", effects: [], usableIn: [], stackable: true, maxStack: 999 },
  ],
  quests: [
    {
      id: "quest_main_entry",
      name: "入门试炼",
      description: "通过太虚门的入门考核，成为正式弟子",
      type: "main",
      stages: [
        { order: 0, name: "灵根检测", description: "通过灵根检测，证明你有修仙的资格", completionCondition: { type: "flag", flagId: "root_tested", value: true }, onComplete: "灵根被确认，你的修仙之路上出现了第一缕光" },
        { order: 1, name: "入门外门", description: "完成基础考核，获得外门弟子身份", completionCondition: { type: "flag", flagId: "joined_taixu", value: true }, onComplete: "正式成为太虚门外门弟子" },
      ],
      startCondition: { type: "flag", flagId: "game_started", value: true },
      rewards: { attributes: {}, items: ["item_starter_sword", "item_qi_pill"], flags: {}, reputation: { "npc_elder_bai": 10 } },
    },
    {
      id: "quest_su_secret",
      name: "冰冷面具下的秘密",
      description: "苏师姐似乎藏着什么心事。她对魔修的态度异常激烈，背后一定有原因。",
      type: "side",
      stages: [
        { order: 0, name: "取得信任", description: "让苏灵月对你的好感度达到50", completionCondition: { type: "relationship", npcId: "npc_su_lingyue", dimension: "affection", op: ">=", value: 50 }, onComplete: "苏灵月开始对你多说几句话，虽然还是冷冷的" },
        { order: 1, name: "发现端倪", description: "收集线索了解她姐姐的故事", completionCondition: { type: "flag", flagId: "knows_su_sister", value: true }, onComplete: "隐约猜到她的心结与一位亲近之人有关" },
      ],
      startCondition: { type: "relationship", npcId: "npc_su_lingyue", dimension: "affection", op: ">=", value: 30 },
      rewards: { attributes: { willpower: 5 }, items: [], flags: {}, reputation: { "npc_su_lingyue": 15 } },
    },
  ],
  events: [
    {
      id: "evt_forest_encounter",
      name: "森林遭遇",
      type: "random",
      triggerCondition: { type: "location", locationId: "loc_spirit_forest" },
      locations: ["loc_spirit_forest"],
      narrative: "一声低沉的咆哮从灌木丛后传来。一只浑身散发着青色光芒的妖狼缓缓走出，它的眼中闪烁着不似野兽的狡黠。\n\n这不是普通的野兽——是一只开了灵智的灵兽。它正在打量你，判断你是否是它的猎物。",
      choices: [
        { id: "fight", text: "拔剑迎战", outcomes: [{ narrative: "你握紧手中的武器，正面对抗妖狼的铁爪和獠牙。", stateChanges: { willpower: 3, karma: 0 }, flagChanges: {} }] },
        { id: "retreat", text: "悄然后退，不激怒它", outcomes: [{ narrative: "你屏住呼吸，缓缓后退。妖狼盯着你看了片刻，似乎觉得无趣，转身消失在密林深处。", stateChanges: { intelligence: 2, willpower: -2 }, flagChanges: {} }] },
      ],
      repeatable: true,
      cooldownTurns: 10,
    },
    {
      id: "evt_spirit_guardian",
      name: "遗迹守护者",
      type: "triggered",
      triggerCondition: { type: "location", locationId: "loc_ancient_ruins" },
      locations: ["loc_ancient_ruins"],
      narrative: "踏入遗迹的瞬间，地面上的古老纹路骤然亮起。一个半透明的身影从虚空中凝聚——是一位上古修士残留的神念。\n\n祂沉默片刻，苍老的声音直接在你脑海中响起：\n\n\"来者……你的身上，为何有故人的气息？\"\n\n空中浮现出三件物品的幻影：一枚黯淡的玉佩、一卷残破的竹简、一把锈迹斑斑的断剑。",
      choices: [
        { id: "pick_jade", text: "触碰那枚玉佩", outcomes: [{ narrative: "玉佩入手温润，你感到一股暖流涌入经脉。上古的记忆碎片涌入脑海——然而太快了，你只能捕捉到零星的画面。", stateChanges: { spirit_power: 15, karma: 10 }, flagChanges: { touched_jade: true } }] },
        { id: "pick_scroll", text: "拿起残破竹简", outcomes: [{ narrative: "竹简上的文字已经开始发光，自动翻译成你能读懂的内容。这是一门残缺的上古功法。", stateChanges: { intelligence: 10, karma: 5 }, flagChanges: { got_ancient_scroll: true } }] },
        { id: "pick_sword", text: "拔出那柄断剑", outcomes: [{ narrative: "断剑入手极重，剑身上刻着你从未见过的铭文。虽然残缺，但残存的剑气已经让你感到血脉贲张。", stateChanges: { willpower: 10, karma: 0 }, flagChanges: { got_broken_sword: true } }] },
      ],
      repeatable: false,
      cooldownTurns: 0,
    },
  ],
  storyGraph: {
    chapters: [
      {
        id: "ch_prologue",
        order: 0,
        title: "序章：灵根觉醒",
        description: "在太虚门收徒大会上灵根觉醒，踏上修仙之路",
        triggerCondition: { type: "flag", flagId: "game_started", value: true },
        autoSave: true,
        keyNPCs: ["npc_elder_bai"],
        keyLocations: ["loc_taixu_gate"],
        narrativeDirective: "本章是故事开篇，重点展现主角的第一印象、灵根检测的紧张氛围、以及与其他核心NPC的初次相遇。篇幅控制在10-15回合。",
      },
      {
        id: "ch_outer_disciple",
        order: 1,
        title: "第一章：外门风云",
        description: "以外门弟子的身份在太虚门站稳脚跟，学习基础功法，结识同伴",
        triggerCondition: { type: "flag", flagId: "joined_taixu", value: true },
        autoSave: true,
        keyNPCs: ["npc_su_lingyue", "npc_lin_feng"],
        keyLocations: ["loc_outer_disciple_hall", "loc_spirit_forest", "loc_market"],
        narrativeDirective: "本章聚焦日常修行和人际关系的建立。给予玩家探索的自由——修炼、交朋友、探索秘境。暗中埋设苏灵月姐姐的线索。章节长度灵活，15-30回合。",
      },
      {
        id: "ch_inner_trials",
        order: 2,
        title: "第二章：内门试炼",
        description: "筑基成功，获得进入内门的资格。但内门的世界远比外门复杂",
        triggerCondition: { type: "power_level", level: "筑基" },
        autoSave: true,
        keyNPCs: ["npc_elder_bai", "npc_su_lingyue"],
        keyLocations: ["loc_inner_disciple_peak", "loc_ancient_ruins"],
        narrativeDirective: "内门有更多的权力斗争和机缘。上古遗迹是本章的核心探索地点。苏灵月的秘密开始浮出水面。",
      },
    ],
    endings: [
      {
        id: "end_transcend",
        name: "飞升证道",
        description: "修至大乘圆满，渡过天劫飞升仙界。这是修仙者追求的终极目标。",
        condition: { type: "power_level", level: "大乘" },
        narrativeDirective: "天劫降临，九天雷霆与心魔齐至。回顾一路走来的种种——这是终点，也是新的起点。",
        isGood: true,
      },
      {
        id: "end_fallen",
        name: "堕入魔道",
        description: "在正魔之争中选择了魔道，与昔日同门为敌。力量增长迅速，但代价是失去一切。",
        condition: { type: "and", conditions: [{ type: "attribute", attr: "karma", op: "<=", value: -60 }, { type: "power_level", level: "元婴" }] },
        narrativeDirective: "你坐在尸山血海之上，远处是曾经称为'家'的太虚门。你想不起是从哪一步开始走错的——也许从一开始，你就注定不属于光明。",
        isGood: false,
      },
    ],
  },
};
