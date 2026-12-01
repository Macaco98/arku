import { color, radius, space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText, FooterLayout, Icon, InfoList, PrimaryButton } from '@arku/app-ui';

/** P00b · Postulación enviada: qué pasa ahora. */
export default function PostulacionEnviada() {
  const router = useRouter();
  const { name } = useLocalSearchParams<{ name?: string }>();

  return (
    <FooterLayout footer={<PrimaryButton label="Entendido" onPress={() => router.dismissTo('/')} />}>
      <View style={styles.head}>
        <View style={styles.circle}>
          <Icon name="check" size={32} color={color['text/primary']} />
        </View>
        <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
          {name ? `¡Gracias, ${name}!` : '¡Gracias!'}
        </AppText>
        <AppText tone="secondary" style={styles.center}>Recibimos tu postulación. Te llamaremos al celular que nos diste.</AppText>
      </View>
      <InfoList
        sections={[
          {
            title: 'Qué pasa ahora',
            kind: 'number',
            items: [
              'Revisamos tus documentos, llamamos a tus referencias y te llamamos para agendar una entrevista.',
              'En la entrevista conversamos sobre tu experiencia, tus herramientas, cómo llegas a los trabajos y lo que sabes hacer.',
              'Si todo sale bien, activamos tu cuenta y te avisamos por SMS. Desde ahí ingresas con tu celular y recibes trabajos.',
            ],
          },
        ]}
        note="Si quieres saber cómo va, toca Ingresar y escribe tu celular."
      />
    </FooterLayout>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.sm, alignItems: 'center', paddingTop: space.xl },
  center: { textAlign: 'center' },
  circle: { width: 72, height: 72, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: color['bg/brand-soft'], marginBottom: space.sm },
});
