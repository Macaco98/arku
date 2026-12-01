import { APPLICATION_DOCUMENTS, DOCUMENT_ORDER, type ApplicationDocument } from '@arku/domain';
import { color, radius, space, touchMin } from '@arku/ui';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { AppText } from './AppText';
import { Icon } from './Icon';

/**
 * MOCK: claves de ejemplo de las fotos de una postulación. En la vista previa no se abre la cámara;
 * con el almacenamiento privado real, la app sube la foto y guarda la clave que le devuelve.
 */
export const DEMO_DOCUMENT_KEYS = Object.fromEntries(DOCUMENT_ORDER.map((d) => [d, `demo/doc-${d}`])) as Record<ApplicationDocument, string>;

/** Dibujo de ejemplo de un documento (claves «demo/doc-…»): no es una foto real. */
export function DemoDocumentPhoto({ document }: { document: ApplicationDocument }) {
  const ink = color['text/secondary'];
  return (
    <Svg width="100%" height="100%" viewBox="0 0 120 90" preserveAspectRatio="xMidYMid meet" {...decorative}>
      <Rect width="120" height="90" fill={color['bg/subtle']} />
      {document === 'selfie' ? (
        <>
          <Circle cx="60" cy="38" r="18" fill={color['bg/brand-soft']} stroke={ink} strokeWidth="2" />
          <Path d="M30 90C30 70 44 60 60 60C76 60 90 70 90 90" fill={color['bg/brand-soft']} stroke={ink} strokeWidth="2" />
        </>
      ) : document === 'background' ? (
        <>
          <Rect x="34" y="8" width="52" height="74" rx="3" fill={color['bg/surface']} stroke={ink} strokeWidth="2" />
          {[22, 32, 42, 52, 62].map((y) => (
            <Path key={y} d={`M42 ${y}H${y === 62 ? 64 : 78}`} stroke={ink} strokeWidth="2" />
          ))}
        </>
      ) : (
        <>
          <Rect x="14" y="18" width="92" height="56" rx="6" fill={color['bg/surface']} stroke={ink} strokeWidth="2" />
          {document === 'cedulaFront' ? (
            <>
              <Rect x="22" y="28" width="24" height="30" rx="2" fill={color['bg/brand-soft']} />
              {[32, 42, 52].map((y) => (
                <Path key={y} d={`M54 ${y}H${y === 52 ? 84 : 96}`} stroke={ink} strokeWidth="2" />
              ))}
            </>
          ) : (
            [24, 30, 36, 44, 50, 56, 62, 70, 76, 84, 90, 96].map((x) => <Path key={x} d={`M${x} 34V60`} stroke={ink} strokeWidth={x % 4 ? 2 : 4} />)
          )}
        </>
      )}
    </Svg>
  );
}

interface Props {
  document: ApplicationDocument;
  storageKey?: string;
  onPress: () => void;
  invalid?: boolean;
}

/** Componente DocumentUpload: una foto que pide la postulación, con su ayuda y el botón para subirla. */
export function DocumentUpload({ document, storageKey, onPress, invalid }: Props) {
  const { label, hint } = APPLICATION_DOCUMENTS[document];
  const done = !!storageKey;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${done ? 'Foto lista. Toca para cambiarla.' : 'Toca para subir la foto.'}`}
      style={({ pressed }) => [styles.row, invalid && !done && styles.invalid, pressed && styles.pressed]}
    >
      <View style={[styles.thumb, !done && styles.empty]}>
        {done ? <DemoDocumentPhoto document={document} /> : <Icon name="camera" size={24} color={color['text/brand']} />}
      </View>
      <View style={styles.text}>
        <AppText variant="Label/14" tone="primary">
          {label}
        </AppText>
        <AppText variant="Caption/12" tone="secondary">
          {hint}
        </AppText>
        {done ? (
          <View style={styles.ok}>
            <Icon name="check" size={16} color={color['text/success']} />
            <AppText variant="Caption/12" tone="success">
              Foto lista
            </AppText>
          </View>
        ) : null}
      </View>
      <AppText variant="Label/14" tone="brand">
        {done ? 'Cambiar' : 'Subir'}
      </AppText>
    </Pressable>
  );
}

const decorative = (Platform.OS === 'web' ? { 'aria-hidden': 'true' } : { accessible: false }) as object;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: touchMin,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color['border/default'],
    backgroundColor: color['bg/surface'],
  },
  invalid: { borderColor: color['border/danger'] },
  pressed: { backgroundColor: color['bg/subtle'] },
  thumb: { width: 64, height: 64, borderRadius: radius.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: color['bg/subtle'] },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderColor: color['action/primary'], backgroundColor: color['bg/brand-soft'] },
  text: { flex: 1, gap: 2 },
  ok: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
