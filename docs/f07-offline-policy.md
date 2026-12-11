# F07 — Disponibilidad y acceso sin conexión (propuesta técnica)

- Los presupuestos pertenecen al usuario y su exportación local no depende de una licencia activa ni del servidor.
- La primera activación requiere conexión. Un rechazo explícito del servidor (401) no habilita edición offline.
- Ante una interrupción de red o del servidor, la propuesta es permitir edición durante una gracia limitada desde la última autorización válida (inicialmente 7 días, provisional). No confundir con la vigencia de la compra.
- Una prueba criptográficamente firmada por el servidor, verificada con clave pública en el cliente, debe respaldar la gracia; no basta un indicador de localStorage. El cliente no contiene la clave privada. El reloj y el código cliente son manipulables: esto es una barrera comercial, no DRM infalible.
- No guardar una cookie de sesión ni códigos de activación en localStorage. La autorización offline no permite operaciones administrativas.
- Ante revocación o recuperación confirmada online, eliminar la autorización offline local. No es posible comunicar una revocación instantánea a un dispositivo desconectado.
- Al recuperar conectividad, verificar autorización. Evitar desmontar un editor con cambios no guardados sin advertencia y opción de conservarlos.
- Si no se puede verificar el acceso, siempre conservar una vía de descarga de datos originales, incluso si el JSON está dañado. No enviar presupuestos al servidor.
- La disponibilidad de la interfaz offline depende de que el navegador conserve los recursos en caché; no garantizarla si elimina almacenamiento o caché.
- Pendiente: diseño y prueba de firma, expiración, revalidación, caché, interrupciones, recuperación, móviles y flujo de salida de datos. No publicar con estos requisitos pendientes.
