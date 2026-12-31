import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';
import { colors } from '../theme';

const line = {
  stroke: colors.accent,
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  fill: 'none',
};
const SPROUT = 'M12 7.5C12 4.5 9.8 2.6 6 2.5 6 5.6 8.2 7.4 12 7.5zM12 7.5c0-3 2.2-4.9 6-5-0 3.1-2.200 4.900-6 5z';

export type QuickIconName = 'service' | 'plants' | 'amc' | 'tools';

/** The four line icons under the Home banner. */
export default function QuickIcon({ name, size = 24 }: { name: QuickIconName; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'service' && (
        <>
          <Rect x={2} y={3.5} width={20} height={18.5} rx={4} {...line} />
          <Path d="M2 10V7.500a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4V10z" fill={colors.accent} />
          <Path d="M7 1.500v3M17 1.500v3M8 15.500l3 2.800 5-5" {...line} />
        </>
      )}
      {name === 'plants' && (
        <>
          <Path d={SPROUT} fill={colors.accent} />
          <Path d="M12 7v6M4.500 13h15M6.500 13l1.500 9h8l1.500-9" {...line} />
        </>
      )}
      {name === 'amc' && (
        <>
          <Path d="M2 22C3 12 9 8.500 15 8M5 18C1 9 8 2 22 2c0 14-6 21-15 17" {...line} />
          <Path d="M22 2c0 14-6 21-15 17C15 17 19 11 22 2z" fill={colors.accent} />
        </>
      )}
      {name === 'tools' && (
        <>
          <Path d={SPROUT} fill={colors.accent} />
          <Path d="M12 7v5M1.500 15.500c3-1.500 5-1.500 7 0h4c1.500 0 1.500 2.500 0 2.500H9M13.500 17.500l6-2.500c2-.8 3.500 1 2 2.300L15 21.500c-4 1.200-8 0-13.500-.5" {...line} />
        </>
      )}
    </Svg>
  );
}
