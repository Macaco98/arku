import { useEffect, useState } from 'react';
import { useServices } from '.';

/** Avisos sin leer del cliente, para la campana. Se vuelve a leer cada 5 s. */
export function useUnread() {
  const { bookings, customer } = useServices();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!customer) return;
    const to = { kind: 'customer' as const, id: customer.id };
    const read = () => bookings.unreadCount(to).then(setUnread, () => undefined);
    read();
    const t = setInterval(read, 5000);
    return () => clearInterval(t);
  }, [bookings, customer]);
  return unread;
}
