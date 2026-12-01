import { SIZE_BANDS } from '@arku/domain';
import { space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { PrimaryButton, SizeOption, StatusBanner, StepLayout } from '@arku/app-ui';
import { useRegistro } from '../../services/registro';

/** S04 · Tamaño: S, M, L o XL, con lo que pasará al cotizar. */
export default function Tamano() {
  const router = useRouter();
  const { draft, update } = useRegistro();
  const size = draft.sizeBand;

  return (
    <StepLayout
      step={2}
      stepLabel="Tamaño"
      title="¿Qué tamaño tiene tu jardín?"
      subtitle="Elige un rango aproximado. No necesitas medirlo."
      footer={
        <>
          {size === 'L' ? (
            <StatusBanner
              tipo="Advertencia"
              title="Agrega al menos 1 foto en el siguiente paso"
              message="Los jardines L necesitan al menos 1 foto para darte el precio garantizado al instante."
            />
          ) : null}
          {size === 'XL' ? (
            <StatusBanner
              tipo="Info"
              title="Los jardines XL tienen precio desde $90"
              message="El profesional te propone el precio final al ver tu jardín. Empieza solo si lo aceptas."
            />
          ) : null}
          <PrimaryButton label="Continuar" onPress={() => router.push('/registro/fotos')} disabled={!size} />
        </>
      }
    >
      <View style={styles.list} accessibilityRole="radiogroup">
        {SIZE_BANDS.map((s) => (
          <SizeOption key={s} size={s} selected={size === s} onPress={() => update({ sizeBand: s })} />
        ))}
      </View>
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
});
