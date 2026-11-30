import { color, radius } from '@arku/ui';
import { Image, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { usePhotoUri } from '../services/photos';

/** Claves de las fotos de ejemplo del profesional simulado: se dibujan, no son fotos reales. */
export const DEMO_EVIDENCE = { before: ['demo/antes-1'], after: ['demo/despues-1', 'demo/despues-2'] };

/** Foto de antes o después del servicio. Las fotos reales son privadas y se leen con enlace temporal. */
export function EvidencePhoto({ storageKey, height = 140 }: { storageKey: string; height?: number }) {
  const uri = usePhotoUri(storageKey.startsWith('demo/') ? undefined : storageKey);
  return (
    <View style={[styles.box, { height }]}>
      {storageKey.startsWith('demo/') ? (
        <DemoGarden tidy={storageKey.startsWith('demo/despues')} variant={storageKey.endsWith('2') ? 2 : 1} />
      ) : uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : null}
    </View>
  );
}

/** Ilustración de ejemplo: jardín descuidado (antes) o arreglado (después). */
function DemoGarden({ tidy, variant }: { tidy: boolean; variant: number }) {
  const grass = tidy ? '#7FB76F' : '#5E8F4E';
  return (
    <Svg width="100%" height="100%" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice" {...decorative}>
      <Rect width="160" height="120" fill="#DCEBD3" />
      <Rect y="62" width="160" height="58" fill={grass} />
      {tidy ? (
        <>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <Rect key={i} x={i * 20} y="62" width="10" height="58" fill="#8CC47C" opacity={0.5} />
          ))}
          <Path d="M0 62H160" stroke="#C9B98F" strokeWidth="4" />
          <Circle cx={variant === 2 ? 120 : 34} cy="50" r="16" fill="#2F6B4F" />
          <Rect x={variant === 2 ? 118 : 32} y="62" width="4" height="10" fill="#6B4E2E" />
        </>
      ) : (
        <>
          {Array.from({ length: 26 }, (_, i) => (
            <Path key={i} d={`M${i * 6.3} 70 l3 -${10 + ((i * 7) % 12)} l3 ${10 + ((i * 5) % 9)}`} stroke="#3F6E34" strokeWidth="2" fill="none" />
          ))}
          <Circle cx="34" cy="46" r="22" fill="#2F6B4F" />
          <Circle cx="52" cy="54" r="12" fill="#3A7A55" />
          {[22, 70, 104, 140].map((x) => (
            <Circle key={x} cx={x} cy={96 + (x % 7)} r="4" fill="#B08A4A" />
          ))}
        </>
      )}
    </Svg>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, borderRadius: radius.md, overflow: 'hidden', backgroundColor: color['bg/subtle'] },
});

const decorative = (Platform.OS === 'web' ? { 'aria-hidden': 'true' } : { accessible: false }) as object;
