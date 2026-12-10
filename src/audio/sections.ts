import type { BodyId } from '../data/planets';

/**
 * 段落划分，时间（秒）相对于该乐章在录音中的起点。
 * 针对 1922–23 年 Holst 指挥伦敦交响乐团的 Columbia 录音，依据响度曲线估计，误差可能有数秒。
 */
export interface SectionDef {
  at: number;
  name: string;
  nameEn: string;
  caption: string;    // 演奏时浮现的诗句
  captionEn: string;  // 诗句的英文，显示在中文下方
  note: string;       // 乐曲结构说明（注记中显示）
  /** 画面提示：calm 舒缓庄严，climax 高潮重击，fade 画面随音乐渐暗 */
  fx?: 'calm' | 'climax' | 'fade';
}

export const SECTIONS: Partial<Record<BodyId, SectionDef[]>> = {
  mars: [
    {
      at: 0, name: '行进', nameEn: 'March',
      caption: '远方，有什么正在逼近。', captionEn: 'Far off, something is drawing near.',
      note: '弦乐以弓杆击弦（col legno），与竖琴、定音鼓一起在 G 音上奏出 5/4 拍固定音型。巴松与圆号吹出缓慢的半音主题。',
    },
    {
      at: 39, name: '逼近', nameEn: 'Closing In',
      caption: '铜管刺破天空，脚步不再停下。', captionEn: 'Brass pierces the sky, and the footsteps will not stop.',
      note: '铜管和弦在持续的 G 音之上移动，与低音形成刺耳的冲突，音量一路推高。',
    },
    {
      at: 61, name: '冲突', nameEn: 'Clash',
      caption: '它来了。', captionEn: 'It is here.',
      note: '整个乐队用同一个节奏型齐奏，形成全曲第一次高潮。',
    },
    {
      at: 118, name: '号角', nameEn: 'Trumpets',
      caption: '号声在废墟上空回荡。', captionEn: 'Bugle calls echo over the ruins.',
      note: '次中音大号（tenor tuba）奏出新的主题，小号以号角音型作答，像远方的军号。',
    },
    {
      at: 175, name: '再临', nameEn: 'Resurgence',
      caption: '行军重新开始，更近，更重。', captionEn: 'The march begins again, nearer, heavier.',
      note: '音乐一度收敛，固定音型重新出现，再一次层层堆高。',
    },
    {
      at: 273, name: '顶点', nameEn: 'Zenith',
      caption: '所有声音都向同一个方向倒下。', captionEn: 'Every sound falls in the same direction.',
      note: '开头的主题由铜管全力奏出，乐队推向最强的一次高潮。',
    },
    {
      at: 331, name: '毁灭', nameEn: 'Ruin', fx: 'climax',
      caption: '一切被击碎。然后，寂静。', captionEn: 'Everything shatters. Then, silence.',
      note: '节奏被打碎，不协和的和弦一下下重击，中间夹着停顿。最后整个乐队落在 C 音上。',
    },
  ],
  venus: [
    {
      at: 0, name: '晨光', nameEn: 'Daybreak',
      caption: '战火熄灭之后，一支圆号在晨光里醒来。', captionEn: 'After the fires of war, a lone horn wakes in the morning light.',
      note: '独奏圆号缓缓上行，长笛以一串下行和弦作答。《火星》里沉重的铜管与打击乐在这里全部休止。',
    },
    {
      at: 86.5, name: '低语', nameEn: 'Whispers',
      caption: '有人轻声歌唱，像是说给自己听。', captionEn: 'A voice sings softly, as if to itself.',
      note: '独奏小提琴与木管轮流歌唱，竖琴与钢片琴的音型像闪烁的星光。',
    },
    {
      at: 174.5, name: '停驻', nameEn: 'Lingering',
      caption: '时间在这里停住了。', captionEn: 'Here, time stands still.',
      note: '和弦来回摇曳，没有明确的方向，时间仿佛静止。',
    },
    {
      at: 288.5, name: '涟漪', nameEn: 'Ripples',
      caption: '光一圈一圈地漾开。', captionEn: 'Light spreads outward, ring after ring.',
      note: '乐队渐渐温暖、饱满起来，这是全曲最明亮的一段，却始终保持克制。',
    },
    {
      at: 421.5, name: '安眠', nameEn: 'Repose',
      caption: '光，慢慢沉入光里。', captionEn: 'Light sinks slowly into light.',
      note: '音乐越来越轻，最后的和弦慢慢消散在寂静里。',
    },
  ],
  mercury: [
    {
      at: 0, name: '振翅', nameEn: 'Wingbeat',
      caption: '一阵风先到，信使紧随其后。', captionEn: 'A gust of wind comes first, the messenger close behind.',
      note: '木管与弦乐快速交替，音型轻巧跳跃。降 B 大调与 E 大调这两个相距三全音的调性来回切换，让音乐始终站不稳。',
    },
    {
      at: 26, name: '掠过', nameEn: 'Skimming',
      caption: '它在两个方向之间来回闪动。', captionEn: 'It flashes this way, then that.',
      note: '音乐变得更轻，零碎的音型在各组乐器之间飞快传递，忽左忽右。',
    },
    {
      at: 72, name: '歌谣', nameEn: 'Ballad',
      caption: '风里传来一支古老的歌。', captionEn: 'The wind carries an old song.',
      note: '一支朴素的、带民歌风味的旋律出现，逐渐由整个乐队齐声唱出，这是全曲最响亮的时刻。',
    },
    {
      at: 106, name: '回旋', nameEn: 'Wheeling',
      caption: '又飞起来了，比刚才更轻。', captionEn: 'Aloft again, lighter than before.',
      note: '开头的快速音型回来，旋律的片段偶尔闪现。',
    },
    {
      at: 170, name: '远去', nameEn: 'Flown',
      caption: '还没看清，已经飞远。', captionEn: 'Gone before you can make it out.',
      note: '音乐越来越稀薄，只剩零星的音符，最后一闪而逝。',
    },
  ],
  jupiter: [
    {
      at: 0, name: '欢腾', nameEn: 'Jubilation',
      caption: '号角响起，整个天空都在笑。', captionEn: 'Horns ring out, and the whole sky is laughing.',
      note: '弦乐急促的切分音型之上，圆号吹出跳跃的主题，乐队一层层加入。',
    },
    {
      at: 39, name: '舞蹈', nameEn: 'Dance',
      caption: '人群手拉着手，转起圈来。', captionEn: 'Hand in hand, the crowd whirls in a ring.',
      note: '一个接一个欢快的主题接连出现，像节日里的乡村舞会。',
    },
    {
      at: 87, name: '盛会', nameEn: 'Festival',
      caption: '鼓声、铜管，所有人都在跳。', captionEn: 'Drums, brass, and everyone is dancing.',
      note: '全乐队的齐奏越来越热烈，铜管与打击乐把节日推向高潮。',
    },
    {
      at: 153, name: '庄严', nameEn: 'Majesty', fx: 'calm',
      caption: '笑声停下来，人们开始歌唱。', captionEn: 'The laughter stops, and the people begin to sing.',
      note: 'Andante maestoso。弦乐与圆号在低音区奏出宽广的旋律，逐渐扩展到全乐队。它后来被改编为赞美诗《I Vow to Thee, My Country》，曲调名 Thaxted。',
    },
    {
      at: 264, name: '归来', nameEn: 'Return',
      caption: '笑声又回来了。', captionEn: 'The laughter is back.',
      note: '一段轻声的过渡之后，开头的主题重现。',
    },
    {
      at: 345, name: '回望', nameEn: 'Looking Back', fx: 'calm',
      caption: '在离开之前，回头望一眼。', captionEn: 'Before leaving, one last look back.',
      note: '音乐忽然收敛，低音区的乐器轻声酝酿，为最后的冲刺蓄力。',
    },
    {
      at: 364, name: '尾声', nameEn: 'Coda',
      caption: '一路欢笑着奔向终点。', captionEn: 'Racing to the end, laughing all the way.',
      note: '乐队加速冲向结尾，以强有力的和弦结束。',
    },
  ],
  saturn: [
    {
      at: 0, name: '钟摆', nameEn: 'Pendulum',
      caption: '时间一下，一下，走过。', captionEn: 'Swing by swing, time goes by.',
      note: '长笛与竖琴交替奏出两个和弦，像缓慢的呼吸，也像钟摆。低音提琴在下方拖着脚步，慢慢向上爬。',
    },
    {
      at: 78, name: '跋涉', nameEn: 'Journey',
      caption: '一个老人，沿着长长的路往前走。', captionEn: 'An old man walks on, down a long, long road.',
      note: '长号与弦乐奏出庄重的行进主题，像拖沓的脚步，力度时起时落。',
    },
    {
      at: 198, name: '钟声', nameEn: 'Tolling', fx: 'climax',
      caption: '钟声越来越响，越来越近。', captionEn: 'The bells grow louder, and nearer.',
      note: '音乐逐渐加重，钟声与铜管层层叠加，推向令人不安的高潮。',
    },
    {
      at: 272, name: '平息', nameEn: 'Subsiding',
      caption: '然后，一切安静下来。', captionEn: 'Then, everything grows quiet.',
      note: '高潮退去，开头交替的和弦重新出现，却不再带着焦虑。',
    },
    {
      at: 327, name: '安然', nameEn: 'Serenity', fx: 'calm',
      caption: '他终于不再害怕。', captionEn: 'At last, he is no longer afraid.',
      note: '竖琴与弦乐的和声缓缓展开、升起，最后停在宁静里。',
    },
  ],
  uranus: [
    {
      at: 0, name: '咒语', nameEn: 'Incantation',
      caption: '四个音，像一句咒语。', captionEn: 'Four notes, like a spell.',
      note: '铜管以最强音奏出四音动机 G–E♭–A–B，随后低音铜管放慢重复，定音鼓再敲一遍。',
    },
    {
      at: 21, name: '戏法', nameEn: 'Conjuring',
      caption: '魔术师踮着脚尖出场。', captionEn: 'The magician tiptoes onto the stage.',
      note: '巴松管奏出蹦跳的主题，滑稽而带点狡黠，乐队逐渐加入。',
    },
    {
      at: 66, name: '游行', nameEn: 'Parade',
      caption: '整座城都跟着他跳起舞来。', captionEn: 'The whole town dances along behind him.',
      note: '主题变得沉重而喧闹，铜管与打击乐奏出大步行进的音型。',
    },
    {
      at: 141, name: '狂欢', nameEn: 'Revels',
      caption: '戏法越变越大。', captionEn: 'Each trick bigger than the last.',
      note: '低音铜管奏出宽广的旋律，音乐越来越重。',
    },
    {
      at: 216, name: '失控', nameEn: 'Havoc', fx: 'climax',
      caption: '魔法开始失控。', captionEn: 'The magic begins to run wild.',
      note: '全乐队推向最强的高潮，管风琴的滑奏横扫而过，然后一切突然中断。',
    },
    {
      at: 261, name: '消隐', nameEn: 'Vanishing', fx: 'calm',
      caption: '魔术师不见了，只留下一缕烟。', captionEn: 'The magician is gone, leaving only a wisp of smoke.',
      note: '突然的极弱之中，四音动机若隐若现。一次短暂的爆发之后，音乐悄然隐去。',
    },
  ],
  neptune: [
    {
      at: 0, name: '渺远', nameEn: 'Distance',
      caption: '从很远的地方，传来一点光。', captionEn: 'From far, far away, a glimmer of light.',
      note: '长笛极轻地奏出飘忽的音型。整个乐章自始至终保持极弱（pp）。',
    },
    {
      at: 54, name: '冰晶', nameEn: 'Frost',
      caption: '冰在黑暗里慢慢结晶。', captionEn: 'In the dark, ice slowly crystallizes.',
      note: '竖琴与钢片琴洒下细碎的音型，两个调性的和弦交替出现，听不出明确的方向。',
    },
    {
      at: 108, name: '深处', nameEn: 'The Deep',
      caption: '越往深处，越是寂静。', captionEn: 'The deeper you go, the deeper the silence.',
      note: '弦乐在低处缓缓移动，和声像潮水一样涨落。',
    },
    {
      at: 207, name: '歌声', nameEn: 'Voices',
      caption: '有人在另一个房间里歌唱。', captionEn: 'Someone is singing in another room.',
      note: '乐谱在这里加入幕后的女声合唱，没有歌词，声音仿佛来自很远的地方。',
    },
    {
      at: 288, name: '寂灭', nameEn: 'Fading', fx: 'fade',
      caption: '然后，消失在寂静里。', captionEn: 'Then, it is lost in the silence.',
      note: '乐谱要求合唱队置于隔壁房间，门慢慢关上；最后一小节反复，直到声音在远处消失。',
    },
  ],
};
