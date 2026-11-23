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
