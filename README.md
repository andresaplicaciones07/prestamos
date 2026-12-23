# prestamos
Negocio de Préstamos: PWA para controlar clientes, cuotas, cobros y caja. Funciona sin internet. Versión de uso personal.

## Novedades v2.5
- Al perdonar intereses con un pago atrasado, la fecha que quedó sin cuota se salta y la cuota pasa a la fecha siguiente (ya no queda "Vencida"). El interés queda como "No cobrado", con "Volver a cobrar".
- Si se borra el pago, los intereses que perdonó vuelven a cobrarse.

## Novedades v2.4
- Caja más corta: saldo (con efectivo y transferencias), Ingreso/Gasto, cierre y movimientos. Fechas y resumen quedan plegados; "Limpiar movimientos viejos" va al final.
- Tarjeta del cliente ordenada en cuadrícula.

## Novedades v2.3
- "Registrar pago" ahora está arriba, en la tarjeta del cliente.
- Se quitó la ✕ de la lista; para eliminar un préstamo: entrar al cliente, "Editar", "Eliminar préstamo".
- Corregida la tarjeta verde de "Capital en la calle", que no se dibujaba.
- Título más corto: "Préstamos".

## Novedades v2.2
- Corregido: la fecha de "Primer pago" ahora se respeta en préstamos con varias cuotas o con interés (antes se tomaba el primer día del período después del préstamo y podía cobrar interés al día siguiente).
- El "Primer pago" se puede corregir desde "Editar" mientras no haya pagos registrados.

## Novedades v2.1
- Botón "Prestar más" en el cliente: suma lo que debe con la plata nueva y arma cuotas nuevas. En Caja solo sale la plata nueva.
- Al corregir un pago se puede repartir entre efectivo y transferencia.

## Novedades v2.0 (uso personal)
- Se quitó todo lo de Premium, prueba gratis, plan gratis, publicidad y Google Play Billing. Todo está desbloqueado: cobro por WhatsApp, Excel y copia en Drive.
- Se quitaron "Mi negocio" y "Medios de pago" (el mensaje de WhatsApp ya no lleva medios de pago).
- El Simulador ahora está dentro de la pestaña "Más" (menos pestañas abajo).
- El préstamo puede salir mitad en efectivo y mitad por transferencia (también al editarlo). Cada parte queda en Caja con su medio.
- Pantalla del cliente más corta: datos del préstamo en pocas líneas y botones pequeños.
- Una sola lista "Historial" con cuotas, intereses y pagos, con ícono de efectivo o transferencia. Al tocar una fila se ve el detalle y se edita o borra el pago.
- Un solo botón "Registrar pago" (capital o interés). El interés también se puede pagar mitad efectivo y mitad transferencia.
- El interés no cobrado ya no es una fila aparte: se ve en la cuota atrasada ("Pagada el dd/mm · con atraso · sin cobrar interés") y ahí está el botón "Volver a cobrar".
- Archivos: premium.js pasó a respaldo.js (solo Drive y avisos); se eliminó anuncios.json.

## Novedades v1.7
- En préstamos de 1 sola cuota sin interés por período, la fecha de la tabla de cuotas es siempre la de "Próxima fecha pago" (antes podían quedar distintas).
- En los demás préstamos (varias cuotas o con interés por período) "Próxima fecha pago" se puede corregir solo antes del primer pago (sin pagos ni intereses vencidos): la app ajusta el Periodo de pago para que la tabla caiga en esa fecha. Después del primer pago queda bloqueada. Al guardar, siempre se sincroniza con la tabla.

## Novedades v1.6
- Se quitaron los días de atraso de cada fila (intereses, cuotas vencidas o parciales, estado de cuenta y lista de pago). Los días quedan una sola vez por cliente ("Atrasado · N d") y en el mensaje de WhatsApp.
- El resumen bajo la tabla muestra cuántos períodos de interés están pendientes.

## Novedades v1.5
- Se quitaron los botones "Registrar pago" y "Pagó con atraso" de la fila de interés pendiente.
- Un pago a capital que completa la cuota atrasada da por no cobrados los intereses pendientes (quedan en "Intereses no cobrados", con "Volver a cobrar"). Un abono parcial no borra nada.
- Para cobrar el interés, se registra antes en "Pagos de interés": se aplica a la fecha más antigua y el monto viene prellenado.
- La fila de interés pendiente muestra "Debe $X".

## Novedades v1.4
- Cada fecha de pago que vence sin pago genera su interés pendiente ("Int.") y la cuota se corre a la fecha siguiente (conserva su número).
- Capital pendiente e interés pendiente se muestran por separado.
- Botón "Pagó con atraso": no se cobra el interés, la cuota vuelve a su fecha y queda anotado en "Intereses no cobrados" (con opción "Volver a cobrar").
- Mensaje de WhatsApp y estado de cuenta con capital e interés por separado.
- Solo aplica a préstamos con "interés por período" mayor que 0.
