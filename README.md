# EL TEJÓN — Tienda de ropa

Tienda en línea de EL TEJÓN (Sogamoso, Boyacá). Precios en pesos colombianos.

Hecha con HTML, CSS y JavaScript, más un servidor en Node.js con base de datos SQLite. No hay que instalar paquetes.

## Cómo correrla
Requiere Node.js 22.5 o superior.

```
node server.js
```
Abre http://localhost:3001

La primera vez se crea la base de datos en `data/` con el catálogo de `catalogo.json`.

### Cuenta de administrador
La primera vez que arranca, el servidor crea el admin así:
- Si existe `seed-users.json`, usa esas cuentas (copia `seed-users.example.json` y pon tu contraseña).
- Si no, usa las variables `ADMIN_EMAIL` y `ADMIN_PASSWORD`.
- Si tampoco están, crea `admin@eltejon.com` con una contraseña aleatoria que aparece **una sola vez** en la consola.

`seed-users.json` y la carpeta `data/` no se suben a GitHub porque tienen contraseñas y datos de clientes.

## Qué tiene
**Tienda**
- Catálogo con filtros por categoría, talla, color y precio.
- Inventario por talla y color: las tallas agotadas se tachan.
- Varias fotos por producto, foto por color y zoom.
- Favoritos, reseñas (solo de quien compró) y cupones de descuento.
- WhatsApp flotante y botones para compartir.
- Cuenta de cliente: pedidos con número de guía, perfil, direcciones y recuperar contraseña.

**Panel admin**
- Gráficas de ventas, más vendidos e inventario bajo.
- Productos, pedidos, cupones, reseñas, clientes y equipo con roles (Administrador, Ventas, Inventario).
- "Portada y ajustes": textos, fotos, WhatsApp, redes y costo de envío.
- Exportar pedidos y clientes a Excel (CSV).

## Para publicarla
Ver `PUBLICAR.md` (hosting, dominio, Mercado Pago y envío real de correos).
