import { z } from 'zod';
import { validateCedula } from './cedula';
import { ADDRESS_LABELS, LEGACY_ADDRESS_LABELS, MAX_CUSTOM_LABEL, SIZE_BANDS } from './types';

export const MAX_PHOTOS_PER_GARDEN = 6;
export const MAX_ACCESS_NOTES = 300;
export const MAX_ARRIVAL_INSTRUCTIONS = 300;

const name = (field: string) =>
  z
    .string()
    .trim()
    .min(2, `Escribe tu ${field}.`)
    .max(60, `El ${field} es demasiado largo.`);

/** A01/A02: celular ecuatoriano verificado por SMS. */
export const phoneSchema = z
  .string()
  .transform((v) => v.replace(/\D/g, ''))
  .refine((v) => /^09\d{8}$/.test(v), 'Ingresa un celular de 10 dígitos que empiece con 09.');

/** A03 · Tus datos. */
export const customerProfileSchema = z.object({
  firstName: name('nombre'),
  lastName: name('apellido'),
  idNumber: z
    .string()
    .superRefine((value, ctx) => {
      const result = validateCedula(value);
      if (result.status !== 'valid') {
        ctx.addIssue({ code: 'custom', message: result.message || 'Ingresa tu número de cédula.' });
      }
    })
    .transform((v) => v.replace(/\D/g, '')),
});
export type CustomerProfileInput = z.input<typeof customerProfileSchema>;

export const coordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

/** S03 · Dirección. */
/** Calle principal y secundaria: obligatorias al escribir una dirección nueva o editarla. */
export const streetsSchema = z.object({
  mainStreet: z.string().trim().min(3, 'Escribe la calle principal.').max(80),
  crossStreet: z.string().trim().min(3, 'Escribe la calle secundaria.').max(80),
});

/** Etiqueta propia cuando el cliente elige «Otro». */
export const customLabelSchema = z.string().trim().min(2, 'Escribe cómo quieres llamar a esta dirección.').max(MAX_CUSTOM_LABEL, `Máximo ${MAX_CUSTOM_LABEL} caracteres.`);

const addressBaseSchema = z.object({
  label: z.enum([...ADDRESS_LABELS, ...LEGACY_ADDRESS_LABELS] as [string, ...string[]]),
  customLabel: z.string().trim().max(MAX_CUSTOM_LABEL).optional(),
  mainStreet: streetsSchema.shape.mainStreet.optional(),
  crossStreet: streetsSchema.shape.crossStreet.optional(),
  /** Solo para direcciones sin calles (anteriores al 2026-11-30); con calles se arma sola. */
  line: z.string().trim().default(''),
  reference: z.string().trim().max(200).optional(),
  arrivalInstructions: z.string().trim().max(MAX_ARRIVAL_INSTRUCTIONS).optional(),
  coordinates: coordinatesSchema,
});

export const addressInputSchema = addressBaseSchema.superRefine((a, ctx) => {
  if (a.label === 'Otro' && !customLabelSchema.safeParse(a.customLabel ?? '').success) {
    ctx.addIssue({ code: 'custom', path: ['customLabel'], message: 'Escribe cómo quieres llamar a esta dirección.' });
  }
  if (!a.mainStreet && !a.crossStreet && a.line.length < 5) {
    ctx.addIssue({ code: 'custom', path: ['mainStreet'], message: 'Escribe la calle principal.' });
  }
  if (!!a.mainStreet !== !!a.crossStreet) {
    ctx.addIssue({ code: 'custom', path: [a.mainStreet ? 'crossStreet' : 'mainStreet'], message: 'Escribe la calle principal y la secundaria.' });
  }
});
/** Para validar campos sueltos en los formularios. */
export const addressFieldsSchema = addressBaseSchema;
export type AddressInput = z.input<typeof addressInputSchema>;

/** S03–S05 · Datos del jardín. Las fotos son opcionales para guardar. */
export const gardenInputSchema = z.object({
  name: z.string().trim().min(2, 'Ponle un nombre a tu jardín.').max(40),
  addressId: z.string().min(1),
  sizeBand: z.enum(SIZE_BANDS as [string, ...string[]]),
  accessNotes: z.string().trim().max(MAX_ACCESS_NOTES, `Máximo ${MAX_ACCESS_NOTES} caracteres.`).default(''),
});
export type GardenInput = z.input<typeof gardenInputSchema>;

export const gardenUpdateSchema = gardenInputSchema.partial();
export type GardenUpdate = z.input<typeof gardenUpdateSchema>;

/** Errores por campo del formulario de dirección (calles y etiqueta «Otro»), para mostrarlos en la app. */
export function addressFieldErrors(d: { label: string; customLabel?: string; mainStreet?: string; crossStreet?: string }): {
  mainStreet?: string;
  crossStreet?: string;
  customLabel?: string;
} {
  const main = streetsSchema.shape.mainStreet.safeParse(d.mainStreet ?? '');
  const cross = streetsSchema.shape.crossStreet.safeParse(d.crossStreet ?? '');
  const custom = d.label === 'Otro' ? customLabelSchema.safeParse(d.customLabel ?? '') : undefined;
  return {
    ...(main.success ? {} : { mainStreet: main.error.issues[0]?.message }),
    ...(cross.success ? {} : { crossStreet: cross.error.issues[0]?.message }),
    ...(custom && !custom.success ? { customLabel: custom.error.issues[0]?.message } : {}),
  };
}
