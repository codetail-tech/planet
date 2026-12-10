// 《金星，和平的使者》合成浓缩版
// 依据原作的特征改编（独奏圆号开场、长笛下行和弦、竖琴与钢片琴、独奏小提琴、摇曳的和弦），并非逐音转录。

import { N, ScoreBuilder, type Pitch, type SectionWriter } from '../score';

const BPM = 54;

const HORN_CALL: [Pitch | null, number][] = [
  ['Bb3', 1], ['Eb4', 1], ['F4', 2], ['G4', 3], ['Bb4', 1], ['Ab4', 4], ['G4', 4],
];

const FLUTE_FALL: Pitch[][] = [
  ['G5', 'Bb5', 'Eb6'], ['F#5', 'A5', 'D6'], ['F5', 'Ab5', 'Db6'],
  ['E5', 'G5', 'C6'], ['Eb5', 'Gb5', 'Bb5'], ['D5', 'F5', 'Bb5'],
];

/** 竖琴八分音符分解和弦 */
function harpArp(s: SectionWriter, bar: number, chord: Pitch[], vel: number) {
  const m = chord.map((p) => (typeof p === 'number' ? p : N(p)));
  const seq = [m[0], m[1], m[2], m[0] + 12, m[1] + 12, m[2] + 12, m[0] + 24, m[2] + 12];
  seq.forEach((p, i) => s.note(bar, i * 0.5, 1.5, 'harp', p, vel * (i === 0 ? 1 : 0.75), 'sparkle'));
}

/** 钢片琴高音点缀 */
function celesta(s: SectionWriter, bar: number, chord: Pitch[], vel: number, beats = [0, 1.5, 2, 3.5]) {
  const m = chord.map((p) => (typeof p === 'number' ? p : N(p)) + 24);
  beats.forEach((b, i) => s.note(bar, b, 1, 'celesta', m[(i + 1) % m.length], vel, 'sparkle'));
}

export function buildVenus() {
  return new ScoreBuilder('Venus, the Bringer of Peace')
    .section({
      name: '晨光', caption: '战火熄灭之后，一支圆号在晨光里醒来。', bars: 8, meter: 4, bpm: BPM,
      note: '独奏圆号缓缓上行，长笛以一串下行和弦作答。《火星》里沉重的铜管与打击乐在这里全部休止。',
    }, (s) => {
      s.line(0, 0, 'horn', HORN_CALL, (i) => 0.42 + i * 0.03, 'melody');
      s.note(2, 0, 8, 'strings', ['Eb3', 'Bb3'], 0.25);
      FLUTE_FALL.forEach((c, i) => s.note(4, i * 2, 1.9, 'flute', c, 0.35, 'shimmer'));
      s.note(7, 0, 4, 'flute', ['Eb5', 'G5', 'Bb5'], 0.32, 'shimmer');
      s.note(4, 0, 16, 'strings', ['Eb3', 'Bb3', 'G4'], 0.22);
      harpArp(s, 7, ['Eb3', 'Bb3', 'G4'], 0.4);
      celesta(s, 6, ['Eb4', 'G4', 'Bb4'], 0.3, [2, 3.5]);
    })
    .section({
      name: '低语', caption: '有人轻声歌唱，像是说给自己听。', bars: 10, meter: 4, bpm: BPM,
      note: '独奏小提琴唱出温柔的旋律。竖琴的分解和弦与钢片琴的高音像闪烁的星光。',
    }, (s) => {
      const chords: Pitch[][] = [
        ['Eb3', 'Bb3', 'G4'], ['C3', 'G3', 'Eb4'], ['Ab2', 'Eb3', 'C4'], ['Bb2', 'F3', 'D4'], ['Eb3', 'Bb3', 'G4'],
        ['Gb2', 'Db3', 'Bb3'], ['Ab2', 'Eb3', 'C4'], ['Bb2', 'F3', 'Ab3', 'D4'], ['Eb3', 'Bb3', 'G4'], ['Eb3', 'Bb3', 'G4'],
      ];
      chords.forEach((c, b) => {
        s.note(b, 0, 4, 'strings', c, 0.32);
        harpArp(s, b, c.slice(0, 3), 0.32);
        if (b % 2 === 1) celesta(s, b, c, 0.28);
      });
      s.line(0, 0, 'violin', [
        ['G5', 2], ['F5', 1], ['Eb5', 1],
        ['G5', 1.5], ['Ab5', 0.5], ['Bb5', 2],
        ['C6', 3], ['Bb5', 1],
        ['Ab5', 2], ['F5', 2],
        ['G5', 3], ['Eb5', 1],
        ['Gb5', 2], ['Bb5', 2],
        ['Ab5', 2], ['C6', 1], ['Eb6', 1],
        ['D6', 2], ['C6', 1], ['Bb5', 1],
        ['G5', 4],
        ['Eb5', 4],
      ], (i) => 0.5 + Math.sin(i / 3) * 0.08, 'melody');
    })
    .section({
      name: '停驻', caption: '时间在这里停住了。', bars: 8, meter: 4, bpm: BPM,
      note: '两个和弦来回摇曳，没有明确的方向，时间仿佛静止。双簧管与圆号轮流歌唱。',
    }, (s) => {
      const rockA: Pitch[][] = [['Eb4', 'G4', 'Bb4'], ['Db4', 'F4', 'Bb4']];
      const rockB: Pitch[][] = [['C4', 'Eb4', 'G4'], ['B3', 'D4', 'G4']];
      for (let b = 0; b < s.bars; b++) {
        const pair = b < 4 ? rockA : rockB;
        s.note(b, 0, 2, 'flute', pair[0], 0.22, 'shimmer');
        s.note(b, 2, 2, 'flute', pair[1], 0.22, 'shimmer');
        s.note(b, 0, 4, 'strings', b < 4 ? ['Eb3', 'Bb3'] : ['C3', 'G3'], 0.26);
        if (b % 2 === 0) celesta(s, b, pair[0], 0.24, [1, 3]);
      }
      s.line(0, 0, 'oboe', [
        ['Bb4', 2], ['C5', 1], ['Db5', 1], ['Eb5', 3], ['Db5', 1], ['C5', 2], ['Bb4', 2], ['Ab4', 4],
      ], 0.5, 'melody');
      s.line(4, 0, 'horn', [
        ['G3', 1], ['C4', 1], ['D4', 2], ['Eb4', 3], ['G4', 1], ['F4', 4], ['Eb4', 4],
      ], 0.45, 'melody');
    })
    .section({
      name: '安眠', caption: '光，慢慢沉入光里。', bars: 8, meter: 4, bpm: BPM, bpmEnd: 40,
      note: '开头的圆号动机再次出现。音乐逐渐放慢，消散在降 E 大调的和弦里。',
    }, (s) => {
      s.line(0, 0, 'horn', HORN_CALL, 0.38, 'melody');
      s.note(0, 0, 16, 'strings', ['Eb3', 'Bb3', 'G4'], 0.24);
      FLUTE_FALL.forEach((c, i) => s.note(2, i * 2, 1.9, 'flute', c, 0.28, 'shimmer'));
      harpArp(s, 5, ['Eb3', 'Bb3', 'G4'], 0.3);
      s.note(6, 0, 8, 'strings', ['Eb2', 'Bb2', 'Eb3', 'G3', 'Bb3'], 0.28);
      s.note(6, 0, 8, 'flute', ['Eb5', 'G5', 'Bb5'], 0.2, 'shimmer');
      s.note(6, 0, 3, 'harp', 'Eb2', 0.4, 'sparkle');
      ['Eb5', 'G5', 'Bb5', 'Eb6', 'G6'].forEach((p, i) => s.note(6, 1 + i * 0.5, 2, 'celesta', p, 0.25, 'sparkle'));
      s.note(7, 2, 2, 'celesta', 'Bb6', 0.18, 'sparkle');
    })
    .build(6);
}
