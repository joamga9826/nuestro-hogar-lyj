# Nuestro Hogar LyJ — V0.3, PWA publicable

Aplicación web de seguimiento a un proyecto de vivienda. No incluye datos personales, financieros, ubicaciones específicas de propiedades, comprobantes ni credenciales.

## GitHub Pages
1. Crea un repositorio independiente llamado `nuestro-hogar-lyj`.
2. Carga directamente los archivos de esta carpeta en la raíz (no una carpeta adicional ni el ZIP).
3. En Settings → Pages, configura Deploy from a branch y elige `main` / `(root)`. Guarda.
4. Abre la dirección HTTPS que GitHub Pages indique. En Android, usa Chrome y su opción de instalar o añadir a la pantalla de inicio.
5. En la app, pulsa **Importar datos privados**, y selecciona tu respaldo JSON privado desde el dispositivo.

**Nunca publiques el respaldo privado, soportes, datos financieros o datos de cuenta en el repositorio GitHub.** El respaldo se importa localmente en el navegador y no se envía a GitHub ni a ningún servidor. No incluye sincronización, cuentas ni cifrado propio. Mantén los dispositivos protegidos y haz respaldos periódicos. Para compartir datos entre dispositivos, falta implementar autenticación y una base de datos privada.
  
## Prueba local
Ejecuta `python -m http.server 8080` dentro de la carpeta y abre `http://localhost:8080`. La PWA usa un service worker para conservar los recursos estáticos cuando está disponible. El navegador requiere HTTPS o localhost para instalar la aplicación.

## Datos
El formato de respaldo versión 2 separa proyecto, configuración, pagos, ahorro, documentos y estado de cuenta oficial. Un respaldo versión 1 se puede importar; conserva sus registros y deja la información nueva del proyecto sin completar. El estado de cuenta oficial es una fotografía al corte y no se altera por movimientos posteriores registrados localmente.
