import { color, radius, space, touchMin } from '@arku/ui';
import { Redirect, Slot, usePathname, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { TEAM_ROLES } from '@arku/domain';
import { AppText, ConfirmDialog, Icon, Logo } from '@arku/app-ui';
import { NAV, sectionCount, sectionOf } from '../../components/nav';
import { QuickSearch } from '../../components/QuickSearch';
import { useAdmin, useLive } from '../../services';

/** Marco del panel: menú a la izquierda en computadora, arriba en pantallas angostas. */
export default function PanelLayout() {
  const { sessionStatus, signedIn, signOut, admin, member, mustChangePassword } = useAdmin();
  const router = useRouter();
  const path = usePathname();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [leaving, setLeaving] = useState(false);
  const { data: o } = useLive(useCallback(() => admin.overview(), [admin]));

  if (sessionStatus === 'loading') return null;
  if (!signedIn) return <Redirect href="/ingresar" />;
  if (mustChangePassword) return <Redirect href="/cambiar-contrasena" />;

  const current = sectionOf(path);
  const items = NAV.map((n) => {
    const on = n === current;
    const count = sectionCount(n, o);
    return (
      <Pressable
        key={n.label}
        onPress={() => router.navigate(n.tabs[0].href)}
        accessibilityRole="link"
        accessibilityState={{ selected: on }}
        accessibilityLabel={count ? `${n.label}, ${count} por atender` : n.label}
        style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.item, !wide && styles.itemTop, on ? styles.itemOn : hovered ? styles.itemHover : null]}
      >
        <Icon name={n.icon} size={20} color={on ? color['text/on-brand'] : color['text/body']} />
        <AppText variant="Label/14" style={[styles.itemLabel, { color: on ? color['text/on-brand'] : color['text/body'] }]}>
          {n.label}
        </AppText>
        {count ? <Badge count={count} /> : null}
      </Pressable>
    );
  });
  // Pestañas de la sección: solo en sus pantallas principales, no en las fichas (/reservas/123).
  const tabs = current && current.tabs.length > 1 && current.tabs.some((t) => t.href === path) ? current.tabs : null;

  return (
    <View style={[styles.shell, !wide && styles.shellTop]}>
      {wide ? (
        <View style={styles.side}>
          <View style={styles.brand}>
            <Logo height={28} />
            <AppText variant="Caption/12" tone="secondary">
              Panel del equipo
            </AppText>
          </View>
          <QuickSearch wide />
          <View style={styles.nav}>{items}</View>
          {member ? (
            <View style={styles.me}>
              <AppText variant="Label/14" tone="primary">
                {member.firstName} {member.lastName}
              </AppText>
              <AppText variant="Caption/12" tone="secondary">
                {TEAM_ROLES[member.role].label}
              </AppText>
              <AppText variant="Caption/12" tone="secondary" numberOfLines={1}>
                {member.email}
              </AppText>
              <Pressable onPress={() => router.push('/cambiar-contrasena')} accessibilityRole="link" style={styles.meLink}>
                <AppText variant="Label/14" tone="brand">
                  Cambiar contraseña
                </AppText>
              </Pressable>
            </View>
          ) : null}
          <Pressable onPress={() => setLeaving(true)} accessibilityRole="button" style={styles.item}>
            <Icon name="close" size={20} color={color['text/danger']} />
            <AppText variant="Label/14" tone="danger">
              Cerrar sesión
            </AppText>
          </Pressable>
        </View>
      ) : (
        <View style={styles.top}>
          <View style={styles.topBar}>
            <Logo height={24} />
            {member ? (
              <AppText variant="Caption/12" tone="secondary" style={styles.topMe} numberOfLines={1}>
                {member.firstName} · {TEAM_ROLES[member.role].label}
              </AppText>
            ) : null}
            <Pressable onPress={() => setLeaving(true)} accessibilityRole="button" accessibilityLabel="Cerrar sesión" style={styles.topExit}>
              <AppText variant="Label/14" tone="danger">
                Salir
              </AppText>
            </Pressable>
          </View>
          <View style={styles.topSearch}>
            <QuickSearch wide={false} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topNav}>
            {items}
          </ScrollView>
        </View>
      )}
      <View style={styles.main}>
        {tabs ? (
          <View style={styles.tabsWrap}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} accessibilityRole="tablist">
              {tabs.map((t) => {
                const on = t.href === path;
                const count = o && t.count ? t.count(o) : 0;
                return (
                  <Pressable
                    key={t.href}
                    onPress={() => router.navigate(t.href)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={count ? `${t.label}, ${count} por atender` : t.label}
                    style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.tab, on ? styles.tabOn : hovered ? styles.tabHover : null]}
                  >
                    <AppText variant="Label/14" tone={on ? 'brand' : 'secondary'}>
                      {t.label}
                    </AppText>
                    {count ? <Badge count={count} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
        <Slot />
      </View>
      <ConfirmDialog
        visible={leaving}
        title="¿Cerrar sesión?"
        message="Para volver a entrar necesitarás tu correo y tu contraseña."
        confirmLabel="Seguir en el panel"
        onConfirm={() => setLeaving(false)}
        destructiveLabel="Cerrar sesión"
        onDestructive={async () => {
          setLeaving(false);
          await signOut();
          router.replace('/ingresar');
        }}
      />
    </View>
  );
}

function Badge({ count }: { count: number }) {
  return (
    <View style={styles.badge}>
      <AppText variant="Caption/12" style={{ color: color['text/on-brand'] }}>
        {count}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, flexDirection: 'row', backgroundColor: color['bg/canvas'] },
  shellTop: { flexDirection: 'column' },
  side: { zIndex: 10, width: 240, padding: space.lg, gap: space.xl, borderRightWidth: 1, borderRightColor: color['border/default'], backgroundColor: color['bg/surface'] },
  brand: { gap: space.xs },
  me: { gap: 2, paddingHorizontal: space.md, paddingTop: space.md, borderTopWidth: 1, borderTopColor: color['border/default'] },
  meLink: { minHeight: touchMin, justifyContent: 'center' },
  topMe: { flex: 1, textAlign: 'right' },
  nav: { flex: 1, gap: space.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touchMin, paddingHorizontal: space.md, borderRadius: radius.md },
  itemTop: { paddingHorizontal: space.md },
  itemOn: { backgroundColor: color['action/primary'] },
  itemHover: { backgroundColor: color['bg/subtle'] },
  itemLabel: { flex: 1 },
  badge: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: color['text/danger'] },
  topSearch: { paddingHorizontal: space.lg, paddingTop: space.sm },
  top: { zIndex: 10, backgroundColor: color['bg/surface'], borderBottomWidth: 1, borderBottomColor: color['border/default'] },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, paddingHorizontal: space.lg, paddingTop: space.md },
  topExit: { minHeight: touchMin, justifyContent: 'center', paddingHorizontal: space.sm },
  topNav: { gap: space.xs, padding: space.sm, paddingHorizontal: space.lg },
  main: { flex: 1 },
  tabsWrap: { width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: space.xl, paddingTop: space.lg },
  tabs: { gap: space.lg, borderBottomWidth: 1, borderBottomColor: color['border/default'], flexGrow: 1 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touchMin, paddingHorizontal: space.xs, borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  tabOn: { borderBottomColor: color['action/primary'] },
  tabHover: { borderBottomColor: color['border/strong'] },
});
