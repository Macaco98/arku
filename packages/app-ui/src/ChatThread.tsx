import { MAX_MESSAGE_LENGTH, maskContactInfo, type BookingMessage } from '@arku/domain';
import { color, radius, space, text as textStyle } from '@arku/ui';
import { useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { LoadingSkeleton } from './LoadingSkeleton';
import { StatusBanner } from './StatusBanner';

function time(iso: string) {
  const d = new Date(new Date(iso).getTime() - 5 * 3_600_000);
  return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

interface Props {
  /** undefined mientras carga. */
  messages?: BookingMessage[];
  /** Quién usa esta pantalla: sus mensajes van a la derecha. */
  me: BookingMessage['from'];
  /** Nombre de la otra persona: «Carlos», «Ana P.». */
  otherName: string;
  /** El chat está abierto mientras la reserva confirmada no termina; undefined mientras carga. */
  open?: boolean;
  emptyText: string;
  onSend: (text: string) => Promise<void>;
}

/** Componente ChatThread: chat de una reserva dentro de Arku. Teléfonos y correos se ocultan (Bernardo, 2026-11-30). */
export function ChatThread({ messages, me, otherName, open, emptyText, onSend }: Props) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const list = useRef<FlatList<BookingMessage>>(null);
  const willMask = maskContactInfo(draft).masked;

  const send = async () => {
    if (!draft.trim() || sending) return;
    setError(undefined);
    setSending(true);
    try {
      await onSend(draft);
      setDraft('');
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No se pudo enviar. Inténtalo de nuevo.');
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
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
              {emptyText}
            </AppText>
          }
          renderItem={({ item }) => {
            const mine = item.from === me;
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
                placeholder={`Escribe a ${otherName}`}
                placeholderTextColor={color['text/muted']}
                maxLength={MAX_MESSAGE_LENGTH}
                multiline
                accessibilityLabel="Mensaje"
                style={styles.input}
              />
              <Pressable
                onPress={send}
                disabled={!draft.trim() || sending}
                accessibilityRole="button"
                accessibilityLabel="Enviar"
                style={[styles.send, (!draft.trim() || sending) && styles.sendOff]}
              >
                <Icon name="send" size={20} color={color['text/on-brand']} />
              </Pressable>
            </View>
          </>
        ) : open === false ? (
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
