import { isChatOpen, type Booking, type BookingMessage, type ProviderProfile } from '@arku/domain';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ChatThread, EmptyState } from '@arku/app-ui';
import { useCustomer, useServices } from '../../../services';

/** Cada cuánto se leen los mensajes nuevos que escribe el profesional en Arku Pro. */
const POLL_MS = 3000;

/** Chat con el profesional dentro de Arku. Teléfonos y correos se ocultan (Bernardo, 2026-11-30). */
export default function Chat() {
  const customer = useCustomer();
  const { bookings } = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [booking, setBooking] = useState<Booking>();
  const [pro, setPro] = useState<ProviderProfile>();
  const [messages, setMessages] = useState<BookingMessage[]>();
  const [failed, setFailed] = useState(false);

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
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  const name = pro?.provider.firstName ?? 'el profesional';

  if (failed && !messages) {
    return <EmptyState tone="peligro" icon="alert" title="No pudimos cargar el chat" message="Inténtalo de nuevo en un momento." actionLabel="Reintentar" onAction={load} />;
  }

  return (
    <>
      <Stack.Screen options={{ title: pro ? `Chat con ${name}` : 'Chat' }} />
      <ChatThread
        messages={messages}
        me="customer"
        otherName={name}
        open={booking ? isChatOpen(booking) : undefined}
        emptyText={`Escríbele a ${name} si necesitas darle una indicación para llegar o sobre tu jardín.`}
        onSend={async (text) => {
          await bookings.sendMessage(customer.id, id, text);
          setMessages(await bookings.listMessages(customer.id, id));
        }}
      />
    </>
  );
}
