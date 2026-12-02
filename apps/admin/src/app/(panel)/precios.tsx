import { clientPriceFromProvider, FIXED_SIZE_BANDS, providerTariffErrors, SIZE_BAND_LABELS, type FixedSizeBand } from '@arku/domain';
import { space } from '@arku/ui';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Chip, EmptyState, LoadingSkeleton, PrimaryButton, SecondaryButton, shortDate, StatusBanner, TextField, Toast } from '@arku/app-ui';
import { Card, ListRow, money, Page } from '../../components/ui';
import { useAdmin, useLive } from '../../services';

type Form = Record<FixedSizeBand, string>;
const toCents = (v: string) => (v.trim() === '' ? Number.NaN : Number(v) * 100);

/**
 * A16 · Precios y zonas. El equipo cambia lo que recibe el profesional por S, M y L (el cliente paga eso
 * más el 10 %, redondeado) y enciende o apaga zonas. Los cambios valen para las cotizaciones nuevas.
 */
export default function Precios() {
  const { admin, allowed } = useAdmin();
  const canEdit = allowed('editSettings');
  const { data, error: loadError, refresh } = useLive(useCallback(() => admin.getSettings(), [admin]));
  const [form, setForm] = useState<Form>();
  const [errors, setErrors] = useState<Partial<Record<FixedSizeBand, string>>>({});
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [toast, setToast] = useState<string>();

  const run = async (key: string, action: () => Promise<unknown>, message: string) => {
    setBusy(key);
    setError(undefined);
    try {
      await action();
      refresh();
      setToast(message);
      setTimeout(() => setToast(undefined), 4000);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
      return false;
    } finally {
      setBusy(undefined);
    }
  };

  if (!data) {
    return (
      <Page title="Precios y zonas">
        {loadError ? <EmptyState tone="peligro" icon="alert" title="No pudimos cargar los precios" message="Revisa tu conexión e inténtalo de nuevo." actionLabel="Reintentar" onAction={refresh} /> : <LoadingSkeleton count={2} />}
      </Page>
    );
  }

  const { settings, prices, zones, waitlist } = data;
  const lPrice = prices.find((p) => p.band === 'L')!;
  const cents = form ? (Object.fromEntries(FIXED_SIZE_BANDS.map((b) => [b, toCents(form[b])])) as Record<FixedSizeBand, number>) : undefined;

  const edit = () => {
    setForm(Object.fromEntries(prices.map((p) => [p.band, String(p.providerCents / 100)])) as Form);
    setErrors({});
    setError(undefined);
  };

  const save = async () => {
    if (!cents) return;
    const found = providerTariffErrors(cents);
    setErrors(found);
    if (Object.keys(found).length) return;
    if (await run('prices', () => admin.saveProviderTariffs(cents), 'Precios guardados. Valen para las cotizaciones nuevas.')) setForm(undefined);
  };

  return (
    <Page title="Precios y zonas" subtitle="Lo que recibe el profesional por jardín y dónde trabaja Arku. Los cambios valen para las cotizaciones nuevas.">
      <Card
        title="Precio por jardín"
        action={canEdit && !form ? <SecondaryButton tipo="Texto" label="Cambiar precios" onPress={edit} /> : undefined}
      >
        {form && cents ? (
          <>
            <View style={styles.grid}>
              {FIXED_SIZE_BANDS.map((b) => (
                <View key={b} style={styles.cell}>
                  <TextField
                    label={`Recibe el profesional · ${b} (${SIZE_BAND_LABELS[b].toLowerCase()})`}
                    keyboardType="number-pad"
                    value={form[b]}
                    onChangeText={(v) => (setForm({ ...form, [b]: v.replace(/\D/g, '').slice(0, 3) }), setErrors({ ...errors, [b]: undefined }))}
                    error={errors[b]}
                    helper={Number.isFinite(cents[b]) && cents[b] > 0 ? `El cliente paga ${money(clientPriceFromProvider(cents[b]))}.` : 'En dólares enteros.'}
                  />
                </View>
              ))}
            </View>
            <AppText variant="Caption/12" tone="secondary">
              El cliente paga lo del profesional más el 10 % de Arku, redondeado a un valor terminado en 0 o 5. XL se reserva desde el precio de L.
            </AppText>
            {error ? <StatusBanner tipo="Error" title="No se guardaron los precios" message={error} /> : null}
            <View style={styles.actions}>
              <View style={styles.button}>
                <PrimaryButton label="Guardar precios" loading={busy === 'prices'} disabled={!!busy} onPress={save} />
              </View>
              <SecondaryButton tipo="Texto" label="Cancelar" disabled={!!busy} onPress={() => setForm(undefined)} />
            </View>
          </>
        ) : (
          <>
            {prices.map((p) => (
              <ListRow key={p.band} title={`${p.band} · ${SIZE_BAND_LABELS[p.band]}`} detail={`Recibe el profesional ${money(p.providerCents)}`} right={<AppText variant="Body/16 Strong" tone="primary">{money(p.clientCents)}</AppText>} />
            ))}
            <ListRow last title={`XL · ${SIZE_BAND_LABELS.XL}`} detail="El profesional propone el precio al llegar y el cliente lo acepta." right={<AppText variant="Body/16 Strong" tone="primary">{`Desde ${money(lPrice.clientCents)}`}</AppText>} />
            <AppText variant="Caption/12" tone="secondary">
              A la derecha, lo que paga el cliente.{settings.updatedAt ? ` Último cambio el ${shortDate(settings.updatedAt)} por ${settings.updatedBy?.replace(/\.$/, '') ?? 'el equipo'}.` : ''}
            </AppText>
          </>
        )}
      </Card>

      <Card title="Zonas">
        {zones.map(({ zone, active, providers }, i) => (
          <ListRow
            key={zone.id}
            last={i === zones.length - 1}
            title={zone.name}
            detail={providers === 1 ? '1 profesional activo trabaja aquí' : `${providers} profesionales activos trabajan aquí`}
            right={
              <View style={styles.zoneRight}>
                <View style={styles.chip}>
                  <Chip label={active ? 'Encendida' : 'Apagada'} tone={active ? 'marca' : 'neutro'} />
                </View>
                {canEdit ? (
                  <SecondaryButton
                    tipo="Texto"
                    label={active ? 'Apagar' : 'Encender'}
                    disabled={!!busy}
                    onPress={() => run(zone.id, () => admin.setZoneActive(zone.id, !active), active ? `${zone.name} apagada. No acepta direcciones nuevas.` : `${zone.name} encendida.`)}
                  />
                ) : null}
              </View>
            }
          />
        ))}
        <AppText variant="Caption/12" tone="secondary">
          Una zona apagada no acepta direcciones ni postulaciones nuevas. Los clientes que ya tienen una dirección ahí pueden seguir reservando. Para agregar una zona nueva hace falta dibujar su límite en el mapa.
        </AppText>
        {error && !form ? <StatusBanner tipo="Error" title="No se pudo guardar" message={error} /> : null}
      </Card>

      <Card title="Piden Arku fuera de cobertura">
        {waitlist.requests === 0 ? (
          <AppText variant="Body/14" tone="secondary">
            Aún nadie pidió el aviso. Cuando un cliente escribe una dirección fuera de las zonas, puede tocar «Avísame cuando lleguen» y aparece aquí.
          </AppText>
        ) : (
          <>
            <AppText variant="Body/14" tone="secondary">
              {waitlist.requests === 1 ? '1 pedido' : `${waitlist.requests} pedidos`} de {waitlist.customers === 1 ? '1 cliente' : `${waitlist.customers} clientes`}. Sirve para decidir la próxima zona.
            </AppText>
            {waitlist.recent.map((e, i) => (
              <ListRow key={e.id} last={i === waitlist.recent.length - 1} title={e.line} detail={`Pedido el ${shortDate(e.createdAt)}`} />
            ))}
          </>
        )}
      </Card>

      {toast ? <Toast icon="check" message={toast} bottom={32} /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  cell: { flexBasis: 240, flexGrow: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, alignItems: 'center' },
  button: { minWidth: 220, alignSelf: 'flex-start' },
  zoneRight: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  chip: { justifyContent: 'center' },
});
