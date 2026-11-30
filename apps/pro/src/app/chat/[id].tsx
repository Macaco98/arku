import { isChatOpen, type BookingMessage, type ProviderJob } from '@arku/domain';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ChatThread, EmptyState } from '@arku/app-ui';
import { usePro, useProvider } from '../../services';
import { usePolling } from '../../services/usePolling';

/** P18 · Chat con el cliente dentro de Arku: nadie ve el teléfono del otro. */
export default function Chat() {
  const provider = useProvider();
  const { bookings } = usePro();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [job, setJob] = useState<ProviderJob>();
  const [messages, setMessages] = useState<BookingMessage[]>();
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setJob(await bookings.getJob(provider.id, id));
      setMessages(await bookings.listProviderMessages(provider.id, id));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [bookings, provider.id, id]);
  usePolling(load);

  if (failed && !messages) {
    return <EmptyState tone="peligro" icon="alert" title="No pudimos cargar el chat" message="Inténtalo de nuevo en un momento." actionLabel="Reintentar" onAction={load} />;
  }
  const name = job?.customerName ?? 'el cliente';

  return (
    <>
      <Stack.Screen options={{ title: job ? `Chat con ${name}` : 'Chat' }} />
      <ChatThread
        messages={messages}
        me="provider"
        otherName={name}
        open={job ? isChatOpen(job.booking) : undefined}
        emptyText={`Escríbele a ${name} si necesitas una indicación para llegar o sobre el jardín.`}
        onSend={async (text) => {
          await bookings.sendProviderMessage(provider.id, id, text);
          setMessages(await bookings.listProviderMessages(provider.id, id));
        }}
      />
    </>
  );
}
