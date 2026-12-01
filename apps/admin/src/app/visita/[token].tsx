import { WINDOW_INFO, type VisitPass } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import Head from 'expo-router/head';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, ArrivalCode, Chip, EmptyState, Icon, LoadingSkeleton, Logo, SecondaryButton, serviceDay } from '@arku/app-ui';
import { useAdmin } from '../../services';

/** Cada cuánto se vuelve a leer el estado de la visita. */
const POLL_MS = 15_000;

const STAGE: Record<VisitPass['stage'], { label: string; tone: 'marca' | 'acento' | 'neutro' }> = {
  scheduled: { label: 'Visita programada', tone: 'neutro' },
  en_route: { label: 'Va en camino', tone: 'acento' },
  arrived: { label: 'Llegó a la puerta', tone: 'marca' },
  in_progress: { label: 'Está trabajando', tone: 'marca' },
};

/**
 * Página pública del enlace que el cliente comparte con el guardia o quien abre la puerta
 * (Bernardo, 2026-12-01). Se abre en el navegador, sin la app ni cuenta. Muestra lo mínimo para
 * reconocer al profesional y deja de funcionar cuando la visita termina o se cancela.
 * En el piloto, los datos vienen del servidor con el mismo código del enlace.
 */
export default function Visita() {
  const { bookings, signedIn } = useAdmin();
  const router = useRouter();
  const { token } = useLocalSearchParams<{ token: string }>();
  const [pass, setPass] = useState<VisitPass>();
  const [status, setStatus] = useState<'loading' | 'ready' | 'gone'>('loading');

  const load = useCallback(async () => {
    try {
      setPass(await bookings.visitPass(token));
      setStatus('ready');
    } catch {
      setPass(undefined);
      setStatus('gone');
    }
  }, [bookings, token]);

  useEffect(() => {
    load();
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  const stage = pass ? STAGE[pass.stage] : undefined;

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Head>
        <title>Visita de Arku</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <View style={styles.column}>
        <Logo height={28} />
        {/* Solo el equipo de Arku, con sesión abierta, ve cómo volver al panel. */}
        {signedIn ? <SecondaryButton tipo="Texto" label="Volver al panel" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/reservas'))} /> : null}
        {status === 'loading' ? (
          <LoadingSkeleton count={2} />
        ) : status === 'gone' || !pass || !stage ? (
          <EmptyState icon="alert" title="Este enlace ya no funciona" message="La visita terminó o se canceló. Si esperas a alguien de Arku, pídele un enlace nuevo a quien te lo envió." />
        ) : (
          <>
            <View style={styles.head}>
              <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
                Viene un jardinero de Arku
              </AppText>
              <AppText variant="Body/16" tone="secondary">
                {serviceDay(pass.date)} · {WINDOW_INFO[pass.window].label.toLowerCase()}, de {WINDOW_INFO[pass.window].hours}
              </AppText>
              <View accessibilityLiveRegion="polite">
                <Chip label={stage.label} tone={stage.tone} />
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.who}>
                <View style={styles.avatar}>
                  <Icon name="user" size={28} color={color['text/on-brand']} />
                </View>
                <View style={styles.flex}>
                  <AppText variant="Title/20" tone="primary">
                    {pass.providerName}
                  </AppText>
                  {pass.verified ? <Chip label="Verificado por Arku" tone="marca" icon="shield" /> : null}
                </View>
              </View>
              {pass.idLast4 ? <Row icon="card" label="Cédula" value={`Termina en ${pass.idLast4}`} /> : null}
              {pass.vehicle ? <Row icon="navigation" label="Llega en" value={pass.vehicle} /> : null}
            </View>

            {pass.arrivalCode && pass.stage !== 'in_progress' ? <ArrivalCode code={pass.arrivalCode} name={pass.providerName.split(' ')[0]!} highlight={pass.stage === 'arrived'} /> : null}

            <View style={styles.tip}>
              <Icon name="info" size={20} color={color['text/primary']} />
              <AppText variant="Body/14" tone="primary" style={styles.flex}>
                Pídele su cédula y compara el nombre y los últimos 4 dígitos. Si algo no coincide, no abras y avisa a quien te envió este enlace.
              </AppText>
            </View>
            <AppText variant="Caption/12" tone="secondary">
              Este enlace deja de funcionar cuando termina la visita.
            </AppText>
          </>
        )}
      </View>
    </ScrollView>
  );
}

function Row({ icon, label, value }: { icon: 'card' | 'navigation'; label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Icon name={icon} size={20} color={color['text/brand']} />
      <View style={styles.flex}>
        <AppText variant="Caption/12" tone="secondary">
          {label}
        </AppText>
        <AppText variant="Body/16" tone="primary">
          {value}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color['bg/canvas'] },
  content: { padding: space.lg, alignItems: 'center' },
  column: { width: '100%', maxWidth: 480, gap: space.lg },
  flex: { flex: 1, gap: space.xs },
  head: { gap: space.xs, alignItems: 'flex-start' },
  card: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color['border/default'],
    backgroundColor: color['bg/surface'],
  },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color['action/primary'],
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  tip: {
    flexDirection: 'row',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: color['bg/accent-soft'],
  },
});
