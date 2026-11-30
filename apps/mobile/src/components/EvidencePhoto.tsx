import { DemoGardenPhoto, isDemoEvidence } from '@arku/app-ui';
import { color, radius } from '@arku/ui';
import { Image, StyleSheet, View } from 'react-native';
import { usePhotoUri } from '../services/photos';

/** Foto de antes o después del servicio. Las fotos reales son privadas y se leen con enlace temporal. */
export function EvidencePhoto({ storageKey, height = 140 }: { storageKey: string; height?: number }) {
  const demo = isDemoEvidence(storageKey);
  const uri = usePhotoUri(demo ? undefined : storageKey);
  return (
    <View style={[styles.box, { height }]}>
      {demo ? (
        <DemoGardenPhoto storageKey={storageKey} />
      ) : uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, borderRadius: radius.md, overflow: 'hidden', backgroundColor: color['bg/subtle'] },
});
