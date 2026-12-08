# Decisiones de producto y diseño

Registro de decisiones tomadas por Bernardo. Complementa al documento maestro; si algo choca, gana la decisión más reciente.

## 2026-11-09

| # | Tema | Decisión |
|---|------|----------|
| 1 | Tipografía | Plus Jakarta Sans, final. Se maneja como token (`font/family`). |
| 2 | Paleta | Paleta con identidad propia: marfil 60 %, bosque 25 %, salvia 10 %, naranja 5 %. Rampas tonales; `forest/950` = `#0F2D28`. |
| 3 | Logo | Marcador de texto "arku" hasta tener el logo final (se trabaja en paralelo). |
| 4 | Precios | Reemplazado el 2026-11-30: S $40, M $60, L $80 (mínimo $40). Antes, demostración S $25, M $35, L $50. |
| 5 | Residuos | El jardinero se lleva los residuos vegetales (incluido siempre). |
| 6 | Texto S08 | "La verás en Mis jardines cuando esté lista." |
| 7 | Registro | Además del celular con SMS: nombre, apellido y cédula ecuatoriana validada (10 dígitos, provincia, tercer dígito y verificador módulo 10). |
| 8 | Código | Proyecto nuevo desde cero: monorepo con Expo. |

## Reglas que el código ya aplica (`packages/domain`)

- Ruta de cotización: S/M automáticas; L automática solo con ≥1 foto; XL siempre revisión manual.
- `precio base = máx(tarifa del profesional, mínimo de Arku)`, en centavos enteros. Nunca por m².
- Guardar un jardín nunca exige fotos.
- La cotización guarda una copia congelada del jardín; editar el jardín no cambia cotizaciones existentes.
- La revisión manual termina con un precio que el cliente debe aceptar; las cotizaciones vencen (72 h provisional).
- La cobertura se valida por zonas (polígonos), no por texto.

## Registro de jardín (Bernardo, 2026-11-10)

- S03 no usa mapa: botón "Usar mi ubicación" (GPS) más dirección escrita, referencia e indicaciones al llegar.
- La dirección escrita se ubica con la geocodificación gratuita del teléfono (iOS/Android). En la vista previa web hay un botón de ubicación de ejemplo, solo para desarrollo.
- Las indicaciones al llegar viven en la dirección y las comparten sus jardines. Las notas del jardín (`accessNotes`) quedan para lo propio de cada jardín.
- Un PR por bloque de pantallas.

## Backend (Bernardo, 2026-11-17)

- Backend: **Supabase** (Postgres, Auth por SMS y Storage). SMS: **Twilio**, configurado dentro de Supabase.
- La app no escribe directo en las tablas: todo pasa por la función `arku`, que corre las mismas reglas de `packages/domain` en el servidor (cobertura, cédula, cotización y precios). Cada cliente solo puede leer sus filas (RLS).
- Fotos en el bucket privado `jardines`, en la carpeta del cliente (`<uid>/archivo.jpg`). Se guarda solo la clave.
- Sin `.env`, la app sigue en modo demostración (código SMS fijo `123456`), que es lo que usa la vista previa web.
- "Crear cuenta" e "Ya tengo cuenta" llevan al mismo paso: el código por SMS decide si la cuenta ya existe.

## Profesionales, reservas y seguimiento (Bernardo, 2026-11-30)

- **Modelo de negocio:** Arku contrata a los profesionales por servicio prestado y les paga cada mes según los jardines que hicieron. No hay comisiones dentro de la app, ni al cliente ni al profesional. Arku cobra al cliente un precio que cubre lo del profesional, la operación, la ganancia y los costos del procesador de pagos (ejemplo: el profesional recibe $40, el cliente paga $50).
- **Precio estándar:** el precio de la cotización es el mismo con cualquier profesional. Elegir profesional no cambia el precio.
- El cliente elige profesional o deja que **Arku elija por él**. Arku prioriza a quien ya vino a esa casa, luego la calificación.
- **Reseñas:** 5 estrellas más comentario. Se muestra «María G.». Las estrellas aparecen desde 3 reseñas; antes, «Nuevo en Arku». Solo califica quien recibió el servicio.
- **Volver a pedir** a un profesional que ya vino.
- **Propina:** sí, opcional, 100 % para el profesional.
- **Cancelación:** gratis en el prototipo y en el MVP. Más adelante se analiza cobrar.
- **Contacto:** chat y llamada solo dentro de Arku. Nadie ve el número del otro.
- Una reserva solo se confirma cuando un profesional la acepta.
- **Fin del servicio:** lo marca el profesional. El cliente no confirma nada: se le pide calificar al profesional o reportar un problema.
- La cotización muestra solo el precio garantizado, sin desglose de tarifa del profesional y mínimo de Arku.
- **Mapa en vivo:** se muestra en el prototipo. Para el piloto real se empieza con estados y hora estimada; el GPS en vivo sigue fuera del MVP (doc maestro §4).
- Prototipo con datos de ejemplo y botones «Simular» hasta que existan la app del profesional y el panel de Arku. Las reservas viven en el dispositivo por ahora, también con Supabase.

### Seguimiento (Bloque B; reglas confirmadas por Bernardo el 2026-11-30)

- Etapas de una reserva confirmada: Confirmada → En camino (con hora estimada) → Llegó → Trabajando → Terminado. Las marca el profesional.
- **Código de llegada** de 4 dígitos: se crea al aceptar. El cliente se lo da en persona y el profesional no puede empezar sin él.
- Cancelar sigue siendo gratis, pero solo hasta que el profesional llega. Después, ayuda o reportar un problema.
- **Extras:** los propone el profesional durante el trabajo. Solo se hacen y se cobran si el cliente los aprueba; rechazarlos no cambia el precio garantizado. Total = precio garantizado + extras aprobados (doc maestro §7). Los precios de los extras del prototipo son de demostración.
- **Chat:** abierto desde que el profesional acepta hasta que termina. Los teléfonos (7 o más dígitos) y correos se ocultan automáticamente. La llamada también pasa por Arku (en el prototipo solo se explica).

### Fin del servicio (Bloque C; reglas confirmadas por Bernardo el 2026-11-30)

- El profesional termina subiendo fotos: al menos 1 de después, hasta 3 de antes y 3 de después. Se guardan como claves privadas, nunca como enlaces públicos.
- Al terminar, al cliente se le pide calificar (aviso en Inicio y en la reserva). Puede decir «Ahora no» y calificar después.
- Calificación: 1 a 5 estrellas, comentario opcional de hasta 500 caracteres, una sola vez por servicio. Los teléfonos y correos del comentario se ocultan.
- Propina opcional al calificar: sugeridas $1, $2, $3 y $5, tope de $50, 100 % para el profesional.
- Reportar un problema: solo con el servicio terminado (antes, por el chat). Categorías: el trabajo no quedó bien, faltó algo de lo incluido, daño o pérdida, trato del profesional, otro. Lo revisa el equipo de Arku.

### Arku Pro (Bernardo, 2026-11-30)

- Dos apps en el mismo repositorio: «Arku» para clientes y «Arku Pro» para profesionales. Solo entran los profesionales que Arku verificó y activó.
- **Tiempo para responder una oferta: 1 hora** (antes 10 minutos). Si no responde, Arku le avisa al cliente, que elige volver a solicitarle, otro profesional o que Arku elija. Esto vale también cuando Arku había elegido.
- La oferta muestra el sector, no la dirección ni el nombre del cliente, hasta que el profesional acepta.
- **El profesional ve cuánto gana por cada trabajo.** Los precios son estándar para S, M y L. ~~El cliente ve el 100 % y el profesional su 80 %~~ Reemplazado: ver «Precio del profesional más 10 %». El profesional ve S $40, M $60, L $80, más la propina completa. La app del profesional nunca muestra el precio al cliente.
- **Jardín XL:** el profesional y el cliente acuerdan el precio antes de empezar el servicio. Al llegar, el profesional lo propone (la cotización queda como referencia); el cliente lo acepta y pasa a ser el precio de la reserva, o no lo acepta y el profesional puede proponer otro. Sin precio acordado no se puede empezar, y cualquiera de los dos puede cancelar gratis aunque el profesional ya haya llegado. Para evitar errores de tipeo, el precio propuesto no puede pasar de $1.000,00.
- **Días y horarios:** el profesional cambia su semana de trabajo y bloquea días o franjas puntuales. No puede dejar fuera ni bloquear un horario donde ya tiene un trabajo o una oferta.
- **El profesional puede cancelar** un trabajo aceptado hasta que llega a la casa. El cliente recibe un aviso y elige a otro profesional o que Arku elija, al mismo precio.
- **Notificaciones** dentro de las dos apps (campana con avisos sin leer). Los avisos push al teléfono llegan con el backend real.

## Día del servicio en Arku Pro (bloque P3, 2026-11-30)

- El profesional marca «Salí» (elige 10, 20, 30 o 45 min), «Llegué», escribe el código de 4 dígitos que le da el cliente y empieza.
- Durante el trabajo propone extras con su descripción y precio. **El precio de los extras lo define el profesional** (Bernardo, 2026-11-30); el cliente los aprueba o rechaza. Desde 2026-12-01 el profesional escribe el precio que paga el cliente, sin redondeo, y recibe el 90 % (ver «Extras y pago a los profesionales»).
- Para terminar sube fotos de antes (opcional) y de después (al menos 1). En la vista previa son fotos de ejemplo; en el teléfono se tomarán con la cámara y se guardarán privadas.
- Chat dentro de Arku entre los dos, sin teléfonos ni correos.
- La app del cliente ya no tiene botones «Simular» del día del servicio: todo lo hace el profesional en Arku Pro.

## Ganancias e historial en Arku Pro (bloque P4, 2026-11-30)

- Inicio muestra «Este mes ganaste» y abre Ganancias e historial.
- Ganancias por mes (hora de Ecuador, según el día en que terminó el trabajo): total, lo que recibe por los jardines, por los extras aprobados y las propinas (100 %). Lista de trabajos terminados; cada uno abre el detalle con fotos, calificación y propina.
- Perfil muestra las últimas reseñas de sus clientes.
- Ya no hay pago mensual: ver «Extras y pago a los profesionales» (2026-12-01).

## Pagos con tarjeta y perfil del cliente (2026-12-01)

Bernardo (2026-11-30):
- Se cobra con tarjeta de crédito o débito. El procesador de pagos aún no está decidido.
- En su primera reserva el cliente registra su tarjeta. Después, cada reserva muestra con qué tarjeta paga.
- El perfil permite editar los datos del registro, jardines, direcciones y métodos de pago, además de soporte y cerrar sesión.

Bernardo (2026-11-30, después):
- El procesador se define más adelante, con la integración de tarjetas. Por ahora solo la experiencia de agregar tarjetas.
- El celular no se puede cambiar en el MVP.
- El cobro se hace cuando el profesional termina el trabajo.
- A los profesionales se les paga según permita el procesador; lo ideal es al día siguiente, cuando el dinero llegue a la cuenta de Arku.

### Precio del profesional más 10 % (Bernardo, 2026-11-30)

- El profesional recibe S $40, M $60, L $80 y nunca ve la comisión ni el precio al cliente (ya no se le habla del 80 %).
- El cliente paga el precio del profesional más el 10 % de Arku, redondeado al valor terminado en 0 o 5 más cercano: S $45, M $65, L $90.
- Lo mismo con el precio XL: el profesional escribe lo que recibe y el cliente ve el precio redondeado. La propina es 100 % del profesional.
- ~~Extras con +10 % redondeado y mínimo de $5~~: reemplazado el 2026-12-01 (ver abajo). Reemplaza al 80/20 y a los precios al cliente $40/$60/$80.

Elegido por Claude (pendiente de confirmar con Bernardo):
- Arku guarda solo marca, tipo (crédito o débito), últimos 4 dígitos, vencimiento, nombre y el token del procesador. Nunca el número completo ni el código de seguridad.
- Se aceptan Visa, Mastercard, American Express y Diners Club. Discover no.
- Hasta 5 tarjetas por cliente; no se repite la misma tarjeta. La primera queda como principal; al quitar la principal pasa a serlo la más reciente vigente.
- No se puede quitar la única tarjeta vigente si hay una reserva en curso.
- Cada reserva usa la principal o la que el cliente elija en el resumen. Una tarjeta vencida no sirve para reservar.
- En esta versión no se hace ningún cobro. El procesador de demostración tiene números de prueba para rechazos (banco, fondos, vencida, código, sin conexión).

## Pendientes (no decididos)

- Procesador de pagos (se elige con la integración de tarjetas).

- Plazo para calificar o reportar un problema después del servicio.
- Umbrales de tamaño.
- Vigencia real de una cotización.
- Polígonos oficiales de cobertura.
- Límite de volumen de residuos.

### Cambio de horario negociado (Bernardo, 2026-11-30)

- Antes de cancelar, el profesional puede proponer otro horario. El cliente lo acepta, propone otro día o prefiere a otro profesional (vuelve a C33 con su horario original). Las propuestas se alternan hasta que uno acepta.
- Solo se proponen horarios de los próximos 7 días en que ese profesional está libre. Mientras se negocia, la reserva sigue en su horario original; se puede negociar hasta que el profesional sale («Salí»).
- Al aceptar cambia solo el día y la franja: mismo profesional, mismo precio y mismo código de llegada. Cada propuesta y respuesta llega como notificación.
- Límite y plazo: ver «Límite de la negociación de horario» (2026-12-01).

### Dirección y precios (Bernardo, 2026-11-30)

- Etiquetas de dirección: Casa, Apartamento, Oficina, Finca u Otro; con Otro, el cliente escribe la suya (hasta 30 caracteres). Las etiquetas anteriores (Trabajo, Familia, Otra) siguen válidas en direcciones ya guardadas.
- La dirección se escribe con calle principal y calle secundaria; se muestra como «Principal y Secundaria». Las direcciones anteriores conservan su texto y piden la secundaria al editarlas.
- Precios al cliente «de momento»: S $40, M $60, L $80 (mínimo $40). Reemplazan a los de demostración. XL: precio acordado entre profesional y cliente.
- Vista previa web: como el navegador no ubica direcciones escritas, se usa un punto de ejemplo en Cumbayá y se avisa. En el teléfono se ubica la dirección real.

### Panel de Arku y jardines XL (Bernardo, 2026-11-30)

- Arku Admin es una app web (`apps/admin`) que usan al inicio Bernardo y su tío, y más adelante una persona encargada. Debe ser muy fácil de usar.
- Desde el panel el equipo ve todas las reservas, busca otro profesional cuando nadie aceptó, cancela una reserva con un motivo (sin cobro al cliente), da de alta y edita profesionales (zonas, días, franjas, verificado, activo), ve clientes y resuelve problemas reportados. El cliente y el profesional reciben aviso de cada acción.
- Arku no pone precio a los jardines. El precio final de un jardín grande lo decide el profesional al verlo y lo negocia con el cliente.
- XL se reserva con precio de referencia «desde $90» (la tarifa de L). Al llegar, el profesional propone el precio final y el trabajo empieza solo si el cliente lo acepta (el acuerdo XL que ya existía). Esto reemplaza «XL siempre manual» del doc maestro §7.
- L sin fotos no pasa a revisión de Arku: se le pide al cliente al menos 1 foto para darle el precio al instante.
- Reemplazado el 2026-12-01: cada persona del equipo entra con su celular (ver «Documentos, referencias y cuentas del equipo»).
- Un profesional solo se puede desactivar si no tiene trabajos pendientes, y solo se activa si está marcado como verificado.

## Extras y pago a los profesionales (Bernardo, 2026-12-01)

- El precio de los extras lo pone el profesional: escribe el precio que ve y paga el cliente. No se redondea.
- Del precio de cada extra, el profesional recibe el 90 % y Arku el 10 % (al centavo: $10 → $9,00 y $1,00). Se acabó el mínimo de $5 para extras pequeños.
- El profesional ve ese desglose en el detalle de cada trabajo (precio, 10 % de Arku y lo que recibe) y en Ganancias («Extras aprobados (tu 90 %)»). Del jardín sigue viendo solo lo que recibe.
- Los extras propuestos antes de este cambio conservan lo que se guardó.
- A los profesionales no se les paga a fin de mes ni en un día fijo: se les transfiere apenas el procesador acredita el cobro en la cuenta de Arku.
- Elegido por Claude: un extra cuesta entre $1 y $1.000; el 90 % se redondea al centavo y Arku se queda con el resto.
- Confirmado por Bernardo (2026-12-01): el 90/10 se calcula sobre el precio que escribe el profesional, que es lo que paga el cliente. Si pone $10, recibe $9 y Arku se queda con $1.

## Pagos a profesionales en Arku Admin (Bernardo eligió construirlo, 2026-12-01)

- Cada trabajo terminado deja un cobro al cliente por el jardín y los extras. La propina se cobra aparte cuando el cliente califica. La visita de garantía no deja cobro. En esta versión el cobro es simulado.
- En Arku Admin › Pagos el equipo marca cada cobro como **acreditado** cuando ve el dinero en la cuenta de Arku. Con el procesador conectado, esto será automático.
- Lo acreditado queda **por transferir** a cada profesional. El equipo transfiere desde la banca de Arku y **registra el pago** con el número del comprobante. Un pago incluye todo lo acreditado que tenía pendiente. El profesional recibe un aviso y ve sus pagos y lo que le falta recibir en Arku Pro › Ganancias.
- Para pagar hace falta la **cuenta bancaria** del profesional (banco, tipo, número, titular y cédula del titular). Se guarda en su ficha, aparte del perfil que ven los clientes. El profesional ve solo el banco y los últimos 4 dígitos.
- Elegido por Claude, pendiente de confirmar: la cuenta debe estar a nombre del profesional (la cédula del titular coincide con la suya); Operación y Administrador registran pagos; ~~solo Administrador agrega o cambia la cuenta bancaria~~ (Bernardo, 2026-12-01: los dos la cambian; el flujo en el panel lo revisa él); un comprobante no se puede usar dos veces; si se acreditó algo más mientras se pagaba, el pago no se registra hasta revisar el nuevo monto.

## Registro de actividad en Arku Admin (2026-12-01)

- Bernardo pidió seguir con lo siguiente de la lista: el registro de actividad.
- Arku Admin › Actividad muestra lo que hizo cada persona del equipo, con día y hora de Ecuador. Se filtra por área (reservas, profesionales, postulaciones, pagos, equipo y acceso) y por persona. Cada registro abre lo que cambió.
- Las fichas de una reserva, un profesional y una postulación tienen su «Historial».
- Se registra:
  - Equipo: altas, cambios de rol, contraseñas restablecidas y accesos dados o quitados.
  - Ingresos al panel, cambios de contraseña y cuentas bloqueadas por intentos fallidos.
  - Profesionales: altas, ediciones, verificación y activación.
  - Postulaciones: entrevistas, documentos, referencias, notas y decisiones.
  - Reservas: cancelaciones con su motivo, ofertas a otro profesional, problemas resueltos y visitas de garantía.
  - Pagos: cobros acreditados, cuentas bancarias y pagos registrados.
- Nunca guarda contraseñas ni números de cuenta completos (solo banco y últimos 4 dígitos). No se puede editar ni borrar desde el panel; en el piloto lo escribe el servidor.
- Elegido por Claude, pendiente de confirmar: Operación y Administrador ven toda la actividad; el panel muestra los 200 registros más recientes con cada filtro.

## Límite de la negociación de horario (2026-12-01, propuesto por Claude, pendiente de confirmar con Bernardo)

- Cada propuesta de horario vence en 1 hora. Hay hasta 3 propuestas entre los dos (cambiar la propia también cuenta).
- Con la tercera, el otro solo puede aceptarla; el cliente también puede preferir a otro profesional y el profesional cancelar el trabajo.
- Si una propuesta vence sin respuesta, se termina la negociación: el cliente elige a otro profesional o deja que Arku elija, para su horario original y al mismo precio. Los dos reciben aviso.
- Al aceptar un horario, la cuenta vuelve a cero.

## Mejoras con referentes (Bernardo, 2026-12-01)

- **Garantía «Bien hecho o lo volvemos a hacer»:** el cliente reporta hasta 5 días después de la visita. Si el trabajo no quedó bien o faltó algo, elige si vuelve el mismo profesional o si Arku envía a otro, y el día que le sirve. Arku asigna al profesional desde el panel y el cliente recibe el aviso en la app. La visita de garantía no se cobra al cliente y no admite extras.
- Bernardo (2026-12-01): Arku asume la visita de garantía. El cliente no paga y Arku le paga al profesional lo mismo que recibe por ese jardín (su tarifa, sin extras ni propina). En Arku Admin › Pagos aparece como «Visita de garantía (la paga Arku)», lista para transferir al terminar, porque no espera a ningún cobro.
- **Bitácora del jardín:** cada visita terminada guarda fecha, profesional, fotos de después y una nota opcional del profesional (hasta 300 caracteres, sin teléfonos ni correos). Se ve en el detalle del jardín.
- **Enlace para quien abre la puerta:** el cliente comparte un enlace con el guardia o quien esté en casa. Se abre en el navegador, sin la app, en una página pública del sitio de Arku Admin (`/visita/<código>`), sin inicio de sesión. Muestra solo nombre e inicial del apellido, si está verificado, los últimos 4 dígitos de la cédula, el vehículo, la franja, el estado y el código de llegada. Nunca teléfonos, dirección completa ni precio. Deja de funcionar cuando la visita termina o se cancela. El dominio está por definir.
- **Verificación visible:** Arku verifica identidad, antecedentes, herramientas, vehículo y habilidades. Un profesional solo se marca «Verificado por Arku» con las cinco comprobaciones, y el cliente las ve en el perfil. (Las referencias se quitaron el 2026-12-02: ver «Postulación sin documentos ni referencias».)
- **Profesional de confianza:** el cliente puede marcar favoritos. Al reservar, si un favorito o quien ya vino a esa casa está libre, queda preseleccionado; «Arku elige por mí» también los prefiere.
- **Recordatorio:** al terminar, el cliente puede pedir que le recuerden el próximo mantenimiento en 2, 3 o 4 semanas.
- **Lluvia:** cliente o profesional pueden proponer otro horario marcando «Es por lluvia». Como todo cambio de horario, no cuesta nada.

## Postulación a Arku Pro (Bernardo, 2026-12-01)

- Quien aún no trabaja con Arku descarga Arku Pro y toca «Quiero trabajar con Arku» en la bienvenida. No necesita cuenta.
- ~~La postulación pide nombre, apellido, cédula (validada), celular, sectores, años de experiencia, qué sabe hacer, si tiene herramientas propias, cómo llega a los trabajos y un texto opcional. Debe aceptar que Arku revise antecedentes y llame a referencias.~~ Reemplazado: ver «Postulación sin documentos ni referencias».
- El equipo la ve en Arku Admin › Postulaciones: llama, agenda la entrevista (día, hora y si es en la oficina o por videollamada), guarda una nota interna y decide.
- Al aprobar, Arku crea la cuenta de Arku Pro sin activar, con los datos de la postulación y solo los últimos 4 dígitos de la cédula. Se activa en la ficha del profesional cuando el equipo marca las comprobaciones de la verificación presencial (cinco desde el 2026-12-02).
- Si la persona intenta ingresar antes, Arku Pro le dice en qué va: por llamar, entrevista agendada (con día y hora) o aprobada y pendiente de activación.
- Bernardo (2026-12-01): quien no siguió puede volver a postular 30 días después. Se le dice en la entrevista y Arku Pro lo avisa en el formulario; si intenta antes, ve desde qué fecha puede. Elegido por Claude: la cédula completa solo la ve el equipo de Arku.
- En el piloto, la confirmación de la entrevista y el aviso de cuenta activa llegan por SMS.

### Orden de botones en Arku Pro (2026-12-01)

- El pie fijo de cada pantalla tiene solo la acción del momento (por ejemplo «Salí, llego en 20 min»). Proponer otro horario y cancelar el trabajo van al final del detalle, en «¿No puedes ir?».

## Documentos, referencias y cuentas del equipo (Bernardo, 2026-12-01)

- Reemplazado el 2026-12-02 en lo que toca a fotos y referencias: ver «Postulación sin documentos ni referencias».
- La postulación a Arku Pro pide cuatro fotos: cédula (frente y reverso), una foto de la cara y el certificado de antecedentes penales (se descarga gratis del Ministerio del Interior). Se guardan como claves de almacenamiento privado, nunca como URLs públicas. En la vista previa son dibujos de ejemplo.
- Pide también dos referencias: nombre, celular y de dónde lo conocen (cliente, jefe o empleador, u otra persona que conoce su trabajo). Celulares distintos entre sí y distintos al de quien postula.
- En Arku Admin el equipo ve las fotos y marca «Revisé las fotos y coinciden», y por cada referencia marca que la llamó y anota qué dijo. Queda guardado quién lo hizo.
- Solo se puede aprobar con la entrevista agendada, las fotos revisadas y las dos referencias llamadas. El panel muestra lo que falta.
- Reemplazado el mismo día: ver «Ingreso al panel con correo y contraseña».
- Roles: ver «Ingreso al panel con correo y contraseña».
- Los permisos se revisan en `AdminService` (no solo en la pantalla). En el piloto, el servidor hará la misma revisión con la cuenta de quien entró.

## Ingreso al panel con correo y contraseña (Bernardo, 2026-12-01)

- Cada persona del equipo entra a Arku Admin con su correo y su contraseña, como en otros paneles administrativos. Reemplaza el ingreso con celular y código por SMS.
- Administrador y Operación aprueban postulaciones, verifican y activan profesionales. Solo Administrador da acceso al panel, registra personas de Operación, cambia roles y restablece contraseñas.
- Al registrar a una persona, el panel genera una contraseña temporal que se muestra una sola vez; el administrador se la entrega. Al entrar con ella, la persona crea la suya. Si la olvida, un administrador le da otra temporal (en el piloto, también por enlace al correo).
- Elegido por Claude, pendiente de confirmar: la contraseña tiene al menos 8 caracteres, con letras y números, y no puede ser el correo. Después de 5 intentos fallidos seguidos, la cuenta espera 15 minutos. Si falla, el mensaje no dice si el error es el correo o la contraseña.
- Nunca se guarda la contraseña, solo su huella con sal (en la vista previa, PBKDF2 en el navegador; en el piloto, Supabase Auth).
- Vista previa: daniela@arku.ec (Administrador) y lucia@arku.ec (Operación), contraseña de prueba arku2026.

## Precios y zonas editables (Bernardo, 2026-12-01)

- Bernardo pidió agregar **Miravalle** y **Puembo** a Cumbayá y Tumbaco. Sus límites son rectángulos aproximados, como los de las otras dos zonas; los polígonos reales siguen pendientes (doc maestro §15, punto 9). Miravalle queda dentro del rectángulo de Cumbayá: cuando una dirección cae en dos zonas, gana la más pequeña.
- Arku Admin › Precios y zonas (A16): el equipo cambia lo que recibe el profesional por S, M y L. El cliente paga eso más el 10 %, redondeado a 0 o 5; XL se reserva desde el precio de L. El cambio vale solo para cotizaciones nuevas: cada cotización guarda su precio y lo que recibe el profesional.
- Las zonas se encienden o apagan. Una zona apagada no acepta direcciones ni postulaciones nuevas; los clientes que ya tienen una dirección ahí pueden seguir reservando. Arku necesita al menos una zona encendida. Una zona nueva necesita su límite en el mapa, así que se agrega en el código.
- Bernardo (2026-12-01): Administrador y Operación cambian precios y zonas. Cada precio va de $10 a $500 en dólares enteros, y M no puede pagar menos que S ni L menos que M. Cada cambio queda en Actividad.
- La vista previa guarda los ajustes en el navegador. En el piloto, los guarda y los aplica el servidor (hoy la función `arku` usa las tarifas fijas).

## Reportes y calidad (Bernardo, 2026-12-01)

- Arku Admin › Reportes (A17): números de las últimas 8 semanas (de lunes a domingo, hora de Ecuador): reservas, trabajos terminados, lo cobrado (jardín y extras, sin propina), cancelaciones, cancelaciones del profesional, ofertas sin respuesta, tiempo para aceptar (mediana), calificación, problemas y visitas de garantía.
- Cada reserva guarda qué hizo cada profesional con su oferta (ofrecida, aceptada, rechazada, vencida o cancelada después de aceptar). De ahí salen el tiempo para aceptar y las alertas.
- Alertas por profesional, mirando los últimos 30 días. Propuestos por Claude y confirmados por Bernardo (2026-12-01): calificación menor a 4,0 con al menos 3 reseñas, o 2 reseñas de 1 o 2 estrellas; 2 cancelaciones después de aceptar; 3 ofertas sin responder; 2 problemas reportados; 2 visitas de garantía. Las alertas solo avisan: no suspenden a nadie.
- Ambos roles ven los reportes. El Resumen y el menú muestran cuántos profesionales tienen alertas.

## Decisiones rápidas (Bernardo, 2026-12-01)

- Visita de garantía: la paga Arku (ver «Garantía»).
- Volver a postular: 30 días.
- Cuenta bancaria del profesional, precios y zonas: los cambian Administrador y Operación. Bernardo revisó el flujo de la cuenta bancaria el 2026-12-08 y pidió: al cambiarla a otra cuenta (banco, tipo o número), confirmar mostrando la anterior y la nueva; avisar al profesional en Arku Pro cada vez que le agregan o cambian la cuenta («Si no lo pediste, escríbele a Arku»); y que el registro de actividad muestre las dos cuentas (sin el número completo). Corregir solo el titular no avisa.
- Extras: el 90/10 va sobre el precio que escribe el profesional.
- El enlace de la visita para quien recibe al profesional queda como `arku.ec/visita`; el dominio sigue pendiente.
- Pendiente para más adelante: la landing page, hecha con pantallas reales.

## Postulación sin documentos ni referencias (Bernardo, 2026-12-02)

- La postulación a Arku Pro ya no pide cédula, fotos de la cédula, foto de la cara ni certificado de antecedentes penales. Todo eso se revisa en persona en la entrevista; Arku Pro le dice a quien postula qué llevar (cédula original y certificado de antecedentes).
- No hay referencias, ni en la postulación ni en la verificación. Arku se guía por las calificaciones que dejan los clientes.
- Tampoco pide la cuenta bancaria (Bernardo, 2026-12-02, más tarde): el equipo la agrega en la ficha del profesional en Arku Admin. Se elige el banco en una lista desplegable, si la cuenta está a su cédula o a su RUC, si es corriente o de ahorros, y el número de cuenta. Debe estar a su nombre.
- Elegido por Claude: al aprobar, el equipo escribe la cédula que vio en la entrevista y confirma que vio el certificado de antecedentes sin registros. Se crea la cuenta de Arku Pro con identidad y antecedentes ya marcados y solo los últimos 4 dígitos de la cédula. Las otras comprobaciones (herramientas, vehículo, habilidades) y la cuenta bancaria se completan en su ficha. Una cuenta a RUC lleva la cédula seguida de 001.
- Bancos (Bernardo, 2026-12-02): Banco Pichincha, Banco Guayaquil, Produbanco, Banco del Pacífico, Banco Bolivariano, Banco Internacional y Banco del Austro. Solo esos; no hay opción «Otro».

## Cobros al cliente (Bernardo, 2026-12-02)

- Se cobra a la tarjeta de la reserva cuando el profesional termina el trabajo (jardín y extras aprobados). El aviso de «terminó tu jardín» dice cuánto se cobró y a qué tarjeta.
- Al calificar, el cliente puede dejar propina. Si la deja, se hace un cobro nuevo y aparte, a la misma tarjeta. El detalle de la reserva muestra los dos cobros con su fecha. En esta versión los cobros son simulados.

## Mejoras de la app de clientes, tanda 1 (Bernardo, 2026-12-01)

Del benchmark de la app de clientes (doc «Arku clientes: benchmark y mejoras priorizadas»), Bernardo aprobó construir toda la tanda 1:

- **Reservas** es una pestaña (Inicio · Mis jardines · Reservas · Perfil).
- **Repetir esta visita:** mismo jardín, mismo profesional y misma tarjeta; el cliente solo elige el día. Se ofrece la última visita terminada que no fue de garantía (Inicio, Reservas y detalle).
- Con precio al instante, «Sí, sigue igual» pasa directo a elegir el día; el precio se muestra en ese paso y en el resumen.
- **Bienvenida:** solo «Desde $45 por visita» (el precio al cliente del tamaño más barato, sigue a Precios y zonas), no el precio por tamaño. «Ver qué incluye» se abre sin cuenta.
- **Soporte por WhatsApp:** por ahora el número de Bernardo (099 460 6189) hasta que Arku tenga el suyo; se cambia con `EXPO_PUBLIC_SUPPORT_WHATSAPP`.
- **Avísame cuando lleguen:** con una dirección fuera de cobertura el cliente deja la dirección; Arku Admin › Precios y zonas muestra los pedidos.
- **¿Algo más para esta visita?** (setos, deshierbe, hojas, macetas y una nota): no cambia el precio; el profesional lo ve en la oferta y en el trabajo, y si es un extra lo propone con su precio como siempre.
- **Consejos de temporada** en Inicio (verano de junio a septiembre, lluvias de octubre a mayo).
- Pendiente: estudio de mercado de cuánto cobra un jardinero en Ecuador por tamaño de jardín.

## Mejoras de la app de clientes, tanda 2 (Bernardo, 2026-12-08)

Orden acordado, un PR por bloque: 1) protección por daños e «Invita a un vecino»; 2) factura electrónica; 3) pagar con Deuna! o transferencia; 4) plan cada 2, 3 o 4 semanas.

- **Protección por daños:** si el profesional daña o pierde algo durante la visita, Arku paga el 100 % de la reparación o reposición, sin tope ni seguro aparte. Se reporta como «Se dañó o se perdió algo», en los mismos 5 días de la garantía. Se muestra en «Qué incluye», en el resumen de la reserva, en la reserva terminada, en Ayuda y al reportar el problema.
- **Invita a un vecino:** cada cliente tiene un código (letras de su nombre y 4 números) y un enlace `arku.ec/invita/CÓDIGO` (dominio pendiente). Quien llega con el código tiene $10 de descuento en cada una de sus 2 primeras visitas; quien lo invitó recibe lo mismo. Lo paga Arku: el profesional recibe lo mismo de siempre y el cobro al cliente baja.
- Elegido por Claude (por confirmar): quien invita recibe sus descuentos cuando su vecino termina su primera visita. El código se escribe al crear la cuenta, o después en «Invita a un vecino», siempre antes de la primera reserva. El descuento se aparta al reservar, uno por visita, y vuelve si la reserva se cancela. Las visitas de garantía no lo usan.
- **Deuna! y transferencia:** aprobado. Se paga al terminar la visita y Operación revisa el comprobante de la transferencia en Arku Admin (simulado).
- **Plan recurrente:** aprobado para el MVP aunque el documento maestro lo dejaba fuera. Mismo profesional, «Saltar esta visita» y pausar; cada visita se cobra aparte, sin cuota mensual.
- **Factura electrónica (bloque 2, «dale» de Bernardo):** Arku factura cada visita cobrada al terminar. Los servicios pagan IVA del 15 % (jardinería no está en la lista del 0 %). Recomendado y aplicado, pendiente de confirmar con el contador: los precios que ve el cliente ya incluyen el IVA ($45,00 = $39,13 + $5,87 de IVA). La factura sale a nombre del cliente con su cédula; puede pedirla con RUC (razón social y dirección obligatorias). El correo se pide al reservar por primera vez (desde $50 la factura necesita los datos del comprador; no se usa consumidor final). Se envía por correo con PDF y XML y queda en Perfil › Mis facturas y en «Ver factura» de cada visita. La propina va completa al profesional y no se factura. El descuento por invitación aparece como descuento en la factura. En esta versión todo es de prueba: no se envía al SRI. Para el piloto faltan RUC y datos de Arku, firma electrónica (.p12), proveedor autorizado y correo remitente.
