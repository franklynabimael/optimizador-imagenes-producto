# 🛍️ Optimizador de Imágenes de Producto

Aplicación web para optimizar lotes de imágenes de producto listas para subir a una tienda online (Shopify, Mercado Libre, Amazon, WooCommerce, etc.).

**Todo se procesa en el navegador**: tus imágenes nunca se suben a ningún servidor. No requiere instalación ni backend.

## ✨ Características

- 📦 **Carga por lote**: arrastra varias imágenes, selecciónalas o pégalas desde el portapapeles.
- 🤖 **Quitar fondo con IA (opcional)**: elimina el fondo de fotos de producto y lo reemplaza por blanco usando una red neuronal (ISNet) que corre localmente en el navegador.
- ⚪ **Fondo blanco automático**: convierte la transparencia de PNG/WebP en fondo blanco (o el color que elijas).
- 📐 **Tamaños para e-commerce**: presets de 2500 px (Amazon), 2048 px (Shopify), 1200 px (Mercado Libre) o tamaño personalizado. Nunca amplía imágenes pequeñas.
- 🖼️ **Formas**: proporción original, cuadrada con fondo (sin recortar) o cuadrada recortada al centro.
- 🎨 **Formatos**: WebP (recomendado), JPEG o PNG, con control de calidad.
- 🏷️ **Nombres limpios**: minúsculas, sin espacios ni acentos, prefijo opcional y numeración (`mitienda-zapato-rojo-01.webp`).
- 📊 **Estadísticas**: peso original vs. optimizado y ahorro total en porcentaje.
- ⬇️ **Descarga individual o ZIP** de todo el lote.

## 🚀 Uso

1. Descarga o clona este repositorio.
2. Abre `index.html` en tu navegador (doble clic). No necesitas servidor.
3. Arrastra tus imágenes a la zona de carga.
4. Ajusta tamaño, formato, calidad, forma y fondo a tu gusto.
5. Descarga las imágenes optimizadas.

> Se necesita conexión a internet para cargar la librería ZIP y, si usas la opción de IA, para descargar el modelo la primera vez (~80 MB; luego queda en caché). El procesamiento de imágenes siempre es local.

## 🚀 Despliegue a producción

La app **no tiene backend ni pasos de compilación**: `index.html`, `styles.css` y `app.js` se sirven tal cual. Tienes dos opciones:

### Opción A: hosting con Node.js

El repositorio incluye `server.js`, un servidor estático **sin dependencias** (solo `node:http`).

```bash
npm start                  # http://localhost:3000
PORT=8080 npm start        # puerto personalizado
```

En tu hosting:

1. Sube todos los archivos del repositorio (o haz un `git clone` desde el panel).
2. Configura el comando de inicio: `npm start`.
3. Configura el puerto con la variable de entorno `PORT` que indique tu proveedor (muchos lo inyectan automáticamente).
4. El servidor escucha en `0.0.0.0` y sirve también el `favicon`/imágenes con MIME types correctos.

**Rendimiento de la IA:** `server.js` envía por defecto las cabeceras `Cross-Origin-Opener-Policy: same-origin` y `Cross-Origin-Embedder-Policy: require-corp`. Esto activa el **multithreading de WebAssembly** en ONNX Runtime y acelera el recorte de fondo. Funciona porque jsDelivr e IMG.LY sirven sus archivos con `Cross-Origin-Resource-Policy: cross-origin`. Si más adelante añades recursos de otros CDNs que no envíen esa cabecera, desactívalas con `COI=0`.

### Opción B: hosting estático (más simple y gratis)

Como es una app estática, también funciona sin Node en:

- **GitHub Pages**: repo → Settings → Pages → Source: `main` / `/root`.
- **Netlify / Vercel / Cloudflare Pages**: importa el repo, sin build command, directorio de publicación: raíz (`/`).

En estos servicios no puedes fijar las cabeceras COOP/COEP, así que la IA funcionará en un solo hilo (un poco más lenta, pero igual de válida).

### Recomendaciones de producción

- Usa **HTTPS** (todos los proveedores lo ofrecen gratis). Es importante para la confianza de los usuarios, aunque las imágenes se procesen localmente.
- Todo funciona con CDNs públicos. Si quieres **independencia total** de internet, puedes descargar el paquete de datos del modelo (`https://staticimgly.com/@imgly/background-removal-data/1.7.0/package.tgz`) y servirlo tú mismo con la opción `publicPath` de la librería, y alojar JSZip localmente.
- Detrás de un reverse proxy (Nginx, Caddy), solo necesitas redirigir todo a `http://localhost:PUERTO`; no hay rutas API ni WebSockets.

## 🧠 ¿Cómo funciona la eliminación de fondo con IA?

Al marcar **"Quitar fondo con IA (fotos)"** se descarga el modelo [ISNet](https://github.com/imgly/background-removal-js) y se ejecuta en el navegador con ONNX Runtime + WebAssembly. La red genera una máscara por píxel (producto vs. fondo) que se aplica como transparencia; después el producto se compone sobre el fondo elegido y se optimiza normalmente. El recorte se guarda en caché por imagen, así que cambiar tamaño o calidad no repite el proceso.

## 🧪 Archivos de prueba

La carpeta `test/` incluye dos imágenes para verificar el funcionamiento:

- `test-transparente.png`: fondo transparente → debe verse blanco en la salida.
- `test-foto-gris.png`: foto con fondo gris → con la IA activada debe quedar fondo blanco.

## 📁 Estructura

| Archivo | Descripción |
|---|---|
| `index.html` | Interfaz de usuario |
| `styles.css` | Estilos |
| `app.js` | Lógica de procesamiento, IA y descargas |

## 📄 Licencias

- Código propio: libre para usar y modificar.
- JSZip: [MIT](https://github.com/Stuk/jszip/blob/main/LICENSE.markdown).
- `@imgly/background-removal`: [AGPL-3.0](https://github.com/imgly/background-removal-js/blob/main/LICENSE) (cargado desde CDN solo si activas la opción de IA). Consulta su licencia si planeas uso comercial.
