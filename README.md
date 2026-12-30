# Nuestro Hogar LyJ — V0.4
PWA de gestión de vivienda con paleta rosa empolvado. Mantiene la clave de almacenamiento local y admite los respaldos V0.1–V0.3: la actualización conserva proyectos, pagos, ahorros y documentos; agrega campos opcionales de soportes y carpetas.

## Privacidad
El código público no contiene datos financieros, documentos, correos, ubicaciones privadas ni credenciales. El identificador público de OAuth es el mismo cliente de Google del proyecto previo, cuyo origen autorizado es el dominio GitHub Pages. El acceso se solicita al usuario mediante Google Identity Services, con el alcance limitado drive.file y email para identificar la cuenta. El token se conserva únicamente en memoria durante la sesión. No se amplían permisos ni se publican archivos. Los datos locales permanecen en el navegador incluso después de desconectar Google; protege tus dispositivos y exporta respaldos.

## Soportes de pago
En Pagos → Registrar/Ver, agrega enlaces privados de Google Drive o Documentos. Con una cuenta conectada y una carpeta de comprobantes configurada, adjunta PDF o imágenes JPEG, PNG o WebP de máximo 5 MB. Se permite más de un soporte por cuota. Guarda la cuota para asociar el enlace al registro; quitar el enlace no elimina el archivo de Drive.

## Conexión piloto a Google
1. En Nube, conecta con la cuenta de Google. Si Google rechaza el acceso, comprueba que el cliente existente tenga habilitadas Google Sheets API, Drive API y el origen GitHub Pages, y que la cuenta esté autorizada en la pantalla de consentimiento.
2. Importa o configura tus datos y elige Crear hoja privada. Se crea una hoja Google Sheets con historial de revisiones y se guarda el estado actual. La hoja se mantiene independiente de la hoja de Nuestras Finanzas LyJ.
3. En Nube, crea la estructura privada de Drive. Se crea una carpeta raíz y subcarpetas de comprobantes, documentos, subsidios, crédito y entrega. Si se interrumpe la creación, repite la acción para completar las subcarpetas restantes.
4. Abre la hoja y la carpeta en Google y compártelas manualmente solo con la otra cuenta de la pareja, con permisos de edición si corresponde.
5. Desde el segundo celular, abre la misma app, conecta Google y vincula la hoja por enlace/ID o Google Picker. Si el alcance drive.file no autoriza la hoja por ID, selecciona la hoja con Picker y una clave de navegador restringida y autorizada. La clave no se publica ni se guarda en el estado compartido.
6. Recibe los cambios. En cada dispositivo usa Subir cambios para guardar una revisión y Recibir cambios para cargar la última revisión. Los cambios locales no se suben automáticamente.
7. Si el segundo usuario necesita autorizar la carpeta de comprobantes, puede elegirla con Picker después de compartirla desde Drive.

El historial es de solo anexado por la aplicación, con una revisión padre y una comprobación de conflicto antes y después de cada subida. Los cambios concurrentes se bloquean o se detectan; no hay fusión automática de versiones, ni bloqueo transaccional entre dispositivos. Si hay conflicto, conserva un respaldo local y revisa las revisiones antes de volver a sincronizar. No edites manualmente la tabla Historial, salvo resolución deliberada de una incidencia. El tamaño máximo habitual de una revisión en este piloto se limita a 45.000 caracteres.

## Publicación
Cargar los archivos en la raíz de un repositorio público sin ningún respaldo JSON privado. La PWA usa GitHub Pages y un service worker de recursos estáticos. Requiere HTTPS para instalar y usar las API de Google.
