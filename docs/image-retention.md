# Política de imágenes

## Dispositivo Android

1. CameraX crea una foto nueva dentro de `cacheDir`; no se ofrece galería.
2. Se corrige orientación EXIF.
3. Se reduce la dimensión mayor a 1600 px.
4. Se codifica JPEG bajando calidad hasta el objetivo de 4,5 MB.
5. El original se elimina después de comprimir.
6. La versión comprimida se elimina al terminar la subida, falle o no.
7. Repetir, descartar o cerrar el ViewModel elimina el archivo conocido.

Los archivos están en caché privada; Android también puede purgarlos.

## Backend

- Multer conserva la recepción sólo en memoria y limita tamaño/cantidad.
- Se comprueba la firma binaria, no sólo el MIME declarado.
- Las fotos de comida se guardan con UUID y modo privado en un directorio no público.
- La ruta nunca se expone por API.
- Confirmar o descartar elimina la foto.
- Los borradores vencen por defecto a los 60 minutos.
- El job horario elimina borradores vencidos y archivos huérfanos más antiguos que la retención.
- Las fotos de consulta se analizan en memoria y no se escriben en disco.

Ni el backend ni Android registran bytes, base64 o URL de imagen. Para producción, el directorio temporal debe ubicarse en almacenamiento efímero cifrado, sin servidor web asociado.
