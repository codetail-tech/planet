// 《火星，战争的使者》合成浓缩版
// 依据原作的结构与特征改编（5/4 固定音型、半音主题、不协和铜管、次中音大号中段、C 音结尾），并非逐音转录。

import type { InstName } from '../instruments';
import { N as NOTE, ScoreBuilder, type Pitch, type SectionWriter } from '../score';

const BPM = 150;

/** 5/4 固定音型：三连音 + 四分 + 四分 + 两个八分 + 四分 */
export const MARS_RHYTHM: [number, number][] = [
  [0, 1 / 3], [1 / 3, 1 / 3], [2 / 3, 1 / 3], [1, 1], [2, 1], [3, 0.5], [3.5, 0.5], [4, 1],
];

function ostinato(s: SectionWriter, bar: number, inst: InstName, p: Pitch | Pitch[], vel: number, len = 0.8) {
  MARS_RHYTHM.forEach(([b, d], i) => {
    const accent = i === 0 || i === 3 ? 1 : 0.82;
    s.note(bar, b, d * len, inst, p, vel * accent, i === 0 ? 'down' : 'ost');
  });
}

const THEME1: [Pitch | null, number][] = [
  ['G3', 8], ['Ab3', 2], ['G3', 5], ['D4', 5], ['Db4', 3], ['C4', 2], ['B3', 5], ['Bb3', 3], ['A3', 2], ['G3', 5],
];

const up = (seq: [Pitch | null, number][], semis: number) =>
  seq.map(([p, d]) => [p === null ? null : (typeof p === 'number' ? p : NOTE(p)) + semis, d] as [Pitch | null, number]);

export function buildMars() {
  return new ScoreBuilder('Mars, the Bringer of War', MARS_RHYTHM.map(([, d]) => d))
    .section({
      name: '行进', caption: '远方，有什么正在逼近。', bars: 12, meter: 5, bpm: BPM,
      note: '弦乐以弓杆击弦（col legno），与竖琴、定音鼓一起在 G 音上奏出 5/4 拍固定音型。巴松与圆号吹出缓慢的半音主题。',
    }, (s) => {
      for (let b = 0; b < s.bars; b++) {
        const v = s.ramp(b, 0.3, 0.62);
        ostinato(s, b, 'colLegno', ['G2', 'G3'], v);
        ostinato(s, b, 'harp', 'G2', v * 0.5);
        if (b >= 2) ostinato(s, b, 'timpani', 'G2', v * 0.45, 0.9);
      }
      s.line(3, 0, 'bassoon', THEME1, (i) => 0.4 + i * 0.03);
      s.line(3, 0, 'horn', THEME1, (i) => 0.35 + i * 0.03);
    })
    .section({
      name: '逼近', caption: '铜管刺破天空，脚步不再停下。', bars: 10, meter: 5, bpm: BPM,
      note: '铜管和弦在持续的 G 音之上半音移动，与低音形成刺耳的冲突。两个不相干的调性同时出现，被称为复调性（bitonality）。',
    }, (s) => {
      const chords: Pitch[][] = [
        ['Db4', 'F4', 'Ab4'], ['C4', 'E4', 'G4'], ['B3', 'D#4', 'F#4'], ['Bb3', 'D4', 'F4'], ['Db4', 'F4', 'Ab4'],
        ['D4', 'F#4', 'A4'], ['Eb4', 'G4', 'Bb4'], ['E4', 'G#4', 'B4'], ['F4', 'A4', 'C5'], ['F#4', 'A#4', 'C#5'],
      ];
      for (let b = 0; b < s.bars; b++) {
        const v = s.ramp(b, 0.6, 0.88);
        ostinato(s, b, 'colLegno', ['G2', 'G3'], v);
        ostinato(s, b, 'harp', 'G2', v * 0.5);
        ostinato(s, b, 'timpani', 'G2', v * 0.6, 0.9);
        s.note(b, 0, 5, 'strings', ['G1', 'G2'], v * 0.7);
        s.note(b, 0, 4.8, 'brass', chords[b], s.ramp(b, 0.45, 0.85), 'chord');
        if (b >= 6) s.note(b, 0, 4.8, 'trumpet', chords[b][2], s.ramp(b, 0.4, 0.8));
      }
    })
    .section({
      name: '冲突', caption: '它来了。', bars: 6, meter: 5, bpm: BPM,
      note: '整个乐队用同一个 5/4 节奏型齐奏，小军鼓和大鼓加入，形成全曲第一次高潮。',
    }, (s) => {
      const chords: Pitch[][] = [
        ['Db4', 'F4', 'Ab4', 'Db5'], ['Db4', 'F4', 'Ab4', 'Db5'], ['D4', 'F#4', 'A4', 'D5'],
        ['D4', 'F#4', 'A4', 'D5'], ['Eb4', 'G4', 'Bb4', 'Eb5'],
      ];
      for (let b = 0; b < 5; b++) {
        ostinato(s, b, 'brass', chords[b], 0.9, 0.85);
        ostinato(s, b, 'trumpet', chords[b][3], 0.85, 0.85);
        ostinato(s, b, 'tuba', ['G1', 'G2'], 0.9, 0.85);
        ostinato(s, b, 'snare', 0, 0.8);
        ostinato(s, b, 'timpani', 'G2', 0.95, 0.9);
        s.note(b, 0, 1, 'bassDrum', 36, 0.9, 'hit');
      }
      s.note(5, 0, 4.6, 'brass', ['C4', 'E4', 'G4', 'C5'], 1, 'chord');
      s.note(5, 0, 4.6, 'trumpet', ['E5', 'G5'], 0.95);
      s.note(5, 0, 4.6, 'organ', ['C2', 'C3', 'G3', 'C4'], 0.9);
      s.note(5, 0, 4.6, 'tuba', ['C2'], 1);
      s.note(5, 0, 1, 'bassDrum', 36, 1, 'hit');
      s.note(5, 0, 4.6, 'timpani', 'C2', 1);
    })
    .section({
      name: '号角', caption: '号声在废墟上空回荡。', bars: 15, meter: 5, bpm: BPM,
      note: '音乐突然收敛。次中音大号（tenor tuba）奏出新的主题，小号以三连音号角作答，像远方的军号。',
    }, (s) => {
      for (let b = 0; b < s.bars; b++) {
        ostinato(s, b, 'timpani', 'G2', s.ramp(b, 0.25, 0.55), 0.9);
        ostinato(s, b, 'snare', 0, s.ramp(b, 0.12, 0.4));
        s.note(b, 0, 5, 'strings', b % 2 ? ['Eb3', 'Bb3'] : ['C3', 'G3'], s.ramp(b, 0.3, 0.55));
      }
      const tuba: [Pitch | null, number][] = [
        ['G2', 3], ['Bb2', 2], ['C3', 5], ['Eb3', 3], ['D3', 2], ['C3', 5], ['Bb2', 3], ['Ab2', 2], ['G2', 5],
      ];
      s.line(1, 0, 'tuba', tuba, 0.6, 'melody');
      s.line(9, 0, 'tuba', up(tuba, 5), 0.7, 'melody');
      s.line(9, 0, 'horn', up(tuba, 17), 0.45);
      const fanfare: [Pitch | null, number][] = [
        ['G4', 1 / 3], ['G4', 1 / 3], ['G4', 1 / 3], ['C5', 1], ['Eb5', 2], [null, 1],
        ['D5', 1 / 3], ['D5', 1 / 3], ['D5', 1 / 3], ['G5', 1], ['F5', 1], ['Eb5', 1], ['D5', 1],
      ];
      s.line(7, 0, 'trumpet', fanfare, 0.55, 'fanfare');
      s.line(13, 0, 'trumpet', up(fanfare, 5), 0.75, 'fanfare');
    })
    .section({
      name: '再临', caption: '行军重新开始，更近，更重。', bars: 10, meter: 5, bpm: BPM,
      note: '固定音型回归，开头的半音主题由铜管以八度齐奏全力奏出。',
    }, (s) => {
      for (let b = 0; b < s.bars; b++) {
        const v = s.ramp(b, 0.7, 0.95);
        ostinato(s, b, 'colLegno', ['G2', 'G3'], v);
        ostinato(s, b, 'timpani', 'G2', v * 0.8, 0.9);
        ostinato(s, b, 'snare', 0, v * 0.6);
        s.note(b, 0, 5, 'strings', ['G1', 'G2'], v * 0.7);
        if (b % 2 === 0) s.note(b, 0, 1, 'bassDrum', 36, v * 0.8, 'hit');
      }
      s.line(0, 0, 'brass', THEME1.map(([p, d]) => [p === null ? null : [p, NOTE(p as string) + 12], d]), 0.85, 'melody');
      s.line(0, 0, 'tuba', up(THEME1, -12), 0.8);
      s.note(8, 0, 4.8, 'trumpet', ['Ab4', 'C5', 'Eb5'], 0.85, 'chord');
      s.note(9, 0, 4.8, 'trumpet', ['A4', 'C#5', 'E5'], 0.95, 'chord');
      s.note(8, 0, 9.6, 'brass', ['Db4', 'F4', 'Ab4'], 0.9);
    })
    .section({
      name: '毁灭', caption: '一切被击碎。然后，寂静。', bars: 10, meter: 5, bpm: BPM, bpmEnd: 128,
      note: '不协和的巨大和弦反复重击，节奏被打碎。经过一次停顿，整个乐队落在 C 音上结束。',
    }, (s) => {
      const clash1: Pitch[] = ['Db3', 'Ab3', 'Db4', 'F4', 'Ab4'];
      const clash2: Pitch[] = ['C3', 'G3', 'C4', 'Db4', 'Eb4', 'G4'];
      s.note(0, 0, 9.5, 'brass', clash1, 1, 'chord');
      s.note(0, 0, 9.5, 'organ', ['G1', 'G2', ...clash1], 0.9);
      s.note(0, 0, 9.5, 'strings', ['G1', 'G2', 'Db4', 'Ab4'], 0.8);
      s.note(2, 0, 9.5, 'brass', clash2, 1, 'chord');
      s.note(2, 0, 9.5, 'organ', ['C2', ...clash2], 0.9);
      s.note(2, 0, 9.5, 'trumpet', ['Db5', 'G5'], 0.9);
      for (let b = 0; b < 4; b++) {
        ostinato(s, b, 'timpani', b < 2 ? 'G2' : 'C2', 1, 0.9);
        ostinato(s, b, 'snare', 0, 0.9);
        s.note(b, 0, 1, 'bassDrum', 36, 1, 'hit');
      }
      // 被打碎的节奏：不规则的重击
      const blows: [number, number][] = [[4, 0], [4, 2], [4, 3.5], [5, 1], [5, 2.5], [5, 4], [6, 0], [6, 1.5]];
      for (const [b, beat] of blows) {
        s.note(b, beat, 0.6, 'brass', ['C3', 'G3', 'C4', 'Eb4', 'G4'], 1, 'blow');
        s.note(b, beat, 0.6, 'trumpet', ['C5', 'Eb5'], 0.95);
        s.note(b, beat, 0.6, 'tuba', ['C2'], 1);
        s.note(b, beat, 0.8, 'timpani', 'C2', 1);
        s.note(b, beat, 0.6, 'bassDrum', 36, 0.9, 'hit');
      }
      // 第 7 小节：寂静
      for (const beat of [0, 1, 2]) {
        s.note(8, beat, 0.7, 'brass', ['C3', 'C4', 'C5'], 1, 'blow');
        s.note(8, beat, 0.7, 'trumpet', ['C5'], 1);
        s.note(8, beat, 0.7, 'tuba', ['C2'], 1);
        s.note(8, beat, 0.7, 'timpani', 'C2', 1);
      }
      s.note(9, 0, 5, 'brass', ['C2', 'C3', 'G3', 'C4', 'G4', 'C5'], 1, 'final');
      s.note(9, 0, 5, 'trumpet', ['C5', 'G5'], 1);
      s.note(9, 0, 5, 'organ', ['C1', 'C2', 'G2', 'C3'], 1);
      s.note(9, 0, 5, 'tuba', ['C1', 'C2'], 1);
      s.note(9, 0, 5, 'timpani', 'C2', 1);
      s.note(9, 0, 1, 'bassDrum', 36, 1, 'hit');
      s.note(9, 0, 6, 'gong', 40, 1, 'hit');
    })
    .build(5);
}
