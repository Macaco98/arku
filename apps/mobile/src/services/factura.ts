import { invoiceFileName, invoiceXml, type Invoice } from '@arku/domain';
import { Platform, Share } from 'react-native';

/**
 * Descargar la factura. En la web baja el XML y abre la impresión para guardar el PDF. En el teléfono
 * se comparte el XML con el menú del sistema; el PDF llega por correo (en el piloto lo genera el proveedor).
 */
export const canPrint = () => Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.print === 'function';

export async function downloadXml(inv: Invoice) {
  const xml = invoiceXml(inv);
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const url = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = invoiceFileName(inv, 'xml');
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  await Share.share({ title: invoiceFileName(inv, 'xml'), message: xml });
}

export function printInvoice() {
  if (canPrint()) window.print();
}
