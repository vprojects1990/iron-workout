import Svg, { G, Path } from 'react-native-svg';
import { useColors } from '@/components/Themed';

// Right-hand outlines mirrored across each figure's centre line.
type Region = [string, string];
const shared: Region[] = [
  ['', 'M0 3 Q16 2 15 20 L16 18 Q18 25 14 27 Q12 34 9 36 L10 43 L23 49 L0 58 Z'],
  ['', 'M0 48 L30 50 L36 77 L26 108 L30 150 L14 218 L5 218 L5 155 L0 152 Z'],
  [
    '',
    'M30 52 Q45 52 46 81 L51 102 L62 143 L67 154 L65 166 L58 161 L54 151 L52 156 L51 150 L54 141 L39 107 L32 83 Z',
  ],
  ['', 'M5 206 L22 208 L21 223 L24 239 L17 276 L21 290 L27 297 Q26 301 9 299 L6 294 L8 276 L4 239 L6 224 Z'],
  ['forearms', 'M42 104 Q45 109 51 102 Q56 103 59 123 L62 142 L56 144 Q44 126 42 104Z'],
  ['forearms', 'M40 108 Q41 123 54 142 L48 125Z'],
  ['shoulders', 'M24 49 Q43 47 45 65 L46 78 Q38 70 31 69 Q30 57 24 49Z'],
];
const front: Region[] = [
  ['chest', 'M1 54 Q12 49 24 51 Q31 58 31 70 Q22 84 2 77Z'],
  ['biceps', 'M33 71 Q45 74 45 99 Q35 98 33 71Z'],
  ['triceps', 'M45 78 L51 100 L47 102Z'],
  ['core', 'M14 82 L29 75 Q23 94 24 105 L29 126 L14 138 Q18 116 14 82Z'],
  ...[80, 93, 106].map((y): Region => ['core', `M1 ${y} h11 l1 11 H1Z`]),
  ['core', 'M1 119 H14 L12 138 L2 149Z'],
  ['quads', 'M29 128 Q38 159 23 206 L18 195 Q26 156 29 128Z'],
  ['quads', 'M26 133 Q26 157 15 195 Q9 171 13 147Z'],
  ['quads', 'M5 156 Q4 185 7 202 Q10 214 17 207 Q12 196 5 156Z'],
  ['quads', 'M14 199 L19 198 L22 209 L15 211Z'],
  ['calves', 'M21 223 Q30 235 17 267Z'],
  ['calves', 'M6 222 Q0 235 8 255Z'],
];
const rear: Region[] = [
  ['back', 'M1 40 L9 39 L25 49 L15 66 L1 83Z'],
  ['back', 'M16 67 L25 54 L32 72 L16 80 L6 80Z'],
  ['back', 'M3 84 L30 75 Q24 94 23 105 L10 117Z'],
  ['back', 'M1 86 L10 119 L23 109 L27 127 L2 140Z'],
  ['triceps', 'M34 70 Q47 72 46 101 L41 94 L40 103 Q31 91 34 70Z'],
  ['triceps', 'M46 82 L51 101 L48 103Z'],
  ['glutes', 'M2 142 Q16 124 28 129 Q36 142 29 159 Q17 166 2 155Z'],
  ['hamstrings', 'M5 159 L15 164 L9 212 Q4 192 5 159Z'],
  ['hamstrings', 'M17 164 L30 161 Q29 183 22 214 L17 191 L12 206Z'],
  ['calves', 'M9 217 Q20 236 12 253 Q1 252 5 233Z'],
  ['calves', 'M19 217 Q29 242 16 253 L15 236Z'],
  ['calves', 'M11 254 L17 254 L14 272Z'],
];
export function Anatomy({
  fills,
  selected,
  choose,
}: {
  fills: Record<string, string>;
  selected: string;
  choose: (id: string) => void;
}) {
  const c = useColors();
  return (
    <Svg viewBox="0 0 300 305" width="100%" height={282} accessible={false}>
      {[front, rear].map((parts, i) => (
        <G key={i} transform={'translate(' + (i ? 225 : 75) + ' 0)'}>
          {[1, -1].map((side) => (
            <G key={side} transform={'scale(' + side + ' 1)'}>
              {[...shared, ...parts].map(([id, d], k) => (
                <Path
                  key={k}
                  d={d}
                  fill={fills[id] ?? c.fillPrimary}
                  stroke={id === selected ? c.text : c.card}
                  strokeWidth={id === selected ? 1.5 : 0.8}
                  onPress={id ? () => choose(id) : undefined}
                />
              ))}
            </G>
          ))}
        </G>
      ))}
    </Svg>
  );
}
