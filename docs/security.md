# Seguridad y privacidad

## Secretos

- `GEMINI_API_KEY` existe únicamente en el entorno del backend.
- `.env` está ignorado; `.env.example` no contiene valores reales.
- Android no contiene secretos del servidor.
- En producción se deben inyectar secretos desde el gestor de secretos de la plataforma y rotarlos.

## Contraseñas y JWT

- Las contraseñas se procesan con bcrypt; el costo es configurable entre 10 y 15.
- Access y refresh tokens usan secretos, audiencia y emisor diferentes/validados.
- El access token dura 15 minutos por defecto.
- Cada refresh posee `jti`, se almacena como hash SHA-256, se rota atómicamente y puede revocarse.
- La comparación del hash es de tiempo constante.
- El logout revoca la sesión del dispositivo.

## Android

- Tokens y datos de sesión se cifran con AES-GCM mediante claves no exportables de Android Keystore.
- La biometría protege una clave de desbloqueo local con autenticación por uso.
- No se captura, almacena ni transmite información biométrica.
- Si la clave biométrica cambia, la sesión requiere contraseña.
- Logs de red son sólo de nivel BASIC en debug y el encabezado Authorization está censurado.
- La variante release rechaza HTTP no cifrado.

## Aislamiento y validación

- El propietario se obtiene del JWT, nunca del cuerpo.
- Consultas y mutaciones agregan `user_id`; un recurso ajeno responde como inexistente.
- Zod valida cuerpos, rutas y parámetros antes de ejecutar SQL.
- Los valores interpolados para `LIMIT/OFFSET` son enteros acotados por Zod; el resto utiliza placeholders.
- PostgreSQL aporta FK, índices, `CHECK`, UUID y transacciones.
- La conexión a Supabase usa TLS verificado; no se desactiva la validación
  global de certificados.
- Helmet, CORS, límites de cuerpo, límites multipart y rate limiting reducen superficie de abuso.

## Gemini

- Sólo el backend llama a Gemini mediante `@google/genai`; Android no incluye
  SDK ni credenciales del proveedor.
- La salida de comidas debe cumplir JSON Schema y luego una verificación Zod y
  matemática independiente.
- El prompt no incluye el `userId`, correo, nombre ni identificadores de sesión.
- Se envían sólo la imagen, la consulta y el contexto nutricional mínimo
  necesario.
- La respuesta libre de consulta no se guarda como comida.
- No se registran claves, imágenes/base64, prompts, respuestas, tokens,
  contraseñas ni cuerpos completos. Los logs se limitan a operación, proveedor,
  modelo, intento, latencia, resultado, código estable y conteos de tokens.

## Producción

Antes de publicar:

1. usar HTTPS extremo a extremo;
2. reemplazar claves y contraseñas de ejemplo;
3. restringir `APP_ORIGIN`;
4. usar la cadena Session Pooler de Supabase y el rol mínimo necesario;
5. almacenar datos y backups cifrados;
6. limitar acceso al directorio temporal;
7. configurar monitoreo sin datos sensibles;
8. definir borrado de cuenta, backup y retención según la normativa aplicable;
9. firmar el APK/AAB con una clave de release fuera del repositorio;
10. realizar análisis de dependencias y una revisión de seguridad antes de producción.

Esta implementación es una base funcional; no constituye por sí misma una certificación regulatoria.
