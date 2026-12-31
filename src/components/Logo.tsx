import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';
import { colors } from '../theme';

type Props = { width: number; variant?: 'light' | 'dark' };

/** `light` sits on photos and dark green; `dark` sits on white. */
export default function Logo({ width, variant = 'light' }: Props) {
  const light = variant === 'light';
  const frame = light ? colors.white : colors.brand;
  return (
    <Svg width={width} height={(width * 495) / 512} viewBox="320 330 512 495">
      <Path d="M376 793V530a200 200 0 0 1 400 0v263z" fill={frame} />
      <Path
        d="M434 793V530a142 142 0 0 1 284 0v263z"
        fill={light ? colors.brand : colors.white}
      />
      <Path d="M434 763q142-86 284 0v30H434z" fill={colors.sun} />
      <Rect x={320} y={793} width={512} height={32} rx={16} fill={frame} />
      <Rect x={563} y={543} width={26} height={208} rx={13} fill={frame} />
      <Path
        d="M692 453C700 540 655 580 578 582C578 505 620 458 692 453z"
        fill={frame}
      />
      <Path
        d="M460 517C540 519 577 560 576 634C500 638 460 595 460 517z"
        fill={light ? '#A6D96A' : colors.accent}
      />
    </Svg>
  );
}
