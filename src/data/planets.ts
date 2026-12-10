// 行星数据
// 物理参数：NASA Planetary Fact Sheet（nssdc.gsfc.nasa.gov/planetary/factsheet）
// 轨道根数：JPL "Keplerian Elements for Approximate Positions of the Major Planets"
//           （E. M. Standish，表 1，适用于 1800–2050 年），J2000 历元值及每儒略世纪变化率

export type BodyId =
  | 'sun' | 'mercury' | 'venus' | 'earth' | 'mars'
  | 'jupiter' | 'saturn' | 'uranus' | 'neptune';

/** [a(AU), e, I(°), L(°), 近日点经度 ϖ(°), 升交点经度 Ω(°)] */
export type Elements = [number, number, number, number, number, number];

export interface Movement {
  number: string;          // 罗马数字
  titleEn: string;
  titleZh: string;
  year: number;            // 创作年份
  tempo: string;
  meter: string;
  ready: boolean;          // 画面与段落是否已编排完成
  summary: string;
  epigraph: string;        // 节目单上的一句题词
  epigraphEn: string;      // 题词的英文，题卡上英文在上、中文在下
  facts: string[];
}

export interface BodyData {
  id: BodyId;
  nameZh: string;
  nameEn: string;
  color: string;
  radiusKm: number;
  massE24kg: number;
  gravity: number;         // m/s²
  rotationHours: number;   // 恒星自转周期，负数为逆行
  axialTilt: number;       // 自转轴倾角（°）
  meanTempC: number;
  moons: number;
  periodDays?: number;     // 公转周期
  elements?: Elements;
  rates?: Elements;
  facts: string[];
  line?: string;           // 没有乐章的天体，在节目单上的一句话
  lineEn?: string;
  movement?: Movement;
}

export const AU_KM = 149_597_870.7;

export const BODIES: BodyData[] = [
  {
    id: 'sun', nameZh: '太阳', nameEn: 'Sun', color: '#ffcc66',
    radiusKm: 695_700, massE24kg: 1_988_500, gravity: 274, rotationHours: 609.12,
    axialTilt: 7.25, meanTempC: 5505, moons: 0,
    line: '所有的光，都从这里出发。',
    lineEn: 'All light sets out from here.',
    facts: [
      '太阳占太阳系总质量的约 99.86%。',
      '阳光从太阳表面到达地球约需 8 分 20 秒。',
      '赤道自转约 25 天一周，两极约 35 天，因为太阳不是固体。',
    ],
  },
  {
    id: 'mercury', nameZh: '水星', nameEn: 'Mercury', color: '#a8a39d',
    radiusKm: 2439.7, massE24kg: 0.330, gravity: 3.7, rotationHours: 1407.6,
    axialTilt: 0.034, meanTempC: 167, moons: 0, periodDays: 87.97,
    elements: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593],
    rates: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
    facts: [
      '公转 3 圈的时间恰好自转 2 圈（3:2 自旋—轨道共振）。',
      '轨道偏心率 0.206，是八大行星中最扁的轨道。',
      '昼夜温差极大：白天约 430°C，夜间约 −180°C。',
    ],
    movement: {
      number: 'III', titleEn: 'Mercury, the Winged Messenger', titleZh: '水星，飞翔的使者',
      year: 1916, tempo: 'Vivace', meter: '6/8', ready: true,
      summary: '轻盈、快速、捉摸不定，是七个乐章中最后完成的一首。',
      epigraph: '一闪而过的信使，还没看清，已经飞远。',
      epigraphEn: 'A messenger flashing past, gone before you can make it out.',
      facts: ['乐章中两个相距三全音的调性交替出现，营造飘忽感。'],
    },
  },
  {
    id: 'venus', nameZh: '金星', nameEn: 'Venus', color: '#e8cf9a',
    radiusKm: 6051.8, massE24kg: 4.87, gravity: 8.9, rotationHours: -5832.6,
    axialTilt: 177.4, meanTempC: 464, moons: 0, periodDays: 224.70,
    elements: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255],
    rates: [0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418],
    facts: [
      '自转方向与多数行星相反（逆行自转），一个恒星日比它的一年还长。',
      '浓厚的二氧化碳大气造成失控温室效应，表面比水星还热。',
      '地表气压约为地球的 92 倍。',
    ],
    movement: {
      number: 'II', titleEn: 'Venus, the Bringer of Peace', titleZh: '金星，和平的使者',
      year: 1914, tempo: 'Adagio', meter: '4/4', ready: true,
      summary: '紧接在《火星》之后，像战争过后的安宁。编制中去掉了沉重的铜管，色彩由圆号、长笛、竖琴、钢片琴和独奏小提琴构成。',
      epigraph: '战火之后的第一缕安宁。没有号角，也没有鼓。',
      epigraphEn: 'The first quiet after the war. No bugles, and no drums.',
      facts: [
        '开头是一支独奏圆号缓慢上行，木管以下行的和弦作答。',
        '钢片琴（celesta）与竖琴营造出闪烁的光晕感。',
        '中段由独奏小提琴唱出温柔的旋律。',
      ],
    },
  },
  {
    id: 'earth', nameZh: '地球', nameEn: 'Earth', color: '#4f8fd8',
    radiusKm: 6371, massE24kg: 5.97, gravity: 9.8, rotationHours: 23.93,
    axialTilt: 23.44, meanTempC: 15, moons: 1, periodDays: 365.256,
    elements: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0],
    rates: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0],
    line: '你在这里。七位使者，都是从这里仰望的星辰。',
    lineEn: 'You are here. All seven messengers are stars we look up at from here.',
    facts: [
      '目前已知唯一存在生命的天体。',
      '23.44° 的轴倾角造成了四季。',
      '这里使用的是地月系质心的轨道根数。',
    ],
  },
  {
    id: 'mars', nameZh: '火星', nameEn: 'Mars', color: '#c1440e',
    radiusKm: 3389.5, massE24kg: 0.642, gravity: 3.7, rotationHours: 24.62,
    axialTilt: 25.19, meanTempC: -65, moons: 2, periodDays: 686.98,
    elements: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    rates: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
    facts: [
      '红色来自地表的氧化铁（铁锈）尘土。',
      '奥林匹斯山高约 21.9 km，是太阳系已知最高的火山。',
      '有两颗小卫星：火卫一 Phobos 与火卫二 Deimos。',
    ],
    movement: {
      number: 'I', titleEn: 'Mars, the Bringer of War', titleZh: '火星，战争的使者',
      year: 1914, tempo: 'Allegro', meter: '5/4', ready: true,
      summary: '组曲的开篇。贯穿全曲的 5/4 拍固定节奏型冷酷而机械，不协和的铜管和弦层层堆叠，最终爆发。',
      epigraph: '五拍一轮的节奏，冷硬，机械，无法停止。',
      epigraphEn: 'Five beats to the bar, cold, mechanical, unstoppable.',
      facts: [
        '弦乐用弓杆击弦（col legno）奏出固定音型，发出干硬的敲击声。',
        '每小节 5 拍：三连音 + 四分音符 + 四分音符 + 两个八分音符 + 四分音符。',
        '按 Holst 的说法，乐章在 1914 年 8 月第一次世界大战爆发前已基本完成。',
        '中段由次中音大号（tenor tuba）奏出新主题，小号以号角音型回应。',
      ],
    },
  },
  {
    id: 'jupiter', nameZh: '木星', nameEn: 'Jupiter', color: '#d8b08c',
    radiusKm: 69_911, massE24kg: 1898, gravity: 23.1, rotationHours: 9.93,
    axialTilt: 3.13, meanTempC: -110, moons: 95, periodDays: 4332.59,
    elements: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    rates: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
    facts: [
      '质量是其他所有行星总和的 2.5 倍左右。',
      '大红斑是一个持续了至少数百年的巨型风暴。',
      '自转一周不到 10 小时，是八大行星中最快的。',
    ],
    movement: {
      number: 'IV', titleEn: 'Jupiter, the Bringer of Jollity', titleZh: '木星，欢乐的使者',
      year: 1914, tempo: 'Allegro giocoso', meter: '2/4', ready: true,
      summary: '热烈欢快，中段出现宽广庄严的旋律。',
      epigraph: '欢乐，以及欢乐深处的庄严。',
      epigraphEn: 'Joy, and the majesty at the heart of joy.',
      facts: ['中段旋律后来被 Holst 改编为赞美诗《I Vow to Thee, My Country》，曲调名为 Thaxted。'],
    },
  },
  {
    id: 'saturn', nameZh: '土星', nameEn: 'Saturn', color: '#e3d3a4',
    radiusKm: 58_232, massE24kg: 568, gravity: 9.0, rotationHours: 10.66,
    axialTilt: 26.73, meanTempC: -140, moons: 146, periodDays: 10759,
    elements: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    rates: [-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
    facts: [
      '平均密度低于水。',
      '光环主要由冰块组成，宽度达数十万公里，厚度通常只有约 10 米到 1 公里。',
      '卡西尼缝是 A 环与 B 环之间最显眼的空隙。',
    ],
    movement: {
      number: 'V', titleEn: 'Saturn, the Bringer of Old Age', titleZh: '土星，老年的使者',
      year: 1915, tempo: 'Adagio', meter: '4/4', ready: true,
      summary: '像钟摆一样缓慢的和弦描绘时间的流逝。',
      epigraph: '岁月像钟摆一样，缓慢地走过。',
      epigraphEn: 'Like a pendulum, the years swing slowly by.',
      facts: ['据记载这是 Holst 本人最喜爱的乐章。'],
    },
  },
  {
    id: 'uranus', nameZh: '天王星', nameEn: 'Uranus', color: '#9fd8e0',
    radiusKm: 25_362, massE24kg: 86.8, gravity: 8.7, rotationHours: -17.24,
    axialTilt: 97.77, meanTempC: -195, moons: 28, periodDays: 30685,
    elements: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503],
    rates: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
    facts: [
      '自转轴倾角约 98°，几乎是“躺着”绕太阳公转。',
      '1781 年由威廉·赫歇尔发现，是第一颗用望远镜发现的行星。',
      '大气中的甲烷吸收红光，使它呈青蓝色。',
    ],
    movement: {
      number: 'VI', titleEn: 'Uranus, the Magician', titleZh: '天王星，魔术师',
      year: 1915, tempo: 'Allegro', meter: '6/4', ready: true,
      summary: '以铜管强奏的四音动机开场，诙谐而带点诡异。',
      epigraph: '四个音，一场魔术。',
      epigraphEn: 'Four notes, one magic show.',
      facts: ['四音动机 G–E♭–A–B 常被解读为德语音名 G–S–A–H，即 GuStAv Holst。'],
    },
  },
  {
    id: 'neptune', nameZh: '海王星', nameEn: 'Neptune', color: '#3f66d8',
    radiusKm: 24_622, massE24kg: 102, gravity: 11.0, rotationHours: 16.11,
    axialTilt: 28.32, meanTempC: -200, moons: 16, periodDays: 60190,
    elements: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
    rates: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
    facts: [
      '1846 年先由数学计算预言位置，再由望远镜观测证实。',
      '风速可超过 2000 km/h，是太阳系中最强的风。',
      '公转一周约 165 年，自 1846 年发现以来只绕太阳转了约一圈。',
    ],
    movement: {
      number: 'VII', titleEn: 'Neptune, the Mystic', titleZh: '海王星，神秘主义者',
      year: 1915, tempo: 'Andante', meter: '5/4', ready: true,
      summary: '全曲在幕后女声合唱中渐弱，消失在寂静里。',
      epigraph: '歌声从很远的地方传来，然后消失在寂静里。',
      epigraphEn: 'Voices drift in from far away, then are lost in the silence.',
      facts: ['乐谱要求合唱队置于另一房间，最后一小节反复直至声音消失。'],
    },
  },
];

export const BODY_MAP = Object.fromEntries(BODIES.map((b) => [b.id, b])) as Record<BodyId, BodyData>;

/** 按乐章顺序排列（I–VII），地球不在组曲中 */
export const MOVEMENT_ORDER: BodyId[] = ['mars', 'venus', 'mercury', 'jupiter', 'saturn', 'uranus', 'neptune'];

export const SUITE_FACTS = [
  '《行星组曲》作品 32 号，创作于 1914–1916 年。',
  '1918 年 9 月 29 日由 Adrian Boult 指挥在伦敦女王大厅首演（非公开场次）。',
  'Holst 的灵感来自占星学：每个乐章描绘的是行星在占星中的“性格”，并非天文学。',
  '因此组曲中没有地球。冥王星 1930 年才被发现，Holst 生前没有为它写乐章。',
  'Holst 本人曾两次指挥伦敦交响乐团录制全曲：1922–23 年的声学录音与 1926 年的电气录音。这里播放的是前者。',
];

export const EARTH_NOTE =
  '组曲中没有地球的乐章。在这里，地球是聆听者的位置：Holst 描绘的七个“使者”，都是从地球上仰望的星空。';

/** Holst 为组曲写下的说明 */
export const HOLST_QUOTE = {
  en: 'These pieces were suggested by the astrological significance of the planets; there is no programme music in them, neither have they any connection with the deities of classical mythology bearing the same names.',
  zh: '这些乐曲的灵感来自行星在占星学中的意义。它们不是标题音乐，也与同名的古典神话诸神无关。',
};
