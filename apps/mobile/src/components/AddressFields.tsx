import { ADDRESS_LABELS, addressFieldErrors, FIXTURE_COVERAGE_ZONES, MAX_ARRIVAL_INSTRUCTIONS, MAX_CUSTOM_LABEL, type Coordinates } from '@arku/domain';
import { color, radius, space, touchMin } from '@arku/ui';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useServices } from '../services';
import { canGeocode, DEV_SAMPLE_LOCATION, geocodeLine, locateMe } from '../services/location';
import { draftLine, type NewAddressDraft } from '../services/registro';
import { AppText, Chip, ChoiceChip, Icon, SecondaryButton, StatusBanner, TextField } from '@arku/app-ui';

type Coverage =
  | { state: 'idle' }
  | { state: 'locating' }
  | { state: 'checking' }
  | { state: 'covered'; zone: string; sample?: boolean }
  | { state: 'outside'; coordinates: Coordinates }
  | { state: 'not-found' }
  | { state: 'denied' }
  | { state: 'error'; retry: () => void }
  | { state: 'web-no-geocode' };

interface Props {
  address: NewAddressDraft;
  onChange: (changes: Partial<NewAddressDraft>) => void;
  /** Muestra el error de la dirección aunque el campo no se haya tocado (al intentar continuar). */
  showErrors?: boolean;
  /** Avisa mientras se busca la ubicación o se verifica la cobertura. */
  onBusyChange?: (busy: boolean) => void;
}

/**
 * Campos de dirección de S03: "Usar mi ubicación", dirección escrita con cobertura en vivo,
 * etiqueta, referencia e indicaciones al llegar. Se usa en el registro y en Perfil › Mis direcciones.
 * La dirección está lista cuando tiene coordenadas y zona (dentro de cobertura).
 */
export function AddressFields({ address, onChange, showErrors = false, onBusyChange }: Props) {
  const { gardens: service } = useServices();
  const [coverage, setCoverage] = useState<Coverage>(
    address.coordinates && address.zoneName ? { state: 'covered', zone: address.zoneName } : { state: 'idle' },
  );
  /** De dónde salió el punto: el GPS es más preciso, así que editar el texto no lo borra. */
  const source = useRef<'gps' | 'typed' | undefined>(address.coordinates ? 'typed' : undefined);
  const geocodedLine = useRef(address.coordinates ? draftLine(address) : '');
  const [touched, setTouched] = useState<{ main?: boolean; cross?: boolean; custom?: boolean }>({});
  const errors = addressFieldErrors(address);
  const streetsOk = !errors.mainStreet && !errors.crossStreet;
  const typedLine = draftLine(address);
  const busy = coverage.state === 'locating' || coverage.state === 'checking';

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  const check = async (coordinates: Coordinates, sample = false) => {
    setCoverage({ state: 'checking' });
    try {
      const result = await service.checkCoverage(coordinates);
      if (result.covered) {
        onChange({ coordinates, zoneName: result.zone.name });
        setCoverage({ state: 'covered', zone: result.zone.name, sample });
      } else {
        onChange({ coordinates, zoneName: undefined });
        setCoverage({ state: 'outside', coordinates });
      }
    } catch {
      setCoverage({ state: 'error', retry: () => check(coordinates) });
    }
  };

  const locateWithGps = async () => {
    setCoverage({ state: 'locating' });
    const result = await locateMe();
    if (result.status === 'denied') return setCoverage({ state: 'denied' });
    if (result.status === 'error') return setCoverage({ state: 'error', retry: locateWithGps });
    source.current = 'gps';
    if (!address.mainStreet.trim() && result.line) {
      onChange({ mainStreet: result.line, line: result.line });
      geocodedLine.current = result.line;
    }
    await check(result.coordinates);
  };

  const locateTyped = async () => {
    if (source.current === 'gps' || !streetsOk || typedLine === geocodedLine.current) return;
    if (!canGeocode) {
      // Vista previa web: el navegador no ubica direcciones escritas. Se usa un punto de ejemplo para no bloquear.
      setCoverage({ state: 'web-no-geocode' });
      geocodedLine.current = typedLine;
      source.current = 'typed';
      return check(DEV_SAMPLE_LOCATION.coordinates, true);
    }
    setCoverage({ state: 'checking' });
    try {
      const point = await geocodeLine(`${typedLine}, Ecuador`);
      geocodedLine.current = typedLine;
      if (!point) return setCoverage({ state: 'not-found' });
      source.current = 'typed';
      await check(point);
    } catch {
      setCoverage({ state: 'error', retry: locateTyped });
    }
  };

  // Vista previa web: sin geocodificación, se ubica sola (punto de ejemplo) apenas las dos calles están escritas.
  useEffect(() => {
    if (canGeocode || !streetsOk || address.coordinates || source.current === 'gps') return;
    const t = setTimeout(() => locateTyped(), 500);
    return () => clearTimeout(t);
  }, [streetsOk, typedLine, address.coordinates]);

  const onStreetChange = (changes: Partial<Pick<NewAddressDraft, 'mainStreet' | 'crossStreet'>>) => {
    const next = { ...address, ...changes };
    const line = draftLine(next);
    if (source.current !== 'gps' && address.coordinates) {
      // El punto venía del texto anterior: hay que volver a ubicarlo.
      onChange({ ...changes, line, coordinates: undefined, zoneName: undefined });
      source.current = undefined;
      setCoverage({ state: 'idle' });
    } else {
      onChange({ ...changes, line });
    }
  };

  return (
    <>
      <View style={styles.group}>
        <Pressable
          onPress={locateWithGps}
          disabled={busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy, busy: coverage.state === 'locating' }}
          style={({ pressed }) => [styles.locate, pressed && { backgroundColor: color['bg/brand-soft'] }]}
        >
          {coverage.state === 'locating' ? (
            <ActivityIndicator color={color['action/primary']} />
          ) : (
            <Icon name="pin" size={20} color={color['text/brand']} />
          )}
          <AppText variant="Label/14" tone="brand">
            {coverage.state === 'locating' ? 'Buscando tu ubicación…' : 'Usar mi ubicación'}
          </AppText>
        </Pressable>

        <TextField
          label="Calle principal"
          placeholder="Av. Interoceánica"
          autoComplete="street-address"
          value={address.mainStreet}
          onChangeText={(v) => onStreetChange({ mainStreet: v })}
          onBlur={() => {
            setTouched((t) => ({ ...t, main: true }));
            locateTyped();
          }}
          maxLength={80}
          error={(touched.main || showErrors) && errors.mainStreet ? errors.mainStreet : undefined}
          helper={source.current === 'gps' && address.coordinates ? 'Ubicación tomada de tu GPS. Revisa que las calles sean correctas.' : undefined}
        />
        <TextField
          label="Calle secundaria"
          placeholder="Pampite"
          value={address.crossStreet}
          onChangeText={(v) => onStreetChange({ crossStreet: v })}
          onBlur={() => {
            setTouched((t) => ({ ...t, cross: true }));
            locateTyped();
          }}
          onSubmitEditing={locateTyped}
          returnKeyType="search"
          maxLength={80}
          error={(touched.cross || showErrors) && errors.crossStreet ? errors.crossStreet : undefined}
          helper="La calle que cruza más cerca de tu casa."
        />
        <CoverageLine coverage={coverage} line={address.line} />
        {showErrors && streetsOk && !address.coordinates && coverage.state === 'idle' ? (
          <StatusBanner tipo="Advertencia" title="Falta ubicar la dirección" message="Toca «Usar mi ubicación» o revisa las calles para verificar que estemos en tu zona." actionLabel="Verificar ahora" onAction={locateTyped} />
        ) : null}
      </View>

      <View style={styles.group}>
        <AppText variant="Label/14" tone="primary">
          Etiqueta de la dirección
        </AppText>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {ADDRESS_LABELS.map((l) => (
            <ChoiceChip key={l} label={l} selected={address.label === l} onPress={() => onChange({ label: l })} />
          ))}
        </View>
        {address.label === 'Otro' ? (
          <TextField
            label="¿Cómo quieres llamarla?"
            placeholder="Casa de mis papás"
            value={address.customLabel}
            onChangeText={(v) => onChange({ customLabel: v })}
            onBlur={() => setTouched((t) => ({ ...t, custom: true }))}
            maxLength={MAX_CUSTOM_LABEL}
            error={(touched.custom || showErrors) && errors.customLabel ? errors.customLabel : undefined}
          />
        ) : null}
      </View>

      <TextField
        label="Referencia (opcional)"
        placeholder="Portón negro, junto a la tienda"
        value={address.reference}
        onChangeText={(v) => onChange({ reference: v })}
        maxLength={200}
      />
      <TextField
        label="Indicaciones al llegar (opcional)"
        placeholder="Ej.: avisar al guardia y tocar el timbre de la casa 12"
        value={address.arrivalInstructions}
        onChangeText={(v) => onChange({ arrivalInstructions: v })}
        multiline
        maxLength={MAX_ARRIVAL_INSTRUCTIONS}
        helper="Las verá el profesional al llegar. Sirven para todos los jardines de esta dirección."
      />
    </>
  );
}

function CoverageLine({ coverage, line }: { coverage: Coverage; line: string }) {
  switch (coverage.state) {
    case 'checking':
      return (
        <View style={styles.inline} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={color['text/secondary']} />
          <AppText variant="Caption/12" tone="secondary">
            Verificando cobertura…
          </AppText>
        </View>
      );
    case 'covered':
      return (
        <View style={styles.covered} accessibilityLiveRegion="polite">
          <Icon name="check" size={14} color={color['text/brand']} />
          <AppText variant="Caption/12" tone="brand" style={styles.flex}>
            Dentro de cobertura · {coverage.zone}
            {coverage.sample ? ' · Vista previa: usamos un punto de ejemplo; en el teléfono se ubica tu dirección real.' : ''}
          </AppText>
        </View>
      );
    case 'outside':
      return (
        <View style={styles.group}>
          <StatusBanner tipo="Error" title="Aún no llegamos a esta dirección" message="Por ahora atendemos solo en estas zonas. Prueba con otra dirección o pide que te avisemos." />
          <View style={styles.chipsSmall}>
            {FIXTURE_COVERAGE_ZONES.map((z) => (
              <Chip key={z.id} label={z.name} tone="marca" />
            ))}
          </View>
          <WaitlistPrompt line={line} coordinates={coverage.coordinates} />
        </View>
      );
    case 'not-found':
      return (
        <StatusBanner
          tipo="Advertencia"
          title="No encontramos esa dirección"
          message="Agrega el sector (por ejemplo, Cumbayá) o toca «Usar mi ubicación» si estás en el jardín."
        />
      );
    case 'denied':
      return (
        <StatusBanner
          tipo="Info"
          title="No tenemos permiso de ubicación"
          message="Escribe la dirección o activa el permiso de ubicación en los ajustes del teléfono."
        />
      );
    case 'error':
      return (
        <StatusBanner
          tipo="Error"
          title="No pudimos verificar la dirección"
          message="Revisa tu conexión e inténtalo de nuevo."
          actionLabel="Reintentar"
          onAction={coverage.retry}
        />
      );
    case 'web-no-geocode':
      return null;
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  locate: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    minHeight: touchMin + 4,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color['action/primary'],
    backgroundColor: color['bg/surface'],
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  covered: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    alignSelf: 'flex-start',
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: color['bg/success-soft'],
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chipsSmall: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  sample: { minHeight: touchMin, justifyContent: 'center', alignSelf: 'flex-start' },
});

/** «Avísame cuando lleguen»: guarda la dirección para que Arku vea dónde hay demanda. */
function WaitlistPrompt({ line, coordinates }: { line: string; coordinates: Coordinates }) {
  const { bookings, customer } = useServices();
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  if (!customer) return null;
  if (state === 'saved') {
    return <StatusBanner tipo="Éxito" title="Listo, te avisaremos" message="Guardamos esta dirección. Cuando lleguemos a tu zona te lo contamos en Arku." />;
  }
  const join = async () => {
    setState('saving');
    try {
      await bookings.joinWaitlist(customer.id, line, coordinates);
      setState('saved');
    } catch {
      setState('error');
    }
  };
  return (
    <View style={styles.group}>
      {state === 'error' ? <StatusBanner tipo="Error" title="No se pudo guardar" message="Inténtalo de nuevo en un momento." /> : null}
      <SecondaryButton label={state === 'saving' ? 'Guardando…' : 'Avísame cuando lleguen'} disabled={state === 'saving' || !line.trim()} onPress={join} />
    </View>
  );
}
