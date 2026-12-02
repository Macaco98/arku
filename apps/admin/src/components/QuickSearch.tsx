import { SEARCH_MIN_CHARS, type SearchGroup, type SearchResult } from '@arku/domain';
import { color, elevation, radius, space, text, touchMin } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText, Icon } from '@arku/app-ui';
import { useAdmin } from '../services';

const HREF: Record<SearchResult['kind'], string> = { reserva: '/reservas', profesional: '/profesionales', cliente: '/clientes', postulacion: '/postulaciones' };

/** Búsqueda rápida del panel: personas, celulares, jardines y zonas. «/» la abre desde cualquier pantalla. */
export function QuickSearch({ wide }: { wide: boolean }) {
  const router = useRouter();
  const { admin } = useAdmin();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [groups, setGroups] = useState<SearchGroup[]>();
  const [active, setActive] = useState(0);
  const flat = groups?.flatMap((g) => g.results) ?? [];
  const ready = q.trim().length >= SEARCH_MIN_CHARS;

  useEffect(() => {
    if (!ready) return setGroups(undefined);
    let live = true;
    const t = setTimeout(() => admin.search(q).then((g) => live && (setGroups(g), setActive(0)), () => live && setGroups([])), 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [admin, q, ready]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
        e.preventDefault();
        input.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const go = (r: SearchResult) => {
    setQ('');
    setOpen(false);
    input.current?.blur();
    router.push(`${HREF[r.kind]}/${r.id}` as never);
  };

  const onKey = (key: string) => {
    if (key === 'Escape') {
      setQ('');
      input.current?.blur();
    } else if (key === 'ArrowDown') setActive((i) => Math.min(i + 1, flat.length - 1));
    else if (key === 'ArrowUp') setActive((i) => Math.max(i - 1, 0));
    else if (key === 'Enter' && flat[active]) go(flat[active]!);
  };

  let index = -1;
  return (
    <View style={styles.wrap}>
      <View style={styles.field}>
        <Icon name="search" size={18} color={color['text/secondary']} />
        <TextInput
          ref={input}
          value={q}
          onChangeText={setQ}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyPress={(e) => onKey(e.nativeEvent.key)}
          placeholder={wide ? 'Buscar  ( / )' : 'Buscar persona, celular o jardín'}
          placeholderTextColor={color['text/muted']}
          accessibilityLabel="Buscar reservas, profesionales, clientes y postulaciones"
          autoCorrect={false}
          style={styles.input}
        />
        {q ? (
          <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Borrar búsqueda" style={styles.clear}>
            <Icon name="close" size={16} color={color['text/secondary']} />
          </Pressable>
        ) : null}
      </View>
      {open && ready ? (
        <View style={[styles.panel, wide ? styles.panelWide : styles.panelTop]} accessibilityLiveRegion="polite">
          {!groups ? (
            <AppText variant="Body/14" tone="secondary" style={styles.note}>
              Buscando…
            </AppText>
          ) : !groups.length ? (
            <AppText variant="Body/14" tone="secondary" style={styles.note}>
              Nada coincide con «{q.trim()}». Prueba con el nombre, el apellido, el celular o el nombre del jardín.
            </AppText>
          ) : (
            groups.map((g) => (
              <View key={g.kind} style={styles.group}>
                <AppText variant="Caption/12" tone="secondary" style={styles.groupHead}>
                  {g.label}
                  {g.total > g.results.length ? ` · ${g.results.length} de ${g.total}` : ''}
                </AppText>
                {g.results.map((r) => {
                  index++;
                  const on = index === active;
                  return (
                    <Pressable
                      key={r.id}
                      onPress={() => go(r)}
                      accessibilityRole="link"
                      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.result, (on || hovered) && styles.resultOn]}
                    >
                      <AppText variant="Label/14" tone="primary" numberOfLines={1}>
                        {r.title}
                      </AppText>
                      <AppText variant="Caption/12" tone="secondary" numberOfLines={1}>
                        {r.detail}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            ))
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative', zIndex: 20 },
  field: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touchMin, paddingLeft: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/canvas'] },
  input: { flex: 1, minWidth: 0, minHeight: touchMin, ...text['Body/14'], color: color['text/primary'], outlineStyle: 'none' } as object,
  clear: { width: touchMin, height: touchMin, alignItems: 'center', justifyContent: 'center' },
  panel: { position: 'absolute', top: touchMin + space.xs, gap: space.sm, padding: space.sm, borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'], boxShadow: elevation[3] },
  panelWide: { left: 0, width: 440 },
  panelTop: { left: 0, right: 0 },
  note: { padding: space.sm },
  group: { gap: 2 },
  groupHead: { paddingHorizontal: space.sm, paddingTop: space.xs },
  result: { minHeight: touchMin, justifyContent: 'center', paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.sm },
  resultOn: { backgroundColor: color['bg/subtle'] },
});
