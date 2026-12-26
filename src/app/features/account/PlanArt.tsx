import type { ReactNode } from 'react';
import Frog, { type FrogMood } from '@/app/components/brand/Frog';
import Lotus from '@/app/components/brand/Lotus';

export type PlanArtKind = 'create' | 'family' | 'read' | 'submit' | 'add-ai' | 'add-reads' | 'add-submits' | 'add-other';

/** Ếch đứng yên; `children` (sách, đũa phép) vẽ theo khung 405x460 của Frog để nằm đúng tay. */
function Character({ x, y, scale, mood, children }: { x: number; y: number; scale: number; mood: FrogMood; children?: ReactNode }) {
  return <g transform={`translate(${x} ${y})`}>
    <Frog size={405 * scale} mood={mood} animated={false} />
    {children && <g transform={`scale(${scale})`}>{children}</g>}
  </g>;
}

const Book = ({ cover }: { cover: string }) => <>
  <path d="M203 232Q150 200 84 218V330Q150 312 203 344Q256 312 322 330V218Q256 200 203 232Z" fill={cover} />
  <path d="M203 240Q154 212 96 228V316Q154 302 203 330Z" fill="#fffaf0" />
  <path d="M203 240Q252 212 310 228V316Q252 302 203 330Z" fill="#fff" />
  <path d="M116 250Q150 244 182 260M116 274Q150 268 182 284M224 260Q256 244 290 250M224 284Q256 268 290 274" fill="none" stroke="#cdbf9c" strokeWidth="5" strokeLinecap="round" />
</>;

const Wand = () => <g transform="rotate(28 330 180)">
  <rect x="323" y="150" width="14" height="150" rx="7" fill="#a9714b" />
  <path d="M330 92L343 124L377 126L350 148L360 181L330 162L300 181L310 148L283 126L317 124Z" fill="#ffd166" stroke="#f0a93a" strokeWidth="5" strokeLinejoin="round" />
</g>;

/** Phong thư gửi truyện đi duyệt, nằm đúng chỗ cầm sách của ếch. */
const Letter = () => <g strokeLinejoin="round" strokeLinecap="round">
  <rect x="88" y="222" width="230" height="138" rx="16" fill="#fffaf0" stroke="#cdbf9c" strokeWidth="6" />
  <path d="M94 350L176 288M312 350L230 288" fill="none" stroke="#cdbf9c" strokeWidth="6" />
  <path d="M94 230L190 304Q203 313 216 304L312 230" fill="#fff" stroke="#cdbf9c" strokeWidth="6" />
  <circle cx="203" cy="304" r="21" fill="#ee86ab" />
  <path d="M193 304L201 312L214 297" fill="none" stroke="#fff" strokeWidth="6" />
</g>;

const Spark = ({ x, y, scale, fill = '#ffd166' }: { x: number; y: number; scale: number; fill?: string }) =>
  <path transform={`translate(${x} ${y}) scale(${scale})`} d="M0-10Q2-2 10 0Q2 2 0 10Q-2 2-10 0Q-2-2 0-10Z" fill={fill} />;

/** Lá sen làm chỗ ngồi, tâm ở (120, 130) trong khung 240x150. */
const Pad = ({ rx }: { rx: number }) => <>
  <ellipse cx="120" cy="135" rx={rx} ry={rx * 0.2} fill="#17663f" opacity=".45" />
  <ellipse cx="120" cy="130" rx={rx} ry={rx * 0.2} fill="#3aa56a" />
  <path d={`M120 130l${rx * 0.86} ${-rx * 0.09}M120 130l${-rx * 0.78} ${rx * 0.08}M120 130l${-rx * 0.5} ${-rx * 0.14}`} stroke="#1f8a55" strokeWidth="2" opacity=".6" />
</>;

const Flower = ({ x, y }: { x: number; y: number }) => <g transform={`translate(${x} ${y})`}><Lotus size={42} /></g>;

const SCENES: Record<PlanArtKind, { box: string; art: ReactNode }> = {
  read: {
    box: '0 0 240 156',
    art: <>
      <Pad rx={84} />
      <Character x={66} y={10} scale={0.268} mood="smile"><Book cover="#d97706" /></Character>
      <Flower x={178} y={100} />
    </>,
  },
  family: {
    box: '0 0 240 156',
    art: <>
      <Pad rx={104} />
      <Character x={67} y={4} scale={0.262} mood="happy" />
      <Character x={20} y={60} scale={0.17} mood="smile" />
      <Character x={152} y={60} scale={0.17} mood="smile"><Book cover="#38a0d8" /></Character>
    </>,
  },
  create: {
    box: '0 0 240 156',
    art: <>
      <Pad rx={84} />
      <Character x={62} y={10} scale={0.268} mood="happy"><Wand /></Character>
      <Spark x={44} y={40} scale={1.2} /><Spark x={196} y={24} scale={0.9} />
      <Spark x={206} y={72} scale={0.6} fill="#fff" /><Spark x={32} y={82} scale={0.6} fill="#fff" />
      <Flower x={16} y={98} />
    </>,
  },
  submit: {
    box: '0 0 240 156',
    art: <>
      <Pad rx={84} />
      <Character x={66} y={10} scale={0.268} mood="smile"><Letter /></Character>
      <Spark x={44} y={46} scale={0.8} fill="#fff" /><Spark x={194} y={34} scale={1} />
      <Flower x={178} y={100} />
    </>,
  },
  'add-ai': {
    box: '180 76 220 220',
    art: <><Wand /><Spark x={232} y={136} scale={3.2} fill="#fff" /><Spark x={352} y={244} scale={2.6} fill="#fff" /></>,
  },
  'add-reads': { box: '73 141 260 260', art: <Book cover="#38a0d8" /> },
  'add-submits': { box: '73 161 260 260', art: <Letter /> },
  'add-other': { box: '0 0 100 100', art: <g transform="translate(6 14)"><Lotus size={88} /></g> },
};

/** Hình minh hoạ gói của phụ huynh và Creator, ghép từ linh vật và hoa sen có sẵn. Chỉ để trang trí. */
export default function PlanArt({ kind }: { kind: PlanArtKind }) {
  const { box, art } = SCENES[kind];
  return <svg className="pp-art" viewBox={box} aria-hidden="true">{art}</svg>;
}
