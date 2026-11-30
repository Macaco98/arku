import { isChatOpen, MAX_MESSAGE_LENGTH, maskContactInfo, type Booking, type BookingMessage, type ProviderProfile } from '@arku/domain';
import { color, radius, space, text as textStyle } from '@arku/ui';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../../components/AppText';
import { EmptyState } from '../../../components/EmptyState';
import { Icon } from '../../../components/Icon';
import { LoadingSkeleton } from '../../../components/LoadingSkeleton';
import { StatusBanner } from '../../../components/StatusBanner';
import { useCustomer, useServices } from '../../../services';

/** DEMO: respuestas del profesional simulado, mientras no exista su app. */
const DEMO_REPLIES = ['¡Hola! Sí, ahí estaré.', 'Perfecto, gracias por avisar.', 'Listo, lo tengo en cuenta.'];

function time(iso: string) {
  const d = new Date(new Date(iso).getTime() - 5 * 3_600_000);
  return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/** Chat con el profesional dentro de Arku. Teléfonos y correos se ocultan (Bernardo, 2026-11-30). */
export default function Chat() {
  const customer = useCustomer();
  const { bookings } = useServices();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [booking, setBooking] = useState<Booking>();
  const [pro, setPro] = useState<ProviderProfile>();
  const [messages, setMessages] = useState<BookingMessage[]>();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [typing, setTyping] = useState(false);
  const replies = useRef(0);
  const list = useRef<FlatList<BookingMessage>>(null);

  const load = useCallback(async () => {
    try {
      const b = await bookings.getBooking(customer.id, id);
      setBooking(b);
      if (b.providerId) setPro(await bookings.getProvider(customer.id, b.providerId));
      setMessages(await bookings.listMessages(customer.id, id));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [bookings, customer.id, id]);

  useEffect(() => {
    load();
  }, [load]);

  const name = pro?.provider.firstName ?? 'el profesional';
  const open = booking ? isChatOpen(booking) : false;
  const willMask = maskContactInfo(draft).masked;

  const send = async () => {
    if (!booking || !draft.trim()) return;
    setError(undefined);
    try {
      await bookings.sendMessage(customer.id, booking.id, draft);
      setDraft('');
      setMessages(await bookings.listMessages(customer.id, booking.id));
      // DEMO: el profesional simulado responde a los pocos segundos.
      setTyping(true);
      setTimeout(async () => {
        try {
          await bookings.sendProviderMessage(booking.id, DEMO_REPLIES[replies.current++ % DEMO_REPLIES.length]!);
          setMessages(await bookings.listMessages(customer.id, booking.id));
        } catch {
          // La reserva pudo terminar mientras tanto; no hace falta avisar.
        } finally {
          setTyping(false);
        }
      }, 1500);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar. Inténtalo de nuevo.');
    }
  };

  if (failed) {
    return <EmptyState tone="peligro" icon="alert" title="No pudimos cargar el chat" message="Inténtalo de nuevo en un momento." actionLabel="Reintentar" onAction={load} />;
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: pro ? `Chat con ${name}` : 'Chat' }} />
      {!messages ? (
        <View style={styles.pad}>
          <LoadingSkeleton count={3} />
        </View>
      ) : (
        <FlatList
          ref={list}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          ListHeaderComponent={
            <View style={styles.notice}>
              <Icon name="shield" size={16} color={color['text/brand']} />
              <AppText variant="Caption/12" tone="secondary" style={styles.flex}>
                Por tu seguridad, todo queda dentro de Arku. Si alguien escribe un teléfono o un correo, lo ocultamos.
              </AppText>
            </View>
          }
          ListEmptyComponent={
            <AppText variant="Body/14" tone="secondary" style={styles.center}>
              Escríbele a {name} si necesitas darle una indicación para llegar o sobre tu jardín.
            </AppText>
          }
          ListFooterComponent={
            typing ? (
              <AppText variant="Caption/12" tone="secondary">
                {name} está escribiendo…
              </AppText>
            ) : undefined
          }
          renderItem={({ item }) => {
            const mine = item.from === 'customer';
            return (
              <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                <AppText variant="Body/14" tone={mine ? 'on-brand' : 'body'}>
                  {item.text}
                </AppText>
                <AppText variant="Caption/12" tone={mine ? 'on-brand' : 'secondary'} style={[styles.time, mine && styles.soft]}>
                  {time(item.sentAt)}
                </AppText>
              </View>
            );
          }}
        />
      )}

      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
        {error ? <StatusBanner tipo="Error" title="No se pudo enviar" message={error} /> : null}
        {open ? (
          <>
            {willMask ? (
              <AppText variant="Caption/12" tone="danger">
                Los teléfonos y correos se ocultarán al enviar.
              </AppText>
            ) : null}
            <View style={styles.row}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder={`Escribe a ${name}`}
                placeholderTextColor={color['text/muted']}
                maxLength={MAX_MESSAGE_LENGTH}
                multiline
                accessibilityLabel="Mensaje"
                style={styles.input}
              />
              <Pressable
                onPress={send}
                disabled={!draft.trim()}
                accessibilityRole="button"
                accessibilityLabel="Enviar"
                style={[styles.send, !draft.trim() && styles.sendOff]}
              >
                <Icon name="send" size={20} color={color['text/on-brand']} />
              </Pressable>
            </View>
          </>
        ) : booking ? (
          <AppText variant="Body/14" tone="secondary" style={styles.center}>
            El chat está cerrado porque la reserva ya no está activa.
          </AppText>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: space.lg },
  center: { textAlign: 'center' },
  list: { padding: space.lg, gap: space.sm, flexGrow: 1 },
  notice: { flexDirection: 'row', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: color['bg/brand-soft'], marginBottom: space.sm },
  bubble: { maxWidth: '80%', paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.lg, gap: 2 },
  mine: { alignSelf: 'flex-end', backgroundColor: color['action/primary'], borderBottomRightRadius: radius.sm },
  theirs: { alignSelf: 'flex-start', backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'], borderBottomLeftRadius: radius.sm },
  time: { alignSelf: 'flex-end' },
  soft: { opacity: 0.8 },
  composer: { gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.md, borderTopWidth: 1, borderTopColor: color['border/default'], backgroundColor: color['bg/canvas'] },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  input: {
    flex: 1,
    minHeight: 48,
    maxHeight: 120,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color['border/default'],
    backgroundColor: color['bg/surface'],
    color: color['text/body'],
    ...textStyle['Body/16'],
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  send: { width: 48, height: 48, borderRadius: radius.full, backgroundColor: color['action/primary'], alignItems: 'center', justifyContent: 'center' },
  sendOff: { opacity: 0.4 },
});
