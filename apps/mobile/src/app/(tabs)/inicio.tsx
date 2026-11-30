import { isOpenBooking, needsRating } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { BookingCard } from '../../components/BookingCard';
import { Chip } from '../../components/Chip';
import { EmptyState } from '../../components/EmptyState';
import { GardenCard } from '../../components/GardenCard';
import { Icon } from '../../components/Icon';
import { LoadingSkeleton } from '../../components/LoadingSkeleton';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ProviderAvatar } from '../../components/ProviderAvatar';
import { RatingPrompt } from '../../components/RatingPrompt';
import { RatingStars } from '../../components/RatingStars';
import { useCustomer, useServices } from '../../services';
import { useBookingList } from '../../services/useBookingList';
import { describeAddress, useGardenList } from '../../services/useGardenList';

function greeting(now = new Date()) {
  const h = now.getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

/** S01 · Inicio: con jardines, sin jardines y cargando. */
export default function Inicio() {
  const router = useRouter();
  const customer = useCustomer();
  const { status, gardens, addresses, locationOf, retry } = useGardenList();
  const { list: bookings, providerOf, myProviders, retry: reloadBookings } = useBookingList();
  const { bookings: bookingService } = useServices();
  const next = bookings.find(isOpenBooking);
  const toRate = bookings.find((b) => needsRating(b) && providerOf(b));

  const latest = gardens[0];
  const currentAddress = latest ? addresses.find((a) => a.id === latest.addressId) : addresses[0];
  const hasGardens = gardens.length > 0;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
        {greeting()}, {customer.firstName}
      </AppText>

      <Pressable
        onPress={() => router.push(addresses.length ? '/perfil/direcciones' : '/perfil/direccion')}
        accessibilityRole="button"
        accessibilityLabel={currentAddress ? `Dirección actual: ${describeAddress(currentAddress)}` : 'Agrega la dirección de tu jardín'}
        style={({ pressed }) => [styles.address, pressed && { backgroundColor: color['bg/subtle'] }]}
      >
        <View style={styles.addressIcon}>
          <Icon name="pin" size={20} color={color['text/primary']} />
        </View>
        <View style={styles.flex}>
          <AppText variant="Caption/12" tone="secondary">
            Dirección actual
          </AppText>
          <AppText variant="Label/14" tone="primary" numberOfLines={2}>
            {currentAddress ? describeAddress(currentAddress) : 'Agrega la dirección de tu jardín'}
          </AppText>
        </View>
        <Icon name="chevron-right" size={20} color={color['text/secondary']} />
      </Pressable>

      {toRate ? (
        <RatingPrompt
          booking={toRate}
          provider={providerOf(toRate)!}
          onRate={() => router.push({ pathname: '/reserva/[id]/calificar', params: { id: toRate.id } })}
          onDismiss={() => bookingService.dismissRating(customer.id, toRate.id).then(reloadBookings, reloadBookings)}
        />
      ) : null}

      {next ? (
        <View style={styles.list}>
          <AppText variant="Title/20" tone="primary" accessibilityRole="header">
            Tu próxima visita
          </AppText>
          <BookingCard booking={next} provider={providerOf(next)} onPress={() => router.push({ pathname: '/reserva/[id]', params: { id: next.id } })} />
        </View>
      ) : null}

      <View style={styles.hero}>
        <View style={styles.heroLeaf} pointerEvents="none">
          <Icon name="leaf" size={120} color={color['action/primary']} />
        </View>
        <Chip label="Precio garantizado" tone="marca" />
        <AppText variant="Title/20" tone="on-brand">
          Mantenimiento de jardín
        </AppText>
        <AppText variant="Body/14" tone="on-brand" style={styles.heroText}>
          Corte de césped, bordes y limpieza. Cotiza en minutos según el tamaño de tu jardín.
        </AppText>
        <View style={styles.heroAction}>
          <PrimaryButton
            tone="acento"
            label="Cotizar mi jardín"
            onPress={() => router.push(hasGardens ? '/cotizar' : '/registro')}
          />
        </View>
      </View>

      <View style={styles.sectionHeader}>
        <AppText variant="Title/20" tone="primary" accessibilityRole="header">
          Tus jardines
        </AppText>
        {hasGardens ? (
          <Pressable onPress={() => router.navigate('/jardines')} accessibilityRole="link" hitSlop={12}>
            <AppText variant="Label/14" tone="brand">
              Ver todos
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {status === 'loading' ? <LoadingSkeleton count={2} /> : null}
      {status === 'error' ? (
        <EmptyState
          compact
          tone="peligro"
          icon="alert"
          title="No pudimos cargar tus jardines"
          message="Inténtalo de nuevo en un momento."
          actionLabel="Reintentar"
          onAction={retry}
        />
      ) : null}
      {status === 'ready' && !hasGardens ? (
        <EmptyState
          compact
          icon="leaf"
          title="Aún no tienes jardines"
          message="Regístralo una vez y úsalo cada vez que pidas el servicio."
          actionLabel="Registrar jardín"
          onAction={() => router.push('/registro')}
        />
      ) : null}
      {status === 'ready' && hasGardens ? (
        <View style={styles.list}>
          {gardens.slice(0, 2).map((g) => (
            <GardenCard
              key={g.id}
              garden={g}
              location={locationOf(g)}
              onPress={() => router.push({ pathname: '/jardin/[id]', params: { id: g.id } })}
              onEdit={() => router.push({ pathname: '/jardin/[id]/editar', params: { id: g.id } })}
            />
          ))}
        </View>
      ) : null}

      {myProviders.length ? (
        <>
          <View style={styles.sectionHeader}>
            <AppText variant="Title/20" tone="primary" accessibilityRole="header">
              Tus profesionales
            </AppText>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pros}>
            {myProviders.map((c) => (
              <Pressable
                key={c.provider.id}
                onPress={() => router.push({ pathname: '/profesional/[id]', params: { id: c.provider.id } })}
                accessibilityRole="button"
                accessibilityLabel={`${c.provider.firstName} ${c.provider.lastName}. Ver perfil y pedir de nuevo`}
                style={({ pressed }) => [styles.pro, pressed && { backgroundColor: color['bg/subtle'] }]}
              >
                <ProviderAvatar provider={c.provider} />
                <AppText variant="Label/14" tone="primary" numberOfLines={1}>
                  {c.provider.firstName} {c.provider.lastName.charAt(0)}.
                </AppText>
                <RatingStars rating={c.rating} />
                <AppText variant="Label/14" tone="brand">
                  Pedir de nuevo
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, gap: space.lg },
  flex: { flex: 1 },
  address: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color['border/default'],
    backgroundColor: color['bg/surface'],
    boxShadow: elevation[1],
  },
  addressIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: color['bg/brand-soft'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: color['bg/brand'],
    overflow: 'hidden',
    boxShadow: elevation[2],
  },
  heroLeaf: { position: 'absolute', right: -24, top: -20, opacity: 0.5 },
  heroText: { opacity: 0.9 },
  heroAction: { marginTop: space.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm },
  list: { gap: space.md },
  pros: { gap: space.md, paddingVertical: 2 },
  pro: {
    width: 148,
    alignItems: 'center',
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color['border/default'],
    backgroundColor: color['bg/surface'],
    boxShadow: elevation[1],
  },
});
