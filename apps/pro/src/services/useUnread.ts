import { useEffect, useState } from 'react';
import { usePro } from '.';

/** Avisos sin leer del profesional, para la campana. Se vuelve a leer cada 5 s. */
export function useUnread() {
  const { bookings, provider } = usePro();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!provider) return;
    const to = { kind: 'provider' as const, id: provider.id };
    const read = () => bookings.unreadCount(to).then(setUnread, () => undefined);
    read();
    const t = setInterval(read, 5000);
    return () => clearInterval(t);
  }, [bookings, provider]);
  return unread;
}
