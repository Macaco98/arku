import type { Provider } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { ProviderAvatar } from './ProviderAvatar';

/** Lienzo del mapa de ejemplo; se escala al ancho disponible. */
const W = 340;
const H = 180;
/** Recorrido del profesional hasta la casa (último punto). */
const ROUTE: [number, number][] = [
  [24, 150],
  [128, 150],
  [128, 78],
  [252, 78],
  [252, 44],
  [304, 44],
];
const STREETS = ['M0 150H340', 'M0 78H340', 'M128 0V180', 'M252 0V180', 'M60 0V180', 'M0 44H340', 'M190 78V180'];

function pointAt(progress: number): [number, number] {
  const lengths = ROUTE.slice(1).map(([x, y], i) => Math.hypot(x - ROUTE[i]![0], y - ROUTE[i]![1]));
  let left = Math.min(1, Math.max(0, progress)) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    const seg = lengths[i]!;
    if (left <= seg) {
      const [x1, y1] = ROUTE[i]!;
      const [x2, y2] = ROUTE[i + 1]!;
      const t = seg ? left / seg : 0;
      return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
    }
    left -= seg;
  }
  return ROUTE.at(-1)!;
}

/**
 * Mapa de seguimiento del PROTOTIPO: dibujo de ejemplo, sin GPS. En el piloto se muestran
 * estados y hora estimada; el mapa en vivo llega después (Bernardo, 2026-11-30).
 */
export function TrackingMap({ provider, progress, label }: { provider: Provider; progress: number; label: string }) {
  const [width, setWidth] = useState(W);
  const scale = width / W;
  const [px, py] = pointAt(progress);
  const [hx, hy] = ROUTE.at(-1)!;
  const done = ROUTE.map(([x, y]) => `${x} ${y}`);
  return (
    <View style={styles.wrap} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityLabel={`Mapa de ejemplo. ${label}`}>
      <Svg width={width} height={H * scale} viewBox={`0 0 ${W} ${H}`}>
        <Rect x={0} y={0} width={W} height={H} fill={color['bg/brand-soft']} />
        <Rect x={150} y={96} width={80} height={40} rx={8} fill={color['bg/sage']} opacity={0.6} />
        <Rect x={270} y={96} width={60} height={70} rx={8} fill={color['bg/sage']} opacity={0.6} />
        {STREETS.map((d) => (
          <Path key={d} d={d} stroke={color['bg/surface']} strokeWidth={10} />
        ))}
        <Path d={`M${done.join(' L')}`} stroke={color['action/primary']} strokeWidth={4} strokeDasharray="8 6" strokeLinecap="round" fill="none" />
      </Svg>
      <View style={[styles.home, { left: hx * scale - 18, top: hy * scale - 18 }]}>
        <Icon name="home" size={18} color={color['text/on-brand']} />
      </View>
      {progress < 1 ? (
        <View style={[styles.pro, { left: px * scale - 18, top: py * scale - 18 }]}>
          <ProviderAvatar provider={provider} size={32} />
        </View>
      ) : null}
      <View style={styles.badge}>
        <Icon name="clock" size={16} color={color['text/brand']} />
        <AppText variant="Label/14" tone="primary">
          {label}
        </AppText>
      </View>
      <AppText variant="Caption/12" tone="secondary" style={styles.note}>
        Mapa de ejemplo
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: color['border/default'] },
  home: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: color['bg/brand'],
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: elevation[2],
  },
  pro: { position: 'absolute', width: 36, height: 36, borderRadius: radius.full, backgroundColor: color['bg/surface'], alignItems: 'center', justifyContent: 'center', boxShadow: elevation[2] },
  badge: {
    position: 'absolute',
    left: space.sm,
    top: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: color['bg/surface'],
    boxShadow: elevation[1],
  },
  note: { position: 'absolute', right: space.sm, bottom: space.xs },
});
