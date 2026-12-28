import Svg, { ClipPath, Circle, Defs, G, Path, Rect } from 'react-native-svg';

import { Brand } from '@/constants/theme';

const GREEN_DARK = '#2FA97F';

type Props = {
  size?: number;
  /** Color showing through the wallet clasp: use the color of what's behind the logo. */
  cutout?: string;
  /** Draw the navy rounded-square app-icon background. */
  withBackground?: boolean;
};

/** SmartBudget logo: wallet + rising bars + growth arrow. Mirrors assets/brand/mark.js. */
export function Logo({ size = 64, cutout = Brand.navy, withBackground = false }: Props) {
  const mark = (
    <G transform="translate(0 40)">
      <Path
        d="M 290 330 L 420 232 L 520 292 L 690 152"
        fill="none"
        stroke={Brand.yellow}
        strokeWidth={44}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M 610 140 L 716 130 L 706 236 Z" fill={Brand.yellow} stroke={Brand.yellow} strokeWidth={20} strokeLinejoin="round" />
      <G clipPath="url(#sb-wallet)">
        <Rect x={200} y={372} width={624} height={440} fill={Brand.green} />
        <Rect x={200} y={372} width={624} height={64} fill={GREEN_DARK} />
      </G>
      <Rect x={640} y={532} width={212} height={148} rx={74} fill={cutout} />
      <Circle cx={716} cy={606} r={32} fill={Brand.yellow} />
      {[
        [282, 92],
        [366, 150],
        [450, 208],
      ].map(([x, h]) => (
        <Rect key={x} x={x} y={742 - h} width={60} height={h} rx={20} fill={Brand.navy} />
      ))}
    </G>
  );

  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024" accessibilityLabel="SmartBudget">
      <Defs>
        <ClipPath id="sb-wallet">
          <Rect x={200} y={372} width={624} height={440} rx={92} />
        </ClipPath>
      </Defs>
      {withBackground ? (
        <>
          <Rect width={1024} height={1024} rx={230} fill={Brand.navy} />
          <G transform="translate(41 41) scale(0.92)">{mark}</G>
        </>
      ) : (
        mark
      )}
    </Svg>
  );
}
