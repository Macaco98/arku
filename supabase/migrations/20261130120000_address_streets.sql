-- Dirección con calle principal y secundaria, y etiquetas nuevas (Bernardo, 2026-11-30).
-- Casa, Apartamento, Oficina, Finca u Otro (con etiqueta propia). Las etiquetas anteriores siguen válidas.
alter table public.addresses
  add column custom_label text check (char_length(custom_label) <= 30),
  add column main_street text check (char_length(main_street) between 3 and 80),
  add column cross_street text check (char_length(cross_street) between 3 and 80);

alter table public.addresses drop constraint if exists addresses_label_check;
alter table public.addresses
  add constraint addresses_label_check
  check (label in ('Casa', 'Apartamento', 'Oficina', 'Finca', 'Otro', 'Trabajo', 'Familia', 'Otra'));

alter table public.addresses
  add constraint addresses_streets_together check ((main_street is null) = (cross_street is null)),
  add constraint addresses_custom_label_for_otro check (label = 'Otro' or custom_label is null);
