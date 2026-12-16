# Cómo publicar EL TEJÓN en internet

## 1. Variables de entorno
| Variable | Para qué | Dónde se consigue |
|---|---|---|
| `SITE_URL` | Tu dominio, p. ej. `https://eltejon.co` (enlaces en correos, Mercado Pago y SEO) | Tu dominio |
| `MP_ACCESS_TOKEN` | Cobrar de verdad con Mercado Pago. Al ponerla aparece "Mercado Pago" en el checkout | mercadopago.com.co → Tus integraciones → Credenciales de producción |
| `RESEND_API_KEY` | Enviar los correos de verdad (pedidos, contraseña, bienvenida) | resend.com → API Keys (verifica tu dominio) |
| `MAIL_FROM` | Remitente, p. ej. `EL TEJÓN <pedidos@eltejon.co>` | — |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Admin inicial cuando la base de datos está vacía | Tú lo eliges |
| `PORT` | Puerto (lo pone el hosting) | — |

Prueba primero Mercado Pago con las **credenciales de prueba** antes de usar las de producción.

## 2. Hosting recomendado
Cualquier servicio que corra Node.js 22.5+ y tenga **disco persistente** (la base de datos y las fotos viven en `data/` y `public/uploads/`):
- **Railway** o **Render**: conecta el repositorio, comando de inicio `node server.js`, agrega un volumen montado en `data/` y otro en `public/uploads/`.
- **VPS** (DigitalOcean, Hostinger VPS, etc.): instala Node, copia la carpeta y usa `pm2 start server.js` detrás de Nginx con HTTPS (Let's Encrypt).

## 3. Antes de abrir al público
1. Entra como admin y cambia la contraseña en Mi cuenta → Perfil.
2. Configura WhatsApp, redes y costos de envío en **Admin → Portada y ajustes**.
3. Revisa los productos, fotos e inventario por talla y color.
4. Haz una compra de prueba completa con Mercado Pago en modo prueba.
5. Respalda `data/tejon.db` y `public/uploads/` con regularidad.
