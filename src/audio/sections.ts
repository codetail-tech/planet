import type { BodyId } from '../data/planets';

/**
 * 段落划分，时间（秒）相对于该乐章在录音中的起点。
 * 针对 1922–23 年 Holst 指挥伦敦交响乐团的 Columbia 录音，依据响度曲线估计，误差可能有数秒。
 */
export interface SectionDef {
  at: number;
  name: string;
  caption: string;   // 演奏时浮现的诗句
  note: string;      // 乐曲结构说明（注记中显示）
}

export const SECTIONS: Partial<Record<BodyId, SectionDef[]>> = {
  mars: [
    {
      at: 0, name: '行进', caption: '远方，有什么正在逼近。',
      note: '弦乐以弓杆击弦（col legno），与竖琴、定音鼓一起在 G 音上奏出 5/4 拍固定音型。巴松与圆号吹出缓慢的半音主题。',
    },
    {
      at: 39, name: '逼近', caption: '铜管刺破天空，脚步不再停下。',
      note: '铜管和弦在持续的 G 音之上移动，与低音形成刺耳的冲突，音量一路推高。',
    },
    {
      at: 61, name: '冲突', caption: '它来了。',
      note: '整个乐队用同一个节奏型齐奏，形成全曲第一次高潮。',
    },
    {
      at: 118, name: '号角', caption: '号声在废墟上空回荡。',
      note: '次中音大号（tenor tuba）奏出新的主题，小号以号角音型作答，像远方的军号。',
    },
    {
      at: 175, name: '再临', caption: '行军重新开始，更近，更重。',
      note: '音乐一度收敛，固定音型重新出现，再一次层层堆高。',
    },
    {
      at: 273, name: '顶点', caption: '所有声音都向同一个方向倒下。',
      note: '开头的主题由铜管全力奏出，乐队推向最强的一次高潮。',
    },
    {
      at: 331, name: '毁灭', caption: '一切被击碎。然后，寂静。',
      note: '节奏被打碎，不协和的和弦一下下重击，中间夹着停顿。最后整个乐队落在 C 音上。',
    },
  ],
  venus: [
    {
      at: 0, name: '晨光', caption: '战火熄灭之后，一支圆号在晨光里醒来。',
      note: '独奏圆号缓缓上行，长笛以一串下行和弦作答。《火星》里沉重的铜管与打击乐在这里全部休止。',
    },
    {
      at: 86.5, name: '低语', caption: '有人轻声歌唱，像是说给自己听。',
      note: '独奏小提琴与木管轮流歌唱，竖琴与钢片琴的音型像闪烁的星光。',
    },
    {
      at: 174.5, name: '停驻', caption: '时间在这里停住了。',
      note: '和弦来回摇曳，没有明确的方向，时间仿佛静止。',
    },
    {
      at: 288.5, name: '涟漪', caption: '光一圈一圈地漾开。',
      note: '乐队渐渐温暖、饱满起来，这是全曲最明亮的一段，却始终保持克制。',
    },
    {
      at: 421.5, name: '安眠', caption: '光，慢慢沉入光里。',
      note: '音乐越来越轻，最后的和弦慢慢消散在寂静里。',
    },
  ],
};
