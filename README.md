# DEPÓSITO · Gestión de colectas

Aplicación web responsive para administrar colectas, productos, declaraciones de cantidades y bultos. Los cambios se sincronizan en tiempo real mediante Supabase.

## Requisitos

- Node.js 18 o superior
- Un proyecto de Supabase

## Puesta en marcha

1. En Supabase, creá un proyecto.
2. Abrí **SQL Editor**, pegá y ejecutá `supabase/schema.sql`.
3. En Supabase, entrá a **Project Settings → API** y copiá:
   - Project URL
   - `anon` / publishable public key (no uses la `service_role` key).
4. En la carpeta del proyecto, copiá `.env.example` como `.env` y completá las variables:

   ```env
   VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
   VITE_SUPABASE_ANON_KEY=TU_CLAVE_PUBLICA
   ```

5. Instalá y ejecutá:

   ```bash
   npm install
   npm run dev
   ```

6. Para compilar la versión de publicación:

   ```bash
   npm run build
   ```

   El contenido de `dist/` se puede publicar en Vercel, Netlify o un hosting estático compatible. Configurá allí las mismas variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.

## Funciones incluidas

- Crear colectas con nombre libre, fecha y estado.
- Varias colectas activas en paralelo; historial de finalizadas.
- Duplicar una colecta copiando productos y objetivos, sin copiar declaraciones ni bultos.
- Catálogo reutilizable de productos.
- Objetivo y Listo por producto.
- Declaraciones acumulativas, editables y eliminables.
- Permite superar el Objetivo.
- Crear bultos y asignar productos y cantidades.
- Un producto puede distribuirse en distintos bultos.
- Seguimiento de mercadería declarada y embalada por separado.
- Informe imprimible / guardar como PDF.
- Exportación CSV compatible con Excel.
- Actualización en vivo entre dispositivos.

## Modelo de datos

- `collections`: colectas.
- `products`: catálogo de productos.
- `collection_items`: productos y Objetivo dentro de cada colecta.
- `declarations`: movimientos que se suman para calcular Listo.
- `bales`: bultos de una colecta.
- `bale_items`: productos y cantidades dentro de cada bulto.

## Acceso y seguridad: leer antes de compartir

Esta instalación está configurada deliberadamente sin login, con permisos de lectura y escritura para el rol anónimo de Supabase. Por lo tanto:

- Cualquier persona que tenga el enlace de la aplicación puede ver y modificar todas las colectas.
- La clave `anon` es pública y está diseñada para estar en el navegador; nunca pegues la clave `service_role`.
- No cargues datos personales, sensibles ni información confidencial.
- El enlace no funciona como una contraseña: si se reenvía, quien lo reciba tendrá los mismos permisos.

Para un entorno más seguro, se recomienda agregar autenticación (por ejemplo, un usuario compartido o invitaciones para las tres personas) y restringir las políticas RLS a usuarios autenticados. La app puede evolucionar a ese modelo sin cambiar su estructura principal.

## Notas de uso

- La cantidad `Listo` se calcula sumando las declaraciones del producto.
- El número de bultos de cada producto es la cantidad de bultos distintos que contienen ese producto.
- El porcentaje general es la suma de `Listo` dividida por la suma de `Objetivo`. Si se supera el Objetivo, el número puede ser mayor a 100%, mientras que la barra visual se limita al 100%.
- El embalado se calcula desde el contenido de los bultos y no modifica `Listo`.
