import { CARD_BRAND_NAMES, isCardExpired, type PaymentCard } from '@arku/domain';
import { color, radius, space, touchMin } from '@arku/ui';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Chip } from './Chip';
import { Icon } from './Icon';
import { RadioMark } from './RadioMark';

interface Props {
  card: Pick<PaymentCard, 'brand' | 'funding' | 'last4' | 'expMonth' | 'expYear' | 'isDefault'>;
  /** Con selección: muestra un radio y la tarjeta se puede elegir. */
  selected?: boolean;
  onPress?: () => void;
  /** Acción a la derecha, p. ej. «Cambiar». */
  action?: ReactNode;
  /** Quitar la tarjeta: muestra un ícono de basurero a la derecha. La pantalla pide confirmación. */
  onRemove?: () => void;
  /** Acciones secundarias debajo de los datos, p. ej. «Usar como principal». */
  footer?: ReactNode;
  now?: Date;
}

/** Ícono genérico de tarjeta: sin logotipos de las marcas. */
function BrandMark({ top }: { top?: boolean }) {
  return (
    <View style={[styles.mark, top && styles.top]}>
      <Icon name="card" size={20} color={color['text/brand']} />
    </View>
  );
}

/** Componente PaymentMethodCard: tarjeta guardada con marca, tipo, últimos 4 dígitos y vencimiento. */
export function PaymentMethodCard({ card, selected, onPress, action, onRemove, footer, now = new Date() }: Props) {
  const expired = isCardExpired(card, now);
  const funding = card.funding === 'credito' ? 'Crédito' : 'Débito';
  const exp = `${String(card.expMonth).padStart(2, '0')}/${String(card.expYear).slice(-2)}`;
  const label = `${CARD_BRAND_NAMES[card.brand]} ${funding.toLowerCase()} terminada en ${card.last4}, vence ${exp}${card.isDefault ? ', principal' : ''}${expired ? ', vencida' : ''}`;
  const body = (
    <>
      {selected !== undefined ? <RadioMark selected={selected} /> : null}
      <BrandMark top={!!(onRemove || footer)} />
      <View style={styles.texts}>
        <AppText variant="Body/16 Strong" tone="primary">
          {CARD_BRAND_NAMES[card.brand]} •••• {card.last4}
        </AppText>
        <AppText variant="Caption/12" tone={expired ? 'danger' : 'secondary'}>
          {funding} · {expired ? `Venció ${exp}` : `Vence ${exp}`}
        </AppText>
        {card.isDefault || expired ? (
          <View style={styles.chips}>
            {card.isDefault ? <Chip label="Principal" tone="marca" /> : null}
            {expired ? <Chip label="Vencida" tone="peligro" /> : null}
          </View>
        ) : null}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </View>
      {action}
      {onRemove ? (
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={`Quitar ${CARD_BRAND_NAMES[card.brand]} terminada en ${card.last4}`}
          hitSlop={4}
          style={({ pressed }) => [styles.remove, pressed && { backgroundColor: color['bg/danger-soft'] }]}
        >
          <Icon name="trash" size={20} color={color['text/danger']} />
        </Pressable>
      ) : null}
    </>
  );
  if (!onPress) {
    return (
      // Con botones adentro no se agrupa: el lector de pantalla debe poder llegar a «Quitar» y «Usar como principal».
      <View style={[styles.card, selected && styles.selected]} accessible={!onRemove && !footer} accessibilityLabel={onRemove || footer ? undefined : label}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={selected !== undefined ? 'radio' : 'button'}
      accessibilityState={selected !== undefined ? { checked: selected, disabled: expired } : undefined}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.card, selected && styles.selected, pressed && { backgroundColor: color['bg/subtle'] }]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touchMin, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'] },
  selected: { borderColor: color['action/primary'], borderWidth: 2 },
  mark: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: color['bg/brand-soft'] },
  texts: { flex: 1, gap: space.xs },
  chips: { flexDirection: 'row', gap: space.xs },
  top: { alignSelf: 'flex-start' },
  footer: { flexDirection: 'row' },
  remove: { width: touchMin, height: touchMin, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start', marginTop: -space.sm, marginRight: -space.sm },
});
