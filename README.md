# Nuestro Hogar LyJ — V0.6
PWA de vivienda en rosa empolvado. Conserva la clave de almacenamiento local de V0.1–V0.5 y los respaldos existentes. Los módulos nuevos aparecen en el menú lateral o en Más en pantallas pequeñas. No es necesario reinstalar ni importar nuevamente si ya hay datos locales.

## Módulos
- Proyecciones: saldo real, aportes desde el siguiente mes completo, costos pendientes y escenarios de uso del ahorro. No presupone aprobación de subsidios ni crédito. No duplica automáticamente gastos o retiros.
- Futuro hogar: presupuesto y lista independiente de amoblamiento; visitas, avance observado y enlaces de fotos; lista de recepción editable.
- Recordatorios: vencimientos próximos, tareas propias y exportación ICS con alarma un día antes (requiere importación al calendario compatible y permisos de alertas; no hay avisos garantizados con la PWA cerrada).
- Documentos y soportes: enlaces privados de Drive y cargas PDF/JPEG/PNG/WebP de hasta 5 MB cuando Google y la carpeta correspondiente están configurados. Guardar el formulario asocia el archivo; eliminar el enlace no borra el archivo.
- Seguridad: PIN local derivado con PBKDF2, bloqueo al iniciar y después de 5 minutos de inactividad, máscara visual de valores. El PIN no cifra el almacenamiento ni se incluye en respaldos. Mantén el bloqueo de pantalla de Android y una copia JSON privada. Olvidar el PIN puede exigir borrar los datos locales y restaurar el respaldo.

## Copia automática
1. Abre Nube y conecta con Google.
2. Pulsa Preparar respaldo automático. Se crea una hoja privada independiente de otras aplicaciones, si aún no hay hoja vinculada, y la carpeta de Drive con subcarpetas de comprobantes, contratos, subsidios, crédito, entrega, construcción y amoblamiento. No se cambia ningún permiso de acceso. Si una parte falla, vuelve a completar la estructura desde Nube.
3. La opción Sincronizar cambios automáticamente está activada por defecto para una hoja vinculada. Cada guardado ocurre primero en la tablet, luego la app intenta respaldarlo después de una pausa breve. Comprueba también la hoja cada 45 segundos, al volver al primer plano y al recuperar conectividad. No sincroniza durante edición, bloqueo de PIN o cuando no hay una sesión Google válida. Permite subir/recibir manualmente desde Nube.
4. Google concede tokens temporales en memoria. Al vencer, cerrar o recargar la app, pulsa Reconectar en el encabezado. La V0.6 recuerda únicamente el correo verificado en la tablet y solicita acceso con login_hint y prompt vacío, igual que la aplicación de finanzas; Google puede volver a pedir permisos. No es una sesión OAuth permanente ni renovación sin interacción. Desde Nube puedes cambiar u olvidar la cuenta sin alterar los registros o la hoja. No promete copia en segundo plano con la PWA cerrada. Si está sin internet, los cambios locales esperan; no borres almacenamiento ni desinstales sin exportar una copia.
5. El historial de Sheets es de anexado, con revisión padre y verificación de conflicto. No hay fusión ni bloqueo transaccional entre dispositivos. Si se detecta un conflicto no sobreescribe el estado local: exporta copia y revisa Nube antes de recibir/subir. Cada revisión se limita a 45.000 caracteres por el límite de celda de Sheets; conserva respaldos JSON si el historial o los registros crecen demasiado.
6. Para vincular una hoja existente, usa el enlace/ID o Picker con una clave de navegador restringida y autorizada si se necesita. La clave se conserva solo durante la sesión. El alcance OAuth es drive.file y correo identificador de la cuenta, sin secretos, tokens ni credenciales en el código.
7. Si Google rechaza el acceso comprueba el origen autorizado, las API de Drive y Sheets y la pantalla de consentimiento. La integración fue probada con una API simulada; se requiere autorización real en la tablet para verificarla.

## Actualizaciones
El service worker busca actualizaciones al iniciar y al volver al primer plano. Aplica una nueva versión cuando se termina una edición u operación, sin borrar el almacenamiento local. Si la versión anterior estaba abierta al publicar V0.6, ciérrala y vuelve a abrirla con internet. No elimines los datos de Chrome.

## Publicación y privacidad
Publicar únicamente los archivos de esta carpeta en la raíz del repositorio de la PWA. No subir ningún respaldo JSON privado, soporte, documento, ID de hoja ni datos reales. Los archivos de Drive quedan protegidos por los permisos de Google. HTTPS es necesario para el funcionamiento de OAuth, instalación y Web Crypto.
